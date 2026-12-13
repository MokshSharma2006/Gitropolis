// People walking along the pavements. Pure JavaScript, shared by the Babylon.js city and the A-Frame VR city.
import { mulberry32 } from './config.js';

const JACKETS = [[0.75, 0.2, 0.18], [0.15, 0.3, 0.55], [0.85, 0.85, 0.82], [0.12, 0.12, 0.14], [0.2, 0.45, 0.3], [0.9, 0.62, 0.15], [0.45, 0.3, 0.5], [0.55, 0.55, 0.58]];

/** One walker per pavement segment (or fewer): they stroll to the end of the block side, turn round and come back. */
export function createPedestrians(walks, { density = 1, seed = 23 } = {}) {
  const rnd = mulberry32(seed);
  const people = [];
  for (const w of walks) {
    if (rnd() > density) continue;
    people.push({ w, u: rnd() * w.len, dir: rnd() < 0.5 ? 1 : -1, speed: 1.1 + rnd() * 0.6, lat: (rnd() - 0.5) * 1.6, phase: rnd() * 6.28 });
  }
  const count = people.length;
  const dyn = new Float32Array(count * 4); // x, z, heading, walk phase
  const info = new Float32Array(count * 4); // jacket colour rgb, seed
  people.forEach((p, i) => { info.set([...JACKETS[Math.floor(rnd() * JACKETS.length)], rnd()], i * 4); });

  function step(dt) {
    for (let i = 0; i < count; i++) {
      const p = people[i];
      p.u += p.dir * p.speed * dt;
      if (p.u > p.w.len) { p.u = p.w.len; p.dir = -1; }
      if (p.u < 0) { p.u = 0; p.dir = 1; }
      p.phase += p.speed * dt * 4.2;
      const s = p.w.s0 + p.u;
      if (p.w.axis === 0) { dyn[i * 4] = p.w.c + p.lat; dyn[i * 4 + 1] = s; dyn[i * 4 + 2] = p.dir > 0 ? 0 : Math.PI; } else { dyn[i * 4] = s; dyn[i * 4 + 1] = p.w.c + p.lat; dyn[i * 4 + 2] = p.dir > 0 ? Math.PI / 2 : -Math.PI / 2; }
      dyn[i * 4 + 3] = p.phase;
    }
  }
  step(0);
  return { count, dyn, info, step };
}
