import { Vector3 } from '@babylonjs/core/Maths/math';
import { clamp } from './config.js';

/** Centripetal Catmull-Rom through uneven points, resampled by arc length. */
export function buildPolyline(pts, perSeg = 36) {
  const P = [pts[0].scale(2).subtract(pts[1]), ...pts, pts[pts.length - 1].scale(2).subtract(pts[pts.length - 2])];
  const out = [];
  for (let i = 1; i < P.length - 2; i++) {
    const [p0, p1, p2, p3] = [P[i - 1], P[i], P[i + 1], P[i + 2]];
    const t0 = 0;
    const t1 = t0 + Math.sqrt(Vector3.Distance(p0, p1));
    const t2 = t1 + Math.sqrt(Vector3.Distance(p1, p2));
    const t3 = t2 + Math.sqrt(Vector3.Distance(p2, p3));
    for (let s = 0; s < perSeg; s++) {
      const t = t1 + ((t2 - t1) * s) / perSeg;
      const m = (a, b, ta, tb, tt) => a.scale((tb - tt) / (tb - ta)).add(b.scale((tt - ta) / (tb - ta)));
      const A1 = m(p0, p1, t0, t1, t), A2 = m(p1, p2, t1, t2, t), A3 = m(p2, p3, t2, t3, t);
      const B1 = m(A1, A2, t0, t2, t), B2 = m(A2, A3, t1, t3, t);
      out.push(m(B1, B2, t1, t2, t));
    }
  }
  out.push(pts[pts.length - 1].clone());
  const len = [0];
  for (let i = 1; i < out.length; i++) len.push(len[i - 1] + Vector3.Distance(out[i], out[i - 1]));
  return { pts: out, len, total: len[len.length - 1] };
}

export function sampleLine(line, u, outPos, outTan) {
  const target = clamp(u, 0, 1) * line.total;
  let lo = 0, hi = line.len.length - 1;
  while (lo < hi - 1) { const m = (lo + hi) >> 1; if (line.len[m] <= target) lo = m; else hi = m; }
  const span = Math.max(1e-6, line.len[hi] - line.len[lo]);
  const f = (target - line.len[lo]) / span;
  Vector3.LerpToRef(line.pts[lo], line.pts[hi], f, outPos);
  outTan.copyFrom(line.pts[hi]).subtractInPlace(line.pts[Math.max(0, lo - 1)]).normalize();
}

