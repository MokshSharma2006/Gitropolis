// Hand-built low-poly geometry for cars, street lamps, traffic signals, trees and roof masts.
// Plain arrays (positions, normals, part ids, indices), so both Babylon.js and three.js can use them.
// Each vertex carries a "part" number that the shaders turn into paint, glass, lights and so on.

function builder() {
  const positions = [], normals = [], parts = [], indices = [];
  const FACES = [
    [[1, 0, 0], [[1, -1, -1], [1, 1, -1], [1, 1, 1], [1, -1, 1]]],
    [[-1, 0, 0], [[-1, -1, 1], [-1, 1, 1], [-1, 1, -1], [-1, -1, -1]]],
    [[0, 1, 0], [[-1, 1, -1], [-1, 1, 1], [1, 1, 1], [1, 1, -1]]],
    [[0, -1, 0], [[-1, -1, 1], [-1, -1, -1], [1, -1, -1], [1, -1, 1]]],
    [[0, 0, 1], [[1, -1, 1], [1, 1, 1], [-1, 1, 1], [-1, -1, 1]]],
    [[0, 0, -1], [[-1, -1, -1], [-1, 1, -1], [1, 1, -1], [1, -1, -1]]],
  ];
  return {
    box(cx, cy, cz, sx, sy, sz, part) {
      for (const [n, quad] of FACES) {
        const base = positions.length / 3;
        for (const [x, y, z] of quad) { positions.push(cx + (x * sx) / 2, cy + (y * sy) / 2, cz + (z * sz) / 2); normals.push(...n); parts.push(part); }
        indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
      }
    },
    tri(a, b, c, part) {
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const l = Math.hypot(...n) || 1; n = n.map((q) => q / l);
      const base = positions.length / 3;
      for (const p of [a, b, c]) { positions.push(...p); normals.push(...n); parts.push(part); }
      indices.push(base, base + 1, base + 2);
    },
    done: () => ({ positions, normals, parts, indices }),
  };
}

/** A hatchback-sized car, 4.4 m long, nose toward +z. Parts: 1 paint, 2 glass, 3 tyres, 4 headlights, 5 tail lights. */
export function carGeometry() {
  const b = builder();
  b.box(0, 0.62, 0, 1.9, 0.55, 4.4, 1);
  b.box(0, 1.1, -0.2, 1.6, 0.5, 2.3, 2);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(sx * 0.97, 0.31, sz * 1.45, 0.26, 0.62, 0.62, 3);
  for (const sx of [-1, 1]) { b.box(sx * 0.62, 0.66, 2.2, 0.45, 0.18, 0.08, 4); b.box(sx * 0.62, 0.66, -2.2, 0.45, 0.18, 0.08, 5); }
  return b.done();
}

/** A street lamp: pole, arm and head reaching toward local +x. Parts: 1 metal, 2 lamp. */
export function lampGeometry() {
  const b = builder();
  b.box(0, 3.5, 0, 0.2, 7, 0.2, 1);
  b.box(0.8, 6.95, 0, 1.6, 0.12, 0.12, 1);
  b.box(1.5, 6.85, 0, 0.9, 0.16, 0.4, 2);
  return b.done();
}

/** A traffic signal facing local +z. Parts: 1 pole, 2 housing, 3 red, 4 amber, 5 green lens. */
export function signalGeometry() {
  const b = builder();
  b.box(0, 2.6, 0, 0.16, 5.2, 0.16, 1);
  b.box(0, 5.4, 0, 0.5, 1.3, 0.4, 2);
  b.box(0, 5.8, 0.21, 0.28, 0.28, 0.06, 3);
  b.box(0, 5.4, 0.21, 0.28, 0.28, 0.06, 4);
  b.box(0, 5.0, 0.21, 0.28, 0.28, 0.06, 5);
  return b.done();
}

/** A tree: trunk and a low-poly crown. Parts: 1 trunk, 2 leaves. */
export function treeGeometry() {
  const b = builder();
  b.box(0, 1.2, 0, 0.35, 2.4, 0.35, 1);
  const t = (1 + Math.sqrt(5)) / 2;
  const raw = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]];
  const F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  const k = 2.0 / Math.hypot(1, t);
  const V = raw.map(([x, y, z]) => [x * k * 1.05, 4.0 + y * k * 0.95, z * k * 1.05]);
  for (const [a, c, d] of F) b.tri(V[a], V[c], V[d], 2);
  return b.done();
}

/** A roof mast with an aviation light. Parts: 1 mast, 2 light. */
export function mastGeometry() {
  const b = builder();
  b.box(0, 2, 0, 0.25, 4, 0.25, 1);
  b.box(0, 4.1, 0, 0.6, 0.5, 0.6, 2);
  return b.done();
}

/** A unit box from y = 0 to 1, scaled per instance. Used for pavement slabs. */
export function slabGeometry() {
  const b = builder();
  b.box(0, 0.5, 0, 1, 1, 1, 1);
  return b.done();
}

/** A pedestrian about 1.75 m tall facing +z. Parts: 1 jacket, 2 skin, 3 legs (these swing as the figure walks). */
export function pedestrianGeometry() {
  const b = builder();
  for (const sx of [-1, 1]) b.box(sx * 0.12, 0.43, 0, 0.17, 0.86, 0.2, 3);
  b.box(0, 1.2, 0, 0.46, 0.68, 0.26, 1);
  b.box(0, 1.62, 0, 0.2, 0.23, 0.2, 2);
  return b.done();
}
