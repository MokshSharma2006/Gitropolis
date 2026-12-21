import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import { Color3 } from '@babylonjs/core/Maths/math';
import { airfieldZ } from './route.js';

// Bake the apron, markings, trusses and thousands of small details into a
// single vertex-coloured mesh. Only the two hangar doors need separate draws.
export function airport(scene, n) {
  const z0 = airfieldZ(n);
  const mat = new ShaderMaterial(
    'airfield',
    scene,
    {
      vertexSource:
        'precision highp float; attribute vec3 position; attribute vec4 color; varying vec4 vColor; uniform mat4 worldViewProjection; void main(){vColor=color; gl_Position=worldViewProjection*vec4(position,1.0);}',
      fragmentSource: 'precision highp float; varying vec4 vColor; void main(){gl_FragColor=vColor;}',
    },
    { attributes: ['position', 'color'], uniforms: ['worldViewProjection'] },
  );
  mat.backFaceCulling = false;
  const steel = '#405272',
    dark = '#162239',
    slate = '#273854',
    ice = '#b6edff',
    teal = '#58ffc9',
    amber = '#ffb743',
    white = '#edfaff';
  function batch(name, build) {
    const positions = [],
      colors = [],
      indices = [];
    function box(x, y, z, w, h, d, color, bright = false) {
      const c = Color3.FromHexString(color);
      const corners = [
        [-1, -1, -1],
        [1, -1, -1],
        [1, 1, -1],
        [-1, 1, -1],
        [-1, -1, 1],
        [1, -1, 1],
        [1, 1, 1],
        [-1, 1, 1],
      ];
      const faces = [
        [0, 1, 2, 3],
        [4, 5, 6, 7],
        [0, 4, 7, 3],
        [1, 5, 6, 2],
        [0, 1, 5, 4],
        [3, 2, 6, 7],
      ];
      faces.forEach((f, j) => {
        const i = positions.length / 3,
          k = bright ? 1 : [0.87, 0.77, 0.65, 0.71, 0.48, 1][j];
        for (const v of f) {
          const [a, b, e] = corners[v];
          positions.push(x + (a * w) / 2, y + (b * h) / 2, z + (e * d) / 2);
          colors.push(k * c.r, k * c.g, k * c.b, 1);
        }
        indices.push(i, i + 1, i + 2, i, i + 2, i + 3);
      });
    }
    build(box);
    const m = new Mesh(name, scene),
      data = new VertexData();
    data.positions = positions;
    data.indices = indices;
    data.colors = colors;
    data.applyToMesh(m);
    m.material = mat;
    m.position.z = z0;
    m.renderingGroupId = 1;
    m.isPickable = false;
    return m;
  }
  const structure = batch('Gitropolis airfield', (b) => {
    b(0, -0.12, 119, 235, 0.3, 332, dark);
    b(0, 0.074, 117, 35, 0.04, 300, '#34415b');
    b(0, 17.5, -6, 46, 1, 63, dark);
    b(0, 15.5, 24, 45, 4, 1, slate);
    b(0, 13.6, 23.4, 32, 0.17, 0.2, teal, true);
    for (const s of [-1, 1]) {
      b(s * 22, 8.5, -6, 1, 17, 62, slate);
      b(s * 19, 7, 24, 8, 14, 1, steel);
      for (let j = -33; j <= 23; j += 7) {
        b(s * 21, 8, j, 1.2, 16, 1.1, dark);
        b(s * 20.35, 8, j, 0.09, 12, 0.17, ice, true);
        b(s * 11, 16, j, 22, 1.1, 0.8, steel);
        b(s * 9, 15.38, j, 9, 0.08, 0.45, white, true);
        b(s * 20.8, 1.1, j, 1.8, 2.2, 1.9, amber);
        b(s * 20.8, 1.1, j, 1.9, 0.65, 2, dark);
      }
      for (let i = -20; i < 24; i += 4) {
        b(s * 8, 0.12, i, 0.32, 0.04, 2, amber, true);
        b(s * 13, 0.12, i, 0.33, 0.05, 0.65, teal, true);
      }
      b(s * 14, 0.12, 142, 0.26, 0.04, 235, white, true);
      for (let z = 29; z < 262; z += 8) {
        b(s * 15, 0.23, z, 0.35, 0.28, 0.65, z > 226 ? amber : ice, true);
        b(s * 18, 0.17, z, 0.6, 0.21, 0.4, '#508eff', true);
      }
      for (let i = 0; i < 6; i++) b(s * (3 + i * 1.75), 0.12, 43, 1, 0.05, 13, white, true);
      for (let z = 72; z < 222; z += 48) b(s * 10, 0.12, z, 3, 0.05, 12, white, true);
      for (let j = 0; j < 3; j++) {
        const z = 60 + j * 69;
        b(s * 65, 6, z, 46, 12, 45, slate);
        b(s * 65, 12.35, z, 48, 0.7, 47, steel);
        b(s * 65, 10, z - 22.7, 44, 0.5, 0.4, ice, true);
        for (let k = -16; k <= 16; k += 8) b(s * 65 + k, 4.5, z - 22.7, 7, 8, 0.4, dark);
        b(s * 65, 13, z, 1, 0.8, 1, '#ff5757', true);
      }
    }
    for (let z = 30; z < 254; z += 15) b(0, 0.13, z, 0.52, 0.05, 7, white, true);
    b(0, 0.12, 8, 0.18, 0.04, 38, amber, true);
    // Control tower
    b(-34, 14, 107, 7, 28, 8, steel);
    for (const [y, w, h, c] of [
      [26, 15, 2, slate],
      [28, 14, 2, teal],
      [30, 16, 2, steel],
      [32, 9, 2, dark],
      [35, 0.5, 7, white],
      [39, 1, 1, '#ff5151'],
    ])
      b(-34, y, 107, w, h, w, c, true);
    // Segmented illuminated bay number over the exit.
    for (const x of [1.8, 0, -2.4]) b(x, 15.35, 23.38, 0.25, 2.15, 0.12, white, true);
    for (const y of [14.28, 16.42]) b(0.9, y, 23.38, 2, 0.23, 0.12, white, true);
  });
  const doors = [-1, 1].map((s) =>
    batch('Hangar door', (b) => {
      b(0, 6.8, 24, 15, 13.4, 0.65, steel);
      for (let y = 1; y < 13; y += 1.2) b(0, y, 23.6, 15, 0.16, 0.2, slate);
      b(-s * 7.14, 6.8, 23.42, 0.25, 13, 0.15, teal, true);
      b(0, 4, 23.42, 14, 0.32, 0.2, amber, true);
      for (let x = -5; x <= 5; x += 2.5) b(x, 9, 23.4, 2, 1, 0.25, ice, true);
    }),
  );
  return {
    get active() {
      return structure.isEnabled();
    },
    show(open) {
      structure.setEnabled(true);
      doors.forEach((door, i) => {
        door.setEnabled(true);
        door.position.x = (i ? 1 : -1) * (7.5 + open * 15.1);
      });
    },
    hide() {
      for (const m of [structure, ...doors]) m.setEnabled(false);
    },
  };
}
