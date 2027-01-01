// The city (Babylon.js): real street grid with cars, lamps, signals and trees, thousands of buildings,
// a scroll-driven roam through the streets, an explore mode, and the visitor's tower (see flight.js).
import { themes, themeId } from '../themes.js';
import { Engine } from '@babylonjs/core/Engines/engine';
import '@babylonjs/core/Engines/Extensions/engine.dynamicBuffer';
import { Constants } from '@babylonjs/core/Engines/constants';
import { Scene } from '@babylonjs/core/scene';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { Vector3, Vector4, Color3, Color4, Matrix } from '@babylonjs/core/Maths/math';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Material } from '@babylonjs/core/Materials/material';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { CreateGround } from '@babylonjs/core/Meshes/Builders/groundBuilder';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder';
import { DefaultRenderingPipeline } from '@babylonjs/core/PostProcesses/RenderPipeline/Pipelines/defaultRenderingPipeline';
import '@babylonjs/core/Rendering/depthRendererSceneComponent';
import '@babylonjs/core/Culling/ray';
import { animate } from 'animejs';
import { registerShaders } from './shaders.js';
import {
  LOT,
  ROAD_EVERY,
  MAJOR_EVERY,
  SCALE,
  heightFor,
  mulberry32,
  clamp,
  lerp,
  smooth,
  capHeight,
} from './config.js';
import { generateCity, pickHeroLot, isRoadLine, sidewalkSlabs } from './city-data.js';
import { createPedestrians } from './pedestrians.js';
import { createTraffic } from './traffic-sim.js';
import {
  carGeometry,
  lampGeometry,
  signalGeometry,
  treeGeometry,
  mastGeometry,
  slabGeometry,
  pedestrianGeometry,
} from './props.js';
import { buildPolyline, sampleLine } from './curve.js';
import { createFlight } from './flight.js';

const hex = (h) => Color3.FromHexString(h);
const PALETTE = { fog: '#10202c', green: '#22c55e' };

export function createCity(canvas, { lowPower = false, reducedMotion = false } = {}) {
  registerShaders();
  const N = lowPower ? 45 : 61;
  const engine = new Engine(canvas, !lowPower, {
    powerPreference: 'high-performance',
    stencil: false,
    preserveDrawingBuffer: false,
  });
  // Babylon can fall back to WebGL 1. The city shaders require WebGL 2.
  if (engine.webGLVersion < 2) {
    engine.dispose();
    throw new Error('WebGL 2 unavailable');
  }
  let pixelRatio = Math.min(window.devicePixelRatio || 1, lowPower ? 1.5 : 1.75);
  engine.setHardwareScalingLevel(1 / pixelRatio);

  const scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  scene.clearColor = new Color4(0.04, 0.07, 0.1, 1);
  scene.skipPointerMovePicking = true;
  scene.setRenderingAutoClearDepthStencil(1, false);
  scene.setRenderingAutoClearDepthStencil(2, false);

  const camera = new FreeCamera('cam', new Vector3(200, 100, 200), scene);
  camera.minZ = 0.4;
  camera.maxZ = 5000;
  camera.fov = (52 * Math.PI) / 180;

  const fogColor = hex(PALETTE.fog);
  const fogDensity = lowPower ? 0.0026 : 0.00185;
  const rise = { value: 0 };
  const uniforms = { scan: new Vector4(0, 0, 0, 0), hero: new Vector3(0, 0, 0) };
  const live = []; // materials that need the clock every frame

  function makeShader(
    name,
    {
      shader = name,
      attributes,
      uniforms: names = [],
      samplers = [],
      additive = false,
      fog = false,
      time: wantTime = false,
    } = {},
  ) {
    const m = new ShaderMaterial(
      name,
      scene,
      { vertex: shader, fragment: shader },
      {
        attributes,
        uniforms: [
          ...names,
          'world',
          'view',
          'viewProjection',
          'worldViewProjection',
          'uTime',
          'uFogColor',
          'uFogDensity',
        ],
        samplers,
      },
    );
    m.backFaceCulling = false;
    if (additive) {
      m.alphaMode = Constants.ALPHA_ONEONE;
      m.needAlphaBlending = () => true;
      m.disableDepthWrite = true;
    }
    if (fog) {
      m.setColor3('uFogColor', fogColor);
      m.setFloat('uFogDensity', fogDensity);
    }
    if (wantTime) live.push(m);
    return m;
  }

  /* ------------------------------------------------------------- lights (for the plane) */
  const hemi = new HemisphericLight('hemi', new Vector3(0, 1, 0), scene);
  hemi.diffuse = hex('#cfdcff');
  hemi.groundColor = hex('#1c2a38');
  hemi.intensity = 1.15;
  const rim = new DirectionalLight('rim', new Vector3(0.6, -0.6, 0.5), scene);
  rim.diffuse = hex('#ffd2a0');
  rim.intensity = 1.7;

  /* ---------------------------------------------------------------- sky */
  const sky = CreateSphere('sky', { diameter: 4000, segments: 16 }, scene);
  const skyMat = makeShader('sky', {
    attributes: ['position'],
    uniforms: ['uZenith', 'uMid', 'uHorizon', 'uGlow'],
    fog: true,
  });
  skyMat.setColor3('uZenith', hex('#050b16'));
  skyMat.setColor3('uMid', hex('#0b1a2b'));
  skyMat.setColor3('uHorizon', hex('#1b3345'));
  skyMat.setColor3('uGlow', hex('#ff9a55'));
  skyMat.disableDepthWrite = true;
  sky.material = skyMat;
  sky.infiniteDistance = true;
  sky.renderingGroupId = 0;
  sky.isPickable = false;

  const starCount = lowPower ? 250 : 500;
  const sp = [],
    ss = [],
    stw = [];
  const rs = mulberry32(7);
  for (let i = 0; i < starCount; i++) {
    const th = rs() * Math.PI * 2;
    const ph = Math.acos(0.1 + rs() * 0.9);
    sp.push(Math.sin(ph) * Math.cos(th) * 1800, Math.cos(ph) * 1800, Math.sin(ph) * Math.sin(th) * 1800);
    ss.push(0.8 + rs() * 1.4);
    stw.push(rs() * 2);
  }
  const stars = new Mesh('stars', scene);
  const svd = new VertexData();
  svd.positions = sp;
  svd.indices = Array.from({ length: starCount }, (_, i) => i);
  svd.applyToMesh(stars);
  stars.setVerticesData('aSize', ss, false, 1);
  stars.setVerticesData('aTw', stw, false, 1);
  const starMat = makeShader('stars', {
    attributes: ['position', 'aSize', 'aTw'],
    uniforms: ['uScale'],
    additive: true,
    time: true,
  });
  starMat.fillMode = Material.PointListDrawMode;
  starMat.setFloat('uScale', pixelRatio);
  stars.material = starMat;
  stars.infiniteDistance = true;
  stars.alwaysSelectAsActiveMesh = true;
  stars.renderingGroupId = 0;

  /* ----------------------------------------------------- the street grid and its lots */
  const data = generateCity(N);
  const { lots, lotIndex, half, grid, parks, trees, sortedTotals, tallest, devCount } = data;
  const M = lots.length;

  const lotTex = new Uint8Array(N * N * 4);
  for (let k = 0; k < N * N; k++) lotTex[k * 4] = grid[k];
  const lotTexture = RawTexture.CreateRGBATexture(
    lotTex,
    N,
    N,
    scene,
    false,
    false,
    Texture.NEAREST_SAMPLINGMODE,
  );
  lotTexture.wrapU = Texture.CLAMP_ADDRESSMODE;
  lotTexture.wrapV = Texture.CLAMP_ADDRESSMODE;

  const ground = CreateGround('ground', { width: 6000, height: 6000, subdivisions: 1 }, scene);
  const groundMat = makeShader('ground', {
    attributes: ['position'],
    uniforms: ['uN', 'uLot', 'uHero', 'uGreen'],
    samplers: ['uLots'],
    fog: true,
    time: true,
  });
  groundMat.setFloat('uN', N);
  groundMat.setFloat('uLot', LOT);
  groundMat.setColor3('uGreen', hex(PALETTE.green));
  groundMat.setTexture('uLots', lotTexture);
  ground.material = groundMat;
  ground.renderingGroupId = 1;
  ground.isPickable = false;

  /* ---------------------------------------------------------- buildings */
  const offsets = new Float32Array(M * 3);
  const sizes = new Float32Array(M * 3);
  const metas = new Float32Array(M * 4);
  const baseSizes = new Float32Array(M * 3);
  lots.forEach((l, k) => {
    offsets.set([l.x, 0, l.z], k * 3);
    sizes.set([l.w, l.H, l.d], k * 3);
    baseSizes.set([l.w, l.H, l.d], k * 3);
    metas.set([l.seed * 10, l.delay, clamp(l.H / 120, 0, 1), l.dev ? 1 : 0], k * 4);
  });

  const instanced = (mesh, kind, arr, size, updatable = false) => {
    const vb = new VertexBuffer(engine, arr, kind, updatable, false, size, true, 0, size);
    mesh.setVerticesBuffer(vb);
    return vb;
  };

  const buildings = CreateBox('buildings', { size: 1 }, scene);
  buildings.bakeTransformIntoVertices(Matrix.Translation(0, 0.5, 0)); // base at y = 0, top at y = 1
  instanced(buildings, 'aOffset', offsets, 3);
  const sizeBuffer = instanced(buildings, 'aSize', sizes, 3, true);
  instanced(buildings, 'aMeta', metas, 4);
  buildings.forcedInstanceCount = M;
  buildings.alwaysSelectAsActiveMesh = true;
  buildings.renderingGroupId = 1;
  buildings.isPickable = false;
  const bMat = makeShader('building', {
    attributes: ['position', 'normal', 'aOffset', 'aSize', 'aMeta'],
    uniforms: ['uRise', 'uScan', 'uScanColor', 'uWindows'],
    fog: true,
    time: true,
  });
  bMat.setColor3('uScanColor', hex(PALETTE.green));
  buildings.material = bMat;

  /* -------------------------------------------- props: instanced meshes with their own geometry */
  function propMesh(name, geo, attrs, count, shaderOpts, kind) {
    const mesh = new Mesh(name, scene);
    const vd = new VertexData();
    vd.positions = geo.positions;
    vd.normals = geo.normals;
    vd.indices = geo.indices;
    vd.applyToMesh(mesh);
    mesh.setVerticesData('aPart', geo.parts, false, 1);
    const buffers = {};
    for (const [kindName, [arr, size, updatable]] of Object.entries(attrs))
      buffers[kindName] = instanced(mesh, kindName, arr, size, updatable);
    mesh.forcedInstanceCount = count;
    mesh.alwaysSelectAsActiveMesh = true;
    mesh.renderingGroupId = 1;
    mesh.isPickable = false;
    const mat = makeShader(name, { fog: true, time: true, ...shaderOpts });
    if (kind !== undefined) mat.setFloat('uKind', kind);
    mesh.material = mat;
    return { mesh, buffers };
  }

  // Cars: driven by the traffic simulation, uploaded every frame.
  const traffic = createTraffic(N, { perLane: lowPower ? 5 : 8 });
  const cars = propMesh(
    'cars',
    carGeometry(),
    { aDyn: [traffic.dyn, 4, true], aColor: [traffic.colours, 3, false], aDim: [traffic.dims, 3, false] },
    traffic.count,
    { shader: 'car', attributes: ['position', 'normal', 'aPart', 'aDyn', 'aColor', 'aDim'] },
  );

  const propOpts = {
    shader: 'prop',
    attributes: ['position', 'normal', 'aPart', 'aPos', 'aInfo'],
    uniforms: ['uKind'],
  };

  // Street lamps on both kerbs of every road.
  const lampPos = [];
  for (let r = 0; r < N; r += ROAD_EVERY) {
    const c = (r - half) * LOT;
    for (let k = 0; k < N; k++) {
      if (isRoadLine(k)) continue;
      const s = (k - half) * LOT;
      for (const side of [-1, 1]) {
        lampPos.push(c + side * 7.6, s, side > 0 ? Math.PI : 0, 1); // road along z
        lampPos.push(s, c + side * 7.6, side * (Math.PI / 2), 1); // road along x
      }
    }
  }
  const lampCount = lampPos.length / 4;
  propMesh(
    'lamps',
    lampGeometry(),
    { aPos: [new Float32Array(lampPos), 4, false], aInfo: [new Float32Array(lampCount * 4), 4, false] },
    lampCount,
    propOpts,
    0,
  );

  // Traffic signals at every junction: one head per axis on each corner.
  const sigPos = [],
    sigInfo = [];
  for (let a = 0; a < N; a += ROAD_EVERY) {
    for (let b = 0; b < N; b += ROAD_EVERY) {
      const cx = (a - half) * LOT,
        cz = (b - half) * LOT;
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          sigPos.push(cx + sx * 8.5, cz + sz * 8.5, sz > 0 ? Math.PI : 0, 1);
          sigInfo.push(0, 0, 0, 0); // axis 0: traffic along z
          sigPos.push(cx + sx * 8.5, cz + sz * 8.5, sx > 0 ? -Math.PI / 2 : Math.PI / 2, 1);
          sigInfo.push(0, 1, 0, 0); // axis 1: traffic along x
        }
      }
    }
  }
  propMesh(
    'signals',
    signalGeometry(),
    { aPos: [new Float32Array(sigPos), 4, false], aInfo: [new Float32Array(sigInfo), 4, false] },
    sigPos.length / 4,
    propOpts,
    1,
  );

  // Trees along the kerbs and in the parks.
  const treePos = [],
    treeInfo = [];
  for (const t of trees) {
    treePos.push(t.x, t.z, 0, t.s);
    treeInfo.push(Math.random() * 0 + ((t.x * 0.013 + t.z * 0.007) % 1), 0, 0, 0);
  }
  propMesh(
    'trees',
    treeGeometry(),
    { aPos: [new Float32Array(treePos), 4, false], aInfo: [new Float32Array(treeInfo), 4, false] },
    trees.length,
    propOpts,
    2,
  );

  // Aviation masts on the tallest roofs.
  const mastIdx = [];
  lots.forEach((l, k) => {
    if (l.H > 78) mastIdx.push(k);
  });
  const mastPos = new Float32Array(mastIdx.length * 4);
  const mastInfo = new Float32Array(mastIdx.length * 4);
  mastIdx.forEach((k, n) => {
    mastPos.set([lots[k].x, lots[k].z, 0, 1], n * 4);
    mastInfo.set([lots[k].seed, 0, 0, lots[k].H], n * 4);
  });
  const masts = propMesh(
    'masts',
    mastGeometry(),
    { aPos: [mastPos, 4, false], aInfo: [mastInfo, 4, true] },
    mastIdx.length,
    propOpts,
    3,
  );

  // Raised pavements along every block, and people walking on them.
  const { slabs, walks } = sidewalkSlabs(N);
  const slabPos = new Float32Array(slabs.length * 4),
    slabInfo = new Float32Array(slabs.length * 4);
  slabs.forEach(([cx, cz, sx, sz], i) => {
    slabPos.set([cx, cz, 0, 0], i * 4);
    slabInfo.set([sx, 0.18, sz, 0], i * 4);
  });
  propMesh(
    'slabs',
    slabGeometry(),
    { aPos: [slabPos, 4, false], aInfo: [slabInfo, 4, false] },
    slabs.length,
    propOpts,
    4,
  );
  const peds = createPedestrians(walks, { density: lowPower ? 0.5 : 1 });
  const pedMesh = propMesh(
    'people',
    pedestrianGeometry(),
    { aPos: [peds.dyn, 4, true], aInfo: [peds.info, 4, false] },
    peds.count,
    propOpts,
    5,
  );

  /* --------------------------------------------------- post-processing */
  let pipeline = null;
  if (!lowPower) {
    pipeline = new DefaultRenderingPipeline('fx', false, scene, [camera]);
    pipeline.imageProcessingEnabled = false;
    pipeline.fxaaEnabled = false;
    pipeline.bloomEnabled = true;
    pipeline.bloomThreshold = 0.8;
    pipeline.bloomWeight = 0.32;
    pipeline.bloomKernel = 40;
    pipeline.bloomScale = 0.5;
  }

  /* ------------------------------------------------- hero (visitor) lot */
  const weights = { flight: 0, tower: 0, explore: 0 };
  const view = { shift: 1 };
  let mode = 'idle',
    streetMode = false,
    paused = false,
    shot = null;

  function applyHero(hero) {
    sizes.set(baseSizes);
    if (hero) {
      const k = lotIndex.get(hero.i * 1000 + hero.j);
      for (let n = 0; n < M; n++) {
        const l = lots[n];
        const d = Math.hypot(l.x - hero.x, l.z - hero.z);
        if (d > 140 * SCALE) continue;
        sizes[n * 3 + 1] = Math.min(baseSizes[n * 3 + 1], capHeight(hero.H, d));
      }
      if (k !== undefined) {
        sizes[k * 3] = 0;
        sizes[k * 3 + 1] = 0;
        sizes[k * 3 + 2] = 0;
      }
    }
    sizeBuffer.update(sizes);
    mastIdx.forEach((k, n) => {
      mastInfo[n * 4 + 3] = sizes[k * 3 + 1];
    });
    masts.buffers.aInfo.update(mastInfo);
  }

  const getScale = () => engine.getRenderHeight() / (2 * Math.tan(camera.fov / 2));
  const flight = createFlight({ scene, lots, weights, uniforms, N, applyHero, getScale, makeShader });

  /* ------------------------------------------------------------- camera */
  const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
  let scrollP = 0;
  let roamOn = false;
  const R0 = N * LOT * 0.62;
  const pI = new Vector3(),
    lI = new Vector3(),
    pC = new Vector3(),
    lC = new Vector3(),
    pT = new Vector3(),
    lT = new Vector3(),
    pR = new Vector3(),
    lR = new Vector3();
  const camPos = new Vector3(R0, R0 * 0.5, R0);
  const camLook = new Vector3(0, 12, 0);
  let camInit = false;
  const pos = new Vector3(),
    look = new Vector3();
  const UP = new Vector3(0, 1, 0);
  const fwdV = new Vector3(),
    rightV = new Vector3();

  function idlePose(t) {
    // Without roam (the city view), scrolling turns the camera once all the way round the city.
    const th = 0.75 + t * (reducedMotion ? 0 : 0.048) + scrollP * Math.PI * 2 + mouse.x * 0.1;
    if (mode === 'idle') {
      const distance = W < 800 ? 197 : 218;
      pI.set(Math.sin(th) * distance, 166 + mouse.y * 6, Math.cos(th) * distance);
      lI.set(0, 94, 0);
      return;
    }
    const radius = R0 * 0.86;
    pI.set(Math.sin(th) * radius, R0 * 0.38 + mouse.y * 5, Math.cos(th) * radius);
    lI.set(0, 18, 0);
  }

  /* ---- Roam: scrolling the landing page drives the camera down into the streets and along an avenue. */
  const roadA = (8 * Math.round((half - 10) / 8) - half) * LOT; // the avenue we drive along (x)
  const roadB = (8 * Math.round((half + 10) / 8) - half) * LOT; // a cross road we pass (z)
  const edge = (N * LOT) / 2;
  // Overview, a dive to street level, a long straight run down the avenue (kept on the road: x stays within 1 m of the lane), then a climb out.
  const roamPts = [
    new Vector3(Math.sin(0.75) * R0, R0 * 0.46, Math.cos(0.75) * R0),
    new Vector3(roadA + 60, 95, edge * 0.97),
    new Vector3(roadA + 12, 26, edge * 0.8),
  ];
  for (let z = edge * 0.64, k = 0; z > -edge * 0.64; z -= 70, k++)
    roamPts.push(new Vector3(roadA + 3.4 + Math.sin(k * 1.3) * 0.7, 7.8 + Math.cos(k * 1.7) * 0.6, z));
  roamPts.push(
    new Vector3(roadA + 4, 9.5, -edge * 0.72),
    new Vector3(roadA + 14, 24, -edge * 0.8),
    new Vector3(roadA + 70, 75, -edge * 0.97),
    new Vector3(roadA + 210, 135, -edge * 1.2),
  );
  const roamLine = buildPolyline(roamPts, 30);
  const tmpA = new Vector3(),
    tmpB = new Vector3(),
    tmpTan = new Vector3();
  let streetW = 0;

  function roamPose() {
    const u = clamp(scrollP, 0, 1);
    sampleLine(roamLine, u, tmpA, tmpTan);
    sampleLine(roamLine, Math.min(1, u + 0.018), tmpB, tmpTan);
    pR.copyFrom(tmpA);
    streetW = smooth(clamp((60 - tmpA.y) / 48, 0, 1));
    // Looking ahead along the road at street level, back at the skyline when high.
    lR.set(lerp(0, tmpB.x, streetW), lerp(20, tmpB.y - 0.8, streetW), lerp(0, tmpB.z, streetW));
  }

  let W = 1,
    Hh = 1;
  const baseFov = () => (W < 700 ? 62 : 52);
  function resize() {
    W = Math.max(1, canvas.clientWidth || window.innerWidth);
    Hh = Math.max(1, canvas.clientHeight || window.innerHeight);
    engine.setHardwareScalingLevel(1 / pixelRatio);
    engine.resize();
    camera.fov = (baseFov() * Math.PI) / 180;
    starMat.setFloat('uScale', pixelRatio);
  }

  /* ---------------------------------------------------- explore + inspect */
  const R_MAX = N * LOT * 1.2;
  const ex = {
    on: false,
    theta: 0.8,
    phi: 0.7,
    radius: 300,
    target: new Vector3(0, 10, 0),
    tTheta: 0.8,
    tPhi: 0.7,
    tRadius: 300,
    tTarget: new Vector3(0, 10, 0),
  };
  const pE = new Vector3(),
    lE = new Vector3();
  const selMat = new StandardMaterial('sel', scene);
  selMat.disableLighting = true;
  selMat.emissiveColor = hex(PALETTE.green);
  selMat.alpha = 0.3;
  selMat.alphaMode = Constants.ALPHA_ADD;
  selMat.disableDepthWrite = true;
  const sel = CreateBox('sel', { size: 1 }, scene);
  sel.material = selMat;
  sel.renderingGroupId = 2;
  sel.isPickable = false;
  sel.setEnabled(false);

  function explorePose() {
    const cp = Math.cos(ex.phi);
    pE.set(
      ex.target.x + Math.sin(ex.theta) * cp * ex.radius,
      ex.target.y + Math.sin(ex.phi) * ex.radius,
      ex.target.z + Math.cos(ex.theta) * cp * ex.radius,
    );
    lE.copyFrom(ex.target);
  }

  const rayOrigin = new Vector3();
  const rayDir = new Vector3();
  function rayBox(minx, miny, minz, maxx, maxy, maxz) {
    let tmin = 0,
      tmax = Infinity;
    const o = [rayOrigin.x, rayOrigin.y, rayOrigin.z],
      d = [rayDir.x, rayDir.y, rayDir.z];
    const mn = [minx, miny, minz],
      mx = [maxx, maxy, maxz];
    for (let a = 0; a < 3; a++) {
      if (Math.abs(d[a]) < 1e-9) {
        if (o[a] < mn[a] || o[a] > mx[a]) return -1;
        continue;
      }
      let t1 = (mn[a] - o[a]) / d[a],
        t2 = (mx[a] - o[a]) / d[a];
      if (t1 > t2) [t1, t2] = [t2, t1];
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) return -1;
    }
    return tmin;
  }

  function highlight(x, z, w, d, H) {
    sel.setEnabled(true);
    sel.position.set(x, H / 2, z);
    sel.scaling.set(w + 1.2, H + 1.2, d + 1.2);
  }

  function doPick(cx, cy) {
    const rect = canvas.getBoundingClientRect();
    const px = cx - rect.left;
    const py = cy - rect.top;
    const ray = scene.createPickingRay(px, py, Matrix.Identity(), camera);
    rayOrigin.copyFrom(ray.origin);
    rayDir.copyFrom(ray.direction);
    let best = null;
    let bestT = Infinity;
    for (let n = 0; n < M; n++) {
      const h = sizes[n * 3 + 1];
      if (h <= 0) continue;
      const l = lots[n];
      const hw = sizes[n * 3] / 2,
        hd = sizes[n * 3 + 2] / 2;
      const t = rayBox(l.x - hw, 0, l.z - hd, l.x + hw, h, l.z + hd);
      if (t >= 0 && t < bestT) {
        bestT = t;
        best = {
          kind: l.dev ? 'dev' : 'sim',
          index: n,
          x: l.x,
          z: l.z,
          w: sizes[n * 3],
          d: sizes[n * 3 + 2],
          H: h,
          total: l.total,
          login: l.dev?.login || null,
        };
      }
    }
    const hero = flight.state.hero;
    if (hero && flight.state.g > 0.2) {
      const hh = hero.w / 2;
      const t = rayBox(hero.x - hh, 0, hero.z - hh, hero.x + hh, hero.H, hero.z + hh);
      if (t >= 0 && t < bestT) {
        bestT = t;
        best = {
          kind: 'hero',
          x: hero.x,
          z: hero.z,
          w: hero.w,
          d: hero.w,
          H: hero.H,
          total: hero.total,
          login: hero.login,
        };
      }
    }
    if (best) {
      highlight(best.x, best.z, best.w, best.d, best.H);
      ex.tTarget.set(best.x, best.H * 0.5, best.z);
      ex.tRadius = clamp(Math.max(80, best.H * 1.6 + 60), 30, R_MAX);
      best.percentile = best.kind === 'sim' || best.kind === 'dev' ? api.percentileFor(best.total) : null;
    } else sel.setEnabled(false);
    api.onPick?.(best);
  }

  const pointers = new Map();
  let downAt = 0,
    moved = 0,
    lastPinch = 0;
  const pinchDist = () => {
    const [a, b] = [...pointers.values()];
    return Math.hypot(a.x - b.x, a.y - b.y) || 1;
  };
  canvas.addEventListener('pointerdown', (e) => {
    if (!ex.on) return;
    canvas.setPointerCapture?.(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 1) {
      downAt = performance.now();
      moved = 0;
    }
    if (pointers.size === 2) lastPinch = pinchDist();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!ex.on || !pointers.has(e.pointerId)) return;
    const p = pointers.get(e.pointerId);
    const dx = e.clientX - p.x,
      dy = e.clientY - p.y;
    p.x = e.clientX;
    p.y = e.clientY;
    if (pointers.size === 1) {
      moved += Math.abs(dx) + Math.abs(dy);
      ex.tTheta -= dx * 0.005;
      ex.tPhi = clamp(ex.tPhi + dy * 0.004, 0.06, 1.45);
    } else if (pointers.size === 2) {
      const d = pinchDist();
      if (lastPinch) ex.tRadius = clamp((ex.tRadius * lastPinch) / d, 30, R_MAX);
      lastPinch = d;
      moved += 10;
    }
  });
  const release = (e) => {
    if (!pointers.has(e.pointerId)) return;
    const single = pointers.size === 1;
    pointers.delete(e.pointerId);
    lastPinch = 0;
    if (ex.on && single && e.type === 'pointerup' && moved < 6 && performance.now() - downAt < 500)
      doPick(e.clientX, e.clientY);
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener(
    'wheel',
    (e) => {
      if (!ex.on) return;
      e.preventDefault();
      ex.tRadius = clamp(ex.tRadius * Math.exp(e.deltaY * 0.0012), 30, R_MAX);
    },
    { passive: false },
  );

  /* ---------------------------------------------------------------- API */
  const tagWorld = new Vector3();
  const tag = { x: 0, y: 0, visible: false, alt: 0, mode: 'idle' };
  const api = {
    stats: {
      people: peds.count,
      residents: M,
      tallestTotal: tallest.total,
      tallestHeight: Math.round(tallest.H),
      sampleDevelopers: devCount,
      cars: traffic.count,
    },
    view,
    weights,
    onFrame: null,
    onPick: null,
    setScroll(p) {
      scrollP = clamp(p, 0, 1);
    },
    setRoam(on) {
      roamOn = !!on;
    },
    setPointer(nx, ny) {
      mouse.tx = nx;
      mouse.ty = ny;
    },
    percentileFor(total) {
      let lo = 0,
        hi = sortedTotals.length;
      while (lo < hi) {
        const m = (lo + hi) >> 1;
        if (sortedTotals[m] < total) lo = m + 1;
        else hi = m;
      }
      return lo / sortedTotals.length;
    },
    intro() {
      return animate(rise, { value: [0, 1], duration: reducedMotion ? 1 : 1050, ease: 'outCubic' });
    },
    preview() {
      // A lit example tower for the landing page, with the same meshes as the flight.
      const spot = { i: half, j: half, x: 0, z: 0, H: 151, side: 1 };
      const bands = Array.from({ length: 53 }, (_, i) => (i === 52 ? 60 : 19 + ((i * 17) % 24)));
      flight.launch(spot, bands, { reduced: true });
      weights.tower = 0;
      rise.value = 1;
      view.shift = 1;
    },
    async flyTo({ login, total, weeks }) {
      view.shift = 0;
      const spot = pickHeroLot(login, N);
      const hero = { ...spot, H: heightFor(total), login, total };
      api.exitExplore();
      mode = 'flying';
      camInit = false;
      weights.flight = reducedMotion ? 0 : 1;
      weights.tower = 0;
      const arrival = flight.launch(hero, weeks, { reduced: reducedMotion });
      // Draw the new camera immediately, including during a view transition.
      if (!reducedMotion) frame(true);
      await arrival;
      if (flight.state.hero === hero) mode = 'arrived';
      return hero;
    },
    skipFlight() {
      if (mode === 'flying') camInit = false;
      flight.skip();
    },
    pause(value) {
      paused = value;
      if (!value) {
        last = performance.now();
        resize();
      }
    },
    takePhoto(fn) {
      shot = fn;
    },
    sky(palette) {
      const { zenith, mid, edge, glow, windows } = themes[themeId(palette)];
      skyMat.setColor3('uZenith', hex(zenith));
      bMat.setColor3('uWindows', hex(windows));
      skyMat.setColor3('uMid', hex(mid));
      skyMat.setColor3('uHorizon', hex(edge));
      skyMat.setColor3('uGlow', hex(glow));
      const haze = hex(edge).scale(0.72);
      for (const m of [skyMat, ...live]) m.setColor3('uFogColor', haze);
    },
    cameraMode(name) {
      streetMode = name === 'Street';
      if (name === 'Orbit' || streetMode) {
        api.exitExplore();
        scrollP = streetMode ? 0.4 : 0;
        return;
      }
      api.enterExplore();
      const hero = flight.state.hero;
      ex.tTarget.set(hero.x, hero.H * 0.38, hero.z);
      ex.tPhi = name === 'Satellite' ? 1.54 : 0.68;
      ex.tRadius = name === 'Satellite' ? R0 : Math.max(120, hero.H * 2);
      ex.tTheta = name === 'Satellite' ? 0 : 0.85;
    },
    pan(x, z) {
      if (!ex.on) return;
      ex.tTarget.x = clamp(ex.tTarget.x + x * LOT * 2, -edge, edge);
      ex.tTarget.z = clamp(ex.tTarget.z + z * LOT * 2, -edge, edge);
    },
    leaveTower() {
      mode = 'idle';
      animate(weights, {
        flight: 0,
        tower: 0,
        duration: 1600,
        ease: 'inOutCubic',
        onComplete: () => flight.clear(),
      });
    },
    get mode() {
      return mode;
    },
    debugPlane: () => flight.debug(),
    pick: (x, y) => doPick(x, y),
    get exploring() {
      return ex.on;
    },
    enterExplore() {
      if (ex.on || mode === 'flying') return;
      const d = camPos.clone().subtractInPlace(camLook);
      const r = Math.max(30, d.length());
      ex.target.copyFrom(camLook);
      ex.tTarget.copyFrom(camLook);
      ex.radius = ex.tRadius = r;
      ex.theta = ex.tTheta = Math.atan2(d.x, d.z);
      ex.phi = ex.tPhi = clamp(Math.asin(clamp(d.y / r, -1, 1)), 0.06, 1.45);
      ex.on = true;
      animate(weights, { explore: 1, duration: 350, ease: 'outQuad' });
    },
    exitExplore() {
      if (!ex.on) return;
      ex.on = false;
      pointers.clear();
      sel.setEnabled(false);
      animate(weights, { explore: 0, duration: 1200, ease: 'inOutCubic' });
    },
    /** Keyboard control while exploring: rotate, tilt and zoom in steps. */
    nudge(dTheta = 0, dPhi = 0, zoom = 1) {
      if (!ex.on) return;
      ex.tTheta += dTheta;
      ex.tPhi = clamp(ex.tPhi + dPhi, 0.06, 1.45);
      ex.tRadius = clamp(ex.tRadius * zoom, 30, R_MAX);
    },
    /** Aim the explore camera at a point on the ground (used by the minimap). */
    focusAt(x, z, y = 14) {
      if (!ex.on) api.enterExplore();
      ex.tTarget.set(x, y, z);
      ex.tRadius = clamp(Math.min(ex.tRadius, 240), 60, R_MAX);
    },
    /** Static map data for the minimap. */
    getMapData: () => ({
      N,
      lot: LOT,
      half,
      grid,
      lots: lots.map((l) => ({ x: l.x, z: l.z, w: l.w, d: l.d, H: l.H, dev: !!l.dev })),
      parks,
    }),
    /** Live camera and marker positions for the minimap. */
    getMapState: () => ({
      sweeps: flight.state.sweeps,
      line: flight.state.line,
      progress: flight.state.progress,
      heading: flight.state.heading,
      cam: {
        x: camera.position.x,
        z: camera.position.z,
        yaw: Math.atan2(camLook.x - camPos.x, camLook.z - camPos.z),
      },
      plane: flight.plane.isEnabled()
        ? { x: flight.plane.position.x, z: flight.plane.position.z, y: flight.plane.position.y }
        : null,
      hero: flight.state.hero ? { x: flight.state.hero.x, z: flight.state.hero.z } : null,
      mode,
    }),
    resize,
    dispose() {
      engine.dispose();
    },
  };

  /* --------------------------------------------------------- render loop */
  let last = performance.now();
  let frames = 0;
  let acc = 0;
  let degraded = 0;

  function degrade() {
    if (degraded >= 2) return;
    degraded++;
    pipeline?.dispose();
    pipeline = null;
    pixelRatio = Math.min(pixelRatio, degraded === 1 ? 1 : 0.78);
    resize();
  }

  function frame(force = false) {
    if (paused || document.hidden) return;
    if (mode === 'idle' && performance.now() - last < (lowPower ? 48 : 32)) return;
    if (force !== true && lowPower && performance.now() - last < 30) return;
    const now = performance.now();
    const elapsed = (now - last) / 1000;
    const dt = Math.min(0.05, elapsed);
    last = now;
    const t = now / 1000;
    mouse.x += (mouse.tx - mouse.x) * (1 - Math.exp(-dt * 3));
    mouse.y += (mouse.ty - mouse.y) * (1 - Math.exp(-dt * 3));

    for (const m of live) m.setFloat('uTime', t);
    bMat.setFloat('uRise', rise.value);
    bMat.setVector4('uScan', uniforms.scan);
    groundMat.setVector3('uHero', uniforms.hero);

    traffic.step(dt, t);
    cars.buffers.aDyn.update(traffic.dyn);
    peds.step(dt);
    pedMesh.buffers.aPos.update(peds.dyn);

    if (ex.on) {
      const ek = 1 - Math.exp(-dt * 8);
      ex.theta += (ex.tTheta - ex.theta) * ek;
      ex.phi += (ex.tPhi - ex.phi) * ek;
      ex.radius += (ex.tRadius - ex.radius) * ek;
      Vector3.LerpToRef(ex.target, ex.tTarget, ek, ex.target);
    }
    flight.update(dt, t);
    idlePose(t);
    pos.copyFrom(pI);
    look.copyFrom(lI);
    let street = 0;
    if (roamOn && mode === 'idle') {
      roamPose();
      const w = smooth(clamp(scrollP / 0.07, 0, 1));
      Vector3.LerpToRef(pos, pR, w, pos);
      Vector3.LerpToRef(look, lR, w, look);
      street = streetW * w;
    }
    if (weights.flight > 0.001) {
      flight.chasePose(pC, lC, t);
      Vector3.LerpToRef(pos, pC, weights.flight, pos);
      Vector3.LerpToRef(look, lC, weights.flight, look);
    }
    if (weights.tower > 0.001 && flight.towerPose(pT, lT, reducedMotion ? 0 : t, scrollP)) {
      Vector3.LerpToRef(pos, pT, weights.tower, pos);
      Vector3.LerpToRef(look, lT, weights.tower, look);
    }
    if (mode !== 'flying' && weights.explore > 0.001) {
      explorePose();
      Vector3.LerpToRef(pos, pE, weights.explore, pos);
      Vector3.LerpToRef(look, lE, weights.explore, look);
    }
    if (streetMode) {
      roamPose();
      pos.copyFrom(pR);
      look.copyFrom(lR);
      street = streetW;
    }
    if (!camInit || reducedMotion) {
      camPos.copyFrom(pos);
      camLook.copyFrom(look);
      camInit = true;
    }
    const k = 1 - Math.exp(-(mode === 'flying' ? elapsed * 14 : dt * 8));
    Vector3.LerpToRef(camPos, pos, k, camPos);
    Vector3.LerpToRef(camLook, look, k, camLook);
    camera.fov = lerp(camera.fov, ((baseFov() + street * 12) * Math.PI) / 180, 1 - Math.exp(-dt * 4));

    // Frame the landing tower beside the headline. On phones the canvas is below the text.
    fwdV.copyFrom(camLook).subtractInPlace(camPos);
    const dist = Math.max(1, fwdV.length());
    fwdV.scaleInPlace(1 / dist);
    Vector3.CrossToRef(fwdV, UP, rightV);
    rightV.normalize();
    const visH = 2 * dist * Math.tan(camera.fov / 2);
    const visW = visH * (W / Hh);
    const f = view.shift;
    const sx = W >= 800 ? -0.218 * f * visW : 0;
    const par = (mode === 'idle' || mode === 'arrived') && !ex.on ? mouse.x * (roamOn ? 2.2 : 1.4) : 0;
    const ox = rightV.x * (sx + par);
    const oy = rightV.y * (sx + par);
    const oz = rightV.z * (sx + par);
    camera.position.set(camPos.x + ox, camPos.y + oy, camPos.z + oz);
    camera.setTarget(new Vector3(camLook.x + ox, camLook.y + oy, camLook.z + oz));

    if (api.onFrame) {
      tag.mode = mode;
      tag.alt = flight.plane.isEnabled() ? flight.plane.position.y : 0;
      if (mode === 'arrived' && flight.state.hero) {
        tagWorld.set(flight.state.hero.x, flight.state.hero.H + 12, flight.state.hero.z);
        const p = Vector3.Project(tagWorld, Matrix.IdentityReadOnly, scene.getTransformMatrix(), {
          x: 0,
          y: 0,
          width: W,
          height: Hh,
        });
        tag.visible = p.z > 0 && p.z < 1;
        tag.x = p.x;
        tag.y = p.y;
      } else tag.visible = false;
      api.onFrame(tag);
    }

    scene.render();
    if (shot) {
      const cb = shot;
      shot = null;
      canvas.toBlob(cb, 'image/png');
    }

    // Adaptive quality: every 150 frames, if the average frame is slower than ~30 fps, drop bloom and pixel ratio in two steps.
    if (mode === 'idle') return;
    frames++;
    if (frames > 20) acc += dt;
    if (frames === 150) {
      if (acc / 130 > 0.034) degrade();
      frames = 0;
      acc = 0;
    }
  }

  resize();
  engine.runRenderLoop(frame);
  return api;
}
