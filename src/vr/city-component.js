// A-Frame component that builds the Gitropolis city with three.js (the engine A-Frame is built on).
// It shares the city data, the traffic simulation, the prop geometry and the fragment shaders with the Babylon.js site.
import { generateCity, sidewalkSlabs } from '../scene/city-data.js';
import { createPedestrians } from '../scene/pedestrians.js';
import { LOT, ROAD_EVERY, capHeight, clamp, smooth, SCALE } from '../scene/config.js';
import { FRAGMENTS } from '../scene/shaders.js';
import { createTraffic } from '../scene/traffic-sim.js';
import { carGeometry, lampGeometry, signalGeometry, treeGeometry, slabGeometry, pedestrianGeometry } from '../scene/props.js';
import { animate } from 'animejs';

const THREE = AFRAME.THREE;
const rgb = (hex) => { const n = parseInt(hex.slice(1), 16); return new THREE.Vector3((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255); };
const FLOOR_COLORS = ['#15261c', '#14532d', '#16a34a', '#4ade80', '#dcfce7'];

const ROT = /* glsl */ `vec3 rotY(vec3 v, float h){ float c = cos(h), s = sin(h); return vec3(v.x * c + v.z * s, v.y, -v.x * s + v.z * c); }`;

const BUILDING_VERT = /* glsl */ `
attribute vec3 aOffset; attribute vec3 aSize; attribute vec4 aMeta;
uniform float uRise;
varying vec2 vUv; varying vec3 vNormal; varying vec3 vSize; varying vec4 vMeta; varying vec3 vWorld; varying float vDist;
void main(){
  float r = clamp((uRise * 1.7 - aMeta.y) / 0.7, 0.0, 1.0);
  float k = 1.0 - pow(1.0 - r, 3.0);
  vec3 p = vec3(position.x * aSize.x, position.y * aSize.y * k, position.z * aSize.z);
  vec3 world = p + aOffset;
  vSize = vec3(aSize.x, aSize.y * k, aSize.z);
  vUv = abs(normal.y) > 0.5 ? position.xz + 0.5 : vec2(abs(normal.x) > 0.5 ? position.z + 0.5 : position.x + 0.5, position.y);
  vNormal = normal; vMeta = aMeta; vWorld = world;
  vec4 mv = viewMatrix * vec4(world, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const GROUND_VERT = /* glsl */ `
varying vec3 vWorld; varying vec3 groundView;
void main(){
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  groundView = (viewMatrix * w).xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const CAR_VERT = ROT + /* glsl */ `
attribute float aPart; attribute vec4 aDyn; attribute vec3 aColor; attribute vec3 aDim;
varying vec3 vNormal; varying float vPart; varying vec3 vColor; varying float vBrake; varying float vDist; varying float vY;
void main(){
  vec3 p = rotY(position * aDim, aDyn.z);
  vec3 world = p + vec3(aDyn.x, 0.0, aDyn.y);
  vNormal = rotY(normal, aDyn.z); vPart = aPart; vColor = aColor; vBrake = aDyn.w; vY = position.y;
  vec4 mv = viewMatrix * vec4(world, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const PROP_VERT = ROT + /* glsl */ `
attribute float aPart; attribute vec4 aPos; attribute vec4 aInfo;
uniform float uKind;
varying vec3 vNormal; varying float vPart; varying vec4 vInfo; varying float vDist; varying vec3 vWorld;
void main(){
  vec3 p = position;
  if (uKind > 1.5 && uKind < 2.5) p *= aPos.w;
  if (uKind > 3.5 && uKind < 4.5) p = position * aInfo.xyz;
  if (uKind > 4.5 && aPart > 2.5) p.z += sin(aPos.w) * 0.3 * sign(position.x);
  vec3 world = rotY(p, aPos.z) + vec3(aPos.x, 0.0, aPos.y);
  if (uKind < 3.5 || uKind > 4.5) world.y += 0.18;
  vNormal = rotY(normal, aPos.z); vPart = aPart; vInfo = aInfo; vWorld = world;
  vec4 mv = viewMatrix * vec4(world, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

/** Build an instanced mesh from plain geometry arrays plus per-instance attributes. */
function instancedMesh(geo, instanceAttrs, count, material) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(geo.positions, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(geo.normals, 3));
  g.setAttribute('aPart', new THREE.Float32BufferAttribute(geo.parts, 1));
  g.setIndex(geo.indices);
  const attrs = {};
  for (const [name, [arr, size, dynamic]] of Object.entries(instanceAttrs)) {
    const a = new THREE.InstancedBufferAttribute(arr, size);
    if (dynamic) a.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute(name, a);
    attrs[name] = a;
  }
  g.instanceCount = count;
  const mesh = new THREE.Mesh(g, material);
  mesh.frustumCulled = false;
  return { mesh, attrs };
}

AFRAME.registerComponent('gitropolis-city', {
  schema: { size: { default: 45 } },

  init() {
    const N = this.data.size;
    const data = generateCity(N);
    const { lots, lotIndex, half, grid, trees } = data;
    const M = lots.length;
    const offsets = new Float32Array(M * 3), sizes = new Float32Array(M * 3), base = new Float32Array(M * 3), metas = new Float32Array(M * 4);
    lots.forEach((l, k) => {
      offsets.set([l.x, 0, l.z], k * 3);
      sizes.set([l.w, l.H, l.d], k * 3);
      base.set([l.w, l.H, l.d], k * 3);
      metas.set([l.seed * 10, l.delay, clamp(l.H / 120, 0, 1), l.dev ? 1 : 0], k * 4);
    });

    const box = new THREE.BoxGeometry(1, 1, 1);
    box.translate(0, 0.5, 0);
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = box.index;
    geo.setAttribute('position', box.attributes.position);
    geo.setAttribute('normal', box.attributes.normal);
    geo.setAttribute('aOffset', new THREE.InstancedBufferAttribute(offsets, 3));
    const sizeAttr = new THREE.InstancedBufferAttribute(sizes, 3);
    sizeAttr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aSize', sizeAttr);
    geo.setAttribute('aMeta', new THREE.InstancedBufferAttribute(metas, 4));
    geo.instanceCount = M;

    const fog = { uFogColor: { value: rgb('#10202c') }, uFogDensity: { value: 0.0021 } };
    const U = { uTime: { value: 0 }, uRise: { value: 0 }, uScan: { value: new THREE.Vector4() }, uHero: { value: new THREE.Vector3() } };
    const buildings = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      vertexShader: BUILDING_VERT, fragmentShader: FRAGMENTS.building, side: THREE.DoubleSide,
      uniforms: { ...fog, uTime: U.uTime, uRise: U.uRise, uScan: U.uScan, uScanColor: { value: rgb('#22c55e') } },
    }));
    buildings.frustumCulled = false;

    // Lots texture: the ground shader reads it to draw roads, kerbs and parks.
    const lotData = new Uint8Array(N * N * 4);
    for (let k = 0; k < N * N; k++) lotData[k * 4] = grid[k];
    const lotTex = new THREE.DataTexture(lotData, N, N, THREE.RGBAFormat);
    lotTex.magFilter = THREE.NearestFilter;
    lotTex.minFilter = THREE.NearestFilter;
    lotTex.needsUpdate = true;
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(6000, 6000).rotateX(-Math.PI / 2),
      new THREE.ShaderMaterial({
        vertexShader: GROUND_VERT, fragmentShader: FRAGMENTS.ground,
        uniforms: { ...fog, uTime: U.uTime, uLots: { value: lotTex }, uN: { value: N }, uLot: { value: LOT }, uHero: U.uHero, uGreen: { value: rgb('#22c55e') } },
      }),
    );
    ground.position.y = -0.02;

    // Cars driven by the shared traffic simulation.
    const traffic = createTraffic(N, { perLane: 5 });
    const carMat = new THREE.ShaderMaterial({ vertexShader: CAR_VERT, fragmentShader: FRAGMENTS.car, side: THREE.DoubleSide, uniforms: { ...fog } });
    const cars = instancedMesh(carGeometry(), { aDyn: [traffic.dyn, 4, true], aColor: [traffic.colours, 3, false], aDim: [traffic.dims, 3, false] }, traffic.count, carMat);

    const propMat = (kind) => new THREE.ShaderMaterial({ vertexShader: PROP_VERT, fragmentShader: FRAGMENTS.prop, side: THREE.DoubleSide, uniforms: { ...fog, uTime: U.uTime, uKind: { value: kind } } });
    const lampPos = [];
    for (let r = 0; r < N; r += ROAD_EVERY) {
      const c = (r - half) * LOT;
      for (let k = 0; k < N; k++) {
        if (k % ROAD_EVERY === 0) continue;
        const s = (k - half) * LOT;
        for (const side of [-1, 1]) { lampPos.push(c + side * 7.6, s, side > 0 ? Math.PI : 0, 1); lampPos.push(s, c + side * 7.6, side * (Math.PI / 2), 1); }
      }
    }
    const lamps = instancedMesh(lampGeometry(), { aPos: [new Float32Array(lampPos), 4, false], aInfo: [new Float32Array(lampPos.length), 4, false] }, lampPos.length / 4, propMat(0));
    const sigPos = [], sigInfo = [];
    for (let a = 0; a < N; a += ROAD_EVERY) {
      for (let b = 0; b < N; b += ROAD_EVERY) {
        const cx = (a - half) * LOT, cz = (b - half) * LOT;
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
          sigPos.push(cx + sx * 8.5, cz + sz * 8.5, sz > 0 ? Math.PI : 0, 1); sigInfo.push(0, 0, 0, 0);
          sigPos.push(cx + sx * 8.5, cz + sz * 8.5, sx > 0 ? -Math.PI / 2 : Math.PI / 2, 1); sigInfo.push(0, 1, 0, 0);
        }
      }
    }
    const signals = instancedMesh(signalGeometry(), { aPos: [new Float32Array(sigPos), 4, false], aInfo: [new Float32Array(sigInfo), 4, false] }, sigPos.length / 4, propMat(1));
    const treePos = [], treeInfo = [];
    for (const t of trees) { treePos.push(t.x, t.z, 0, t.s); treeInfo.push((t.x * 0.013 + t.z * 0.007) % 1, 0, 0, 0); }
    const treeMesh = instancedMesh(treeGeometry(), { aPos: [new Float32Array(treePos), 4, false], aInfo: [new Float32Array(treeInfo), 4, false] }, trees.length, propMat(2));

    // Raised pavements and the people on them.
    const { slabs, walks } = sidewalkSlabs(N);
    const slabPos = new Float32Array(slabs.length * 4), slabInfo = new Float32Array(slabs.length * 4);
    slabs.forEach(([cx, cz, sx, sz], i) => { slabPos.set([cx, cz, 0, 0], i * 4); slabInfo.set([sx, 0.18, sz, 0], i * 4); });
    const slabMesh = instancedMesh(slabGeometry(), { aPos: [slabPos, 4, false], aInfo: [slabInfo, 4, false] }, slabs.length, propMat(4));
    const peds = createPedestrians(walks, { density: 0.6 });
    const pedMesh = instancedMesh(pedestrianGeometry(), { aPos: [peds.dyn, 4, true], aInfo: [peds.info, 4, false] }, peds.count, propMat(5));

    // Stars
    const sp = new Float32Array(400 * 3);
    for (let i = 0; i < 400; i++) {
      const th = Math.random() * Math.PI * 2, ph = Math.acos(0.1 + Math.random() * 0.9);
      sp.set([Math.sin(ph) * Math.cos(th) * 1800, Math.cos(ph) * 1800, Math.sin(ph) * Math.sin(th) * 1800], i * 3);
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    const stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xd2dcff, size: 2, sizeAttenuation: false, fog: false, depthWrite: false }));
    stars.frustumCulled = false;

    const group = new THREE.Group();
    group.add(ground, buildings, cars.mesh, lamps.mesh, signals.mesh, treeMesh.mesh, slabMesh.mesh, pedMesh.mesh, stars);
    this.el.object3D.add(group);

    // The visitor's tower, built from the same weekly floors as on the main site.
    const tower = new THREE.Group();
    tower.visible = false;
    group.add(tower);
    const basic = (hex, extra = {}) => new THREE.MeshBasicMaterial({ color: new THREE.Color(hex), fog: false, ...extra });
    const floorMats = FLOOR_COLORS.map((c) => basic(c));
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 3.4, 420, 20, 1, true), basic('#22c55e', { transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    beam.visible = false;
    group.add(beam);
    let floors = [];
    let hero = null;
    const heroLight = { v: 0 };

    const api = {
      N, lots, uniforms: U, group, tower, hero: () => hero,
      applyHero: (h) => {
        sizes.set(base);
        if (h) {
          const k = lotIndex.get(h.i * 1000 + h.j);
          for (let n = 0; n < M; n++) {
            const d = Math.hypot(lots[n].x - h.x, lots[n].z - h.z);
            if (d > 140 * SCALE) continue;
            sizes[n * 3 + 1] = Math.min(base[n * 3 + 1], capHeight(h.H, d));
          }
          if (k !== undefined) { sizes[k * 3] = 0; sizes[k * 3 + 1] = 0; sizes[k * 3 + 2] = 0; }
        }
        sizeAttr.needsUpdate = true;
      },
      showTower(h, weeks) {
        hero = h;
        h.w = clamp(7.4 + h.H / 45, 8, 9.8);
        tower.clear();
        const max = Math.max(1, ...weeks);
        const slot = (h.H - 0.8) / weeks.length;
        const core = new THREE.Mesh(new THREE.BoxGeometry(h.w * 0.9, h.H, h.w * 0.9), basic('#06101a'));
        core.position.y = h.H / 2;
        const plinth = new THREE.Mesh(new THREE.BoxGeometry(h.w + 2.2, 0.8, h.w + 2.2), basic('#1b2a3a'));
        plinth.position.y = 0.4;
        tower.add(core, plinth);
        floors = weeks.map((w, i) => {
          const lvl = w === 0 ? 0 : 1 + Math.min(3, Math.floor((w / max) * 3.999));
          const m = new THREE.Mesh(new THREE.BoxGeometry(h.w, slot * 0.86, h.w), floorMats[lvl]);
          m.position.y = 0.8 + i * slot + (slot * 0.86) / 2;
          m.scale.y = 0.0001;
          tower.add(m);
          return m;
        });
        const crown = new THREE.Mesh(new THREE.ConeGeometry(h.w * 0.62, 3.2, 4), basic('#86efac'));
        crown.position.y = h.H + 1.6;
        crown.rotation.y = Math.PI / 4;
        tower.add(crown);
        tower.position.set(h.x, 0, h.z);
        tower.visible = true;
        beam.position.set(h.x, h.H + 210, h.z);
        beam.visible = true;
        U.uHero.value.set(h.x, h.z, 0);
        const g = { v: 0 };
        animate(g, {
          v: 1, duration: 3800, ease: 'outCubic',
          onUpdate: () => floors.forEach((f, i) => { f.scale.y = smooth(clamp(g.v * floors.length * 1.15 - i, 0, 1)) || 0.0001; }),
        });
        animate(beam.material, { opacity: [0, 0.35], duration: 1800, delay: 2200, ease: 'outQuad' });
        animate(heroLight, { v: 1, duration: 2400, delay: 1500, ease: 'outQuad', onUpdate: () => { U.uHero.value.z = heroLight.v; } });
        const scan = { r: 0, a: 1 };
        animate(scan, { r: [0, 190 * SCALE], a: [1, 0], duration: 3600, delay: 2400, ease: 'outQuad', onUpdate: () => U.uScan.value.set(h.x, h.z, scan.r, scan.a) });
      },
      hideTower() { tower.visible = false; beam.visible = false; hero = null; U.uHero.value.z = 0; U.uScan.value.w = 0; api.applyHero(null); },
    };
    this.api = api;
    this.traffic = traffic;
    this.carAttr = cars.attrs.aDyn;
    this.peds = peds;
    this.pedAttr = pedMesh.attrs.aPos;
    animate(U.uRise, { value: [0, 1], duration: 3600, ease: 'outCubic' });
  },

  tick(time, dt) {
    if (!this.api) return;
    const t = time / 1000;
    this.api.uniforms.uTime.value = t;
    this.traffic.step(Math.min(dt, 50) / 1000, t);
    this.carAttr.needsUpdate = true;
    this.peds.step(Math.min(dt, 50) / 1000);
    this.pedAttr.needsUpdate = true;
  },
});
