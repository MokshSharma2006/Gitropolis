import { describe, it, expect } from 'vitest';
import { Vector3 } from '@babylonjs/core/Maths/math';
import { clearRoofs, searchRoute, progressAt, airfieldZ, schedule, runwayY } from '../src/scene/route.js';
import { generateCity, pickHeroLot } from '../src/scene/city-data.js';
import { buildPolyline } from '../src/scene/curve.js';
import { capHeight, SCALE } from '../src/scene/config.js';

function plan(n, login, H, lots = generateCity(n).lots) {
  const hero = { login, H, ...pickHeroLot(login, n) };
  const route = searchRoute(hero, n);
  const line = buildPolyline(
    route.pts.map((p) => new Vector3(...p)),
    36,
  );
  clearRoofs(line, lots, hero);
  return { route, hero, line, timing: schedule(line, route.arcIndex, 36) };
}
describe.each([45, 61])('flight on %i lots per side', (n) => {
  it('departs from runway 01, scans three sectors, and ends over the correct tower', () => {
    const { route, line, timing, hero } = plan(n, 'MokshSharma2006', 70);
    expect(route.pts[0]).toEqual([0, runwayY, airfieldZ(n)]);
    expect(route.pts[2][0]).toBe(0);
    expect(route.pts[7][0] * route.pts[7][0]).toBeGreaterThan(100 ** 2);
    expect(progressAt(timing, 1).distance).toBe(0);
    let prev = 0;
    const phases = new Set(),
      sectors = new Set();
    for (let t = 0; t < timing.end + 0.1; t += 0.05) {
      const p = progressAt(timing, t);
      expect(p.ratio).toBeGreaterThanOrEqual(prev);
      prev = p.ratio;
      phases.add(p.phase);
      if (p.phase === 3) sectors.add(p.sector);
    }
    expect([...phases]).toEqual([0, 1, 2, 3, 4, 5]);
    expect([...sectors]).toEqual([0, 1, 2]);
    expect(progressAt(timing, timing.end).ratio).toBeCloseTo(1);
    const last = line.pts.at(-1);
    expect(Math.hypot(last.x - hero.x, last.z - hero.z)).toBeCloseTo(route.R);
    expect(last.y).toBeGreaterThan(hero.H);
    expect(timing.end).toBeGreaterThan(16);
    expect(timing.end).toBeLessThan(24);
  });
  it('varies the search by username, ignoring letter case', () => {
    const make = (login) => plan(n, login, 50).route.pts;
    expect(make('octocat')).toEqual(make('Octocat'));
    expect(make('octocat')).not.toEqual(make('torvalds'));
  });
  it('clears nearby roofs for small and tall profiles', () => {
    const { lots } = generateCity(n);
    let clearance = Infinity,
      where;
    for (let i = 0; i < 36; i++) {
      const { hero, line } = plan(n, 'pilot' + i, [9, 50, 150, 200][i % 4], lots);
      expect(line.pts.at(-1).y).toBeCloseTo(Math.max(hero.H + 14, 48));
      for (const lot of lots) {
        const d = Math.hypot(lot.x - hero.x, lot.z - hero.z);
        const roof = d > 140 * SCALE ? lot.H : Math.min(lot.H, capHeight(hero.H, d));
        for (let k = 180; k < line.pts.length; k += 2) {
          const p = line.pts[k];
          if (Math.abs(lot.x - p.x) > 11 || Math.abs(lot.z - p.z) > 11) continue;
          if (p.y - roof < clearance) {
            clearance = p.y - roof;
            where = { i, k, roof, x: p.x, y: p.y, z: p.z };
          }
        }
      }
    }
    expect(clearance, JSON.stringify(where)).toBeGreaterThan(4);
  });
});
