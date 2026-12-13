// Engine-independent city data, shared by the Babylon.js city and the A-Frame VR city.
import sample from '../data/sample-developers.json';
import { LOT, ROAD_EVERY, MAJOR_EVERY, heightFor, mulberry32, hashString, clamp, smooth } from './config.js';

export const isRoadLine = (i) => i % ROAD_EVERY === 0;

/**
 * A street grid with 3 x 3 blocks of buildings, a few parks, and real sample developers placed by contribution total.
 * grid[j * N + i]: 0 road, 1 building plot, 2 park.
 */
export function generateCity(N) {
  const rnd = mulberry32(20260707);
  const gauss = () => {
    let u = 0;
    while (u === 0) u = rnd();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rnd());
  };
  const half = (N - 1) / 2;
  const lots = [];
  const lotIndex = new Map();
  const grid = new Uint8Array(N * N);
  const parks = [];
  for (let i = 0; i < N; i++) {
    for (let j = 0; j < N; j++) {
      if (isRoadLine(i) || isRoadLine(j)) continue;
      const r = Math.hypot(i - half, j - half) / (N / 2);
      // The middle plot of a block is sometimes a small park.
      if (i % ROAD_EVERY === 2 && j % ROAD_EVERY === 2 && rnd() < 0.09) { grid[j * N + i] = 2; parks.push({ x: (i - half) * LOT, z: (j - half) * LOT }); continue; }
      grid[j * N + i] = 1;
      const core = Math.exp(-r * r * 5);
      let total = Math.exp(Math.log(95) + 1.1 * gauss()) * (1 + core * 3.2);
      total *= 1 - 0.5 * smooth(clamp((r - 0.7) / 0.5, 0, 1));
      total = Math.round(clamp(total, 0, 7000));
      const H = heightFor(total);
      const fp = () => Math.min(8.4, 5.6 + rnd() * 1.8 + Math.min(1.1, H / 110));
      lots.push({ i, j, x: (i - half) * LOT, z: (j - half) * LOT, total, H, w: fp(), d: fp(), r, seed: rnd(), delay: clamp(r * 0.55 + rnd() * 0.22, 0, 1), dev: null });
      lotIndex.set(i * 1000 + j, lots.length - 1);
    }
  }

  // Place the cached sample developers: each takes the free lot whose simulated total is closest to the real one.
  const free = new Set(lots.keys());
  for (const dev of [...sample.developers].sort((a, b) => b.total - a.total)) {
    let best = -1;
    let gap = Infinity;
    for (const k of free) {
      const g = Math.abs(lots[k].total - dev.total);
      if (g < gap) { gap = g; best = k; }
    }
    if (best < 0) break;
    free.delete(best);
    const l = lots[best];
    l.dev = { login: dev.login };
    l.total = dev.total;
    l.H = heightFor(dev.total);
    l.w = Math.min(8.4, 6.6 + Math.min(1.8, l.H / 110));
    l.d = l.w;
    grid[l.j * N + l.i] = 1;
  }

  // Street trees along the kerbs (seeded, so every visitor sees the same city).
  const trees = [];
  const tr = mulberry32(5);
  for (let r = 0; r < N; r += ROAD_EVERY) {
    const c = (r - half) * LOT;
    for (let k = 0; k < N; k++) {
      const s = (k - half) * LOT;
      if (isRoadLine(k)) continue;
      for (const side of [-1, 1]) {
        if (tr() < 0.5) { trees.push({ x: c + side * 8.6, z: s, s: 0.8 + tr() * 0.5 }); }
        if (tr() < 0.5) { trees.push({ x: s, z: c + side * 8.6, s: 0.8 + tr() * 0.5 }); }
      }
    }
  }
  for (const p of parks) {
    for (let t = 0; t < 7; t++) trees.push({ x: p.x + (tr() - 0.5) * 11, z: p.z + (tr() - 0.5) * 11, s: 0.9 + tr() * 0.7 });
  }

  const sortedTotals = lots.map((l) => l.total).sort((a, b) => a - b);
  const tallest = lots.reduce((m, l) => (l.H > m.H ? l : m), lots[0]);
  return { lots, lotIndex, half, grid, parks, trees, sortedTotals, tallest, devCount: lots.filter((l) => l.dev).length };
}

/** Deterministic plot for a visitor's tower: the middle plot of a block, two plots from the road it is approached along. */
export function pickHeroLot(login, N) {
  const half = (N - 1) / 2;
  const h = hashString(login.toLowerCase());
  const span = N * 0.28;
  const cands = [];
  for (let i = 2; i < N - 2; i++) if (i % ROAD_EVERY === 2 && Math.abs(i - half) < span) cands.push(i);
  const js = [];
  for (let j = 2; j < N - 2; j++) if (!isRoadLine(j) && Math.abs(j - half) < span * 1.2) js.push(j);
  const i = cands[h % cands.length];
  const j = js[(h >>> 9) % js.length];
  return { i, j, x: (i - half) * LOT, z: (j - half) * LOT, side: 1 };
}

export { MAJOR_EVERY };

export const SIDEWALK_WIDTH = 3.0; // metres of pavement between the kerb (7 m from the road centre) and the buildings

/**
 * Raised pavement as boxes: one slab along each side of every block, and a square at every junction corner.
 * Each slab is [centreX, centreZ, lengthX, lengthZ]. Also returns the walkable segments for pedestrians.
 */
export function sidewalkSlabs(N) {
  const half = (N - 1) / 2;
  const slabs = [];
  const walks = [];
  const near = LOT / 2;                 // kerb distance from the road centre
  const far = near + SIDEWALK_WIDTH;    // building side of the pavement
  const mid = (near + far) / 2;
  const blockLen = ROAD_EVERY * LOT;
  for (let a = 0; a < N; a += ROAD_EVERY) {
    for (let b = 0; b < N; b += ROAD_EVERY) {
      const cx = (a - half) * LOT, cz = (b - half) * LOT;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) slabs.push([cx + sx * mid, cz + sz * mid, SIDEWALK_WIDTH, SIDEWALK_WIDTH]);
      // Sides of the block that starts at this junction, running toward +x and +z.
      if (b + ROAD_EVERY < N) {
        const len = blockLen - 2 * far;
        const centre = cz + blockLen / 2;
        for (const sx of [-1, 1]) { slabs.push([cx + sx * mid, centre, SIDEWALK_WIDTH, len]); walks.push({ axis: 0, c: cx + sx * mid, s0: cz + far, len }); }
      }
      if (a + ROAD_EVERY < N) {
        const len = blockLen - 2 * far;
        const centre = cx + blockLen / 2;
        for (const sz of [-1, 1]) { slabs.push([centre, cz + sz * mid, len, SIDEWALK_WIDTH]); walks.push({ axis: 1, c: cz + sz * mid, s0: cx + far, len }); }
      }
    }
  }
  return { slabs, walks };
}
