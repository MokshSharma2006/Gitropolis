// The flight path to a visitor's tower, as plain numbers so any engine can use it.
import { LOT, SCALE, lerp, smooth, capHeight } from './config.js';

/**
 * Control points for one flight: down an avenue between the towers, then a rising spiral around the tower.
 * Returns { pts: [[x, y, z], ...], dir, R, Y, theta } where dir/R/Y/theta describe the final orbit.
 */
export function flightPlan(hero) {
  const side = hero.side;
  const R0 = 2 * LOT;
  const th0 = side > 0 ? Math.PI : 0;
  const dir = side > 0 ? -1 : 1;
  const x0 = hero.x - side * R0;
  const z0 = hero.z;
  const base = Math.max(14, 0.45 * hero.H);
  const Rl = 22 * SCALE;
  const Hl = Math.max(hero.H + 9, base + 24);
  const pts = [];
  const zs = [-440, -320, -220, -140, -90, -52, -22].map((v) => v * SCALE);
  const ys = [155, 100, 60, 36, 24, 18, 15];
  zs.forEach((dz, i) => {
    const weave = Math.sin(i * 1.35 + hero.x * 0.01) * 15 * SCALE * Math.max(0, 1 - i / 5);
    pts.push([x0 + weave, ys[i], z0 + dz]);
  });
  pts.push([x0, 15, z0]);
  const steps = 22;
  const turns = 1.15;
  for (let k = 1; k <= steps; k++) {
    const a = k / steps;
    const th = th0 + dir * turns * Math.PI * 2 * a;
    const r = R0 + (Rl - R0) * Math.pow(a, 0.7);
    const y = Math.max(lerp(15, Hl, smooth(a)), capHeight(hero.H, r) + 6);
    pts.push([hero.x + Math.cos(th) * r, y, hero.z + Math.sin(th) * r]);
  }
  return { pts, dir, R: Rl, Y: Hl, theta: th0 + dir * turns * Math.PI * 2 };
}
