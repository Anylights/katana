/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import { 
  Play, 
  RotateCcw, 
  Settings, 
  Sliders, 
  Hammer, 
  Sparkles, 
  Volume2, 
  SlidersHorizontal,
  Plus, 
  Trash2, 
  Award,
  BookOpen,
  Keyboard,
  Info,
  ChevronRight
} from 'lucide-react';
import { 
  PlayerState, 
  EnemyState, 
  BulletState, 
  Particle, 
  BloodDecal, 
  LevelConfig, 
  Platform, 
  GameSettings, 
  GameHistoryFrame, 
  EnemyType 
} from './types';
import { LEVELS } from './levels';
import { AudioSynth } from './audio';

export default function App() {
  // Game Modes
  const [gameState, setGameState] = useState<'menu' | 'playing' | 'settings' | 'level_editor' | 'victory' | 'help'>('menu');
  const [menuSubView, setMenuSubView] = useState<'main' | 'levels'>('main');
  const [currentLevelIndex, setCurrentLevelIndex] = useState<number>(0);
  const [activeLevel, setActiveLevel] = useState<LevelConfig>({ ...LEVELS[0] });
  const [isEndlessMode, setIsEndlessMode] = useState<boolean>(false);
  const [endlessScore, setEndlessScore] = useState<number>(0);
  const [endlessWave, setEndlessWave] = useState<number>(1);
  const [endlessCombo, setEndlessCombo] = useState<number>(0);
  const [comboTimer, setComboTimer] = useState<number>(0);
  const [highScore, setHighScore] = useState<number>(() => {
    return Number(localStorage.getItem('katana_high_score') || '0');
  });

  // Settings
  const [settings, setSettings] = useState<GameSettings>({
    screenShakeMultiplier: 1.2,
    hitstopDurationMs: 80,
    particleCountMultiplier: 1.2,
    bloodAmountMultiplier: 1.5,
    bulletTimeSlowdown: 0.18,
    infiniteBulletTime: false,
    soundVolume: 0.5,
    visualTheme: 'neon_noir',
  });

  // References
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Level Editor State
  const [editPlatformType, setEditPlatformType] = useState<'solid' | 'spike' | 'one_way'>('solid');
  const [editEnemyType, setEditEnemyType] = useState<EnemyType>('grunt');
  const [editorHistory, setEditorHistory] = useState<LevelConfig[]>([]);

  // Sound sync
  useEffect(() => {
    AudioSynth.setVolume(settings.soundVolume);
    if (gameState === 'playing') {
      AudioSynth.startBGM();
    } else {
      AudioSynth.stopBGM();
    }
    return () => {
      AudioSynth.stopBGM();
    };
  }, [gameState, settings.soundVolume]);

  // Main game loop engine state (stored in ref to avoid react render lag)
  const gameLoopRef = useRef<number | null>(null);
  const keysPressed = useRef<{ [key: string]: boolean }>({});
  const mousePos = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const prevSlowMo = useRef<boolean>(false);
  const slowMoFlashTimer = useRef<number>(0);
  const playStateRef = useRef<{
    player: PlayerState;
    enemies: EnemyState[];
    bullets: BulletState[];
    particles: Particle[];
    bloodDecals: BloodDecal[];
    camera: { x: number; y: number; shake: number; freezeTimeRemaining: number };
    history: GameHistoryFrame[];
    currentTick: number;
    endlessSpawnCooldown: number;
    levelClearedCountdown?: number;
    levelClearedMax?: number;
  }>({
    player: createInitialPlayer({ x: 100, y: 400 }),
    enemies: [],
    bullets: [],
    particles: [],
    bloodDecals: [],
    camera: { x: 0, y: 0, shake: 0, freezeTimeRemaining: 0 },
    history: [],
    currentTick: 0,
    endlessSpawnCooldown: 0,
    levelClearedCountdown: 0,
    levelClearedMax: 0
  });

  // Load level configuration
  function loadLevel(level: LevelConfig, loopRestart = false) {
    const freshLevel = JSON.parse(JSON.stringify(level)) as LevelConfig;
    
    playStateRef.current = {
      player: createInitialPlayer(freshLevel.spawnPoint),
      enemies: freshLevel.enemies.map((e, index) => ({
        id: `enemy_${index}_${Date.now()}`,
        type: e.type,
        x: e.x,
        y: e.y,
        vx: 0,
        vy: 0,
        width: e.type === 'shield' ? 24 : (e.type === 'shotgunner' ? 22 : 18),
        height: 38,
        direction: 'left',
        health: e.type === 'shield' ? 2 : (e.type === 'shotgunner' ? 2 : 1),
        maxHealth: e.type === 'shield' ? 2 : (e.type === 'shotgunner' ? 2 : 1),
        state: 'patrol',
        patrolMinX: e.x - (e.patrolRange || 0),
        patrolMaxX: e.x + (e.patrolRange || 0),
        shootCooldown: e.type === 'shotgunner' ? Math.random() * 100 + 40 : (Math.random() * 120 + 30),
        attackCooldown: 0,
        noticeTimer: 0,
        alertExclamationTimer: 0,
        deathTimer: 0,
        bloodDecalsCreated: false,
        turnCooldown: 0,
      })),
      bullets: [],
      particles: [],
      bloodDecals: loopRestart ? playStateRef.current.bloodDecals : [], // Keep decals if just rewinding same level!
      camera: { x: freshLevel.spawnPoint.x - 480, y: freshLevel.spawnPoint.y - 270, shake: 0, freezeTimeRemaining: 0 },
      history: [],
      currentTick: 0,
      endlessSpawnCooldown: 60,
      levelClearedCountdown: 0,
      levelClearedMax: 0
    };

    if (isEndlessMode) {
      setEndlessScore(0);
      setEndlessWave(1);
      setEndlessCombo(0);
      setComboTimer(0);
    }
  }

  function createInitialPlayer(pos: { x: number; y: number }): PlayerState {
    return {
      x: pos.x,
      y: pos.y,
      vx: 0,
      vy: 0,
      width: 18,
      height: 38,
      isGrounded: false,
      isWallClinging: false,
      wallClingSide: null,
      direction: 'right',
      coyoteTime: 0,
      jumpPressed: false,
      isDashing: false,
      dashCooldown: 0,
      dashDuration: 0,
      dashDirection: { x: 1, y: 0 },
      dashInertia: { x: 0, y: 0 },
      isSlasherActive: false,
      slashCooldown: 0,
      slashDuration: 0,
      slashAngle: 0,
      health: 1,
      maxHealth: 1,
      bulletTimeEnergy: 100,
      maxBulletTimeEnergy: 100,
      isDead: false,
      lastDeathTick: 0,
      isRewinding: false,
      doubleJumpsLeft: 1,
    };
  }

  // Keyboard binds
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      keysPressed.current[e.key.toLowerCase()] = true;
      if (gameState === 'playing') {
        // Prevent browser scrolling/gestures
        if (['space', 'arrowup', 'arrowdown', ' '].includes(e.key.toLowerCase())) {
          e.preventDefault();
        }
      }
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      keysPressed.current[e.key.toLowerCase()] = false;
    };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [gameState]);

  // Track cursor coordinates and clicks relative to canvas
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      // Translate mouse coordinates to actual internal canvas size (960 x 540)
      const scaleX = 960 / rect.width;
      const scaleY = 540 / rect.height;
      mousePos.current = {
        x: (e.clientX - rect.left) * scaleX,
        y: (e.clientY - rect.top) * scaleY,
      };
    };

    const handleMouseDown = (e: MouseEvent) => {
      if (gameState !== 'playing') return;
      const canvas = canvasRef.current;
      if (!canvas || !canvas.contains(e.target as Node)) return;

      if (e.button === 0) { // Left-click
        keysPressed.current['left_click'] = true;
      } else if (e.button === 2) { // Right-click
        keysPressed.current['right_click'] = true;
      }
    };

    const handleMouseUp = (e: MouseEvent) => {
      if (e.button === 0) { // Left-click
        keysPressed.current['left_click'] = false;
      } else if (e.button === 2) { // Right-click
        keysPressed.current['right_click'] = false;
      }
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mousedown', handleMouseDown);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mousedown', handleMouseDown);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [gameState]);

  // Prevent right clicks globally in game context to support right-click control
  useEffect(() => {
    const preventRightClick = (e: MouseEvent) => {
      if (gameState === 'playing' && canvasRef.current?.contains(e.target as Node)) {
        e.preventDefault();
      }
    };
    window.addEventListener('contextmenu', preventRightClick);
    return () => window.removeEventListener('contextmenu', preventRightClick);
  }, [gameState]);

  // Start the render loop
  useEffect(() => {
    if (gameState === 'playing' && canvasRef.current) {
      loadLevel(activeLevel);
      gameLoopRef.current = requestAnimationFrame(updateGame);
    }
    return () => {
      if (gameLoopRef.current) {
        cancelAnimationFrame(gameLoopRef.current);
      }
    };
  }, [gameState, activeLevel, isEndlessMode]);

  // COMBAT ENGINE AND PHYSICS LOGIC LOOP
  function updateGame() {
    if (!canvasRef.current) return;
    const ctx = canvasRef.current.getContext('2d');
    if (!ctx) return;

    const state = playStateRef.current;
    
    // 1. Check Slow-mo/Bullet-time status
    const wantsSlowMo = !!(keysPressed.current['q'] || keysPressed.current['right_click'] || keysPressed.current['control']);
    const canBulletTime = settings.infiniteBulletTime || state.player.bulletTimeEnergy > 0;
    const isLevelClearedCinematic = state.levelClearedCountdown !== undefined && state.levelClearedCountdown > 0;
    
    // Toggle audio slow mo state dynamically
    const isCurrentlySlow = (wantsSlowMo && canBulletTime && !state.player.isDead && !state.player.isRewinding) || isLevelClearedCinematic;
    AudioSynth.setSlowMotion(isCurrentlySlow);

    // Track slow-mo entrance for gorgeous screen flashes and circular shockwaves
    if (isCurrentlySlow && !prevSlowMo.current) {
      slowMoFlashTimer.current = 8; // 8 frames of bright decaying cyan/white flash overlay
      state.camera.shake = 8 * settings.screenShakeMultiplier;
      
      // Spawn expansion halo shockwave from player center
      state.particles.push({
        x: state.player.x + state.player.width / 2,
        y: state.player.y + state.player.height / 2,
        vx: 0,
        vy: 0,
        color: 'rgba(34, 211, 238, 0.95)', // Cyan halo
        size: 15,
        alpha: 1.0,
        decay: 0.04,
        gravity: 0,
        dampening: 1,
        type: 'shockwave'
      });
      state.particles.push({
        x: state.player.x + state.player.width / 2,
        y: state.player.y + state.player.height / 2,
        vx: 0,
        vy: 0,
        color: 'rgba(168, 85, 247, 0.75)', // Purple core halo
        size: 5,
        alpha: 1.0,
        decay: 0.03,
        gravity: 0,
        dampening: 1,
        type: 'shockwave'
      });
    }
    prevSlowMo.current = isCurrentlySlow;

    // Apply slow-mo coefficient
    const dt = isCurrentlySlow ? settings.bulletTimeSlowdown : 1.0;

    if (slowMoFlashTimer.current > 0) {
      slowMoFlashTimer.current = Math.max(0, slowMoFlashTimer.current - dt);
    }

    // Fast-drain/Regenerate Slow-Mo energy
    if (isCurrentlySlow) {
      state.player.bulletTimeEnergy = Math.max(0, state.player.bulletTimeEnergy - 0.4);
    } else {
      state.player.bulletTimeEnergy = Math.min(state.player.maxBulletTimeEnergy, state.player.bulletTimeEnergy + 0.25);
    }

    // 2. REWIND MECHANICS (If dead, playback backwards!)
    if (state.player.isRewinding) {
      if (state.history.length > 0) {
        // Pop last 3 frames to fast rewind
        const framesToSkip = 4;
        let lastFrame: GameHistoryFrame | undefined;
        for (let i = 0; i < framesToSkip; i++) {
          lastFrame = state.history.pop();
        }
        
        if (lastFrame) {
          // Playback the state
          state.player.x = lastFrame.player.x;
          state.player.y = lastFrame.player.y;
          state.player.vx = lastFrame.player.vx;
          state.player.vy = lastFrame.player.vy;
          state.player.direction = lastFrame.player.direction;
          state.player.isDashing = lastFrame.player.isDashing;
          state.player.isSlasherActive = lastFrame.player.isSlasherActive;

          // Re-instantiate historical positions
          state.enemies.forEach(e => {
            const histE = lastFrame?.enemies.find(he => he.id === e.id);
            if (histE) {
              e.x = histE.x;
              e.y = histE.y;
              e.vx = histE.vx;
              e.vy = histE.vy;
              e.direction = histE.direction;
              e.state = histE.state;
              e.health = histE.health;
            }
          });

          // Recreate historical bullets
          state.bullets = lastFrame.bullets.map(b => ({
            id: b.id,
            x: b.x,
            y: b.y,
            vx: b.vx,
            vy: b.vy,
            radius: 5,
            isDeflected: b.isDeflected,
            ownerId: ''
          }));

          // Rewind dust particles flying backward
          if (state.particles.length < 50 && Math.random() < 0.3) {
            state.particles.push({
              x: state.player.x + Math.random() * 20 - 10,
              y: state.player.y + Math.random() * 30 - 15,
              vx: (Math.random() - 0.5) * 5,
              vy: -Math.random() * 4,
              color: '#38bdf8',
              size: Math.random() * 2 + 1,
              alpha: 0.8,
              decay: 0.05,
              gravity: -0.1,
              dampening: 0.9,
              type: 'dust'
            });
          }

          // Camera lock smooth rewind
          state.camera.x = lastFrame.cameraX;
          state.camera.y = lastFrame.cameraY;
          if (state.currentTick % 3 === 0) {
            AudioSynth.playRewind();
          }
        }
      } else {
        // Rewind completed! Restart level instantly
        state.player.isRewinding = false;
        state.player.isDead = false;
        state.player.health = 1;
        loadLevel(activeLevel, true);
      }
      
      state.currentTick++;
      renderGame(ctx);
      gameLoopRef.current = requestAnimationFrame(updateGame);
      return;
    }

    // 3. HIT-STOP FREEZE-FRAME EFFECT (Freeze entire timeline)
    if (state.camera.freezeTimeRemaining > 0) {
      state.camera.freezeTimeRemaining -= 16.67; // Assuming 60fps
      // Shake screen during freeze frame to augment tension!
      if (state.camera.shake < 6) state.camera.shake = 6;
      renderGame(ctx);
      gameLoopRef.current = requestAnimationFrame(updateGame);
      return;
    }

    // 4. RECORD STATE HISTORY
    // Only record every 2 ticks to gain memory efficiency, keeping standard history scope larger
    if (state.currentTick % 2 === 0 && !state.player.isDead) {
      state.history.push({
        player: {
          x: state.player.x,
          y: state.player.y,
          vx: state.player.vx,
          vy: state.player.vy,
          direction: state.player.direction,
          isDashing: state.player.isDashing,
          isSlasherActive: state.player.isSlasherActive,
          bulletTimeEnergy: state.player.bulletTimeEnergy
        },
        enemies: state.enemies.map(e => ({
          id: e.id,
          type: e.type,
          x: e.x,
          y: e.y,
          vx: e.vx,
          vy: e.vy,
          direction: e.direction,
          state: e.state,
          health: e.health
        })),
        bullets: state.bullets.map(b => ({
          id: b.id,
          x: b.x,
          y: b.y,
          vx: b.vx,
          vy: b.vy,
          isDeflected: b.isDeflected
        })),
        cameraX: state.camera.x,
        cameraY: state.camera.y
      });

      // Keep maximum capacity to 400 history frames to prevent memory drag
      if (state.history.length > 400) {
        state.history.shift();
      }
    }

    // 5. ENDLESS SURVIVAL WAVE SPAWNER
    if (isEndlessMode && !state.player.isDead) {
      state.endlessSpawnCooldown -= dt;
      if (state.endlessSpawnCooldown <= 0) {
        // Spawn portal
        const spawnSides = [
          { x: 100, y: 450 },
          { x: 1500, y: 450 },
          { x: 400, y: 200 },
          { x: 1200, y: 200 }
        ];
        const spot = spawnSides[Math.floor(Math.random() * spawnSides.length)];
        const types: EnemyType[] = ['grunt', 'grunt', 'gunner', 'gunner', 'shield'];
        const chosenType = types[Math.floor(Math.random() * Math.min(endlessWave, types.length))];
        
        state.enemies.push({
          id: `endless_enemy_${Date.now()}`,
          type: chosenType,
          x: spot.x,
          y: spot.y,
          vx: 0,
          vy: 0,
          width: chosenType === 'shield' ? 24 : 18,
          height: 38,
          direction: 'left',
          health: chosenType === 'shield' ? 2 : 1,
          maxHealth: chosenType === 'shield' ? 2 : 1,
          state: 'alert',
          patrolMinX: spot.x - 200,
          patrolMaxX: spot.x + 200,
          shootCooldown: Math.random() * 80 + 30,
          attackCooldown: 0,
          noticeTimer: 30,
          alertExclamationTimer: 20,
          deathTimer: 0,
          bloodDecalsCreated: false,
          turnCooldown: 0
        });

        // Portal spawn particles
        for (let i = 0; i < 15; i++) {
          state.particles.push({
            x: spot.x,
            y: spot.y + 10,
            vx: (Math.random() - 0.5) * 8,
            vy: (Math.random() - 0.5) * 8,
            color: '#a855f7', // cosmic purple spawn portal
            size: Math.random() * 4 + 2,
            alpha: 1.0,
            decay: 0.03,
            gravity: 0,
            dampening: 0.92,
            type: 'spark'
          });
        }

        // Reset spawner based on speed
        state.endlessSpawnCooldown = Math.max(80, 220 - (endlessWave * 15) - (Math.random() * 60));
      }

      // Combo decrease
      if (endlessCombo > 0) {
        setComboTimer(prev => {
          if (prev <= 0) {
            setEndlessCombo(0);
            return 0;
          }
          return prev - (dt * 0.4);
        });
      }
    }

    // 6. PROCESS PLAYER ACTIONS & PHYSICS
    const player = state.player;
    if (!player.isDead) {
      // Cooldown ticker updates
      if (player.slashCooldown > 0) player.slashCooldown -= dt;
      if (player.dashCooldown > 0) player.dashCooldown -= dt;

      // Handle custom weapon slash attack request
      const requestAttack = keysPressed.current['j'] || keysPressed.current['left_click'];
      if (requestAttack && player.slashCooldown <= 0 && !player.isDashing) {
        player.isSlasherActive = true;
        player.slashDuration = 12; // active for 12 physics ticks (delivering beautiful animated elliptical slash trail)
        player.slashCooldown = 28; // reuse interval cooldown
        
        // Calculate slash vector (mouse targeting or directional fallback)
        const dx = mousePos.current.x + state.camera.x - player.x;
        const dy = mousePos.current.y + state.camera.y - (player.y + 15);
        player.slashAngle = Math.atan2(dy, dx);
        
        // Face player direction based on slash angle
        if (Math.abs(player.slashAngle) > Math.PI / 2) {
          player.direction = 'left';
        } else {
          player.direction = 'right';
        }

        AudioSynth.playSlash();

        // 1. A parry halo shockwave circle expanding from player center
        state.particles.push({
          x: player.x + player.width / 2,
          y: player.y + player.height / 2,
          vx: 0,
          vy: 0,
          color: 'rgba(34, 211, 238, 0.75)', // Cyan wave
          size: 8,
          alpha: 1.0,
          decay: 0.05,
          gravity: 0,
          dampening: 1,
          type: 'shockwave'
        });

        // 2. Beautiful high-speed directional slash line particles
        const slashDebrisCount = Math.floor(10 * settings.particleCountMultiplier);
        for (let i = 0; i < slashDebrisCount; i++) {
          const spread = (Math.random() - 0.5) * 0.75; // Spread angle of the sword crescent spark
          const particleAngle = player.slashAngle + spread;
          const speed = 10 + Math.random() * 12;
          
          state.particles.push({
            x: player.x + player.width / 2,
            y: player.y + player.height / 2,
            vx: Math.cos(particleAngle) * speed,
            vy: Math.sin(particleAngle) * speed,
            color: Math.random() < 0.25 ? '#ffffff' : '#22d3ee', // white-hot / cyan split
            size: Math.random() * 2 + 1.2, // line thickness
            alpha: 1.0,
            decay: 0.05,
            gravity: 0,
            dampening: 0.93,
            type: 'slash_line'
          });
        }

        // High speed micro thrust in slash direction
        player.vx = Math.cos(player.slashAngle) * 9;
        player.vy = Math.sin(player.slashAngle) * 6;

        // Reset mouse press state if it is mouse tracker to prevent repeating
        keysPressed.current['left_click'] = false;
      }

      // Action Slash state timer
      if (player.isSlasherActive) {
        player.slashDuration -= dt;
        if (player.slashDuration <= 0) {
          player.isSlasherActive = false;
        }
      }

      // Dash/Roll movement triggers (Shift or Keyboard K or C)
      const requestDash = keysPressed.current['shift'] || keysPressed.current['k'] || keysPressed.current['c'];
      if (requestDash && player.dashCooldown <= 0 && !player.isSlasherActive) {
        player.isDashing = true;
        player.dashDuration = 12; // 12 ticks iframe dash
        player.dashCooldown = 38; // Cooldown limit

        // Decide dash directional angle
        let dx = 0;
        let dy = 0;
        if (keysPressed.current['a'] || keysPressed.current['arrowleft']) dx = -1;
        if (keysPressed.current['d'] || keysPressed.current['arrowright']) dx = 1;
        if (keysPressed.current['w'] || keysPressed.current['arrowup']) dy = -1;
        if (keysPressed.current['s'] || keysPressed.current['arrowdown']) dy = 1;

        if (dx === 0 && dy === 0) {
          // Default fallbacks: mouse direction
          const mdx = mousePos.current.x + state.camera.x - player.x;
          const mdy = mousePos.current.y + state.camera.y - player.y;
          const mag = Math.hypot(mdx, mdy);
          dx = scaleClamp(mdx / mag);
          dy = scaleClamp(mdy / mag);
        }

        player.dashDirection = { x: dx, y: dy };
        player.direction = dx >= 0 ? 'right' : 'left';
        
        AudioSynth.playDash();

        // Spawn beautiful starting blast shockwave
        state.particles.push({
          x: player.x + player.width / 2,
          y: player.y + player.height / 2,
          vx: 0,
          vy: 0,
          color: 'rgba(56, 189, 248, 0.65)',
          size: 5,
          alpha: 0.8,
          decay: 0.05,
          gravity: 0,
          dampening: 1,
          type: 'shockwave'
        });

        // Spawn beautiful neon dash shadow particles
        for (let i = 0; i < 4; i++) {
          state.particles.push({
            x: player.x,
            y: player.y,
            vx: 0,
            vy: 0,
            color: '#38bdf8', // Blue neon dash trail
            size: 25,
            alpha: 0.5 - (i * 0.1),
            decay: 0.05,
            gravity: 0,
            dampening: 1,
            type: 'dash_ghost'
          });
        }

        keysPressed.current['shift'] = false;
        keysPressed.current['k'] = false;
        keysPressed.current['c'] = false;
      }

      // Dashing Movement Translation
      if (player.isDashing) {
        player.dashDuration -= dt;
        // High constant speed matrix through velocity
        player.vx = player.dashDirection.x * 12;
        player.vy = player.dashDirection.y * 10;
        
        // Continuous trail afterimages as the player flies
        if (state.currentTick % 2 === 0) {
          state.particles.push({
            x: player.x,
            y: player.y,
            vx: 0,
            vy: 0,
            color: 'rgba(34, 211, 238, 0.45)', // trail ghost
            size: player.width,
            alpha: 0.5,
            decay: 0.08,
            gravity: 0,
            dampening: 1,
            type: 'dash_ghost'
          });
        }

        if (player.dashDuration <= 0) {
          player.isDashing = false;
          // Retain small dash velocity inertia
          player.vx *= 0.5;
          player.vy *= 0.5;
        }
      } else {
        // STANDARD MOVEMENT AND JUMP GRAVITY SYSTEM
        const moveAcc = 1.0 * dt;
        const maxWalkSpeed = 4.8;
        const gravityScale = 0.35 * dt;
        const airResistance = 0.95;
        const groundFriction = 0.82;

        // Left-right navigation
        if (keysPressed.current['a'] || keysPressed.current['arrowleft']) {
          player.vx -= moveAcc;
          if (player.vx < -maxWalkSpeed) player.vx = -maxWalkSpeed;
          player.direction = 'left';
        } else if (keysPressed.current['d'] || keysPressed.current['arrowright']) {
          player.vx += moveAcc;
          if (player.vx > maxWalkSpeed) player.vx = maxWalkSpeed;
          player.direction = 'right';
        } else {
          // Apply Friction/damping smoothly
          if (player.isGrounded) {
            player.vx *= groundFriction;
          } else {
            player.vx *= airResistance;
          }
        }

        // Apply constant heavy gravity fall
        player.vy += gravityScale;
        
        // Terminal cap speed standard fall
        if (player.vy > 12) player.vy = 12;

        // Wall cling / wall jump mechanics
        if (player.isWallClinging) {
          player.vy = Math.min(player.vy, 1.2 * dt); // Slide down walls slowly (friction dust!)
          
          if (Math.random() < 0.15 * dt) {
            const dustX = player.wallClingSide === 'left' ? player.x : player.x + player.width;
            state.particles.push({
              x: dustX,
              y: player.y + Math.random() * 25,
              vx: (player.wallClingSide === 'left' ? 1.5 : -1.5) * Math.random(),
              vy: -0.5,
              color: '#a1a1aa',
              size: Math.random() * 2 + 1,
              alpha: 0.7,
              decay: 0.06,
              gravity: 0.05,
              dampening: 0.9,
              type: 'dust'
            });
          }
        }

        // Jump trigger (W, Up, or Space)
        const wantsJump = !!(keysPressed.current['w'] || keysPressed.current['arrowup'] || keysPressed.current[' ']);
        
        if (wantsJump) {
          if (player.coyoteTime > 0) {
            // Standard ground jump
            player.vy = -9.2;
            player.coyoteTime = 0;
            player.isGrounded = false;
            AudioSynth.playJump();
            // Jump puff particles
            createDustPuff(player.x + 9, player.y + 36);
          } else if (player.isWallClinging && player.wallClingSide) {
            // Active Wall kick jump! Bounce in opposite direction!
            player.vy = -8.2;
            player.vx = player.wallClingSide === 'left' ? 6.5 : -6.5;
            player.isWallClinging = false;
            player.direction = player.wallClingSide === 'left' ? 'right' : 'left';
            player.doubleJumpsLeft = 1; // Wall clinging resets double jump as a reward
            AudioSynth.playJump();
            createDustPuff(player.wallClingSide === 'left' ? player.x : player.x + 18, player.y + 20);
          } else if (player.doubleJumpsLeft > 0) {
            // Air double jump!
            player.vy = -8.2;
            player.doubleJumpsLeft--;
            AudioSynth.playJump();

            // Expanding cyan shockwave halo centered at player feet on double jump
            state.particles.push({
              x: player.x + 9,
              y: player.y + 25,
              vx: 0,
              vy: 0,
              color: 'rgba(34, 211, 238, 0.75)',
              size: 5,
              alpha: 0.8,
              decay: 0.05,
              gravity: 0,
              dampening: 1,
              type: 'shockwave'
            });

            // Double jump special cyan shockwave particles
            createDustPuff(player.x + 9, player.y + 25);
            for (let i = 0; i < 8; i++) {
              state.particles.push({
                x: player.x + 9,
                y: player.y + 25,
                vx: (Math.random() - 0.5) * 5,
                vy: (Math.random() - 0.2) * 3,
                color: '#22d3ee', // Cyan burst
                size: Math.random() * 3 + 1,
                alpha: 0.9,
                decay: 0.05,
                gravity: 0.02,
                dampening: 0.95,
                type: 'dust'
               });
             }
          }
          // Prevent rapid holding jump restart loop
          keysPressed.current['w'] = false;
          keysPressed.current['arrowup'] = false;
          keysPressed.current[' '] = false;
        }

        // Taper Coyote timer window and reset double jumps
        if (player.isGrounded || player.isWallClinging) {
          player.coyoteTime = 6;
          player.doubleJumpsLeft = 1;
        } else if (player.coyoteTime > 0) {
          player.coyoteTime -= dt;
        }
      }

      // Solid collision processing
      player.isWallClinging = false;
      player.wallClingSide = null;

      // X mechanics coordinate motion
      player.x += player.vx * dt;
      resolveBoxCollisions(player, activeLevel.platforms, 'x', dt);

      // Y mechanics coordinate motion
      const wasGrounded = player.isGrounded;
      const preFallVy = player.vy;
      player.y += player.vy * dt;
      player.isGrounded = false;
      resolveBoxCollisions(player, activeLevel.platforms, 'y', dt);

      // Juicy landing feedback
      if (player.isGrounded && !wasGrounded) {
        if (preFallVy > 1.8) {
          createDustPuff(player.x + player.width / 2, player.y + player.height - 3);
          if (preFallVy > 6.8) {
            state.camera.shake = 3 * settings.screenShakeMultiplier;
          }
        }
      }

      // Check spike hazards bounds
      checkHazardDeath(player, activeLevel.platforms);

      // Map boundary lockdown
      if (player.x < 30) {
        player.x = 30;
        player.vx = 0;
      } else if (player.x + player.width > activeLevel.width - 30) {
        player.x = activeLevel.width - 30 - player.width;
        player.vx = 0;
      }
      if (player.y > activeLevel.height + 40) {
        // Fall into darkness death!
        triggerPlayerDeath('Fell into oblivion...');
      }
    }

    // 7. BULLET PHYSICS & SWORD REFLECTIONS
    for (let i = state.bullets.length - 1; i >= 0; i--) {
      const b = state.bullets[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;

      // Slasher Deflection Intersection
      if (player.isSlasherActive && !player.isDead && !b.isDeflected) {
        // Compute sword collision sector circle bounds overlay
        const slashRadius = 65;
        const pCenterX = player.x + player.width / 2;
        const pCenterY = player.y + player.height / 2;
        const dist = Math.hypot(b.x - pCenterX, b.y - pCenterY);

        if (dist <= slashRadius) {
          // Check if bullet falls within slash cone angle
          const angleToBullet = Math.atan2(b.y - pCenterY, b.x - pCenterX);
          let angleDiff = Math.abs(angleToBullet - player.slashAngle);
          // Normalize angle wrapping bounds
          if (angleDiff > Math.PI) angleDiff = 2 * Math.PI - angleDiff;

          if (angleDiff <= Math.PI * 0.72) { // wide swing sweep parry
            b.isDeflected = true;
            
            // Aim deflected bullet:
            // 1. Locate closest active enemy to target auto-snipe bounce!
            let targetEnemy: EnemyState | null = null;
            let minDist = Infinity;
            state.enemies.forEach(e => {
              if (e.state !== 'dead') {
                const ed = Math.hypot(e.x - b.x, e.y - b.y);
                if (ed < minDist) {
                  minDist = ed;
                  targetEnemy = e;
                }
              }
            });

            if (targetEnemy) {
              // Direct sniper reflection towards enemy target!
              const dx = (targetEnemy as EnemyState).x + 9 - b.x;
              const dy = (targetEnemy as EnemyState).y + 19 - b.y;
              const mag = Math.hypot(dx, dy);
              b.vx = (dx / mag) * 16;
              b.vy = (dy / mag) * 16;
            } else {
              // Standard straight recoil backwards fast
              b.vx = -b.vx * 1.5;
              b.vy = -b.vy * 1.5;
            }

             // High volume spark explosion feedback!
             AudioSynth.playDeflect();
             state.camera.freezeTimeRemaining = settings.hitstopDurationMs + 30; // Freeze world frame!
             state.camera.shake = 18 * settings.screenShakeMultiplier; // Gigantic impact shake!
 
             // 1. Dual expanding shockwave rings centered on parry spot
             state.particles.push({
               x: b.x,
               y: b.y,
               vx: 0,
               vy: 0,
               color: 'rgba(255, 255, 255, 0.95)',
               size: 3,
               alpha: 1.0,
               decay: 0.05,
               gravity: 0,
               dampening: 1,
               type: 'shockwave'
             });
             state.particles.push({
               x: b.x,
               y: b.y,
               vx: 0,
               vy: 0,
               color: 'rgba(34, 211, 238, 0.8)',
               size: 12,
               alpha: 0.85,
               decay: 0.04,
               gravity: 0,
               dampening: 1,
               type: 'shockwave'
             });
 
             // 2. High-speed linear cutting sparks shooting out in radial directions
             for (let k = 0; k < 6; k++) {
               const ang = Math.random() * Math.PI * 2;
               const spd = 6 + Math.random() * 8;
               state.particles.push({
                 x: b.x,
                 y: b.y,
                 vx: Math.cos(ang) * spd,
                 vy: Math.sin(ang) * spd,
                 color: '#ffffff',
                 size: 2.2,
                 alpha: 1.0,
                 decay: 0.06,
                 gravity: 0,
                 dampening: 0.95,
                 type: 'slash_line'
               });
             }
 
             // Generate neon deflection fragments sparks
             const pCount = Math.floor(18 * settings.particleCountMultiplier);
             for (let k = 0; k < pCount; k++) {
               state.particles.push({
                 x: b.x,
                 y: b.y,
                 vx: -b.vx * 0.4 + (Math.random() - 0.5) * 8,
                 vy: -b.vy * 0.4 + (Math.random() - 0.5) * 8,
                 color: '#38bdf8', // Blue neon deflection spike sparks
                 size: Math.random() * 3 + 2,
                 alpha: 1.0,
                 decay: 0.04,
                 gravity: 0.05,
                 dampening: 0.95,
                 type: 'spark'
               });
             }
          }
        }
      }

      // Check collision with platform walls
      let bulletDied = false;
      for (const plat of activeLevel.platforms) {
        if (plat.type === 'solid' && 
            b.x >= plat.x && b.x <= plat.x + plat.width &&
            b.y >= plat.y && b.y <= plat.y + plat.height) {
          bulletDied = true;
          // Spawn wall metal small dust spark
          for (let j = 0; j < 4; j++) {
            state.particles.push({
              x: b.x,
              y: b.y,
              vx: (Math.random() - 0.5) * 3,
              vy: (Math.random() - 0.5) * 3,
              color: '#facc15', // yellow sparks
              size: 2,
              alpha: 0.8,
              decay: 0.07,
              gravity: 0.1,
              dampening: 0.9,
              type: 'spark'
            });
          }
          break;
        }
      }

      // Check player damage collision bounds
      if (!bulletDied && !b.isDeflected && !player.isDead) {
        const pCenterX = player.x + player.width / 2;
        const pCenterY = player.y + player.height / 2;
        const distToPlayer = Math.hypot(b.x - pCenterX, b.y - pCenterY);
        
        if (distToPlayer <= 16) {
          if (player.isDashing) {
            // Player is invul during dash frames, dodge bullet! (Matrix evade)
          } else {
            bulletDied = true;
            triggerPlayerDeath('Slashed by a laser bullet.');
          }
        }
      }

      // Check bullet enemy damage hits (Only from deflected bullets)
      if (!bulletDied && b.isDeflected) {
        for (const enemy of state.enemies) {
          if (enemy.health > 0) {
            const eCenterX = enemy.x + enemy.width / 2;
            const eCenterY = enemy.y + enemy.height / 2;
            const distToEnemy = Math.hypot(b.x - eCenterX, b.y - eCenterY);

            if (distToEnemy <= 18) {
              bulletDied = true;
              damageEnemy(enemy, 1, Math.atan2(b.vy, b.vx));
              break;
            }
          }
        }
      }

      // Retain or slice bullets out
      if (bulletDied || b.x < 0 || b.x > activeLevel.width || b.y < 0 || b.y > activeLevel.height) {
        state.bullets.splice(i, 1);
      }
    }

    // 8. ENEMY INTELLIGENT BEHAVIOR & SHOOT AI
    for (const enemy of state.enemies) {
      if (enemy.health <= 0) {
        // Increment fall gravity for organic dead drops on platform floors
        enemy.vy += 0.35 * dt;
        enemy.y += enemy.vy * dt;
        resolveBoxCollisions(enemy, activeLevel.platforms, 'y', dt);
        continue;
      }

      // Relentless physics & gravity for alive enemies! 
      // This allows them to walk off platforms dynamically to hunt the player, rather than hovering.
      enemy.vy += 0.38 * dt;
      enemy.y += enemy.vy * dt;
      resolveBoxCollisions(enemy, activeLevel.platforms, 'y', dt);

      const dxToPlayer = player.x - enemy.x;
      const dyToPlayer = player.y - enemy.y;
      const distToPlayer = Math.hypot(dxToPlayer, dyToPlayer);

      // Vision check: inside vision cone?
      const inRangeOfSight = distToPlayer < 280;
      const isFacingPlayer = (enemy.direction === 'left' && dxToPlayer < 0) || 
                            (enemy.direction === 'right' && dxToPlayer > 0);
      const hasDirectLineOfSight = inRangeOfSight && (isFacingPlayer || distToPlayer < 90) && !player.isDead;

      // Behavior decision finite state machine state changes
      if (hasDirectLineOfSight) {
        if (enemy.state === 'patrol') {
          enemy.state = 'alert';
          enemy.alertExclamationTimer = 25; // Play alert banner bubble!
          enemy.noticeTimer = 15; // Delay attack preparation
        }
      } else {
        // Relentless pursuit within 750px of player: stay alert and chase!
        if (enemy.state === 'alert' && distToPlayer > 750) {
          enemy.state = 'patrol';
        }
      }

      // Execute specific behaviors
      if (enemy.state === 'patrol') {
        const patrolSpeed = 1.2 * dt;
        if (enemy.patrolMaxX > enemy.patrolMinX) {
          if (enemy.direction === 'right') {
            enemy.vx = patrolSpeed;
            if (enemy.x >= enemy.patrolMaxX) {
              enemy.direction = 'left';
            }
          } else {
            enemy.vx = -patrolSpeed;
            if (enemy.x <= enemy.patrolMinX) {
              enemy.direction = 'right';
            }
          }
          enemy.x += enemy.vx;
          resolveBoxCollisions(enemy, activeLevel.platforms, 'x', dt);
        }
      } else if (enemy.state === 'alert' || enemy.state === 'attack') {
        // Target tracking with reaction delay/turn cooldown so players can slip behind!
        if (enemy.turnCooldown === undefined) {
          enemy.turnCooldown = 0;
        }

        if (enemy.turnCooldown > 0) {
          enemy.turnCooldown -= dt;
        }

        const desiredDirection = dxToPlayer > 0 ? 'right' : 'left';
        if (enemy.direction !== desiredDirection) {
          if (enemy.turnCooldown <= 0) {
            enemy.direction = desiredDirection;
            // Shield enemies take longer to turn around (clunky shield) than normal grunts
            enemy.turnCooldown = enemy.type === 'shield' ? 36 : 14;
          }
        }
        
        enemy.noticeTimer -= dt;
        
        if (enemy.noticeTimer <= 0) {
          // Act on combat class type (shorter shooter handling)
          if (enemy.type === 'gunner' || enemy.type === 'sniper' || enemy.type === 'shotgunner') {
            enemy.shootCooldown -= dt;
            if (enemy.shootCooldown <= 0) {
              const spread = (Math.random() - 0.5) * (enemy.type === 'sniper' ? 0.04 : 0.12);
              const shootAngle = Math.atan2(dyToPlayer, dxToPlayer) + spread;
              
              if (enemy.type === 'shotgunner') {
                // FIRE 4-PELLET SPREAD SHOTGUN BLAST!
                const numPellets = 4;
                const spreadIncrement = 0.16;
                for (let pIdx = 0; pIdx < numPellets; pIdx++) {
                  const pelletAngle = shootAngle + (pIdx - (numPellets - 1) / 2) * spreadIncrement + (Math.random() - 0.5) * 0.03;
                  const bSpeed = 6.0 + Math.random() * 1.5;
                  state.bullets.push({
                    id: `bullet_${Date.now()}_shg_${pIdx}_${Math.random()}`,
                    x: enemy.x + (enemy.direction === 'right' ? 24 : -6),
                    y: enemy.y + 14,
                    vx: Math.cos(pelletAngle) * bSpeed,
                    vy: Math.sin(pelletAngle) * bSpeed,
                    radius: 5,
                    isDeflected: false,
                    ownerId: enemy.id
                  });
                }
                
                // Extra visual blast sparks
                for (let f = 0; f < 12; f++) {
                  state.particles.push({
                    x: enemy.x + (enemy.direction === 'right' ? 24 : -6),
                    y: enemy.y + 14,
                    vx: Math.cos(shootAngle + (Math.random() - 0.5) * 0.5) * (4 + Math.random() * 6),
                    vy: Math.sin(shootAngle + (Math.random() - 0.5) * 0.5) * (4 + Math.random() * 6),
                    color: Math.random() < 0.6 ? '#f97316' : '#ef4444',
                    size: Math.random() * 4 + 1.5,
                    alpha: 0.95,
                    decay: 0.08,
                    gravity: 0.05,
                    dampening: 0.88,
                    type: 'spark'
                  });
                }
                
                AudioSynth.playBulletFired();
                enemy.shootCooldown = 135; // Slower fire rate (cooldown) for shotgunner
              } else {
                // NORMAL GUNNER / SNIPER SINGLE SHOT
                const bSpeed = enemy.type === 'sniper' ? 12.0 : 7.0;
                state.bullets.push({
                  id: `bullet_${Date.now()}_${Math.random()}`,
                  x: enemy.x + (enemy.direction === 'right' ? 24 : -6),
                  y: enemy.y + 14,
                  vx: Math.cos(shootAngle) * bSpeed,
                  vy: Math.sin(shootAngle) * bSpeed,
                  radius: 5,
                  isDeflected: false,
                  ownerId: enemy.id
                });
                
                // Gun nozzle flash particles
                for (let f = 0; f < 5; f++) {
                  state.particles.push({
                    x: enemy.x + (enemy.direction === 'right' ? 24 : -6),
                    y: enemy.y + 14,
                    vx: Math.cos(shootAngle) * (4 + Math.random() * 4),
                    vy: Math.sin(shootAngle) * (Math.random() - 0.5) * 3,
                    color: '#ff9900',
                    size: Math.random() * 3 + 1,
                    alpha: 0.9,
                    decay: 0.1,
                    gravity: 0,
                    dampening: 0.9,
                    type: 'spark'
                  });
                }
                
                AudioSynth.playBulletFired();
                enemy.shootCooldown = enemy.type === 'sniper' ? 45 : 100;
              }
            }
          } else if (enemy.type === 'grunt' || enemy.type === 'shield') {
            // Chase down player to strike!
            const chaseSpeed = (enemy.type === 'shield' ? 1.4 : 2.5) * dt;
            enemy.vx = enemy.direction === 'right' ? chaseSpeed : -chaseSpeed;
            enemy.x += enemy.vx;
            resolveBoxCollisions(enemy, activeLevel.platforms, 'x', dt);

            // Intelligent climbing jump check: if running and blocked horizontally, or player is significantly higher, leap!
            if (enemy.vy === 0 && (Math.abs(enemy.vx) <= 0.1 || (dyToPlayer < -40 && Math.random() < 0.04))) {
              enemy.vy = -6.8; // jump upwards to scale vertical barriers
            }

            // Trigger melee attack at extremely close range
            if (distToPlayer < 38) {
              enemy.attackCooldown -= dt;
              if (enemy.attackCooldown <= 0) {
                // Slicing wind slice from melee!
                if (!player.isDead && !player.isDashing) {
                  triggerPlayerDeath('Sliced down in melee battle.');
                }
                enemy.attackCooldown = 50; // swing delay
              }
            }
          }
        }
      }

      // Check if Player gets within sweeping sword slash of enemy grunts
      if (player.isSlasherActive && !player.isDead) {
        const slashRadius = 70;
        const pCenterX = player.x + player.width / 2;
        const pCenterY = player.y + player.height / 2;
        const eCenterX = enemy.x + enemy.width / 2;
        const eCenterY = enemy.y + enemy.height / 2;
        const d = Math.hypot(eCenterX - pCenterX, eCenterY - pCenterY);

        if (d <= slashRadius) {
          // Inside cutting angle arc?
          const angleToEnemy = Math.atan2(eCenterY - pCenterY, eCenterX - pCenterX);
          let angleDiff = Math.abs(angleToEnemy - player.slashAngle);
          if (angleDiff > Math.PI) angleDiff = 2 * Math.PI - angleDiff;

          if (angleDiff <= Math.PI * 0.7) {
            // Defeated by slash slice!
            if (enemy.type === 'shield') {
              // Direct shield block defense if facing player slash and not slashing from above!
              const isPlayerOnRight = player.x > enemy.x;
              const isShieldFacingRight = enemy.direction === 'right';
              const isPlayerAbove = (player.y + player.height) < (enemy.y + 15);
              const hitShieldFacingFront = ((isPlayerOnRight && isShieldFacingRight) || (!isPlayerOnRight && !isShieldFacingRight)) && !isPlayerAbove;

              if (hitShieldFacingFront) {
                // BLOCK! Sparks recoil!
                AudioSynth.playDeflect();
                player.vx = isPlayerOnRight ? 4 : -4; // bounce player
                state.camera.shake = 5;

                for (let k = 0; k < 6; k++) {
                  state.particles.push({
                    x: enemy.x + (isShieldFacingRight ? 24 : -4),
                    y: enemy.y + 18,
                    vx: (isShieldFacingRight ? 3 : -3) + (Math.random() * 2),
                    vy: (Math.random() - 0.5) * 5,
                    color: '#d4d4d8', // metal block sparks
                    size: Math.random() * 2 + 1,
                    alpha: 0.9,
                    decay: 0.08,
                    gravity: 0.1,
                    dampening: 0.9,
                    type: 'spark'
                  });
                }
                // Break attacking trigger to avoid killing on same frame
                player.isSlasherActive = false;
              } else {
                // Slice from behind! Fatal damage!
                damageEnemy(enemy, 1, player.slashAngle);
              }
            } else {
              // Instantly cut down!
              damageEnemy(enemy, 1, player.slashAngle);
            }
          }
        }
      }
    }

    // 9. ANIMATIONS AND DECAYING PARTICLES SYSTEMS
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const p = state.particles[i];

      if (p.type === 'dash_ghost') {
        p.alpha -= p.decay;
        if (p.alpha <= 0) state.particles.splice(i, 1);
        continue;
      }

      if (p.type === 'shockwave') {
        p.size += 4.5 * dt; // Rapid radial ring expansion!
        p.alpha -= p.decay * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.alpha <= 0) {
          state.particles.splice(i, 1);
        }
        continue;
      }

      p.vx *= p.dampening;
      p.vy *= p.dampening;
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.alpha -= p.decay * dt;

      // Splat wall collision checks for Blood particles
      if (p.type === 'blood') {
        for (const plat of activeLevel.platforms) {
          if (p.x >= plat.x && p.x <= plat.x + plat.width &&
              p.y >= plat.y && p.y <= plat.y + plat.height) {
            
            // Generate STATIC blood splat decals clinging onto this platform surface!
            if (Math.random() < 0.4 * settings.bloodAmountMultiplier) {
              state.bloodDecals.push({
                x: p.x,
                y: p.y,
                size: Math.random() * 8 + 3,
                color: '#ef4444', // Dark rich red gore
                rotation: Math.random() * Math.PI * 2,
                shape: Math.random() < 0.4 ? 'streak' : 'splat'
              });

              // Keep maximum limit of decals to prevent canvas overlay slowdown
              if (state.bloodDecals.length > 500) {
                state.bloodDecals.shift();
              }
            }
            p.alpha = 0; // kill dynamic particle
            break;
          }
        }
      }

      if (p.alpha <= 0) {
        state.particles.splice(i, 1);
      }
    }

    // Camera tracker centered smoothly on Player coordinates
    const targetCamX = player.x - 480;
    const targetCamY = player.y - 300;
    state.camera.x += (targetCamX - state.camera.x) * 0.12;
    state.camera.y += (targetCamY - state.camera.y) * 0.12;

    // Bounds lock
    state.camera.x = Math.max(0, Math.min(activeLevel.width - 960, state.camera.x));
    state.camera.y = Math.max(0, Math.min(activeLevel.height - 540, state.camera.y));

    // Screen Shake decays
    if (state.camera.shake > 0) {
      state.camera.shake *= 0.88;
      if (state.camera.shake < 0.2) state.camera.shake = 0;
    }

    // Level success criteria: All enemies cleared!
    const activeEnemiesCount = state.enemies.filter(e => e.health > 0).length;
    if (activeEnemiesCount === 0 && !player.isDead) {
      if (isEndlessMode) {
        // Prepare spawn wave update
        setEndlessWave(prev => prev + 1);
        setEndlessCombo(prev => prev + 3);
        setComboTimer(100);
        state.endlessSpawnCooldown = 40;
      } else {
        if (state.levelClearedCountdown === undefined || state.levelClearedCountdown <= 0) {
          state.levelClearedCountdown = 160; // 160 frames (around 2.5s) of cinematic bullet time
          state.levelClearedMax = 160;
          state.camera.shake = 16 * settings.screenShakeMultiplier;
          AudioSynth.stopBGM();
          try {
            AudioSynth.playKill(); // Deep bass cue for clearing hostiles!
          } catch(e) {}
        }
      }
    }

    // Process Level Cleared Countdown progression
    if (state.levelClearedCountdown !== undefined && state.levelClearedCountdown > 0) {
      state.levelClearedCountdown--;
      if (state.levelClearedCountdown <= 0) {
        // Countdown completed! Transition dynamically to the next level or victory final screen!
        if (currentLevelIndex < LEVELS.length - 1) {
          const nextIdx = currentLevelIndex + 1;
          setCurrentLevelIndex(nextIdx);
          setActiveLevel({ ...LEVELS[nextIdx] });
        } else {
          setGameState('victory');
        }
      }
    }

    state.currentTick++;
    renderGame(ctx);
    gameLoopRef.current = requestAnimationFrame(updateGame);
  }

  // COLLISION RESOLUTION AND DECALS CALCULATION HELPERS
  function resolveBoxCollisions(
    entity: { x: number; y: number; vx: number; vy: number; width: number; height: number; isGrounded?: boolean; isWallClinging?: boolean; wallClingSide?: 'left' | 'right' | null },
    platforms: Platform[],
    axis: 'x' | 'y',
    dt: number = 1.0
  ) {
    const isPlayer = entity === playStateRef.current.player;
    const isDownPressed = isPlayer && !!(keysPressed.current['s'] || keysPressed.current['arrowdown']);

    for (const plat of platforms) {
      if (plat.type !== 'solid' && plat.type !== 'one_way') continue; // only process solid and one_way platforms

      const collides = (
        entity.x < plat.x + plat.width &&
        entity.x + entity.width > plat.x &&
        entity.y < plat.y + plat.height &&
        entity.y + entity.height > plat.y
      );

      if (collides) {
        if (plat.type === 'one_way') {
          // One-way platforms: only collide on Y-axis, moving downward, previous bottom above top, and not pressing down (S or DownArrow)
          if (axis !== 'y') continue;
          if (entity.vy <= 0) continue;
          if (isDownPressed) continue;

          const prevBottom = entity.y + entity.height - (entity.vy * dt);
          if (prevBottom > plat.y + 6) continue; // it was already below or inside the platform
          
          // Land on platform floor
          entity.y = plat.y - entity.height;
          entity.vy = 0;
          if ('isGrounded' in entity) {
            entity.isGrounded = true;
          }
        } else {
          // Solid platform standard collision
          if (axis === 'x') {
            if (entity.vx > 0) { // moving right
              entity.x = plat.x - entity.width;
              entity.vx = 0;
              entity.isWallClinging = true;
              entity.wallClingSide = 'right';
            } else if (entity.vx < 0) { // moving left
              entity.x = plat.x + plat.width;
              entity.vx = 0;
              entity.isWallClinging = true;
              entity.wallClingSide = 'left';
            }
          } else if (axis === 'y') {
            if (entity.vy > 0) { // landing on platform floor
              entity.y = plat.y - entity.height;
              entity.vy = 0;
              if ('isGrounded' in entity) {
                entity.isGrounded = true;
              }
            } else if (entity.vy < 0) { // striking overhead roof limit
              entity.y = plat.y + plat.height;
              entity.vy = 0;
            }
          }
        }
      }
    }
  }

  function checkHazardDeath(player: PlayerState, platforms: Platform[]) {
    for (const plat of platforms) {
      if (plat.type !== 'spike') continue;
      const collides = (
        player.x < plat.x + plat.width - 4 &&
        player.x + player.width > plat.x + 4 &&
        player.y < plat.y + plat.height &&
        player.y + player.height > plat.y
      );
      if (collides) {
        triggerPlayerDeath('Skinned by ceiling spikes.');
        break;
      }
    }
  }

  function triggerPlayerDeath(reason: string) {
    const state = playStateRef.current;
    if (state.player.isDead || state.player.isRewinding) return;

    state.player.isDead = true;
    state.camera.shake = 18 * settings.screenShakeMultiplier;
    state.camera.freezeTimeRemaining = 120; // extended hitstop freeze!

    AudioSynth.playKill();

    // Spawn massive beautiful violet/crimson player explosion particles
    for (let k = 0; k < 35; k++) {
      state.particles.push({
        x: state.player.x + 9,
        y: state.player.y + 19,
        vx: (Math.random() - 0.5) * 14,
        vy: (Math.random() - 0.5) * 14 - 3,
        color: Math.random() < 0.4 ? '#ff0055' : '#38bdf8', // Pink/Blue cyber splatter
        size: Math.random() * 6 + 3,
        alpha: 1.0,
        decay: 0.02,
        gravity: 0.15,
        dampening: 0.94,
        type: 'blood'
      });
    }

    // Instantly queue rewind sequence on tape after freeze frame delay
    setTimeout(() => {
      state.player.isRewinding = true;
      state.history = state.history.filter((_, idx) => idx % 2 === 0); // Compress frames count for visual high-speed rewind
    }, 450);
  }

  function damageEnemy(enemy: EnemyState, amount: number, hitAngle: number) {
    enemy.health -= amount;
    const state = playStateRef.current;

    state.camera.freezeTimeRemaining = settings.hitstopDurationMs + 20; // Extra visceral freeze on slaughter!
    state.camera.shake = 14 * settings.screenShakeMultiplier;

    AudioSynth.playKill();

    // Red expanding hit shockwave
    state.particles.push({
      x: enemy.x + enemy.width / 2,
      y: enemy.y + enemy.height / 2,
      vx: 0,
      vy: 0,
      color: 'rgba(239, 68, 68, 0.9)', // Red expanding ring
      size: 6,
      alpha: 1.0,
      decay: 0.04,
      gravity: 0,
      dampening: 1,
      type: 'shockwave'
    });
    state.particles.push({
      x: enemy.x + enemy.width / 2,
      y: enemy.y + enemy.height / 2,
      vx: 0,
      vy: 0,
      color: 'rgba(255, 255, 255, 0.95)', // White core ring
      size: 3,
      alpha: 1.0,
      decay: 0.05,
      gravity: 0,
      dampening: 1,
      type: 'shockwave'
    });

    // Spiky cutting red slash marks across enemy coordinate
    for (let k = 0; k < 5; k++) {
      const slashAngle = hitAngle + Math.PI / 2 + (Math.random() - 0.5) * 0.4;
      const spd = 6 + Math.random() * 8;
      state.particles.push({
        x: enemy.x + enemy.width / 2,
        y: enemy.y + enemy.height / 2,
        vx: Math.cos(slashAngle) * spd,
        vy: Math.sin(slashAngle) * spd,
        color: '#ef4444',
        size: 3.2,
        alpha: 1.0,
        decay: 0.05,
        gravity: 0.02,
        dampening: 0.94,
        type: 'slash_line'
      });
    }

    if (enemy.health <= 0) {
      enemy.state = 'dead';
      enemy.deathTimer = 600; // static body remains

      if (isEndlessMode) {
        const comboBonus = endlessCombo + 1;
        const pts = 100 * comboBonus;
        setEndlessScore(prev => {
          const next = prev + pts;
          if (next > highScore) {
            setHighScore(next);
            localStorage.setItem('katana_high_score', String(next));
          }
          return next;
        });

        setEndlessCombo(prev => Math.min(10, prev + 1));
        setComboTimer(100);
      }

      // Generate amazing arterial horizontal blood fountain spray on impact angle direction!
      const pCount = Math.floor(35 * settings.particleCountMultiplier);
      const sprayForceX = Math.cos(hitAngle) * 9.5;
      const sprayForceY = Math.sin(hitAngle) * 7.5;

      for (let i = 0; i < pCount; i++) {
        state.particles.push({
          x: enemy.x + 9,
          y: enemy.y + 19,
          vx: sprayForceX + (Math.random() - 0.5) * 9,
          vy: sprayForceY + (Math.random() - 0.5) * 9 - 2.5,
          color: '#dc2626', // Blood crimson red
          size: Math.random() * 6 + 2,
          alpha: 1.0,
          decay: 0.02,
          gravity: 0.22,
          dampening: 0.94,
          type: 'blood'
        });
      }
    } else {
      // Light non-fatal spark slash feedback
      for (let i = 0; i < 8; i++) {
        state.particles.push({
          x: enemy.x + 9,
          y: enemy.y + 19,
          vx: (Math.random() - 0.5) * 6,
          vy: (Math.random() - 0.5) * 6,
          color: '#ef4444',
          size: 2,
          alpha: 1.0,
          decay: 0.05,
          gravity: 0.05,
          dampening: 0.9,
          type: 'spark'
        });
      }
    }
  }

  function createDustPuff(x: number, y: number) {
    const state = playStateRef.current;
    for (let i = 0; i < 6; i++) {
      state.particles.push({
        x: x,
        y: y,
        vx: (Math.random() - 0.5) * 4,
        vy: -Math.random() * 2,
        color: '#e4e4e7',
        size: Math.random() * 3 + 2,
        alpha: 0.6,
        decay: 0.04,
        gravity: 0.02,
        dampening: 0.92,
        type: 'dust'
      });
    }
  }

  // GRAPHICS AND RETRO VAPORWAVE SCREEN ENGINE
  function renderGame(ctx: CanvasRenderingContext2D) {
    const state = playStateRef.current;
    const wantsSlowMo = !!(keysPressed.current['q'] || keysPressed.current['right_click'] || keysPressed.current['control']);
    const canBulletTime = settings.infiniteBulletTime || state.player.bulletTimeEnergy > 0;
    const isLevelClearedCinematic = state.levelClearedCountdown !== undefined && state.levelClearedCountdown > 0;
    const isCurrentlySlow = (wantsSlowMo && canBulletTime && !state.player.isDead && !state.player.isRewinding) || isLevelClearedCinematic;

    const shakeX = (Math.random() - 0.5) * state.camera.shake;
    const shakeY = (Math.random() - 0.5) * state.camera.shake;

    ctx.save();
    // Clear display back buffer
    ctx.fillStyle = '#11131e'; // Neon noir deep cosmic navy background
    ctx.fillRect(0, 0, 960, 540);

    // Apply Screen Shake with camera coordinates translations
    ctx.translate(-state.camera.x + shakeX, -state.camera.y + shakeY);

    // Draw cyber grid lines background
    drawCyberGridLines(ctx, activeLevel.width, activeLevel.height);

    // Draw Static decalled Blood Splatters on floors and walls! (Signature design element)
    state.bloodDecals.forEach(decal => {
      ctx.save();
      ctx.translate(decal.x, decal.y);
      ctx.rotate(decal.rotation);
      ctx.fillStyle = decal.color;
      ctx.beginPath();
      if (decal.shape === 'splat') {
        ctx.arc(0, 0, decal.size, 0, Math.PI * 2);
        ctx.fill();
        // side drips
        ctx.arc(decal.size * 0.5, decal.size * 0.2, decal.size * 0.3, 0, Math.PI * 2);
        ctx.fill();
      } else { // streak/drip
        ctx.ellipse(0, 0, decal.size * 1.8, decal.size * 0.5, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    });

    // Draw Game Level Platforms
    activeLevel.platforms.forEach(plat => {
      if (plat.type === 'solid') {
        // Metallic dark grey structures with cyan outline
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(plat.x, plat.y, plat.width, plat.height);
        
        ctx.strokeStyle = '#22d3ee'; // Cyan cyber edge line
        ctx.lineWidth = 2;
        ctx.strokeRect(plat.x, plat.y, plat.width, plat.height);
      } else if (plat.type === 'one_way') {
        // Beautiful semi-translucent pass-through grid plate
        ctx.fillStyle = 'rgba(14, 116, 144, 0.35)'; // semi-translucent elegant teal glass
        ctx.fillRect(plat.x, plat.y, plat.width, plat.height);
        
        ctx.strokeStyle = '#22d3ee'; // bright cyan top bar edge
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(plat.x, plat.y);
        ctx.lineTo(plat.x + plat.width, plat.y);
        ctx.stroke();

        // Elegant dashed subtitle glow
        ctx.strokeStyle = 'rgba(34, 211, 238, 0.44)';
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 6]);
        ctx.beginPath();
        ctx.moveTo(plat.x, plat.y + 4);
        ctx.lineTo(plat.x + plat.width, plat.y + 4);
        ctx.stroke();
        ctx.setLineDash([]); // clear dash state
      } else if (plat.type === 'spike') {
        // Draw sharp death points
        ctx.fillStyle = plat.color || '#f43f5e';
        const spikeCount = Math.floor(plat.width / 10);
        for (let i = 0; i < spikeCount; i++) {
          ctx.beginPath();
          ctx.moveTo(plat.x + i * 10, plat.y + plat.height);
          ctx.lineTo(plat.x + i * 10 + 5, plat.y);
          ctx.lineTo(plat.x + (i + 1) * 10, plat.y + plat.height);
          ctx.fill();
        }
      }
    });

    // Draw Decaying and Spark Particle Effects
    state.particles.forEach(p => {
      ctx.save();
      ctx.globalAlpha = p.alpha;
      ctx.fillStyle = p.color;

      if (p.type === 'dash_ghost') {
        // Draw player translucent trail silhouette shadow
        ctx.fillRect(p.x, p.y, state.player.width, state.player.height);
      } else if (p.type === 'shockwave') {
        // Render majestic expanding rings
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.type === 'slash_line') {
        // Draw elegant linear sword slice trails
        ctx.strokeStyle = p.color;
        ctx.lineWidth = p.size;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x + p.vx * 3.0, p.y + p.vy * 3.0);
        ctx.stroke();
      } else if (p.type === 'spark') {
        // Long laser metal sparks streaks
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.type === 'blood') {
        ctx.beginPath();
        // ellipse shape representing trajectory stretch
        const len = Math.hypot(p.vx, p.vy);
        const ang = Math.atan2(p.vy, p.vx);
        ctx.translate(p.x, p.y);
        ctx.rotate(ang);
        ctx.ellipse(0, 0, p.size * (1 + len * 0.16), p.size * 0.82, 0, 0, Math.PI * 2);
        ctx.fill();
      } else { // Dust/slash_debris
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    });

    // Draw active level enemies
    state.enemies.forEach(enemy => {
      if (enemy.health <= 0) {
        // Render dead corpse rotated pool on floor
        ctx.save();
        ctx.translate(enemy.x + 9, enemy.y + 30);
        ctx.rotate(Math.PI / 2 * (enemy.direction === 'right' ? 1 : -1));
        ctx.fillStyle = '#27272a'; // Grey charcoal uniform shade
        ctx.fillRect(-18, -9, 36, 18);
        
        // Draw splash marks pools
        ctx.fillStyle = '#dc2626';
        ctx.beginPath();
        ctx.arc(-8, 5, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        return;
      }

      // Live animated enemies shapes
      ctx.save();
      ctx.translate(enemy.x, enemy.y);
      
      // Flash glowing red eyes when alert!
      const isAlert = enemy.state === 'alert' || enemy.state === 'attack';
      
      // Core Body
      if (enemy.type === 'shield') {
        ctx.fillStyle = '#3f3f46';
      } else if (enemy.type === 'shotgunner') {
        ctx.fillStyle = '#7c2d12'; // heavy dark brown-orange bulky armor bulk
      } else if (enemy.type === 'sniper') {
        ctx.fillStyle = '#581c87'; // sleek violet theme body
      } else {
        ctx.fillStyle = '#52525b';
      }
      ctx.fillRect(0, 0, enemy.width, enemy.height);

      // Cybernetic Head Shield Frame
      ctx.fillStyle = '#a1a1aa';
      ctx.fillRect(enemy.width / 2 - 5, -8, 10, 10);

      // Bulky orange armor plates decoration on Shotgunners for high fidelity visual feedback!
      if (enemy.type === 'shotgunner') {
        ctx.fillStyle = '#ea580c';
        ctx.fillRect(2, 6, enemy.width - 4, 8);
        ctx.fillRect(2, 20, enemy.width - 4, 8);
      }

      // Warning Exclamation balloon over their head!
      if (enemy.alertExclamationTimer > 0) {
        enemy.alertExclamationTimer -= 1.0;
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(enemy.width / 2 - 2, -34, 4, 15);
        ctx.fillRect(enemy.width / 2 - 2, -15, 4, 4);
      }

      // Eyes glow
      if (isAlert) {
        ctx.fillStyle = '#ff0055'; // Neon laser red warning sight
        const eyeX = enemy.direction === 'right' ? enemy.width - 4 : 2;
        ctx.fillRect(eyeX, -6, 2, 2);
      }

      // Visual shield attachment
      if (enemy.type === 'shield') {
        ctx.fillStyle = '#18181b';
        const shieldX = enemy.direction === 'right' ? enemy.width : -6;
        ctx.fillRect(shieldX, -2, 6, 42);
        ctx.fillStyle = '#06b6d4'; // teal armor core line
        ctx.fillRect(shieldX + (enemy.direction === 'right' ? 2 : 1), 6, 3, 30);
      } else if (enemy.type === 'gunner' || enemy.type === 'sniper' || enemy.type === 'shotgunner') {
        // Weapon barrel trace line pointing
        let gunColor = '#27272a';
        if (enemy.type === 'sniper') gunColor = '#a21caf';
        if (enemy.type === 'shotgunner') gunColor = '#ea580c'; // fiery orange blocky shotgun barrel
        
        const barrelX = enemy.direction === 'right' ? enemy.width : -10;
        if (enemy.type === 'shotgunner') {
          // Double barrel chunky shape
          ctx.fillStyle = gunColor;
          ctx.fillRect(barrelX, 10, 10, 5);
          ctx.fillStyle = '#1e293b';
          ctx.fillRect(barrelX + (enemy.direction === 'right' ? 8 : 0), 11, 2, 3);
        } else {
          ctx.fillStyle = gunColor;
          ctx.fillRect(barrelX, 12, 10, 4);
        }
      }

      ctx.restore();
    });

    // Draw player bullets lasers
    state.bullets.forEach(b => {
      ctx.save();
      // Glow streak line trail
      ctx.strokeStyle = b.isDeflected ? '#22d3ee' : '#ff3366'; // neon blue for parry, pink-red for gunner shoot
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      // Calc vector length segment
      const len = Math.hypot(b.vx, b.vy) * 1.5;
      const angle = Math.atan2(b.vy, b.vx);
      ctx.moveTo(b.x - Math.cos(angle) * len, b.y - Math.sin(angle) * len);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();

      // glowing nucleus arc
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.radius - 1, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });

    // Draw Player (The Dragon / Slasher Samurai)
    const player = state.player;
    if (!player.isDead) {
      ctx.save();
      
      // Calculate dynamic matrix modifiers for high-fidelity squash, stretch & skew posture:
      let scaleX = 1;
      let scaleY = 1;
      let skewX = 0;
      let rotation = 0;
      
      if (player.isDashing) {
        // Flat streamlined darting shape
        scaleX = 1.35;
        scaleY = 0.7;
        skewX = player.vx > 0 ? 0.25 : -0.25;
      } else if (player.isSlasherActive) {
        // Lunge lean posture in cutting direction
        scaleX = 1.25;
        scaleY = 0.85;
        rotation = player.slashAngle * 0.12;
      } else if (!player.isGrounded) {
        // High air velocity stretching
        const stretchVy = Math.min(0.18, Math.abs(player.vy) * 0.022);
        scaleY = 1 + stretchVy;
        scaleX = 1 - stretchVy;
        skewX = player.vx * 0.025; // light air wind skew
      } else {
        // Running or Idle breathing physics
        const isRunning = Math.abs(player.vx) > 0.5;
        if (isRunning) {
          // Forward running incline lean
          skewX = player.vx * 0.016;
          // energetic runner compression bounce
          scaleY = 0.94 + Math.sin(state.currentTick * 0.24) * 0.04;
          scaleX = 1.06 - Math.sin(state.currentTick * 0.24) * 0.03;
        } else {
          // Standing organic idle breathing
          scaleY = 1 + Math.sin(state.currentTick * 0.075) * 0.015;
          scaleX = 1 - Math.sin(state.currentTick * 0.075) * 0.010;
        }
      }

      // Translate to baseline bottom-center for perfect grounded scale pivot, then reverse top-left:
      const centerX = player.x + player.width / 2;
      const bottomY = player.y + player.height;
      ctx.translate(centerX, bottomY);
      ctx.scale(scaleX, scaleY);
      if (skewX !== 0) {
        ctx.transform(1, 0, skewX, 1, 0, 0); // Horizontal skew matrix shear
      }
      if (rotation !== 0) {
        ctx.rotate(rotation);
      }
      ctx.translate(-player.width / 2, -player.height);

      // Core silhouette body
      ctx.fillStyle = '#0f172a'; // sleek midnight samurai silhouette
      ctx.fillRect(0, 0, player.width, player.height);

      // Highlighted Cyber visor line glow indicator!
      ctx.fillStyle = '#06b6d4';
      const visorX = player.direction === 'right' ? player.width - 5 : 1;
      ctx.fillRect(visorX, 4, 4, 2);

      // Draw elegant fluid Flowing Scarf Trail! (Very proud of this, looks epic)
      drawDynamicScarf(ctx, player, state.currentTick);

      // Draw neon sword trail / active weapon slashing overlay
      if (player.isSlasherActive) {
        ctx.restore(); // Pop player relative translation context back to absolute world coords to slash angles accurately!
        ctx.save();
        ctx.translate(player.x + player.width / 2, player.y + player.height / 2);
        ctx.rotate(player.slashAngle); // Rotate canvas relative to slash direction (X-axis is now the main sword strike direction!)

        const maxDuration = 12;
        const t = Math.max(0, Math.min(1, 1 - (player.slashDuration / maxDuration)));
        const easeOutCubic = (x: number) => 1 - Math.pow(1 - x, 3);
        const sizeProgress = easeOutCubic(t);
        const opacity = Math.max(0, 1 - t);

        // Core geometry calculations - longer, broader slash reach for amazing high-fidelity feel!
        const outerRadiusX = 84 * sizeProgress;
        const outerRadiusY = outerRadiusX * 0.44; // Oblique perspectival elliptical sweep representation
        const innerRadiusX = outerRadiusX * 0.48;
        const innerRadiusY = innerRadiusX * 0.28;

        // Expanded sweeping crescent angle range: 275-degree gorgeous broad strike trail!
        const angleRange = Math.PI * 1.53; 
        const startRelative = -angleRange / 2 + angleRange * Math.pow(t, 2.0); // Elegant drag/trailing tip ease-in
        const endRelative = -angleRange / 2 + angleRange * Math.sin(t * Math.PI / 2); // Blazing leading tip sweep

        // Save state to safely use high-luminance screen blend mode for maximum brightness glow
        ctx.save();
        ctx.globalCompositeOperation = 'screen';

        // 1. Heavy blurred neon blueprint backlight cyan glow underlay
        const glowGrad = ctx.createLinearGradient(0, 0, outerRadiusX, 0);
        glowGrad.addColorStop(0.0, `rgba(255, 255, 255, ${opacity * 0.95})`);   // White-hot origins
        glowGrad.addColorStop(0.25, `rgba(34, 211, 238, ${opacity * 0.9})`);    // Electric cyan neon
        glowGrad.addColorStop(0.7, `rgba(6, 182, 212, ${opacity * 0.6})`);     // Deep cyber sky blue
        glowGrad.addColorStop(1.0, `rgba(6, 182, 212, 0)`);                    // Distal edge fade

        ctx.fillStyle = glowGrad;
        ctx.shadowColor = '#06b6d4';
        ctx.shadowBlur = 24 * opacity;

        ctx.beginPath();
        // Draw elegant outer elliptical crescent curves
        ctx.ellipse(0, 0, outerRadiusX, outerRadiusY, 0, startRelative, endRelative, false);
        ctx.ellipse(0, 0, innerRadiusX, innerRadiusY, 0, endRelative, startRelative, true);
        ctx.closePath();
        ctx.fill();

        // 2. White-hot supercharged lightning core thread
        ctx.shadowColor = '#ffffff';
        ctx.shadowBlur = 12 * opacity;

        const midRadiusX = (outerRadiusX + innerRadiusX) / 2;
        const midRadiusY = (outerRadiusY + innerRadiusY) / 2;

        ctx.strokeStyle = `rgba(255, 255, 255, ${opacity * 0.98})`;
        ctx.lineWidth = 4.2 * (1 - t);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.ellipse(0, 0, midRadiusX, midRadiusY, 0, startRelative, endRelative, false);
        ctx.stroke();

        // 3. Ambient cyber slash highlight aura
        ctx.shadowBlur = 0;
        ctx.strokeStyle = `rgba(34, 211, 238, ${opacity * 0.55})`;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.ellipse(0, 0, outerRadiusX + 2.0, outerRadiusY + 1.0, 0, startRelative + 0.1, endRelative, false);
        ctx.stroke();

        ctx.restore(); // Restore globalCompositeOperation and shadow configurations safely
      }

      ctx.restore();
    }

    ctx.restore(); // Return back from main transform context

    // 10. POST PROCESSING SCANLINES AND RETRO TV FILTERS OVERLAY
    if (settings.visualTheme === 'neon_noir') {
      applyRetroCrtsEffects(ctx);
    } else if (settings.visualTheme === 'matrix_green') {
      applyMatrixGreenOverlay(ctx);
    } else if (settings.visualTheme === 'monochrome') {
      applyMonochromeAtmosphere(ctx);
    }

    // High fidelity slow-mo distortion vignette scanlines
    if (isCurrentlySlow) {
      applySlowMoAtmosphere(
        ctx,
        state.player.x - state.camera.x + player.width / 2,
        state.player.y - state.camera.y + player.height / 2,
        state.currentTick
      );
    }

    // Decay flash overlay for starting slow-mo
    if (slowMoFlashTimer.current > 0) {
      ctx.fillStyle = `rgba(34, 211, 238, ${Math.min(0.55, slowMoFlashTimer.current / 8)})`;
      ctx.fillRect(0, 0, 960, 540);
    }

    // DRAW CINEMATIC STYLISH LEVEL CLEARED EFFECTS OVERLAY
    if (state.levelClearedCountdown !== undefined && state.levelClearedCountdown > 0) {
      const elapsed = 160 - state.levelClearedCountdown;
      const progress = Math.min(1.0, elapsed / 22); // slide in over 22 frames

      // 1. Cinematic letterbox bars
      const barHeight = 44 * progress;
      ctx.save();
      ctx.fillStyle = '#020617';
      ctx.fillRect(0, 0, 960, barHeight);
      ctx.fillRect(0, 540 - barHeight, 960, barHeight);
      ctx.restore();

      // 2. High-tension screen-diagonal blade strike flash
      if (elapsed >= 5 && elapsed <= 30) {
        const slashOpacity = Math.max(0, 1 - (elapsed - 5) / 25);
        ctx.save();
        ctx.strokeStyle = `rgba(244, 63, 94, ${slashOpacity * 0.95})`; // vivid rose neon
        ctx.lineWidth = 14 * (1 - (elapsed - 5) / 25);
        ctx.shadowColor = '#f43f5e';
        ctx.shadowBlur = 24 * slashOpacity;
        ctx.beginPath();
        ctx.moveTo(-100, 120);
        ctx.lineTo(1060, 420);
        ctx.stroke();

        // White-hot core energy line
        ctx.strokeStyle = `rgba(255, 255, 255, ${slashOpacity})`;
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(-100, 120);
        ctx.lineTo(1060, 420);
        ctx.stroke();
        ctx.restore();
      }

      // 3. Cybernetic chamfered slate status card with typewriter stats
      if (elapsed >= 15) {
        const cardProgress = Math.min(1.0, (elapsed - 15) / 22);
        ctx.save();
        ctx.globalAlpha = cardProgress;

        const cardY = 175;
        const rx = 240, ry = cardY, rw = 480, rh = 180;
        const cornerSize = 12;

        // Custom path with chamfered retro corners
        ctx.fillStyle = 'rgba(7, 10, 22, 0.92)';
        ctx.strokeStyle = 'rgba(6, 182, 212, 0.7)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(rx + cornerSize, ry);
        ctx.lineTo(rx + rw - cornerSize, ry);
        ctx.lineTo(rx + rw, ry + cornerSize);
        ctx.lineTo(rx + rw, ry + rh - cornerSize);
        ctx.lineTo(rx + rw - cornerSize, ry + rh);
        ctx.lineTo(rx + cornerSize, ry + rh);
        ctx.lineTo(rx, ry + rh - cornerSize);
        ctx.lineTo(rx, ry + cornerSize);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Neon teal corner brackets
        ctx.strokeStyle = '#06b6d4';
        ctx.lineWidth = 4;
        ctx.beginPath();
        // Top-left
        ctx.moveTo(rx, ry + 20); ctx.lineTo(rx, ry); ctx.lineTo(rx + 20, ry);
        // Top-right
        ctx.moveTo(rx + rw - 20, ry); ctx.lineTo(rx + rw, ry); ctx.lineTo(rx + rw, ry + 20);
        // Bottom-left
        ctx.moveTo(rx, ry + rh - 20); ctx.lineTo(rx, ry + rh); ctx.lineTo(rx + 20, ry + rh);
        // Bottom-right
        ctx.moveTo(rx + rw - 20, ry + rh); ctx.lineTo(rx + rw, ry + rh); ctx.lineTo(rx + rw, ry + rh - 20);
        ctx.stroke();

        // Big elegant title
        ctx.textAlign = 'center';
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 24px "Space Grotesk", "Inter", sans-serif';
        ctx.letterSpacing = '5px';
        ctx.fillText("影 之 斩  •  关 卡 清 除", rx + rw/2, ry + 54);

        // Subtitle EN
        ctx.fillStyle = '#06b6d4';
        ctx.font = 'bold 14px "JetBrains Mono", monospace';
        ctx.letterSpacing = '1px';
        ctx.fillText("STAGE HOSTILES TERMINATED", rx + rw/2, ry + 84);

        // Stage details
        ctx.fillStyle = '#64748b';
        ctx.font = '11px "Inter", sans-serif';
        ctx.fillText(`已净化区域: ${activeLevel.name}`, rx + rw/2, ry + 114);

        // Progress loader bar
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(rx + 60, ry + 138, rw - 120, 8);

        // Transference green progress block
        ctx.fillStyle = '#10b981';
        const loadPercent = Math.min(1.0, Math.max(0.0, (elapsed - 25) / 125));
        ctx.fillRect(rx + 60, ry + 138, (rw - 120) * loadPercent, 8);

        // Transfer label
        ctx.fillStyle = '#10b981';
        ctx.font = 'bold 9px "JetBrains Mono", monospace';
        ctx.fillText(`MATRIX TRANSFERRING... ${Math.round(loadPercent * 100)}%`, rx + rw/2, ry + 162);

        ctx.restore();
      }
    }

    // Draw VHS "REC" Overlay in play mode to look retro
    drawVhsRecordingOverlay(ctx, state.player.bulletTimeEnergy, isCurrentlySlow, state.player.isRewinding);
  }

  // GRAPHICS DRAWING LOGIC COMPONENT SHAPES HELPERS
  function drawCyberGridLines(ctx: CanvasRenderingContext2D, waveWidth: number, waveHeight: number) {
    ctx.save();
    ctx.strokeStyle = 'rgba(110, 231, 183, 0.04)'; // faint matrix cyan-green lines
    ctx.lineWidth = 1;
    const size = 60;
    
    // Vertical passes
    for (let x = 0; x < waveWidth; x += size) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, waveHeight);
      ctx.stroke();
    }
    // Horizontal sweeps
    for (let y = 0; y < waveHeight; y += size) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(waveWidth, y);
      ctx.stroke();
    }
    ctx.restore();
  }

  // SCARF MATH: Draw flowing physics ribbon tail swaying behind the moving player
  function drawDynamicScarf(ctx: CanvasRenderingContext2D, player: PlayerState, tick: number) {
    ctx.save();
    
    // Scarf attaches near neck back!
    const anchorX = player.direction === 'right' ? -2 : player.width + 2;
    const anchorY = 10;
    
    ctx.strokeStyle = '#ef4444'; // Dragon neon red cloth
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(anchorX, anchorY);

    // Compute simple wave ribbon swaying in wind offset based on motion speed!
    const pointsCount = 4;
    const distanceOffset = 8;
    const isMoving = Math.abs(player.vx) > 0.5;

    let currentX = anchorX;
    let currentY = anchorY;

    for (let i = 1; i <= pointsCount; i++) {
      // Wind dynamics formulas
      const wavePhase = (tick * 0.3) + i * 1.2;
      const windAmplitude = isMoving ? 1.8 : 1.2;
      const verticalFloat = Math.sin(wavePhase) * windAmplitude;
      
      const horizontalPull = player.direction === 'right' 
        ? -distanceOffset - (player.vx * 1.5) 
        : distanceOffset - (player.vx * 1.5);

      const targetX = currentX + horizontalPull;
      const targetY = currentY + (player.vy * 0.8) + verticalFloat + 2.5;

      ctx.lineTo(targetX, targetY);
      currentX = targetX;
      currentY = targetY;
    }
    ctx.stroke();
    ctx.restore();
  }

  // CRT SCANLINE AND RETRO VHS OVERLAYS
  function applyRetroCrtsEffects(ctx: CanvasRenderingContext2D) {
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    
    // Draw horizontal faint black mesh scanlines
    ctx.fillStyle = 'rgba(0, 0, 0, 0.15)';
    ctx.lineWidth = 1;
    for (let y = 0; y < 540; y += 3) {
      ctx.fillRect(0, y, 960, 1.2);
    }

    // Dynamic TV noise burst glow
    if (Math.random() < 0.05) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.03)';
      ctx.fillRect(0, Math.random() * 540, 960, 4);
    }

    // Retro chromatic neon overlay vignette border tint
    const grd = ctx.createRadialGradient(480, 270, 300, 480, 270, 560);
    grd.addColorStop(0, 'rgba(0, 0, 0, 0)');
    grd.addColorStop(1, 'rgba(15, 23, 42, 0.45)'); // deep slate fade vignette
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, 960, 540);

    ctx.restore();
  }

  function applyMatrixGreenOverlay(ctx: CanvasRenderingContext2D) {
    ctx.save();
    // Green digital terminal phosphor code tint
    ctx.fillStyle = 'rgba(16, 185, 129, 0.06)';
    ctx.fillRect(0, 0, 960, 540);
    
    // High frequency scan lines grid
    ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
    for (let y = 0; y < 540; y += 2) {
      ctx.fillRect(0, y, 960, 1);
    }
    ctx.restore();
  }

  function applyMonochromeAtmosphere(ctx: CanvasRenderingContext2D) {
    ctx.save();
    // Noir grayscale blending tint
    ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
    ctx.fillRect(0, 0, 960, 540);
    
    // Heavy vignette shadow border
    const grd = ctx.createRadialGradient(480, 270, 200, 480, 270, 520);
    grd.addColorStop(0, 'rgba(0, 0, 0, 0)');
    grd.addColorStop(1, 'rgba(0, 0, 0, 0.85)');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, 960, 540);
    ctx.restore();
  }

  function applySlowMoAtmosphere(ctx: CanvasRenderingContext2D, px: number, py: number, tick: number) {
    ctx.save();
    
    // 1. Radial gradient pulsing vignetting centered on the player
    const baseRadius = 240 + Math.sin(tick * 0.15) * 20;
    const grd = ctx.createRadialGradient(px, py, baseRadius * 0.45, px, py, baseRadius * 1.8);
    grd.addColorStop(0, 'rgba(6, 182, 212, 0.05)'); // soft cyan tint
    grd.addColorStop(0.5, 'rgba(124, 58, 237, 0.16)'); // mysterious violet halo
    grd.addColorStop(1, 'rgba(4, 4, 12, 0.72)'); // dark slow space edges
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, 960, 540);

    // 2. Chrono waves radiating outwards from player
    const waveProgress = (tick % 45) / 45;
    ctx.strokeStyle = `rgba(34, 211, 238, ${0.44 * (1 - waveProgress)})`;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(px, py, waveProgress * 180 + 10, 0, Math.PI * 2);
    ctx.stroke();

    // 3. Sweeping cyan laser scan bar
    const barY = (tick * 1.6) % 540;
    ctx.strokeStyle = 'rgba(6, 182, 212, 0.28)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, barY);
    ctx.lineTo(960, barY);
    ctx.stroke();
    
    ctx.fillStyle = 'rgba(6, 182, 212, 0.45)';
    ctx.font = 'bold 9px monospace';
    ctx.fillText("CHRONO SCAN FIELD: SLOW 15.0% [OK]", 25, barY - 5);

    // 4. Little floating binary digital grains (0 / 1)
    ctx.fillStyle = 'rgba(34, 211, 238, 0.35)';
    ctx.font = 'bold 10px monospace';
    for (let i = 0; i < 6; i++) {
      const bX = (px + Math.sin(tick * 0.02 + i) * 320 + 960) % 960;
      const bY = (py - (tick * 0.8 + i * 95)) % 540;
      if (bY > 0 && bY < 540) {
        ctx.fillText(Math.random() < 0.5 ? "0" : "1", bX, bY);
      }
    }
    
    ctx.restore();
  }

  function drawVhsRecordingOverlay(ctx: CanvasRenderingContext2D, slowMoEnergy: number, slowMoActive: boolean, isRewinding: boolean) {
    ctx.save();
    
    // REC red flash node
    if (Math.floor(Date.now() / 500) % 2 === 0 && !isRewinding) {
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(60, 45, 7, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 15px monospace';
    ctx.fillText("REC  00:15:38:02", 78, 50);

    // Dynamic Chrono Slow-Mo Battery Gauge HUD inside top margin corner!
    ctx.fillText("CHRONO:", 770, 50);
    // Draw neon Chrono level bar energy
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1;
    ctx.strokeRect(840, 38, 80, 14);
    
    ctx.fillStyle = slowMoActive ? '#06b6d4' : '#10b981'; // cyan during zoom slow-mo, emerald safe
    const barW = Math.max(0, slowMoEnergy) * 0.78;
    ctx.fillRect(841, 39, barW, 12);

    // Draw rewinding digital VHS lines labels! (Ultra high tension feedback)
    if (isRewinding) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.15)';
      ctx.fillRect(0, 0, 960, 540);

      // Rewind ticker text centered screen
      ctx.fillStyle = '#06b6d4';
      ctx.font = 'bold italic 48px Arial';
      ctx.fillText("⏪ REWINDING TAPE...", 270, 250);
      
      // VHS tracking glitch lines
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      const lineY = Math.random() * 540;
      ctx.moveTo(0, lineY);
      ctx.lineTo(960, lineY);
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = '24px monospace';
      ctx.fillText("NO... THAT WON'T WORK...", 330, 320);
    }

    ctx.restore();
  }

  // LEVEL EDITOR WORKSPACE HANDLERS AND EDITORS
  function handleSelectPlatformOption(type: 'solid' | 'spike' | 'one_way') {
    setEditPlatformType(type);
  }

  function handleSelectEnemyOption(type: EnemyType) {
    setEditEnemyType(type);
  }

  function handleAddPlatform() {
    const updated = { ...activeLevel };
    updated.platforms.push({ x: 200, y: 300, width: 200, height: 30, type: editPlatformType, color: editPlatformType === 'spike' ? '#f43f5e' : undefined });
    saveEditorHistoryAndSet(updated);
  }

  function handleAddEnemy() {
    const updated = { ...activeLevel };
    updated.enemies.push({ type: editEnemyType, x: 400, y: 250, patrolRange: 80 });
    saveEditorHistoryAndSet(updated);
  }

  function handleResetEditorLevel() {
    const defaultLevel = JSON.parse(JSON.stringify(LEVELS[0])) as LevelConfig;
    defaultLevel.id = 'editor_custom_level';
    defaultLevel.name = '🛠️ Custom Editor Sandbox';
    saveEditorHistoryAndSet(defaultLevel);
  }

  function saveEditorHistoryAndSet(newLevel: LevelConfig) {
    setEditorHistory(prev => [...prev, JSON.parse(JSON.stringify(activeLevel))]);
    setActiveLevel(newLevel);
  }

  function handleUndoEditorAction() {
    if (editorHistory.length === 0) return;
    const prev = [...editorHistory];
    const item = prev.pop() as LevelConfig;
    setEditorHistory(prev);
    setActiveLevel(item);
  }

  function handleModifyLevelWidthHeight(dir: 'width' | 'height', delta: number) {
    const updated = { ...activeLevel };
    if (dir === 'width') {
      updated.width = Math.max(960, updated.width + delta);
    } else {
      updated.height = Math.max(540, updated.height + delta);
    }
    saveEditorHistoryAndSet(updated);
  }

  function handleMovePlatCoord(index: number, key: 'x' | 'y' | 'width' | 'height', amt: number) {
    const updated = { ...activeLevel };
    const p = updated.platforms[index];
    p[key] = Math.max(10, p[key] + amt);
    saveEditorHistoryAndSet(updated);
  }

  function handleMoveEnemyCoord(index: number, key: 'x' | 'y' | 'patrolRange', amt: number) {
    const updated = { ...activeLevel };
    const e = updated.enemies[index];
    if (key === 'patrolRange') {
      e.patrolRange = Math.max(0, (e.patrolRange || 0) + amt);
    } else {
      e[key] = Math.max(10, e[key] + amt);
    }
    saveEditorHistoryAndSet(updated);
  }

  function handleDeletePlatform(index: number) {
    const updated = { ...activeLevel };
    updated.platforms.splice(index, 1);
    saveEditorHistoryAndSet(updated);
  }

  function handleDeleteEnemy(index: number) {
    const updated = { ...activeLevel };
    updated.enemies.splice(index, 1);
    saveEditorHistoryAndSet(updated);
  }

  // Clamp helper
  function scaleClamp(val: number): number {
    return val > 0 ? 1 : val < 0 ? -1 : 0;
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans select-none overflow-x-hidden antialiased">
      {/* Top Main Navigation Header Bar */}
      {gameState !== 'menu' && (
        <header className="border-b border-slate-800 bg-slate-900/90 backdrop-blur px-6 py-4 flex items-center justify-between sticky top-0 z-50 animate-fade-in">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-rose-600 rounded flex items-center justify-center font-mono font-bold text-white text-2xl shadow-[0_0_15px_rgba(244,63,94,0.5)]">
              影
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-white flex items-center gap-2">
                影之武士 <span className="text-xs bg-rose-500 text-white font-mono px-1.5 py-0.5 rounded tracking-normal">SHADOW SAMURAI</span>
              </h1>
              <p className="text-xs text-slate-400">瞬息之间，一击必杀</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button 
              id="nav-btn-home"
              onClick={() => {
                setGameState('menu');
                setMenuSubView('main');
              }} 
              className="px-4 py-2 rounded text-sm font-medium transition flex items-center gap-1.5 hover:bg-slate-800 text-slate-300"
            >
              <RotateCcw className="w-4 h-4" /> 返回主界面
            </button>
            
            <button 
              id="nav-btn-editor"
              onClick={() => {
                // Initial Sandbox Setup
                const sandboxLevel = { ...LEVELS[0] };
                sandboxLevel.id = 'editor_custom_level';
                sandboxLevel.name = '🛠️ 自定义关卡';
                setActiveLevel(sandboxLevel);
                setGameState('level_editor');
              }} 
              className={`px-4 py-2 rounded text-sm font-medium transition flex items-center gap-1.5 ${gameState === 'level_editor' ? 'bg-purple-500 text-white shadow-[0_0_15px_rgba(168,85,247,0.4)]' : 'hover:bg-slate-800 text-slate-300'}`}
            >
              <Hammer className="w-4 h-4" /> 关卡编辑器
            </button>

            <button 
              id="nav-btn-settings"
              onClick={() => setGameState('settings')} 
              className={`px-4 py-2 rounded text-sm font-medium transition flex items-center gap-1.5 ${gameState === 'settings' ? 'bg-slate-700 text-white' : 'hover:bg-slate-800 text-slate-300'}`}
            >
              <Sliders className="w-4 h-4" /> 参数调节
            </button>

            <button 
              id="nav-btn-help"
              onClick={() => setGameState('help')} 
              className={`px-4 py-2 rounded text-sm font-medium transition flex items-center gap-1.5 ${gameState === 'help' ? 'bg-slate-700 text-white' : 'hover:bg-slate-800 text-slate-300'}`}
            >
              <BookOpen className="w-4 h-4" /> 操作指南
            </button>
          </div>
        </header>
      )}

      {/* Main Container Workspace Floor */}
      <main ref={containerRef} className="flex-1 w-full max-w-7xl mx-auto p-4 md:p-6 flex flex-col justify-center items-center gap-6">
        
        {/* VIEWPORTS SCREEN ROUTING CONTROL MAP */}
        {gameState === 'menu' && (
          <div className="w-full max-w-4xl flex flex-col justify-center items-center my-auto py-8 px-4 animate-fade-in relative">
            
            {/* Ambient Background Glow System */}
            <div className="absolute inset-0 pointer-events-none overflow-hidden max-w-full">
              <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[550px] h-[550px] bg-gradient-to-tr from-rose-500/10 via-purple-500/5 to-transparent blur-[120px] rounded-full"></div>
              <div className="absolute top-1/4 left-1/3 w-32 h-32 bg-cyan-500/10 blur-[80px] rounded-full"></div>
            </div>

            {/* Glowing Main Game Logo */}
            <div className="flex flex-col items-center select-none text-center relative z-10 mb-14 cursor-default group">
              {/* Backside neon sword flash line */}
              <div className="absolute -inset-x-20 top-1/2 h-0.5 bg-gradient-to-r from-transparent via-rose-500 to-transparent scale-x-110 opacity-70 blur-[1px] shadow-[0_0_15px_rgba(244,63,94,0.8)] -rotate-3 transition duration-1000 group-hover:rotate-1"></div>
              
              {/* Massive stylized Chinese title "影之武士" */}
              <h1 className="text-6xl md:text-8xl font-serif font-black tracking-[0.25em] pl-[0.25em] text-white italic relative drop-shadow-[0_5px_15px_rgba(244,63,94,0.4)]">
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-slate-100 via-rose-100 to-rose-400 group-hover:from-rose-400 group-hover:to-amber-300 transition duration-500">影之武士</span>
              </h1>

              {/* Sub-logo English branding */}
              <div className="mt-4 font-mono text-xs tracking-[0.55em] text-cyan-400 flex items-center justify-center gap-2 drop-shadow-[0_0_10px_rgba(34,211,238,0.4)] pl-[0.55em]">
                <span>SHADOW SAMURAI</span>
                <span className="text-[9px] bg-cyan-950 text-cyan-400 px-1.5 py-0.5 rounded border border-cyan-800/40 relative -top-0.5">CHRONOS</span>
              </div>
            </div>

            {/* Sub View Router Control */}
            {menuSubView === 'main' ? (
              /* MAIN SELECTIONS COLUMN */
              <div className="flex flex-col gap-4 w-full max-w-sm relative z-10">
                <button
                  id="menu-btn-scenarios"
                  onMouseEnter={() => { try { AudioSynth.playSlash(); } catch(e){} }}
                  onClick={() => {
                    try { AudioSynth.playSlash(); } catch(e){}
                    setMenuSubView('levels');
                  }}
                  className="w-full text-left bg-gradient-to-r from-slate-900 to-slate-950 border border-slate-800 hover:border-cyan-500 hover:from-slate-950 hover:to-slate-900 group px-6 py-4 rounded-lg flex items-center justify-between transition-all duration-300 shadow-lg relative overflow-hidden"
                >
                  <div className="flex items-center gap-3">
                    <span className="text-cyan-400 font-mono tracking-widest opacity-0 transform -translate-x-3 group-hover:opacity-100 group-hover:translate-x-0 transition duration-300 font-bold">⚔️</span>
                    <span className="font-bold text-slate-300 group-hover:text-white group-hover:pl-1 transition-all duration-300 tracking-wider">进入任务 / MISSION SELECT</span>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-500 group-hover:text-cyan-400 transition" />
                </button>

                <button
                  id="menu-btn-endless"
                  onMouseEnter={() => { try { AudioSynth.playSlash(); } catch(e){} }}
                  onClick={() => {
                    try { AudioSynth.playSlash(); } catch(e){}
                    setIsEndlessMode(true);
                    const endlessMap: LevelConfig = {
                      id: 'endless_slaughter',
                      name: '🌌 无尽杀戮 / Endless Slay Chamber',
                      width: 1600,
                      height: 600,
                      spawnPoint: { x: 800, y: 450 },
                      platforms: [
                        { x: 0, y: 520, width: 1600, height: 80, type: 'solid' },
                        { x: 0, y: 0, width: 40, height: 600, type: 'solid' },
                        { x: 1560, y: 0, width: 40, height: 600, type: 'solid' },
                        { x: 150, y: 380, width: 250, height: 20, type: 'one_way' },
                        { x: 250, y: 240, width: 200, height: 20, type: 'one_way' },
                        { x: 1200, y: 380, width: 250, height: 20, type: 'one_way' },
                        { x: 1150, y: 240, width: 200, height: 20, type: 'one_way' },
                        { x: 600, y: 320, width: 400, height: 20, type: 'one_way' },
                        { x: 750, y: 180, width: 100, height: 20, type: 'one_way' },
                        { x: 500, y: 500, width: 100, height: 20, type: 'spike', color: '#ff3366' },
                        { x: 1000, y: 500, width: 100, height: 20, type: 'spike', color: '#ff3366' },
                      ],
                      enemies: [
                        { type: 'grunt', x: 400, y: 480, patrolRange: 100 },
                        { type: 'gunner', x: 1200, y: 480, patrolRange: 100 }
                      ],
                      completed: false
                    };
                    setActiveLevel(endlessMap);
                    setGameState('playing');
                  }}
                  className="w-full text-left bg-gradient-to-r from-rose-950/20 to-slate-950 border border-slate-900 hover:border-rose-500 p-4 rounded-lg flex items-center justify-between group transition-all duration-300 shadow-lg relative overflow-hidden"
                >
                  <div className="flex items-center gap-3">
                    <span className="text-rose-500 font-mono tracking-widest opacity-0 transform -translate-x-3 group-hover:opacity-100 group-hover:translate-x-0 transition duration-300 font-bold">☠️</span>
                    <div>
                      <div className="font-bold text-rose-400 group-hover:text-rose-300 transition tracking-wider">无尽深渊 / ENDLESS MODE</div>
                      <div className="text-[10px] text-rose-300/60 mt-0.5 font-mono">HIGH SCORE: {highScore} PTS</div>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-500 group-hover:text-rose-400 transition" />
                </button>

                <button
                  id="menu-btn-editor"
                  onMouseEnter={() => { try { AudioSynth.playSlash(); } catch(e){} }}
                  onClick={() => {
                    try { AudioSynth.playSlash(); } catch(e){}
                    const sandboxLevel = { ...LEVELS[0] };
                    sandboxLevel.id = 'editor_custom_level';
                    sandboxLevel.name = '🛠️ 自定义关卡';
                    setActiveLevel(sandboxLevel);
                    setGameState('level_editor');
                  }}
                  className="w-full text-left bg-gradient-to-r from-slate-900 to-slate-950 border border-slate-800 hover:border-purple-500 hover:from-slate-950 hover:to-slate-900 group px-6 py-4 rounded-lg flex items-center justify-between transition-all duration-300 shadow-lg"
                >
                  <div className="flex items-center gap-3">
                    <span className="text-purple-500 font-mono tracking-widest opacity-0 transform -translate-x-3 group-hover:opacity-100 group-hover:translate-x-0 transition duration-300 font-bold">🛠️</span>
                    <span className="font-bold text-slate-300 group-hover:text-white group-hover:pl-1 transition-all duration-300 tracking-wider">地图工坊 / LEVEL EDITOR</span>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-500 group-hover:text-purple-400 transition" />
                </button>

                <button
                  id="menu-btn-settings"
                  onMouseEnter={() => { try { AudioSynth.playSlash(); } catch(e){} }}
                  onClick={() => {
                    try { AudioSynth.playSlash(); } catch(e){}
                    setGameState('settings');
                  }}
                  className="w-full text-left bg-gradient-to-r from-slate-900 to-slate-950 border border-slate-800 hover:border-slate-400 group px-6 py-4 rounded-lg flex items-center justify-between transition-all duration-300 shadow-lg"
                >
                  <div className="flex items-center gap-3">
                    <span className="text-slate-400 font-mono tracking-widest opacity-0 transform -translate-x-3 group-hover:opacity-100 group-hover:translate-x-0 transition duration-300 font-bold">⚙️</span>
                    <span className="font-bold text-slate-300 group-hover:text-white group-hover:pl-1 transition-all duration-300 tracking-wider">属性调节 / GAME SLIDERS</span>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-500 group-hover:text-slate-200 transition" />
                </button>

                <button
                  id="menu-btn-manual"
                  onMouseEnter={() => { try { AudioSynth.playSlash(); } catch(e){} }}
                  onClick={() => {
                    try { AudioSynth.playSlash(); } catch(e){}
                    setGameState('help');
                  }}
                  className="w-full text-left bg-gradient-to-r from-slate-900 to-slate-950 border border-slate-800 hover:border-blue-500 group px-6 py-4 rounded-lg flex items-center justify-between transition-all duration-300 shadow-lg"
                >
                  <div className="flex items-center gap-3">
                    <span className="text-blue-400 font-mono tracking-widest opacity-0 transform -translate-x-3 group-hover:opacity-100 group-hover:translate-x-0 transition duration-300 font-bold">📖</span>
                    <span className="font-bold text-slate-300 group-hover:text-white group-hover:pl-1 transition-all duration-300 tracking-wider">卷轴秘籍 / COMBAT MANUAL</span>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-500 group-hover:text-blue-400 transition" />
                </button>
              </div>
            ) : (
              /* MISSION LEVEL SCENE SELECT */
              <div className="w-full max-w-2xl flex flex-col gap-4 animate-fade-in relative z-10">
                <div className="flex items-center justify-between border-b border-slate-800 pb-3 mb-2">
                  <h3 className="text-lg font-bold text-white tracking-wider flex items-center gap-2">
                    <Sparkles className="text-rose-500 w-4 h-4" /> 选择突击场景 / SELECT MISSION
                  </h3>
                  <button
                    id="menu-btn-back-to-main"
                    onClick={() => {
                      try { AudioSynth.playSlash(); } catch(e){}
                      setMenuSubView('main');
                    }}
                    className="text-xs bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-white border border-slate-800 px-3 py-1.5 rounded transition font-mono flex items-center gap-1"
                  >
                    <RotateCcw className="w-3 h-3" /> 返回 / BACK
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-[360px] overflow-y-auto pr-1">
                  {LEVELS.map((level, idx) => {
                    // Determine beautiful Chinese name & difficulty tags
                    let levelChinese = "极速斩切";
                    let difficultyBadge = "入门";
                    let diffColor = "bg-green-500/10 text-green-400 border-green-500/30";
                    if (idx === 0) {
                      levelChinese = "练习室: 刀刃弹反";
                      difficultyBadge = "入门 / APPRENTICE";
                      diffColor = "bg-emerald-500/10 text-emerald-400 border-emerald-500/30";
                    } else if (idx === 1) {
                      levelChinese = "霓虹弄巷 / 绝杀";
                      difficultyBadge = "进阶 / SENIOR";
                      diffColor = "bg-cyan-500/10 text-cyan-400 border-cyan-500/30";
                    } else if (idx === 2) {
                      levelChinese = "摩天大楼 / 终决审判";
                      difficultyBadge = "修罗 / EXPERT";
                      diffColor = "bg-rose-500/10 text-rose-400 border-rose-500/30";
                    } else if (idx === 3) {
                      levelChinese = "深渊街区 / 骤雨冲击";
                      difficultyBadge = "天堑 / MASTER";
                      diffColor = "bg-purple-500/10 text-purple-400 border-purple-500/30";
                    } else if (idx === 4) {
                      levelChinese = "龙之神殿 / 修罗绝境";
                      difficultyBadge = "神诛 / GRANDMASTER";
                      diffColor = "bg-amber-500/10 text-amber-500 border-amber-500/30";
                    }

                    return (
                      <button
                        id={`btn-level-select-${level.id}`}
                        key={level.id}
                        onMouseEnter={() => { try { AudioSynth.playSlash(); } catch(e){} }}
                        onClick={() => {
                          try { AudioSynth.playSlash(); } catch(e){}
                          setIsEndlessMode(false);
                          setCurrentLevelIndex(idx);
                          setActiveLevel({ ...level });
                          setGameState('playing');
                        }}
                        className="text-left bg-slate-900/60 hover:bg-slate-900 border border-slate-800 hover:border-cyan-500/50 p-4 rounded-lg flex flex-col justify-between group transition duration-300 shadow hover:shadow-cyan-950/20"
                      >
                        <div className="flex justify-between items-start w-full">
                          <span className={`text-[10px] font-mono px-2 py-0.5 rounded border ${diffColor}`}>
                            {difficultyBadge}
                          </span>
                          <span className="text-[10px] text-slate-500 font-mono">ROOM #{idx + 1}</span>
                        </div>
                        <div className="mt-3">
                          <div className="font-bold text-white group-hover:text-cyan-400 transition text-sm">
                            {levelChinese}
                          </div>
                          <div className="text-xs text-slate-400 mt-1">
                            {level.name}
                          </div>
                          <div className="text-[11px] text-slate-500 mt-2 font-mono flex gap-3">
                            <span>尺寸: {level.width}x{level.height}</span>
                            <span>敌军: {level.enemies.length}</span>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ACTIVE COMBAT ROOMS VIEWPORTS */}
        {gameState === 'playing' && (
          <div className="w-full flex flex-col gap-4 animate-fade-in relative z-20">
            {/* HUD Status Bar Block info */}
            <div className="flex justify-between items-center bg-slate-900 border border-slate-800 px-6 py-3 rounded-lg shadow-md">
              <div className="flex gap-6 items-center">
                <div className="font-mono text-xs">
                  <span className="text-slate-400 block uppercase">Scenario Target</span>
                  <span className="text-white font-bold text-sm block mt-0.5">{activeLevel.name}</span>
                </div>

                {isEndlessMode && (
                  <>
                    <div className="w-px h-6 bg-slate-800"></div>
                    <div className="font-mono text-xs">
                      <span className="text-slate-400 block uppercase">Wave Target</span>
                      <span className="text-cyan-400 font-bold text-sm block mt-0.5">WAVE {endlessWave}</span>
                    </div>

                    <div className="w-px h-6 bg-slate-800"></div>
                    <div className="font-mono text-xs">
                      <span className="text-slate-400 block uppercase">Score Points</span>
                      <span className="text-emerald-400 font-bold text-sm block mt-0.5">{endlessScore} PTS</span>
                    </div>

                    {endlessCombo > 0 && (
                      <>
                        <div className="w-px h-6 bg-slate-800"></div>
                        <div className="font-mono text-xs relative">
                          <span className="text-slate-400 block uppercase">Combos gauge</span>
                          <span className="text-rose-400 font-bold block mt-0.5 animate-pulse">
                            x{endlessCombo} MULTIPLIER
                          </span>
                        </div>
                      </>
                    )}
                  </>
                )}
              </div>

              {/* Reset room buttons */}
              <div className="flex items-center gap-2">
                <button
                  id="btn-restart-run"
                  onClick={() => loadLevel(activeLevel)}
                  className="bg-slate-800 hover:bg-slate-700 text-slate-100 font-mono text-xs font-semibold px-4 py-2 rounded border border-slate-700 transition flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> RESTART RUN
                </button>
                <button
                  id="btn-return-menu"
                  onClick={() => {
                    AudioSynth.stopBGM();
                    setGameState('menu');
                  }}
                  className="bg-slate-800 hover:bg-rose-950/50 text-slate-100 font-mono text-xs font-semibold px-4 py-2 rounded border border-slate-705 transition"
                >
                  EXIT MATRIX
                </button>
              </div>
            </div>

            {/* THE AWESOME CANVAS COMPONENTE WINDOW */}
            <div className="w-full h-auto bg-slate-950 rounded-xl overflow-hidden shadow-2xl border-2 border-slate-800 flex items-center justify-center relative bg-radial-vignette">
              <canvas
                id="katana-game-canvas"
                ref={canvasRef}
                width={960}
                height={540}
                className="w-full max-w-[1120px] max-h-[630px] aspect-video cursor-crosshair relative block"
              />
            </div>

            {/* Hotkeys indicator bars */}
            <div className="grid grid-cols-4 gap-4 text-center">
              <div className="bg-slate-900 border border-slate-800 p-3 rounded font-mono text-xs">
                <span className="text-cyan-400 font-bold block">A / D</span>
                <span className="text-slate-400 text-[10px] mt-1 block">Left / Right Run</span>
              </div>
              <div className="bg-slate-900 border border-slate-800 p-3 rounded font-mono text-xs">
                <span className="text-cyan-400 font-bold block">W / Space</span>
                <span className="text-slate-400 text-[10px] mt-1 block">Double Jump &amp; Wall kick</span>
              </div>
              <div className="bg-slate-900 border border-slate-800 p-3 rounded font-mono text-xs">
                <span className="text-cyan-400 font-bold block">Left Click / J</span>
                <span className="text-slate-400 text-[10px] mt-1 block">Slash toward Cursor</span>
              </div>
              <div className="bg-slate-900 border border-slate-800 p-3 rounded font-mono text-xs">
                <span className="text-cyan-400 font-bold block">Right Click / Shift</span>
                <span className="text-slate-400 text-[10px] mt-1 block">Slow-Mo &amp; IFrame Dash</span>
              </div>
            </div>
          </div>
        )}

        {/* JUICINESS SETTINGS EDITOR SLIDERS PANEL */}
        {gameState === 'settings' && (
          <div className="w-full max-w-2xl bg-slate-900 border border-slate-800 rounded-xl p-8 shadow-2xl animate-fade-in my-auto">
            <h2 className="text-2xl font-bold text-white tracking-tight flex items-center gap-2 border-b border-slate-800 pb-4">
              <Sliders className="text-cyan-400" /> CONFIGURE PHYSICS &amp; VISUAL JUICE
            </h2>
            <p className="text-sm text-slate-400 mt-2 pb-6">
              Calibrate audio-visual settings. Tweak feedback variables to change impact feeling.
            </p>

            <div className="space-y-6">
              {/* Screen Shake level */}
              <div>
                <div className="flex justify-between text-sm font-semibold text-slate-200">
                  <span>SCREEN SHAKE MAGNITUDE</span>
                  <span className="text-cyan-400">{Math.round(settings.screenShakeMultiplier * 100)}%</span>
                </div>
                <input
                  id="settings-shake"
                  type="range"
                  min="0"
                  max="2.5"
                  step="0.1"
                  value={settings.screenShakeMultiplier}
                  onChange={(e) => setSettings({ ...settings, screenShakeMultiplier: Number(e.target.value) })}
                  className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer mt-2"
                />
                <span className="text-[10px] text-slate-500 block mt-1">Controls shake displacement during kills/reflections</span>
              </div>

              {/* Hitstop Freeze duration */}
              <div>
                <div className="flex justify-between text-sm font-semibold text-slate-200">
                  <span>HITSTOP CONCUSSION FREEZE</span>
                  <span className="text-cyan-400">{settings.hitstopDurationMs} Milliseconds</span>
                </div>
                <input
                  id="settings-hitstop"
                  type="range"
                  min="0"
                  max="180"
                  step="10"
                  value={settings.hitstopDurationMs}
                  onChange={(e) => setSettings({ ...settings, hitstopDurationMs: Number(e.target.value) })}
                  className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer mt-2"
                />
                <span className="text-[10px] text-slate-500 block mt-1">World-freeze frames latency upon lethal slash or parry</span>
              </div>

              {/* Particle quantities */}
              <div>
                <div className="flex justify-between text-sm font-semibold text-slate-200">
                  <span>PARTICLE EXCLUSIONS RATE</span>
                  <span className="text-cyan-400">x{settings.particleCountMultiplier} Scale</span>
                </div>
                <input
                  id="settings-particles"
                  type="range"
                  min="0.2"
                  max="2.0"
                  step="0.1"
                  value={settings.particleCountMultiplier}
                  onChange={(e) => setSettings({ ...settings, particleCountMultiplier: Number(e.target.value) })}
                  className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer mt-2"
                />
              </div>

              {/* Blood Spattered quantities */}
              <div>
                <div className="flex justify-between text-sm font-semibold text-slate-200">
                  <span>BLOOD SPLATTER DECAL DENSITY</span>
                  <span className="text-cyan-400">x{settings.bloodAmountMultiplier} Quantity</span>
                </div>
                <input
                  id="settings-blood"
                  type="range"
                  min="0"
                  max="3.0"
                  step="0.1"
                  value={settings.bloodAmountMultiplier}
                  onChange={(e) => setSettings({ ...settings, bloodAmountMultiplier: Number(e.target.value) })}
                  className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer mt-2"
                />
              </div>

              {/* Bullet Time Strength */}
              <div>
                <div className="flex justify-between text-sm font-semibold text-slate-200">
                  <span>CHRONO TIME SLOW-MOTION RATIO</span>
                  <span className="text-cyan-400">-{Math.round((1 - settings.bulletTimeSlowdown) * 100)}% Speed</span>
                </div>
                <input
                  id="settings-slowmo"
                  type="range"
                  min="0.05"
                  max="0.5"
                  step="0.01"
                  value={settings.bulletTimeSlowdown}
                  onChange={(e) => setSettings({ ...settings, bulletTimeSlowdown: Number(e.target.value) })}
                  className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer mt-2"
                />
              </div>

              {/* Toggle switch infinite bullet time */}
              <div className="flex items-center justify-between border-t border-slate-800 pt-4">
                <span className="text-sm font-semibold text-slate-200 flex items-center gap-1.5">
                  <SlidersHorizontal className="w-4 h-4 text-cyan-400" /> INFINITE BULLET TIME (CHRONO)
                </span>
                <input
                  id="settings-infinite-chrono"
                  type="checkbox"
                  checked={settings.infiniteBulletTime}
                  onChange={(e) => setSettings({ ...settings, infiniteBulletTime: e.target.checked })}
                  className="w-4 h-4 bg-slate-800 border-slate-700 text-cyan-500 rounded cursor-pointer"
                />
              </div>

              {/* Master Volume */}
              <div>
                <div className="flex justify-between text-sm font-semibold text-slate-200">
                  <span className="flex items-center gap-1.5">
                    <Volume2 className="w-4 h-4 text-cyan-400" /> MASTER SOUND LEVEL
                  </span>
                  <span className="text-cyan-400">{Math.round(settings.soundVolume * 100)}%</span>
                </div>
                <input
                  id="settings-volume"
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  value={settings.soundVolume}
                  onChange={(e) => setSettings({ ...settings, soundVolume: Number(e.target.value) })}
                  className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer mt-2"
                />
              </div>

              {/* Choose Screen filter theme */}
              <div>
                <label className="text-sm font-semibold text-slate-200 block">VISUAL FILTER POST-EFFECTS</label>
                <div className="grid grid-cols-4 gap-2 mt-2">
                  {(['neon_noir', 'retro_arcade', 'matrix_green', 'monochrome'] as const).map(theme => (
                    <button
                      id={`btn-theme-select-${theme}`}
                      key={theme}
                      onClick={() => setSettings({ ...settings, visualTheme: theme })}
                      className={`font-mono text-xs p-3 rounded-lg border transition capitalize ${settings.visualTheme === theme ? 'bg-cyan-500 text-slate-950 border-white' : 'bg-slate-950 hover:bg-slate-800 border-slate-800 text-slate-400'}`}
                    >
                      {theme.replace('_', ' ')}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex gap-2 pt-4">
                <button
                  id="btn-save-settings"
                  onClick={() => setGameState('menu')}
                  className="w-full bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold px-4 py-3 rounded-lg text-sm tracking-wider transition uppercase"
                >
                  SAVE CONFIGURATION
                </button>
              </div>
            </div>
          </div>
        )}

        {/* SANDBOX LEVEL CREATOR INTERACTIVE WORKSPACE */}
        {gameState === 'level_editor' && (
          <div className="w-full max-w-5xl bg-slate-900 border border-slate-800 rounded-xl p-6 shadow-2xl flex flex-col md:grid md:grid-cols-12 gap-6 animate-fade-in my-auto">
            {/* Editor Sidebar Left Controls (5/12) */}
            <div className="md:col-span-4 bg-slate-950 border border-slate-800 rounded-lg p-5 flex flex-col gap-6">
              <div>
                <h3 className="font-bold text-white tracking-tight flex items-center gap-1.5">
                  <Plus className="text-purple-400 w-5 h-5" /> SANDBOX CREATOR
                </h3>
                <p className="text-slate-500 text-[11px] mt-1 leading-relaxed">
                  Design layouts by adding block arrays. Spawn Gunner practice nodes. Run immediate test cycles.
                </p>
              </div>

              {/* Platform Selector */}
              <div className="space-y-3">
                <span className="text-xs font-semibold text-slate-300 uppercase font-mono block">1. ADD PLATFORM BLOCKS</span>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    id="btn-plat-solid"
                    onClick={() => handleSelectPlatformOption('solid')}
                    className={`text-[10px] p-2 rounded border font-mono tracking-tight transition ${editPlatformType === 'solid' ? 'bg-purple-600 border-purple-400 text-white' : 'bg-slate-900 border-slate-800 text-slate-400'}`}
                  >
                    🚧 SOLID
                  </button>
                  <button
                    id="btn-plat-one-way"
                    onClick={() => handleSelectPlatformOption('one_way')}
                    className={`text-[10px] p-2 rounded border font-mono tracking-tight transition ${editPlatformType === 'one_way' ? 'bg-cyan-600 border-cyan-400 text-white' : 'bg-slate-900 border-slate-800 text-slate-400'}`}
                  >
                    💨 THROUGH
                  </button>
                  <button
                    id="btn-plat-spike"
                    onClick={() => handleSelectPlatformOption('spike')}
                    className={`text-[10px] p-2 rounded border font-mono tracking-tight transition ${editPlatformType === 'spike' ? 'bg-rose-600 border-rose-400 text-white' : 'bg-slate-900 border-slate-800 text-slate-400'}`}
                  >
                    🔺 SPIKES
                  </button>
                </div>
                <button
                  id="btn-add-platform"
                  onClick={handleAddPlatform}
                  className="w-full text-xs font-bold py-2 px-3 rounded bg-purple-500 hover:bg-purple-400 text-white flex items-center justify-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> ADD PLATFORM BLOCK
                </button>
              </div>

              {/* Enemy Spawns selector */}
              <div className="space-y-3 border-t border-slate-800 pt-4">
                <span className="text-xs font-semibold text-slate-300 uppercase font-mono block">2. SPAWN ENEMY CHARACTERS</span>
                <div className="grid grid-cols-2 gap-2">
                  {(['grunt', 'gunner', 'shield', 'sniper'] as const).map(type => (
                    <button
                      id={`btn-enemy-opt-${type}`}
                      key={type}
                      onClick={() => handleSelectEnemyOption(type)}
                      className={`text-[10px] p-2 rounded border font-mono capitalize transition ${editEnemyType === type ? 'bg-purple-600 border-purple-400 text-white' : 'bg-slate-900 border-slate-800 text-slate-400'}`}
                    >
                      {type}
                    </button>
                  ))}
                </div>
                <button
                  id="btn-add-enemy"
                  onClick={handleAddEnemy}
                  className="w-full text-xs font-bold py-2 px-3 rounded bg-purple-500 hover:bg-purple-400 text-white flex items-center justify-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> SPAWN ENEMY UNIT
                </button>
              </div>

              {/* Level options */}
              <div className="space-y-3 border-t border-slate-800 pt-4">
                <span className="text-xs font-semibold text-slate-300 uppercase font-mono block">3. ARENA DIMS SIZES</span>
                <div className="flex gap-2">
                  <button
                    id="btn-dim-width-dec"
                    onClick={() => handleModifyLevelWidthHeight('width', -200)}
                    className="flex-1 text-[11px] font-mono bg-slate-900 hover:bg-slate-800 border border-slate-800 rounded py-1"
                  >
                    -W Dims
                  </button>
                  <button
                    id="btn-dim-width-inc"
                    onClick={() => handleModifyLevelWidthHeight('width', 200)}
                    className="flex-1 text-[11px] font-mono bg-slate-900 hover:bg-slate-800 border border-slate-800 rounded py-1"
                  >
                    +W Dims
                  </button>
                </div>
                <div className="text-center font-mono text-xs text-slate-400">
                  Total Size: {activeLevel.width}px x {activeLevel.height}px
                </div>
              </div>

              <div className="border-t border-slate-800 pt-4 space-y-2">
                <button
                  id="btn-editor-undo"
                  disabled={editorHistory.length === 0}
                  onClick={handleUndoEditorAction}
                  className="w-full text-xs font-semibold py-2 px-3 rounded bg-slate-905 hover:bg-slate-805 border border-slate-705 text-slate-300 hover:border-slate-500 transition disabled:opacity-50 flex items-center justify-center gap-1"
                >
                  UNDO ACTION
                </button>
                <button
                  id="btn-editor-clear"
                  onClick={handleResetEditorLevel}
                  className="w-full text-xs font-semibold py-2 px-3 rounded hover:bg-rose-950/20 text-rose-400 border border-slate-800 hover:border-rose-900 transition flex items-center justify-center gap-1"
                >
                  CLEAR SATE
                </button>
              </div>
            </div>

            {/* List coordinates block Right (8/12) */}
            <div className="md:col-span-8 flex flex-col gap-4">
              <div className="bg-slate-950 border border-slate-800 rounded-lg p-5 flex flex-col gap-4 flex-1 max-h-[460px] overflow-y-auto">
                <div className="flex justify-between items-center border-b border-slate-800 pb-2">
                  <h4 className="font-mono text-sm tracking-widest text-[#a855f7]">🛠️ ACTIVE ASSETS LOCATIONS</h4>
                  <span className="text-[10px] text-slate-400">Use delta offsets below to calibrate layout instantly</span>
                </div>

                {/* Platforms editor rows */}
                <div className="space-y-4">
                  <div>
                    <span className="text-[10px] text-purple-400 font-mono uppercase font-bold tracking-wider">PLATFORMS LIST</span>
                    <div className="flex flex-col gap-2 mt-1">
                      {activeLevel.platforms.map((plat, index) => (
                        <div key={index} className="flex flex-wrap items-center bg-slate-900/60 p-2.5 rounded border border-slate-800 text-[11px] justify-between gap-2">
                          <span className="font-mono capitalize font-bold text-slate-300">
                            {plat.type} #{index + 1}
                          </span>
                          
                          <div className="flex items-center gap-1 font-mono">
                            <span>X: {plat.x}</span>
                            <button id={`plat-x-dec-${index}`} onClick={() => handleMovePlatCoord(index, 'x', -25)} className="px-1 bg-slate-950 rounded border border-slate-800 text-[10px]">-</button>
                            <button id={`plat-x-inc-${index}`} onClick={() => handleMovePlatCoord(index, 'x', 25)} className="px-1 bg-slate-950 rounded border border-slate-800 text-[10px]">+</button>
                          </div>

                          <div className="flex items-center gap-1 font-mono">
                            <span>Y: {plat.y}</span>
                            <button id={`plat-y-dec-${index}`} onClick={() => handleMovePlatCoord(index, 'y', -25)} className="px-1 bg-slate-950 rounded border border-slate-800 text-[10px]">-</button>
                            <button id={`plat-y-inc-${index}`} onClick={() => handleMovePlatCoord(index, 'y', 25)} className="px-1 bg-slate-950 rounded border border-slate-800 text-[10px]">+</button>
                          </div>

                          <div className="flex items-center gap-1 font-mono">
                            <span>W: {plat.width}</span>
                            <button id={`plat-w-dec-${index}`} onClick={() => handleMovePlatCoord(index, 'width', -30)} className="px-1 bg-slate-950 rounded border border-slate-800 text-[10px]">-</button>
                            <button id={`plat-w-inc-${index}`} onClick={() => handleMovePlatCoord(index, 'width', 30)} className="px-1 bg-slate-950 rounded border border-slate-800 text-[10px]">+</button>
                          </div>

                          <button
                            id={`plat-del-${index}`}
                            onClick={() => handleDeletePlatform(index)}
                            className="p-1 hover:text-rose-500 hover:bg-slate-950 rounded border border-slate-800 transition"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Enemies list */}
                  <div>
                    <span className="text-[10px] text-purple-400 font-mono uppercase font-bold tracking-wider">CHARACTERS LIST</span>
                    <div className="flex flex-col gap-2 mt-1">
                      {activeLevel.enemies.map((enemy, index) => (
                        <div key={index} className="flex flex-wrap items-center bg-slate-900/60 p-2.5 rounded border border-slate-800 text-[11px] justify-between gap-2">
                          <span className="font-mono capitalize font-bold text-slate-300">
                            {enemy.type} #{index + 1}
                          </span>
                          
                          <div className="flex items-center gap-1 font-mono">
                            <span>X: {enemy.x}</span>
                            <button id={`enemy-x-dec-${index}`} onClick={() => handleMoveEnemyCoord(index, 'x', -25)} className="px-1 bg-slate-950 rounded border border-slate-800 text-[10px]">-</button>
                            <button id={`enemy-x-inc-${index}`} onClick={() => handleMoveEnemyCoord(index, 'x', 25)} className="px-1 bg-slate-950 rounded border border-slate-800 text-[10px]">+</button>
                          </div>

                          <div className="flex items-center gap-1 font-mono">
                            <span>Y: {enemy.y}</span>
                            <button id={`enemy-y-dec-${index}`} onClick={() => handleMoveEnemyCoord(index, 'y', -25)} className="px-1 bg-slate-950 rounded border border-slate-800 text-[10px]">-</button>
                            <button id={`enemy-y-inc-${index}`} onClick={() => handleMoveEnemyCoord(index, 'y', 25)} className="px-1 bg-slate-950 rounded border border-slate-800 text-[10px]">+</button>
                          </div>

                          <div className="flex items-center gap-1 font-mono">
                            <span>Patrol: {enemy.patrolRange || 0}</span>
                            <button id={`enemy-p-dec-${index}`} onClick={() => handleMoveEnemyCoord(index, 'patrolRange', -20)} className="px-1 bg-slate-950 rounded border border-slate-800 text-[10px]">-</button>
                            <button id={`enemy-p-inc-${index}`} onClick={() => handleMoveEnemyCoord(index, 'patrolRange', 20)} className="px-1 bg-slate-950 rounded border border-slate-800 text-[10px]">+</button>
                          </div>

                          <button
                            id={`enemy-del-${index}`}
                            onClick={() => handleDeleteEnemy(index)}
                            className="p-1 hover:text-rose-500 hover:bg-slate-950 rounded border border-slate-800 transition"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Action test toggle */}
              <button
                id="btn-test-level"
                onClick={() => {
                  setIsEndlessMode(false);
                  setGameState('playing');
                }}
                className="w-full bg-[#a855f7] hover:bg-[#b06cfc] text-white p-4 font-bold rounded-lg text-sm tracking-wider transition uppercase"
              >
                🎮 INITIATE SANDBOX RUN TEST
              </button>
            </div>
          </div>
        )}

        {/* REWIND TIME STAGE COMPLETED VICTORY CARDS */}
        {gameState === 'victory' && (
          <div className="w-full max-w-md bg-slate-900 border-2 border-emerald-500 p-8 rounded-xl shadow-[0_0_30px_rgba(16,185,129,0.3)] text-center animate-fade-in flex flex-col items-center gap-6 my-auto">
            <div className="w-16 h-16 bg-emerald-500 rounded-full flex items-center justify-center text-slate-950 shadow-[0_0_20px_rgba(16,185,129,0.5)]">
              <Award className="w-10 h-10" />
            </div>

            <div>
              <h2 className="text-3xl font-extrabold tracking-tight text-white uppercase font-sans">
                MISSION SUCCESS
              </h2>
              <p className="text-sm text-slate-300 font-mono mt-2">
                All rooms cleared. Memory loop saved cleanly.
              </p>
            </div>

            <div className="bg-slate-950 border border-slate-800 p-4 rounded-lg w-full font-mono text-left text-xs text-slate-400 space-y-2">
              <div className="flex justify-between border-b border-slate-800 pb-1">
                <span>Total level sequences:</span>
                <span className="text-white font-bold">3 Rooms</span>
              </div>
              <div className="flex justify-between border-b border-slate-800 pb-1">
                <span>Sword deflection count:</span>
                <span className="text-white font-bold">Excellent</span>
              </div>
              <div className="flex justify-between">
                <span>Doses of Chronos consumed:</span>
                <span className="text-white font-bold">Nominal</span>
              </div>
            </div>

            <button
              id="btn-victory-restart"
              onClick={() => {
                setCurrentLevelIndex(0);
                setActiveLevel({ ...LEVELS[0] });
                setGameState('playing');
              }}
              className="w-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold py-3 px-4 rounded-lg text-sm tracking-widest transition uppercase"
            >
              RUN SATE AGAIN
            </button>
          </div>
        )}

        {/* MAIN USER INSTRUCTIONS AND DOCUMENTATION MANUAL */}
        {gameState === 'help' && (
          <div className="w-full max-w-3xl bg-slate-900 border border-slate-800 rounded-xl p-8 shadow-2xl animate-fade-in my-auto text-slate-300">
            <h2 className="text-2xl font-bold text-white tracking-tight flex items-center gap-2 border-b border-slate-800 pb-4">
              <BookOpen className="text-cyan-400" /> RETOR MATRIX OPERATOR GUIDE
            </h2>

            <div className="space-y-6 mt-6 overflow-y-auto max-h-[480px] pr-2">
              <div>
                <h4 className="font-bold text-white text-md tracking-wider flex items-center gap-1.5 font-mono">
                  🔴 THE COMBAT SYSTEM
                </h4>
                <p className="text-xs leading-relaxed text-slate-400 mt-2">
                  "Katana Zero" is known for its intense "one hit you are dead" combat loops. You are equipped with a high-frequency carbon steel sword capable of severing bullets and reflecting them back. 
                </p>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="bg-slate-950 p-4 rounded border border-slate-800 flex flex-col gap-2">
                  <span className="font-mono font-bold text-cyan-400 text-sm">🌌 1. CHRONO BULLET-TIME</span>
                  <p className="text-[11px] leading-relaxed text-slate-400">
                    Hold Q, Space, or Right-Click to dilate time. Chrono drains a metric bar that slowly replenishes when idle. Use this to orient slash reflections accurately.
                  </p>
                </div>
                <div className="bg-slate-950 p-4 rounded border border-slate-800 flex flex-col gap-2">
                  <span className="font-mono font-bold text-cyan-400 text-sm">💫 2. TARGET BLOWING</span>
                  <p className="text-[11px] leading-relaxed text-slate-400">
                    Whenever an active bullet enters your neon sweep trajectory (the blue edge trail), weapon intersection automatically targets closest gunners to snipe recoil!
                  </p>
                </div>
              </div>

              <div>
                <h4 className="font-bold text-white text-md tracking-wider flex items-center gap-1.5 font-mono border-t border-slate-800 pt-4">
                  👾 CRITICAL FEEDBACK JUICES
                </h4>
                <p className="text-xs leading-relaxed text-slate-400 mt-2">
                  To experience high visual impact feedback, we recommend maximizing the sliders at the top menu. We include:
                </p>
                <ul className="list-disc list-inside text-xs mt-2 pl-3 space-y-2 text-slate-400 font-mono">
                  <li><strong className="text-white">Hit-Stop World Freeze:</strong> Stalls entire animation clock for 80+ frames, preserving weight and kinetic energy.</li>
                  <li><strong className="text-white">Dynamic Decal Platter:</strong> Sliced blood drops are static decals that stick forever to matching floor platforms.</li>
                  <li><strong className="text-white">VHS Fast Rewinds:</strong> Watch historical states execute back-to-front instantly on death!</li>
                </ul>
              </div>

              <button
                id="btn-help-exit"
                onClick={() => setGameState('menu')}
                className="w-full bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold px-4 py-3 rounded-lg text-sm tracking-wider transition uppercase"
              >
                RETURN TO ROOMS
              </button>
            </div>
          </div>
        )}

      </main>

      {/* Footer footer signature info */}
      <footer className="py-4 border-t border-slate-800/50 bg-slate-950/70 text-center text-[10px] font-mono tracking-wider text-slate-500 flex justify-center items-center gap-2 select-none relative z-10">
        📼 CRT ANALOG SOURCE CONTROL SYSTEM ACTIVE • SHAKE SCALE: {settings.screenShakeMultiplier}x
      </footer>
    </div>
  );
}
