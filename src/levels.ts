/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { LevelConfig } from './types';

export const LEVELS: LevelConfig[] = [
  {
    id: 'room_1',
    name: '1. Deflection Practice (新手练习角)',
    width: 1200,
    height: 600,
    spawnPoint: { x: 100, y: 400 },
    platforms: [
      // Floor
      { x: 0, y: 520, width: 1200, height: 80, type: 'solid' },
      // Left Wall
      { x: 0, y: 0, width: 40, height: 600, type: 'solid' },
      // Right Wall
      { x: 1160, y: 0, width: 40, height: 600, type: 'solid' },
      // Tutorial structural platforms
      { x: 450, y: 380, width: 300, height: 25, type: 'one_way' },
      { x: 800, y: 280, width: 250, height: 25, type: 'one_way' },
      // Practice block
      { x: 150, y: 220, width: 180, height: 25, type: 'one_way' },
    ],
    enemies: [
      { type: 'gunner', x: 600, y: 340, patrolRange: 0 }, // Shoots at player from platform
      { type: 'grunt', x: 950, y: 240, patrolRange: 100 },
    ],
    completed: false,
  },
  {
    id: 'room_2',
    name: '2. Neon Alleyways (霓虹小巷)',
    width: 1600,
    height: 600,
    spawnPoint: { x: 100, y: 450 },
    platforms: [
      // Floor
      { x: 0, y: 520, width: 1600, height: 80, type: 'solid' },
      // Left/Right Walls
      { x: 0, y: 0, width: 40, height: 600, type: 'solid' },
      { x: 1560, y: 0, width: 40, height: 600, type: 'solid' },
      
      // Horizontal pillars & High-ground
      { x: 300, y: 400, width: 150, height: 20, type: 'one_way' },
      { x: 550, y: 300, width: 180, height: 20, type: 'one_way' },
      { x: 850, y: 420, width: 200, height: 20, type: 'one_way' },
      { x: 1150, y: 260, width: 150, height: 20, type: 'one_way' },
      { x: 1350, y: 380, width: 180, height: 20, type: 'one_way' },
      
      // High ceiling platforms
      { x: 400, y: 160, width: 450, height: 20, type: 'one_way' },
      { x: 1000, y: 140, width: 250, height: 20, type: 'one_way' },
      
      // Hazard spike zones to make jumping interesting
      { x: 800, y: 500, width: 150, height: 20, type: 'spike', color: '#ff3366' }
    ],
    enemies: [
      { type: 'grunt', x: 380, y: 480, patrolRange: 150 },
      { type: 'gunner', x: 640, y: 260, patrolRange: 40 },
      { type: 'gunner', x: 600, y: 120, patrolRange: 0 },
      { type: 'grunt', x: 950, y: 480, patrolRange: 100 },
      { type: 'shield', x: 1220, y: 480, patrolRange: 80 },
      { type: 'gunner', x: 1440, y: 340, patrolRange: 0 },
    ],
    completed: false,
  },
  {
    id: 'room_3',
    name: '3. Rooftop Infiltration (楼顶潜入)',
    width: 1800,
    height: 700,
    spawnPoint: { x: 100, y: 550 },
    platforms: [
      // Main Floor
      { x: 0, y: 640, width: 1800, height: 60, type: 'solid' },
      // Outer border walls
      { x: 0, y: 0, width: 40, height: 700, type: 'solid' },
      { x: 1760, y: 0, width: 40, height: 700, type: 'solid' },

      // Rooftop levels (staggered gaps)
      { x: 250, y: 500, width: 250, height: 20, type: 'one_way' },
      { x: 600, y: 400, width: 400, height: 20, type: 'one_way' },
      // Wall barrier that requires wall jump to scale
      { x: 1000, y: 250, width: 40, height: 410, type: 'solid' },
      { x: 1040, y: 500, width: 200, height: 20, type: 'one_way' },
      { x: 1350, y: 380, width: 350, height: 20, type: 'one_way' },
      
      // Upper rooftop high ledges
      { x: 350, y: 250, width: 200, height: 20, type: 'one_way' },
      { x: 1200, y: 180, width: 200, height: 20, type: 'one_way' },
      { x: 1500, y: 200, width: 220, height: 20, type: 'one_way' },

      // Spikes in the middle pit
      { x: 1040, y: 620, width: 200, height: 20, type: 'spike', color: '#ff3366' },
      { x: 500, y: 620, width: 100, height: 20, type: 'spike', color: '#ff3366' }
    ],
    enemies: [
      { type: 'gunner', x: 450, y: 210 },
      { type: 'grunt', x: 750, y: 360, patrolRange: 100 },
      { type: 'shield', x: 900, y: 360, patrolRange: 50 },
      { type: 'gunner', x: 1140, y: 460 },
      { type: 'grunt', x: 1450, y: 340, patrolRange: 80 },
      { type: 'sniper', x: 1600, y: 150 }, // Sniper gunner with rapid shots
      { type: 'shield', x: 1600, y: 600 }
    ],
    completed: false,
  },
  {
    id: 'room_4',
    name: '4. Downpour Outpost (深渊骤雨)',
    width: 2200,
    height: 700,
    spawnPoint: { x: 100, y: 550 },
    platforms: [
      // Main Floor
      { x: 0, y: 640, width: 2200, height: 60, type: 'solid' },
      // Borders
      { x: 0, y: 0, width: 40, height: 700, type: 'solid' },
      { x: 2160, y: 0, width: 40, height: 700, type: 'solid' },

      // Staggered vertical outposts
      { x: 300, y: 480, width: 250, height: 24, type: 'one_way' },
      { x: 650, y: 380, width: 350, height: 24, type: 'one_way' },
      { x: 1100, y: 460, width: 300, height: 24, type: 'one_way' },
      
      // Central elevated steel wall
      { x: 1450, y: 200, width: 40, height: 440, type: 'solid' },
      { x: 1550, y: 500, width: 250, height: 24, type: 'one_way' },
      { x: 1850, y: 340, width: 280, height: 24, type: 'one_way' },

      // Ledges inside upper heights
      { x: 450, y: 240, width: 200, height: 20, type: 'one_way' },
      { x: 800, y: 180, width: 250, height: 20, type: 'one_way' },
      { x: 1650, y: 220, width: 220, height: 20, type: 'one_way' },

      // Spikes floor fields
      { x: 600, y: 620, width: 240, height: 20, type: 'spike', color: '#ff3366' },
      { x: 1550, y: 620, width: 250, height: 20, type: 'spike', color: '#ff3366' }
    ],
    enemies: [
      { type: 'grunt', x: 400, y: 440, patrolRange: 80 },
      { type: 'shotgunner', x: 800, y: 330, patrolRange: 60 }, // Shogun spread shot defender!
      { type: 'shield', x: 1200, y: 410, patrolRange: 40 },
      { type: 'sniper', x: 880, y: 130 },
      { type: 'grunt', x: 1400, y: 590, patrolRange: 130 },
      { type: 'shotgunner', x: 1680, y: 450, patrolRange: 50 }, // Giant double bursts
      { type: 'gunner', x: 1950, y: 290 },
      { type: 'shield', x: 2000, y: 590 }
    ],
    completed: false,
  },
  {
    id: 'room_5',
    name: "5. Asura's Doom (修罗绝境)",
    width: 2600,
    height: 800,
    spawnPoint: { x: 120, y: 650 },
    platforms: [
      // Main Ground Floors
      { x: 0, y: 740, width: 2600, height: 60, type: 'solid' },
      { x: 0, y: 0, width: 40, height: 800, type: 'solid' },
      { x: 2560, y: 0, width: 40, height: 800, type: 'solid' },

      // Giant temple pillars (solid wall blocks)
      { x: 500, y: 350, width: 60, height: 390, type: 'solid' },
      { x: 1100, y: 0, width: 60, height: 500, type: 'solid' },
      { x: 1100, y: 620, width: 60, height: 120, type: 'solid' }, // gap column in between columns
      { x: 1750, y: 300, width: 60, height: 440, type: 'solid' },

      // High hanging temple scaffolds & shrines bridges
      { x: 200, y: 620, width: 250, height: 24, type: 'one_way' },
      { x: 300, y: 480, width: 180, height: 24, type: 'one_way' },
      { x: 600, y: 550, width: 250, height: 24, type: 'one_way' },
      { x: 640, y: 380, width: 200, height: 24, type: 'one_way' },
      { x: 900, y: 270, width: 180, height: 24, type: 'one_way' },
      { x: 1200, y: 500, width: 250, height: 24, type: 'one_way' },
      { x: 1500, y: 380, width: 200, height: 24, type: 'one_way' },
      { x: 1850, y: 550, width: 250, height: 24, type: 'one_way' },
      { x: 2150, y: 400, width: 350, height: 24, type: 'one_way' },
      { x: 1950, y: 260, width: 250, height: 24, type: 'one_way' },

      // Extreme Spikes gaps fields
      { x: 620, y: 720, width: 440, height: 20, type: 'spike', color: '#ff3366' },
      { x: 1220, y: 720, width: 480, height: 20, type: 'spike', color: '#ff3366' },
      { x: 1900, y: 720, width: 400, height: 20, type: 'spike', color: '#ff3366' }
    ],
    enemies: [
      { type: 'grunt', x: 250, y: 570, patrolRange: 60 },
      { type: 'grunt', x: 400, y: 700, patrolRange: 50 },
      { type: 'sniper', x: 740, y: 340 }, // Sniper in mid-deck
      { type: 'shield', x: 700, y: 700, patrolRange: 80 },
      { type: 'shotgunner', x: 910, y: 220, patrolRange: 40 }, // Shotgunner holding higher bridge
      { type: 'gunner', x: 1250, y: 450 },
      { type: 'grunt', x: 1400, y: 700, patrolRange: 100 },
      { type: 'shotgunner', x: 1600, y: 330, patrolRange: 50 }, // Shotgunner defending bottleneck
      { type: 'sniper', x: 1900, y: 500 }, // Sniping threat
      { type: 'shield', x: 2000, y: 210, patrolRange: 30 },
      { type: 'grunt', x: 2250, y: 350, patrolRange: 75 },
      { type: 'shotgunner', x: 2400, y: 700, patrolRange: 100 } // Doom shotgunner final gatekeeper!
    ],
    completed: false,
  }
];
