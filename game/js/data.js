// Mothlight Cove data: spots, baits, rods and the nine fish of the cove.
// Every name, colour and price here is invented for this game.

export const SPOTS = [
  {
    id: 'reeds', name: 'Reed Shallows', key: '1',
    blurb: 'Warm shallows. Small fish, quick bites, forgiving line.',
    depthLabel: 'SHALLOW', biteSpeed: 1.25, sizeBias: 0.85,
    sky: ['#f7c98b', '#f3e2b8'], water: ['#2e7d86', '#123f52'], hill: '#4d7263',
  },
  {
    id: 'pier', name: 'Lantern Pier', key: '2',
    blurb: 'Deep water off the old posts. Bigger fish, longer fights.',
    depthLabel: 'DEEP', biteSpeed: 1.0, sizeBias: 1.1,
    sky: ['#f2b880', '#e9d9ae'], water: ['#256b7d', '#0d3247'], hill: '#3f6357',
  },
  {
    id: 'kelp', name: 'Kelp Hollow', key: '3',
    blurb: 'A dark hollow under the kelp. Rare shapes move here at dusk.',
    depthLabel: 'HOLLOW', biteSpeed: 0.8, sizeBias: 1.25,
    sky: ['#e8a87c', '#dcc49a'], water: ['#1d5c6e', '#092838'], hill: '#33544a',
  },
];

export const BAITS = [
  { id: 'crumb', name: 'Honey Crumb', price: 0, stock: Infinity,
    blurb: 'Free forever. Honest food for honest small fish.', rare: 0 },
  { id: 'moth', name: 'Glow Moth', price: 12, stock: 3,
    blurb: 'A jarred moth that glows. Rare fish cannot resist it.', rare: 2.2 },
  { id: 'minnow', name: 'Silver Minnow Lure', price: 26, stock: 0,
    blurb: 'A flashing lure. Big predators strike it hard and fast.', rare: 1.4, big: 1.5 },
];

export const RODS = [
  { id: 'twig', name: 'Hazel Twig Rod', price: 0, cast: 1.0, safe: 26, reel: 1.0,
    blurb: 'Bent, beloved, barely a rod.' },
  { id: 'bamboo', name: 'Bamboo Long Rod', price: 60, cast: 1.18, safe: 34, reel: 1.2,
    blurb: 'Casts farther; the safe tension band widens.' },
  { id: 'mothglass', name: 'Mothglass Rod', price: 150, cast: 1.36, safe: 44, reel: 1.45,
    blurb: 'Glass spun with moth-light. Deep water, gentle hands.' },
];

// pattern: stripes | spots | bands | plain | glow | speck
export const SPECIES = [
  { id: 'pebble', name: 'Pebble Minnow', rarity: 1, kg: [0.08, 0.4], valuePerKg: 22,
    strength: 0.55, speed: 0.8, pattern: 'speck',
    body: '#b8c4b0', belly: '#eef0dc', fin: '#8fa383', spots: [5, 2, 1], depth: 0.25 },
  { id: 'darter', name: 'Reed Darter', rarity: 1, kg: [0.2, 0.8], valuePerKg: 30,
    strength: 0.75, speed: 1.3, pattern: 'stripes',
    body: '#7fb069', belly: '#e9f2c9', fin: '#4e7d46', spots: [5, 2, 1], depth: 0.35 },
  { id: 'copper', name: 'Copper Perchlet', rarity: 2, kg: [0.5, 1.6], valuePerKg: 38,
    strength: 1.0, speed: 1.0, pattern: 'bands',
    body: '#d98a4b', belly: '#f6ddae', fin: '#a85a2a', spots: [3, 4, 2], depth: 0.5 },
  { id: 'ember', name: 'Emberfin', rarity: 2, kg: [0.7, 2.2], valuePerKg: 46,
    strength: 1.15, speed: 1.15, pattern: 'spots',
    body: '#c75b39', belly: '#f2c094', fin: '#8f3520', spots: [2, 4, 3], depth: 0.55 },
  { id: 'moonbelly', name: 'Moonbelly Trout', rarity: 3, kg: [1.2, 3.8], valuePerKg: 58,
    strength: 1.35, speed: 1.25, pattern: 'spots',
    body: '#5b7fa6', belly: '#e8eef2', fin: '#38506e', spots: [1, 4, 3], depth: 0.65 },
  { id: 'sunscale', name: 'Sunscale Bream', rarity: 3, kg: [1.6, 4.6], valuePerKg: 64,
    strength: 1.45, speed: 0.9, pattern: 'bands',
    body: '#e0aa3e', belly: '#f8e7b0', fin: '#b57e22', spots: [2, 5, 2], depth: 0.6 },
  { id: 'glass', name: 'Glass Eel', rarity: 4, kg: [0.9, 2.8], valuePerKg: 95,
    strength: 1.6, speed: 1.5, pattern: 'glow', eel: true,
    body: '#9fd8d2', belly: '#e6fffa', fin: '#5da8a0', spots: [0, 2, 5], depth: 0.8 },
  { id: 'bramble', name: 'Bramble Catfish', rarity: 4, kg: [3.0, 8.5], valuePerKg: 72,
    strength: 1.9, speed: 0.75, pattern: 'speck', whiskers: true,
    body: '#5d5348', belly: '#cbbfa4', fin: '#3d362e', spots: [0, 4, 4], depth: 0.85 },
  { id: 'oldmoth', name: 'Old Mothlight', rarity: 5, kg: [5.0, 11.0], valuePerKg: 140,
    strength: 2.3, speed: 1.1, pattern: 'glow',
    body: '#3d4a7a', belly: '#cfd8ff', fin: '#232c52', spots: [0, 1, 6], depth: 0.9,
    duskOnly: true },
];

export const DAY_START = 5 * 60 + 30;   // 05:30 first light
export const DAY_END = 19 * 60 + 30;    // 19:30 last light
export const CAST_MINUTES = 38;         // each cast moves the sun on

export function clockLabel(minutes) {
  const h = Math.floor(minutes / 60), m = Math.floor(minutes % 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function phaseLabel(minutes) {
  if (minutes < 7 * 60) return 'First light';
  if (minutes < 11 * 60) return 'Morning';
  if (minutes < 15 * 60) return 'Midday';
  if (minutes < 17.5 * 60) return 'Afternoon';
  if (minutes < 18.75 * 60) return 'Golden hour';
  return 'Dusk — moths rising';
}
