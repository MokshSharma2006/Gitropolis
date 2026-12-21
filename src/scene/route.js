import { LOT, SCALE, capHeight, hashString, smooth, lerp, clamp } from './config.js';

export const airfieldZ = (n) => (-n * LOT) / 2 - 450;
export const runwayY = 2.48;
export const phases = [
  'Hangar 01',
  'Takeoff',
  'Climbing',
  'Scanning districts',
  'Tower located',
  'In orbit',
];
const tau = 2 * Math.PI;

// Fly a broad S along the side opposite the target, then join a descending arc
// on its tangent. The airport and map use exactly the same world coordinates.
export function searchRoute(hero, n) {
  const edge = (n * LOT) / 2,
    start = airfieldZ(n),
    seed = hashString(hero.login.toLowerCase());
  const side = hero.x ? -Math.sign(hero.x) : seed % 2 ? 1 : -1;
  const wing = side * edge,
    bend = 0.57 + (0.12 * (seed % 997)) / 996;
  const pts = [
    [0, runwayY, start],
    [0, runwayY, start + 90],
    [0, runwayY, start + 145],
    [0, 7, start + 179],
    [0, 32, start + 239],
    [wing * 0.055, 92, start + 360],
    [wing * 0.25, 135, -edge * 0.92],
    [wing * bend, 158, -edge * 0.52],
    [wing * 0.45, 179, -edge * 0.17],
    [wing * 0.23, 181, edge * 0.13],
    [wing * 0.49, 158, edge * 0.47],
    [wing * 0.56, 160, edge * 0.7],
    [wing * 0.45, 177, edge * 0.86],
  ];
  const last = pts.at(-1),
    dx = last[0] - hero.x,
    dz = last[2] - hero.z;
  const approach = 96,
    R = 60,
    Y = Math.max(hero.H + 14, 48);
  const entry = Math.atan2(dz, dx) + side * Math.acos(approach / Math.hypot(dx, dz));
  const turns = 0.76;
  const arcIndex = pts.length;
  for (let i = 0; i <= 22; i++) {
    const t = i / 22,
      angle = entry + side * tau * turns * t;
    const r = lerp(approach, R, smooth(t));
    const y = lerp(Math.max(154, Y), Y, smooth(t));
    pts.push([hero.x + r * Math.cos(angle), y, hero.z + r * Math.sin(angle)]);
  }
  return { pts, arcIndex, dir: side, R, Y, theta: entry + side * tau * turns };
}

// Distance, not elapsed time, determines location on the smoothed route.
// Quadratic runway acceleration, constant cruise and a gentle slowdown into orbit.
export function schedule(line, arcIndex, segments) {
  const arc = line.len[arcIndex * segments];
  const cruise = arc / 10.6,
    taxi = 3.6,
    wait = 1.35;
  const turn = wait + taxi / 2 + arc / cruise;
  const end = turn + (2 * (line.total - arc)) / (cruise + 12);
  return { arc, cruise, taxi, wait, turn, end, total: line.total, scanStart: line.len[segments * 6] };
}
export function progressAt(plan, seconds) {
  const { wait, taxi, cruise, turn, end, arc, total, scanStart } = plan;
  const t = Math.max(0, seconds - wait),
    u = clamp((seconds - turn) / (end - turn), 0, 1);
  const distance =
    seconds >= turn
      ? arc + (end - turn) * (cruise * u + (12 - cruise) * u * u * 0.5)
      : cruise * (t < taxi ? (t * t) / (2 * taxi) : t - taxi * 0.5);
  const phase =
    seconds >= end
      ? 5
      : seconds >= turn
        ? 4
        : distance >= scanStart
          ? 3
          : distance > 155
            ? 2
            : distance > 18
              ? 1
              : 0;
  const sector =
    phase < 3 ? -1 : phase > 3 ? 3 : Math.floor((3 * (distance - scanStart)) / (arc - scanStart));
  return {
    phase,
    sector,
    distance: Math.min(distance, total),
    arcProgress: u,
    ratio: clamp(distance / total, 0, 1),
  };
}

// Raise the flight gently before any high roof in its corridor, then remeasure
// the curve so the camera and navigation display still use the same distance.
export function clearRoofs(line, lots, hero) {
  const { pts, len } = line;
  const lift = new Float32Array(pts.length);
  const buffer = 16,
    ramp = 190;
  for (const l of lots) {
    if (l.H < 30) continue;
    const d = Math.hypot(l.x - hero.x, l.z - hero.z);
    const roof = d > 140 * SCALE ? l.H : Math.min(l.H, capHeight(hero.H, d));
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i],
        rise = roof + buffer - p.y;
      if (rise <= 0 || Math.abs(l.x - p.x) > 18 || Math.abs(l.z - p.z) > 18) continue;
      for (let k = i; k >= 0 && len[i] - len[k] < ramp; k--) {
        lift[k] = Math.max(lift[k], rise * smooth(1 - (len[i] - len[k]) / ramp));
      }
      for (let k = i + 1; k < pts.length && len[k] - len[i] < ramp; k++) {
        lift[k] = Math.max(lift[k], rise * smooth(1 - (len[k] - len[i]) / ramp));
      }
    }
  }
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i],
      prev = pts[i - 1];
    p.y = Math.max(runwayY, p.y + lift[i]);
    len[i] = len[i - 1] + Math.hypot(p.x - prev.x, p.y - prev.y, p.z - prev.z);
  }
  line.total = len.at(-1);
}
