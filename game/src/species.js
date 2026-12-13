// The ten fish of Duskwater Lake. Depth is the lure depth (0 = surface,
// 1 = lake bed) each species cruises at; deeper fish are rarer, heavier,
// fight harder and pay more coins per kilo.
export const RARITIES = [
  { name: 'Common', mult: 25, color: '#cfd8dc' },
  { name: 'Uncommon', mult: 55, color: '#7ee787' },
  { name: 'Rare', mult: 120, color: '#58c7f3' },
  { name: 'Epic', mult: 260, color: '#c792ff' },
  { name: 'Legendary', mult: 600, color: '#ffd94d' },
];

// shape: body proportions for the procedural painter (len = body length px at
// scale 1, tall = height/length, tail = tail style, fin = dorsal style).
export const SPECIES = [
  { id: 'ember-minnow', name: 'Ember Minnow', rarity: 0, depth: 0.16, kg: [0.2, 0.9], len: 54, tall: 0.34, body: '#ff9a3c', belly: '#ffe3b3', fin: '#e85d2a', pattern: 'stripe', strength: 0.35, speed: 46 },
  { id: 'sunspangle-dace', name: 'Sunspangle Dace', rarity: 0, depth: 0.30, kg: [0.4, 1.6], len: 68, tall: 0.36, body: '#f2c94c', belly: '#fff3c4', fin: '#d99a26', pattern: 'spots', strength: 0.45, speed: 52 },
  { id: 'copper-koi', name: 'Copper Koi', rarity: 1, depth: 0.24, kg: [1.2, 4.2], len: 96, tall: 0.40, body: '#e8734a', belly: '#ffd9c2', fin: '#b84a2a', pattern: 'patches', strength: 0.7, speed: 40 },
  { id: 'reed-pike', name: 'Reed Pike', rarity: 1, depth: 0.48, kg: [1.8, 6.5], len: 128, tall: 0.24, body: '#5da85f', belly: '#d8ecc0', fin: '#356b3a', pattern: 'bars', strength: 0.95, speed: 62 },
  { id: 'moonfin-trout', name: 'Moonfin Trout', rarity: 2, depth: 0.55, kg: [2.5, 8.0], len: 118, tall: 0.34, body: '#7fb6d9', belly: '#eaf6ff', fin: '#3d6f9e', pattern: 'spots', strength: 1.15, speed: 70 },
  { id: 'lantern-catfish', name: 'Lantern Catfish', rarity: 2, depth: 0.78, kg: [4.0, 13.0], len: 140, tall: 0.36, body: '#4a5a8a', belly: '#aebfe8', fin: '#2c3860', pattern: 'glow', strength: 1.35, speed: 38 },
  { id: 'gilded-arowana', name: 'Gilded Arowana', rarity: 3, depth: 0.42, kg: [5.0, 15.0], len: 150, tall: 0.30, body: '#f5b921', belly: '#fff0b8', fin: '#c47f10', pattern: 'scales', strength: 1.55, speed: 78 },
  { id: 'violet-sturgeon', name: 'Violet Sturgeon', rarity: 3, depth: 0.86, kg: [9.0, 26.0], len: 176, tall: 0.28, body: '#8a6fd6', belly: '#ddd2ff', fin: '#5a3fa8', pattern: 'ridge', strength: 1.8, speed: 44 },
  { id: 'abyssal-oarfish', name: 'Abyssal Oarfish', rarity: 4, depth: 0.92, kg: [14.0, 38.0], len: 230, tall: 0.16, body: '#d94f6a', belly: '#ffd3dc', fin: '#a82c44', pattern: 'ribbon', strength: 2.1, speed: 56 },
  { id: 'aurora-leviathan', name: 'Aurora Leviathan', rarity: 4, depth: 0.68, kg: [22.0, 60.0], len: 258, tall: 0.38, body: '#2fd6a3', belly: '#d2fff0', fin: '#7a4fd0', pattern: 'aurora', strength: 2.45, speed: 64 },
];

// Spawn weights by rarity tier: commons cruise everywhere, legendaries are a
// rumour that occasionally turns out to be true.
const SPAWN_W = [30, 26, 15, 13, 8, 8, 4.5, 4, 1.4, 0.9];

export function pickSpecies(rng, depthHint) {
  // Prefer species whose home depth is near the hint (where the lure will be),
  // so casting deep genuinely changes what can bite.
  let total = 0;
  const weights = SPECIES.map((s, i) => {
    const near = depthHint == null ? 1 : Math.max(0.06, 1 - Math.abs(s.depth - depthHint) * 1.9);
    const w = SPAWN_W[i] * near;
    total += w;
    return w;
  });
  let roll = rng() * total;
  for (let i = 0; i < SPECIES.length; i++) {
    roll -= weights[i];
    if (roll <= 0) return SPECIES[i];
  }
  return SPECIES[0];
}

export function rollWeight(rng, species) {
  const [lo, hi] = species.kg;
  // Skew toward the low end; a fish near its species maximum is a story.
  const t = Math.pow(rng(), 1.6);
  return Math.round((lo + (hi - lo) * t) * 10) / 10;
}

export function coinValue(species, kg) {
  return Math.max(5, Math.round(kg * RARITIES[species.rarity].mult));
}
