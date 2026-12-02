// DUSTLINE RALLY — Canyon Rush: configuration for the whole game.
// One place for every number a designer would tune: the screen, the three
// original tracks, the three original cars, and the race format.
export const VIEW = { width: 1280, height: 720 };
export const STEP = 1 / 60;
export const TOTAL_LAPS = 3;
export const KMH_PER_PX = 0.32;
export const BEST_KEY = 'dustline-rally-best-lap';

// A track is a closed loop of control points; Catmull-Rom turns them into a
// smooth centreline. roadWidth is the asphalt width in world units.
export const TRACKS = [
  {
    id: 'canyon',
    name: 'CANYON LOOP',
    tagline: 'Desert ring — brake early for the hairpin',
    points: [
      [420, 1000], [650, 620], [1100, 420], [1600, 400], [2050, 520],
      [2380, 850], [2420, 1250], [2100, 1580], [1750, 1420], [1500, 1650],
      [1050, 1680], [700, 1450], [520, 1250],
    ],
    roadWidth: 150,
    grass: '#c98f4e',
    grassDark: '#b57e42',
    sand: '#e0b070',
  },
  {
    id: 'hairpins',
    name: 'EMBER HAIRPINS',
    tagline: 'Tight switchbacks — grip beats power',
    points: [
      [500, 900], [800, 520], [1250, 480], [1500, 700], [1350, 950],
      [1700, 900], [2100, 600], [2350, 900], [2200, 1300], [1800, 1150],
      [1650, 1500], [1200, 1600], [900, 1300], [600, 1400],
    ],
    roadWidth: 140,
    grass: '#8a6f3f',
    grassDark: '#775f36',
    sand: '#b3905a',
  },
  {
    id: 'dunes',
    name: 'DUNE SWEEP',
    tagline: 'Fast sweepers — hold it flat',
    points: [
      [450, 1000], [700, 600], [1300, 420], [1900, 450], [2350, 700],
      [2450, 1150], [2100, 1500], [1500, 1650], [900, 1600], [500, 1350],
    ],
    roadWidth: 165,
    grass: '#d9a75f',
    grassDark: '#c4934f',
    sand: '#eec27e',
  },
];

// Cars play differently on purpose: the Badger grips and launches, the
// Vortex is fastest but slides, the Comet sits in the middle.
export const CARS = [
  {
    id: 'comet', name: 'COMET K-1', maker: 'Balanced all-rounder',
    color: '#ff5a2a', dark: '#c22e0e', accent: '#ffd23f',
    topSpeed: 620, accel: 430, grip: 1.0, steer: 2.9, shape: 'wedge',
  },
  {
    id: 'badger', name: 'BADGER B-2', maker: 'Grip king, short legs',
    color: '#19b8a6', dark: '#0d7a6e', accent: '#e8fff8',
    topSpeed: 565, accel: 500, grip: 1.28, steer: 3.2, shape: 'boxy',
  },
  {
    id: 'vortex', name: 'VORTEX V-9', maker: 'Top speed, loose tail',
    color: '#8a5cf6', dark: '#5b2ec2', accent: '#ff7ad9',
    topSpeed: 695, accel: 385, grip: 0.8, steer: 2.6, shape: 'sleek',
  },
];

// The three AI rivals: same physics, different cars and temperaments.
export const RIVALS = [
  { name: 'ORLA', car: 2, skill: 0.97, offset: -34, aggression: 0.9 },
  { name: 'BRAM', car: 1, skill: 0.93, offset: 30, aggression: 0.7 },
  { name: 'SABLE', car: 0, skill: 0.89, offset: 0, aggression: 0.8 },
];

export const BOOST_PADS = [
  // Fractions along each track where a chevron boost pad sits.
  { at: 0.32, length: 90 },
  { at: 0.68, length: 90 },
];
