// The visitor's tower, the plane, and the flight from the hangar into orbit (Babylon.js).
import { Vector3, Quaternion, Matrix, Color3, Axis } from '@babylonjs/core/Maths/math';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder';
import { CreateCapsule } from '@babylonjs/core/Meshes/Builders/capsuleBuilder';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { CreateTorus } from '@babylonjs/core/Meshes/Builders/torusBuilder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Material } from '@babylonjs/core/Materials/material';
import { Constants } from '@babylonjs/core/Engines/constants';
import { ImportMeshAsync } from '@babylonjs/core/Loading/sceneLoader';
// Only the glTF loader parts this model needs (the full bundle adds about 250 KB gzipped).
import '@babylonjs/loaders/glTF/glTFFileLoader';
import '@babylonjs/loaders/glTF/2.0/glTFLoader';
import '@babylonjs/loaders/glTF/2.0/Extensions/EXT_texture_webp';
import '@babylonjs/loaders/glTF/2.0/Extensions/KHR_materials_clearcoat';
import '@babylonjs/loaders/glTF/2.0/Extensions/KHR_materials_emissive_strength';
import '@babylonjs/loaders/glTF/2.0/Extensions/KHR_mesh_quantization';
import aircraftUrl from '../assets/aircraft.glb?url';
import { airport } from './airport.js';
import { clamp, smooth, capHeight, SCALE } from './config.js';
import { clearRoofs, searchRoute, schedule, progressAt, runwayY } from './route.js';
import { buildPolyline, sampleLine } from './curve.js';

const FLOOR_COLORS = ['#15261c', '#126044', '#1dbc83', '#4af6b4', '#bbffdf']; // the greens of a contribution graph
const hex = (h) => Color3.FromHexString(h);

function makeWing(name, sx, scene, mat) {
  const y = 0.035;
  const P = [
    [0, y, 0.55],
    [0, y, -0.55],
    [sx * 2.7, y, -0.45],
    [sx * 2.7, y, -0.95],
    [0, -y, 0.55],
    [0, -y, -0.55],
    [sx * 2.7, -y, -0.45],
    [sx * 2.7, -y, -0.95],
  ];
  // front (0) -> tip front (2) -> tip back (3) -> root back (1)
  const quad = (a, b, c, d) => [a, b, c, a, c, d];
  const idx = [
    ...quad(0, 2, 3, 1),
    ...quad(4, 5, 7, 6), // top, bottom
    ...quad(0, 4, 6, 2),
    ...quad(1, 3, 7, 5), // leading, trailing edge
    ...quad(2, 6, 7, 3),
    ...quad(0, 1, 5, 4), // tip, root
  ];
  const vd = new VertexData();
  vd.positions = P.flat();
  vd.indices = idx;
  vd.normals = [];
  VertexData.ComputeNormals(vd.positions, vd.indices, vd.normals);
  const m = new Mesh(name, scene);
  vd.applyToMesh(m);
  m.material = mat;
  return m;
}

export function createFlight(ctx) {
  const { scene, weights, uniforms, applyHero, getScale, makeShader } = ctx;
  const emissive = (hexColor, intensity = 1) => {
    const m = new StandardMaterial(`m${hexColor}`, scene);
    m.disableLighting = true;
    m.emissiveColor = hex(hexColor).scale(intensity);
    m.backFaceCulling = false;
    return m;
  };

  /* ---------------------------------------------------------------- plane */
  const plane = new TransformNode('plane', scene);
  const proc = new TransformNode('procedural-plane', scene); // fallback shown until the 3D model has loaded
  proc.parent = plane;
  const bodyMat = new StandardMaterial('body', scene);
  bodyMat.diffuseColor = hex('#dfe4ff');
  bodyMat.emissiveColor = hex('#2a2f6a');
  bodyMat.specularColor = hex('#ffffff');
  bodyMat.backFaceCulling = false;
  const goldMat = emissive('#4ade80', 1);
  const add = (mesh, x, y, z) => {
    mesh.parent = proc;
    mesh.position.set(x, y, z);
    mesh.renderingGroupId = 2;
    return mesh;
  };

  add(
    CreateCapsule(
      'fus',
      { radius: 0.32, height: 3.4, orientation: new Vector3(0, 0, 1), tessellation: 16 },
      scene,
    ),
    0,
    0,
    0,
  ).material = bodyMat;
  const nose = add(CreateSphere('nose', { diameter: 1, segments: 12 }, scene), 0, 0, 1.75);
  nose.scaling.set(0.62, 0.62, 1.1);
  nose.material = goldMat;
  for (const sx of [-1, 1]) {
    const wing = makeWing(`wing${sx}`, sx, scene, bodyMat);
    wing.parent = proc;
    wing.position.set(0, -0.02, 0.1);
    wing.renderingGroupId = 2;
    add(CreateBox('tip', { width: 0.08, height: 0.34, depth: 0.5 }, scene), sx * 2.7, 0.14, -0.7).material =
      goldMat;
    add(
      CreateBox('stab', { width: 1.0, height: 0.05, depth: 0.42 }, scene),
      sx * 0.62,
      0.02,
      -1.5,
    ).material = bodyMat;
    add(CreateSphere('nav', { diameter: 0.2 }, scene), sx * 2.75, 0, -0.7).material = emissive(
      sx < 0 ? '#33ff99' : '#ff3355',
    );
  }
  add(CreateBox('fin', { width: 0.06, height: 0.95, depth: 0.72 }, scene), 0, 0.55, -1.5).material =
    goldMat;
  add(CreateSphere('engine', { diameter: 0.5 }, scene), 0, 0, -1.8).material = emissive('#ffb35c');
  const strobe = add(CreateSphere('strobe', { diameter: 0.18 }, scene), 0, 1.05, -1.6);
  strobe.material = emissive('#ffffff');
  proc.scaling.setAll(1.9);
  plane.rotationQuaternion = Quaternion.Identity();
  plane.setEnabled(false);

  /* ------------------------------------- the 3D aircraft (glTF), with spinning fans */
  // "FIRE BUG AIRCRAFT" by VertaScan, CC BY 4.0 (credited on the site). Simplified and compressed for the web.
  // Model space: nose toward +z, up is +y, about 10 m wide and 11 m long, centred near (0, 2.15, 1.1).
  const MODEL_SCALE = 1.0;
  const model = { ready: false, fans: [], spin: 0 };
  const FANS = [
    ['Torus.001_4', 1],
    ['Torus.013_28', -1],
    ['Torus.011_26', -1],
    ['Torus.012_27', 1],
  ];
  async function loadAircraft() {
    try {
      const res = await ImportMeshAsync(aircraftUrl, scene);
      const pivot = new TransformNode('aircraft', scene);
      pivot.parent = plane;
      pivot.scaling.setAll(MODEL_SCALE);
      const root = res.meshes[0];
      root.parent = pivot;
      root.position.set(0, -2.15, -1.1); // centre the model on the plane's origin
      for (const m of res.meshes) {
        m.renderingGroupId = 2;
        m.isPickable = false;
      }
      res.animationGroups.forEach((g) => g.stop());
      for (const [name, dir] of FANS) {
        const node = res.transformNodes.find((n) => n.name === name);
        if (!node) continue;
        if (!node.rotationQuaternion) node.rotationQuaternion = Quaternion.FromEulerVector(node.rotation);
        model.fans.push({ node, base: node.rotationQuaternion.clone(), dir });
      }
      proc.setEnabled(false);
      // Two exhaust trails, from behind the rear lift fans.
      tails = [new Vector3(3.4, 1.6, -5.4), new Vector3(-3.4, 1.6, -5.4)].map((v) => v.scale(MODEL_SCALE));
      model.ready = true;
    } catch (err) {
      console.warn('Aircraft model unavailable, using the simple plane:', err);
    }
  }
  loadAircraft();

  /* ---------------------------------------------------------------- trail */
  const TRAIL = 260;
  const trailPos = new Float32Array(TRAIL * 3).fill(99999);
  const trailAge = new Float32Array(TRAIL).fill(2);
  const trail = new Mesh('trail', scene);
  const tvd = new VertexData();
  tvd.positions = Array.from(trailPos);
  tvd.indices = Array.from({ length: TRAIL }, (_, i) => i);
  tvd.applyToMesh(trail, true);
  trail.setVerticesData('aAge', Array.from(trailAge), true, 1);
  const trailMat = makeShader('trail', {
    attributes: ['position', 'aAge'],
    uniforms: ['viewProjection', 'view', 'uScale', 'uColor'],
    additive: true,
  });
  trailMat.fillMode = Material.PointListDrawMode;
  trailMat.setColor3('uColor', hex('#7ee0a0'));
  trail.material = trailMat;
  trail.alwaysSelectAsActiveMesh = true;
  trail.renderingGroupId = 2;
  let trailHead = 0;
  let tails = [new Vector3(0, 0, -3.8)]; // where exhaust trails start, in the aircraft's frame
  const tmpV = new Vector3();
  const tmpW = new Matrix();

  /* ---------------------------------------------------------------- tower */
  const tower = new TransformNode('tower', scene);
  tower.setEnabled(false);
  const coreMat = emissive('#06081d');
  const core = CreateBox('core', { size: 1 }, scene);
  core.material = coreMat;
  core.parent = tower;
  const plinth = CreateBox('plinth', { size: 1 }, scene);
  plinth.material = emissive('#1a1d44');
  plinth.parent = tower;
  const crown = CreateCylinder(
    'crown',
    { diameterTop: 0, diameterBottom: 1, height: 1, tessellation: 4 },
    scene,
  );
  crown.material = emissive('#86efac');
  crown.parent = tower;
  crown.rotation.y = Math.PI / 4;
  const mast = CreateCylinder(
    'mast',
    { diameterTop: 0.16, diameterBottom: 0.28, height: 1, tessellation: 8 },
    scene,
  );
  mast.material = emissive('#dcfce7');
  mast.parent = tower;
  const floorMats = FLOOR_COLORS.map((c) => emissive(c));
  let floors = [];
  [core, plinth, crown, mast].forEach((m) => {
    m.renderingGroupId = 2;
  });

  const BEAM_H = 420;
  const beam = CreateCylinder(
    'beam',
    { diameterTop: 1.2, diameterBottom: 3.4, height: BEAM_H, tessellation: 20, cap: Mesh.NO_CAP },
    scene,
  );
  const beamMat = makeShader('beam', {
    attributes: ['position'],
    uniforms: ['worldViewProjection', 'uHeight', 'uColor', 'uOpacity', 'uTime'],
    additive: true,
  });
  beamMat.setFloat('uHeight', BEAM_H);
  beamMat.setColor3('uColor', hex('#22c55e'));
  beamMat.setFloat('uOpacity', 0);
  beam.material = beamMat;
  beam.alwaysSelectAsActiveMesh = true;
  beam.renderingGroupId = 2;
  beam.setEnabled(false);

  const rings = [0, 1, 2].map(() => {
    const m = CreateTorus('ring', { diameter: 2, thickness: 0.06, tessellation: 72 }, scene);
    const mat = new StandardMaterial('ringMat', scene);
    mat.disableLighting = true;
    mat.emissiveColor = hex('#22c55e');
    mat.alpha = 0;
    mat.alphaMode = Constants.ALPHA_ADD;
    mat.disableDepthWrite = true;
    m.material = mat;
    m.renderingGroupId = 2;
    m.setEnabled(false);
    return m;
  });

  /* ---------------------------------------------------------------- state */
  const st = {
    phase: 'none',
    u: 0,
    g: 0,
    loopTheta: 0,
    roll: 0,
    hero: null,
    line: null,
    loopDir: 1,
    loopR: 22,
    loopY: 40,
  };
  let field, finish;
  const prevTan = new Vector3(0, 0, 1);
  const curTan = new Vector3(0, 0, 1);
  const UP = new Vector3(0, 1, 0);
  const tmpQ = new Quaternion();

  function buildFloors(weeks, hero) {
    floors.forEach((f) => f.dispose());
    const max = Math.max(1, ...weeks);
    floors = weeks.map((w, i) => {
      const lvl = w === 0 ? 0 : 1 + Math.min(3, Math.floor((w / max) * 3.999));
      const b = CreateBox(`floor${i}`, { size: 1 }, scene);
      b.material = floorMats[lvl];
      b.parent = tower;
      b.renderingGroupId = 2;
      return b;
    });
    hero.floors = weeks.length;
  }

  function growTower(g) {
    const hero = st.hero;
    if (!hero || !floors.length) return;
    const F = hero.floors;
    const slot = (hero.H - 0.8) / F;
    for (let i = 0; i < F; i++) {
      const k = smooth(clamp(g * F * 1.15 - i, 0, 1));
      const h = Math.max(0.0001, slot * 0.86 * k);
      floors[i].position.set(0, 0.8 + i * slot + h / 2, 0);
      floors[i].scaling.set(hero.w, h, hero.w);
    }
    const topY = 0.8 + g * (hero.H - 0.8);
    core.scaling.set(hero.w * 0.9, Math.max(0.001, topY), hero.w * 0.9);
    core.position.y = topY / 2;
    const cs = smooth(clamp((g - 0.85) / 0.15, 0, 1));
    crown.scaling.set(hero.w * 0.62 * cs + 0.001, 3.2 * cs + 0.001, hero.w * 0.62 * cs + 0.001);
    crown.position.y = topY + 1.6 * cs;
    mast.scaling.set(1, 7 * cs + 0.001, 1);
    mast.position.y = topY + 3.2 * cs + 3.5 * cs;
  }

  function placeTower(hero, weeks) {
    st.hero = hero;
    hero.w = clamp(7.4 + hero.H / 45, 8, 9.8);
    tower.position.set(hero.x, 0, hero.z);
    plinth.scaling.set(hero.w + 2.2, 0.8, hero.w + 2.2);
    plinth.position.y = 0.4;
    buildFloors(weeks, hero);
    growTower(0);
    tower.setEnabled(true);
    beam.position.set(hero.x, hero.H + BEAM_H / 2, hero.z);
    for (const r of rings) r.position.set(hero.x, 0.4, hero.z);
    uniforms.hero.set(hero.x, hero.z, 0);
    uniforms.scan.set(hero.x, hero.z, 0, 0);
  }

  function buildPath(hero) {
    const plan = searchRoute(hero, ctx.N);
    st.loopDir = plan.dir;
    st.loopR = plan.R;
    st.loopY = plan.Y;
    st.loopTheta = plan.theta;
    const segments = 36;
    const line = buildPolyline(
      plan.pts.map(([x, y, z]) => new Vector3(x, y, z)),
      segments,
    );
    clearRoofs(line, ctx.lots, hero);
    st.schedule = schedule(line, plan.arcIndex, segments);
    const { scanStart, arc } = st.schedule;
    st.sweeps = Array.from({ length: 3 }, (_, i) => {
      const point = new Vector3();
      sampleLine(line, (scanStart + ((i + 0.22) * (arc - scanStart)) / 3) / line.total, point, curTan);
      return point;
    });
    return line;
  }

  /* ----------------------------------------------------------- per-frame */
  function emitTrail(dt) {
    for (let i = 0; i < TRAIL; i++) trailAge[i] += dt / 1.5;
    plane.computeWorldMatrix(true);
    for (const tail of tails) {
      Vector3.TransformCoordinatesToRef(tail, plane.getWorldMatrix(), tmpV);
      trailPos[trailHead * 3] = tmpV.x;
      trailPos[trailHead * 3 + 1] = tmpV.y;
      trailPos[trailHead * 3 + 2] = tmpV.z;
      trailAge[trailHead] = 0;
      trailHead = (trailHead + 1) % TRAIL;
    }
    trail.updateVerticesData(VertexBuffer.PositionKind, trailPos);
    trail.updateVerticesData('aAge', trailAge);
  }

  const right = new Vector3();
  const left = new Vector3();
  const upV = new Vector3();
  function orient(pos, tan, dt) {
    plane.position.copyFrom(pos);
    const yaw = prevTan.z * curTan.x - prevTan.x * curTan.z;
    const rate = dt > 0 ? yaw / dt : 0;
    const bankTarget = clamp(rate * 0.9, -0.75, 0.75);
    st.roll += (bankTarget - st.roll) * (1 - Math.exp(-dt * 5));
    // z axis = travel direction, y axis = world up tilted toward the inside of the turn.
    const f = tan;
    Vector3.CrossToRef(UP, f, left);
    left.normalize();
    upV
      .copyFrom(UP)
      .scaleInPlace(Math.cos(st.roll))
      .addInPlace(left.scale(Math.sin(st.roll)));
    Vector3.CrossToRef(upV, f, right); // x = y × z
    right.normalize();
    Vector3.CrossToRef(f, right, upV); // re-orthogonalise y = z × x
    Matrix.FromXYZAxesToRef(right, upV, f, tmpW);
    Quaternion.FromRotationMatrixToRef(tmpW, plane.rotationQuaternion);
  }

  function beacon(elapsed) {
    for (const [i, r] of rings.entries()) {
      const age = elapsed - i * 1.05;
      const f = Math.max(0, age % 3.2) / 3.2;
      r.setEnabled(age > 0);
      r.scaling.setAll((2 + f * (2 - f) * 40) * SCALE * 0.8);
      r.material.alpha = (1 - f) ** 2 * 0.7;
    }
  }

  function advance(dt, time) {
    const p = (st.progress = progressAt(st.schedule, st.elapsed));
    const { scanStart, arc, turn } = st.schedule;
    st.u = p.ratio;
    if (p.distance < 600) field.show(smooth(clamp((st.elapsed - 0.55) / 1.55, 0, 1)));
    else if (field.active) field.hide();
    sampleLine(st.line, st.u, tmpV, curTan);
    orient(tmpV, curTan, dt);
    if (p.distance > 70) emitTrail(dt);
    prevTan.copyFrom(curTan);
    st.heading = Math.atan2(curTan.x, curTan.z);
    if (p.phase === 3) {
      const pulse = (3 * (p.distance - scanStart)) / (arc - scanStart);
      const center = st.sweeps[Math.min(2, Math.floor(pulse))],
        f = pulse % 1;
      uniforms.scan.set(center.x, center.z, 200 * f, Math.sin(Math.PI * f));
    }
    if (p.phase >= 4) {
      const u = p.arcProgress,
        h = st.hero;
      st.g = 1 - (1 - Math.min(1, u * 1.45)) ** 3;
      growTower(st.g);
      uniforms.hero.z = st.g;
      beam.setEnabled(true);
      beamMat.setFloat('uOpacity', 0.55 * st.g);
      beacon(st.elapsed - turn);
      uniforms.scan.set(h.x, h.z, 190 * SCALE * u, 1 - u);
      weights.tower = smooth(clamp((u - 0.03) / 0.88, 0, 1));
      st.cameraAngle = Math.atan2(plane.position.z - h.z, plane.position.x - h.x) - st.loopDir * 0.36;
      st.arrival = time;
    }
    if (p.phase === 5) {
      st.phase = 'loop';
      finish?.();
      finish = null;
    }
  }

  function update(dt, time) {
    beamMat.setFloat('uTime', time);
    trailMat.setFloat('uScale', getScale());
    if (st.phase === 'path' && st.line) {
      const delta = clamp(time - (st.lastTick ?? time), 0, 0.35);
      st.lastTick = time;
      st.elapsed = Math.min(st.schedule.end, st.elapsed + delta);
      advance(delta, time);
    } else if (st.phase === 'loop' && st.hero) {
      st.loopTheta += st.loopDir * (12 / st.loopR) * dt;
      beacon(st.schedule.end - st.schedule.turn + time - st.arrival);
      const th = st.loopTheta;
      tmpV.set(
        st.hero.x + Math.cos(th) * st.loopR,
        st.loopY + Math.sin(time * 0.8) * 0.8,
        st.hero.z + Math.sin(th) * st.loopR,
      );
      curTan.set(-Math.sin(th) * st.loopDir, 0, Math.cos(th) * st.loopDir);
      orient(tmpV, curTan, dt);
      emitTrail(dt);
      prevTan.copyFrom(curTan);
    }
    if (model.ready) {
      model.spin += dt * 20;
      for (const f of model.fans)
        f.node.rotationQuaternion = f.base.multiply(Quaternion.RotationAxis(Axis.Y, model.spin * f.dir));
    }
    strobe.setEnabled(Math.floor(time * 2.2) % 2 === 0);
  }

  /* ------------------------------------------------------------ cameras */
  const fwd = new Vector3();
  function chasePose(pos, look) {
    if (!plane.isEnabled()) {
      pos.set(0, 60, 0);
      look.set(0, 0, 0);
      return;
    }
    fwd.set(curTan.x, 0, curTan.z).normalize();
    const climb = smooth(clamp((plane.position.y - runwayY) / 115, 0, 1));
    const roll = smooth(clamp(st.progress.distance / 170, 0, 1));
    const back = (window.innerWidth < 600 ? 24 : 17) + roll * 6 + climb * 15;
    pos.copyFrom(plane.position).addInPlace(fwd.scale(-back));
    pos.x += (window.innerWidth < 600 ? 0.8 : 2.7) * (1 - roll);
    pos.y += 5.2 + roll * 3 + climb * 16;
    look.copyFrom(plane.position).addInPlace(fwd.scale(5 + climb * 5));
    look.y += 1.4 + Math.max(0, curTan.y) * 6;
  }

  function towerPose(pos, look, time, scroll) {
    const h = st.hero;
    if (!h) return false;
    const r = SCALE * Math.max(40, 30 + h.H * 0.45);
    const th =
      (st.cameraAngle ?? 0.9) + (time - (st.arrival ?? time)) * st.loopDir * 0.06 + scroll * Math.PI * 2; // scrolling turns the camera once round the tower
    const y = Math.max(h.H * 0.7 + 16, capHeight(h.H, r) + 10);
    pos.set(h.x + Math.cos(th) * r, y, h.z + Math.sin(th) * r);
    look.set(h.x, h.H * 0.52 + 4, h.z);
    return true;
  }

  /* -------------------------------------------------------------- launch */
  function clear() {
    finish?.();
    finish = null;
    field?.hide();
    Object.assign(st, {
      roll: 0,
      elapsed: 0,
      lastTick: null,
      arrival: null,
      cameraAngle: null,
      progress: null,
      heading: 0,
    });
    st.phase = 'none';
    st.u = 0;
    st.g = 0;
    st.hero = null;
    st.line = null;
    plane.setEnabled(false);
    tower.setEnabled(false);
    beam.setEnabled(false);
    beamMat.setFloat('uOpacity', 0);
    rings.forEach((r) => {
      r.setEnabled(false);
      r.material.alpha = 0;
    });
    trailAge.fill(2);
    trail.updateVerticesData('aAge', trailAge);
    uniforms.hero.z = 0;
    uniforms.scan.w = 0;
    applyHero(null);
  }

  /** Fly the plane to the visitor's tower. Resolves when the plane has landed in orbit. */
  function launch(hero, weeks, { reduced = false } = {}) {
    clear();
    applyHero(hero);
    placeTower(hero, weeks);
    if (reduced) {
      st.g = 1;
      growTower(1);
      uniforms.hero.z = 1;
      weights.flight = 0;
      weights.tower = 1;
      return Promise.resolve(hero);
    }
    st.line = buildPath(hero);
    st.phase = 'path';
    field ??= airport(scene, ctx.N);
    plane.setEnabled(true);
    weights.flight = 1;
    weights.tower = 0;
    prevTan.set(0, 0, 1);
    advance(0, 0);
    return new Promise((resolve) => {
      finish = () => resolve(hero);
    });
  }

  function debug() {
    plane.computeWorldMatrix(true);
    const m = plane.getWorldMatrix();
    const n = (x, y, z) =>
      Vector3.TransformNormal(new Vector3(x, y, z), m)
        .normalize()
        .asArray()
        .map((v) => +v.toFixed(2));
    return {
      tan: curTan.asArray().map((v) => +v.toFixed(2)),
      nose: n(0, 0, 1),
      left: n(1, 0, 0),
      up: n(0, 1, 0),
      roll: +st.roll.toFixed(2),
      phase: st.phase,
      u: +st.u.toFixed(2),
    };
  }

  /** Jump straight to the landing (used by the Skip button). */
  function skip() {
    if (st.phase !== 'path') return;
    st.elapsed = st.schedule.end;
    advance(0, performance.now() / 1000);
  }

  return { launch, clear, update, chasePose, towerPose, state: st, plane, debug, skip };
}
