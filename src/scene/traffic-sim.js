// A small traffic simulation: cars follow each other (Intelligent Driver Model) and stop at red lights.
// Pure JavaScript with no engine code, so the Babylon.js city and the A-Frame VR city both use it.
import { LOT, ROAD_EVERY, MAJOR_EVERY, mulberry32 } from './config.js';

export const CYCLE = 30; // seconds for a full signal cycle
const ROAD_HALF = LOT / 2; // half the road width: 7 m
const STOP_BEFORE = ROAD_HALF + 3.6; // front bumper stops this far from the middle of the junction

/** Signal colour for traffic travelling along `axis` (0 = along z, 1 = along x): 0 red, 1 yellow, 2 green. */
export function signalState(axis, t) {
  const p = (((t + (axis === 1 ? CYCLE / 2 : 0)) % CYCLE) + CYCLE) % CYCLE;
  if (p < 13) return 2;
  if (p < 15) return 1;
  return 0;
}

const PALETTE = [
  [0.92, 0.93, 0.95], [0.92, 0.93, 0.95], [0.08, 0.08, 0.09], [0.08, 0.08, 0.09], [0.55, 0.57, 0.6], [0.55, 0.57, 0.6],
  [0.35, 0.37, 0.4], [0.62, 0.1, 0.1], [0.1, 0.22, 0.5], [0.12, 0.35, 0.22], [0.9, 0.7, 0.05], // last is the taxi yellow
];

export function createTraffic(N, { perLane = 8, seed = 11 } = {}) {
  const rnd = mulberry32(seed);
  const half = (N - 1) / 2;
  const E = (N * LOT) / 2 + 40; // cars run a little past the edge of the city, then loop
  const L = 2 * E;
  const roads = [];
  for (let r = 0; r < N; r += ROAD_EVERY) roads.push({ line: r, c: (r - half) * LOT, major: r % MAJOR_EVERY === 0 });
  const crossings = roads.map((r) => r.c);

  const lanes = [];
  const lateral = [2.3, 5.3]; // lane centres from the middle of the road
  for (const axis of [0, 1]) {
    for (const road of roads) {
      for (const dir of [1, -1]) {
        for (const off of lateral) lanes.push({ axis, c: road.c, dir, off: dir * off, cars: [] });
      }
    }
  }

  const cars = [];
  for (const lane of lanes) {
    const n = perLane + (rnd() < 0.5 ? 1 : 0);
    for (let k = 0; k < n; k++) {
      const roll = rnd();
      const type = roll < 0.07 ? 'bus' : roll < 0.2 ? 'van' : roll < 0.3 ? 'taxi' : 'car';
      const dims = type === 'bus' ? [1.35, 1.9, 2.5] : type === 'van' ? [1.1, 1.4, 1.3] : [1, 1, 1];
      const len = 4.4 * dims[2];
      const colour = type === 'taxi' ? PALETTE[10] : type === 'bus' ? [0.75, 0.2, 0.15] : PALETTE[Math.floor(rnd() * 10)];
      const car = {
        lane, q: ((k + rnd() * 0.6) / n) * L, v: 6 + rnd() * 6, v0: 11 + rnd() * 5, len, dims, colour, heading: 0, x: 0, z: 0, brake: 0, seed: rnd(),
      };
      lane.cars.push(car);
      cars.push(car);
    }
    lane.cars.sort((a, b) => a.q - b.q);
  }

  const count = cars.length;
  const dyn = new Float32Array(count * 4); // x, z, heading, brake
  const colours = new Float32Array(count * 3);
  const dims = new Float32Array(count * 3);
  cars.forEach((c, i) => { colours.set(c.colour, i * 3); dims.set(c.dims, i * 3); });
  const index = new Map(cars.map((c, i) => [c, i]));

  const A = 2.6, B = 3.6, S0 = 2.4, TH = 1.3; // IDM: comfortable acceleration, braking, minimum gap, time headway

  function step(dt, t) {
    for (const lane of lanes) {
      const list = lane.cars;
      const sig = signalState(lane.axis, t);
      // Travel coordinate q grows in the direction of travel; the junctions sit at qk.
      const qks = crossings.map((c) => (lane.dir > 0 ? c + E : E - c)).sort((a, b) => a - b);
      for (let n = list.length - 1; n >= 0; n--) {
        const car = list[n];
        const leader = list[(n + 1) % list.length];
        let gap = 1e9;
        let dv = 0;
        if (leader !== car) {
          let d = leader.q - car.q;
          if (d <= 0) d += L;
          gap = d - (leader.len + car.len) / 2;
          dv = car.v - leader.v;
        }
        // Next stop line ahead.
        const front = car.q + car.len / 2;
        let stopGap = 1e9;
        for (const qk of qks) {
          const line = qk - STOP_BEFORE;
          if (line >= front - 0.2) {
            const ahead = line - front;
            const brakeDist = (car.v * car.v) / (2 * B);
            if (sig === 0 || (sig === 1 && ahead > brakeDist + 2)) stopGap = ahead;
            break;
          }
        }
        let g = gap;
        let dvEff = dv;
        if (stopGap < gap) { g = stopGap; dvEff = car.v; }
        g = Math.max(0.1, g);
        const sStar = S0 + Math.max(0, car.v * TH + (car.v * dvEff) / (2 * Math.sqrt(A * B)));
        const acc = A * (1 - Math.pow(car.v / car.v0, 4) - (sStar / g) * (sStar / g));
        const v = Math.max(0, car.v + acc * dt);
        car.brake = acc < -1.2 || (v < 0.4 && g < 12) ? 1 : 0;
        car.v = v;
        car.q += v * dt;
        if (car.q > L) car.q -= L;
      }
      list.sort((a, b) => a.q - b.q);
    }
    for (const car of cars) {
      const lane = car.lane;
      const s = lane.dir > 0 ? car.q - E : E - car.q;
      if (lane.axis === 0) { car.x = lane.c + lane.off; car.z = s; car.heading = lane.dir > 0 ? 0 : Math.PI; } else { car.z = lane.c + lane.off; car.x = s; car.heading = lane.dir > 0 ? Math.PI / 2 : -Math.PI / 2; }
      const i = index.get(car);
      dyn[i * 4] = car.x; dyn[i * 4 + 1] = car.z; dyn[i * 4 + 2] = car.heading; dyn[i * 4 + 3] = car.brake;
    }
  }

  // Warm the simulation up so the first frame already has queues at the lights.
  for (let t = 0; t < 40; t += 0.25) step(0.25, t);

  return { count, dyn, colours, dims, cars, step, roads, crossings };
}
