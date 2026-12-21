import 'aframe';
import './vr.css';
import { animate, cubicBezier } from 'animejs';
import { fetchDeveloper, parseUsername, isValidUsername, summarize, GhError } from '../github.js';
import { flightPlan } from '../scene/path.js';
import { pickHeroLot } from '../scene/city-data.js';
import { heightFor } from '../scene/config.js';
import './city-component.js';

const THREE = AFRAME.THREE;
const $ = (s) => document.querySelector(s);
const fmt = (n) => (n === null || n === undefined ? 'n/a' : Number(n).toLocaleString('en-US'));
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* Moves the camera rig: a slow overview orbit, the ride along the flight path, then a still viewpoint. */
const R = { mode: 'idle', curve: null, u: 0, hold: null, orbit: 0 };
AFRAME.registerComponent('rig-driver', {
  tick(time, dt) {
    const rig = $('#rig')?.object3D;
    if (!rig) return;
    const seconds = Math.min(dt, 80) / 1000;
    if (R.mode === 'idle') {
      R.orbit += seconds * (reduced ? 0.004 : 0.03);
      const radius = 520;
      rig.position.set(Math.sin(R.orbit + 0.75) * radius, 210, Math.cos(R.orbit + 0.75) * radius);
      rig.rotation.set(-0.36, Math.atan2(rig.position.x, rig.position.z), 0, 'YXZ');
    } else if (R.mode === 'ride' && R.curve) {
      const p = R.curve.getPointAt(Math.min(1, R.u));
      const t = R.curve.getTangentAt(Math.min(1, R.u));
      rig.position.copy(p);
      rig.rotation.set(-0.06, Math.atan2(-t.x, -t.z), 0, 'YXZ');
    }
    const panel = $('#panel')?.object3D;
    if (panel?.visible) {
      const cam = new THREE.Vector3();
      $('#cam').object3D.getWorldPosition(cam);
      panel.lookAt(cam);
      if (panelFx) {
        const t = time / 1000;
        panelFx.halo.material.opacity = 0.32 + 0.14 * Math.sin(t * 2.2);
        panelFx.scan.position.y = ((t * 0.28) % 1 - 0.5) * panelFx.h * 0.92;
      }
    }
  },
});

/* The tower panel is drawn on a canvas, so no fonts or files need to be downloaded in VR.
   Style: a cyberpunk HUD with chamfered corners, a neon border, a faint grid and scanlines, and the contribution graph. */
const GREEN = '#22c55e', GREEN_HI = '#4ade80', CYAN = '#38bdf8';
const HEAT = ['rgba(148,163,184,0.16)', '#0e4429', '#006d32', '#26a641', '#39d353'];

function chamfer(g, x, y, w, h, c) {
  g.beginPath();
  g.moveTo(x + c, y); g.lineTo(x + w - c, y); g.lineTo(x + w, y + c); g.lineTo(x + w, y + h - c);
  g.lineTo(x + w - c, y + h); g.lineTo(x + c, y + h); g.lineTo(x, y + h - c); g.lineTo(x, y + c); g.closePath();
}

function makePanel({ login, name, stats, profile, hero, days }) {
  const W = 1600, H = 900;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  const mono = (px, weight = 500) => `${weight} ${px}px ui-monospace, "Cascadia Mono", Menlo, monospace`;
  const label = (text, x, y, size = 26, colour = CYAN) => { g.font = mono(size); g.fillStyle = colour; if ('letterSpacing' in g) g.letterSpacing = '5px'; g.fillText(text.toUpperCase(), x, y); if ('letterSpacing' in g) g.letterSpacing = '0px'; };

  // Body: dark gradient, grid, scanlines
  chamfer(g, 6, 6, W - 12, H - 12, 44);
  const bg = g.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, 'rgba(10,24,44,0.97)'); bg.addColorStop(1, 'rgba(5,12,24,0.98)');
  g.fillStyle = bg; g.fill();
  g.save(); chamfer(g, 6, 6, W - 12, H - 12, 44); g.clip();
  g.strokeStyle = 'rgba(34,197,94,0.07)'; g.lineWidth = 1;
  for (let x = 0; x < W; x += 40) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
  for (let y = 0; y < H; y += 40) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
  g.fillStyle = 'rgba(255,255,255,0.03)';
  for (let y = 0; y < H; y += 4) g.fillRect(0, y, W, 1);
  const sheen = g.createLinearGradient(0, 0, W, H);
  sheen.addColorStop(0, 'rgba(56,189,248,0.10)'); sheen.addColorStop(0.5, 'rgba(56,189,248,0)'); sheen.addColorStop(1, 'rgba(34,197,94,0.10)');
  g.fillStyle = sheen; g.fillRect(0, 0, W, H);
  g.restore();

  // Neon border with glow
  chamfer(g, 6, 6, W - 12, H - 12, 44);
  const edge = g.createLinearGradient(0, 0, W, H);
  edge.addColorStop(0, GREEN_HI); edge.addColorStop(0.4, CYAN); edge.addColorStop(0.65, 'rgba(34,197,94,0.35)'); edge.addColorStop(1, GREEN_HI);
  g.save(); g.shadowColor = GREEN; g.shadowBlur = 26; g.strokeStyle = edge; g.lineWidth = 5; g.stroke(); g.restore();
  // Corner brackets
  g.save(); g.shadowColor = GREEN; g.shadowBlur = 16; g.strokeStyle = GREEN_HI; g.lineWidth = 7; g.lineCap = 'square';
  g.beginPath(); g.moveTo(34, 118); g.lineTo(34, 62); g.lineTo(90, 34); g.stroke();
  g.beginPath(); g.moveTo(W - 34, H - 118); g.lineTo(W - 34, H - 62); g.lineTo(W - 90, H - 34); g.stroke();
  g.restore();

  // Header
  g.save(); g.shadowColor = GREEN_HI; g.shadowBlur = 14; g.fillStyle = GREEN_HI; g.beginPath(); g.arc(92, 92, 9, 0, 7); g.fill(); g.restore();
  label('Tower scan // live', 118, 102, 28);
  g.textAlign = 'right'; g.font = mono(36); g.fillStyle = '#f1f5f9'; g.fillText(`@${login}`, W - 96, 104); g.textAlign = 'left';
  g.strokeStyle = 'rgba(56,189,248,0.35)'; g.lineWidth = 2; g.beginPath(); g.moveTo(80, 140); g.lineTo(W - 80, 140); g.stroke();

  // The big number
  g.save(); g.shadowColor = GREEN; g.shadowBlur = 46; g.font = mono(210); g.fillStyle = GREEN_HI;
  g.fillText(fmt(stats.total), 80, 340); g.restore();
  label('contributions in 12 months', 86, 392, 26, '#8493a8');

  // Facts: three columns, two rows
  const facts = [['Tower', `${Math.round(hero.H)} m`], ['Floors', String(stats.weeks.length)], ['Streak', `${fmt(stats.bestStreak)} days`], ['Repos', fmt(profile.repos)], ['Followers', fmt(profile.followers)], ['Active days', `${fmt(stats.active)}`]];
  facts.forEach(([k, v], i) => {
    const col = i % 3, row = Math.floor(i / 3);
    const x = 840 + col * 245, y = 238 + row * 120;
    g.fillStyle = 'rgba(56,189,248,0.35)'; g.fillRect(x, y - 44, 205, 2);
    label(k, x, y - 14, 20);
    g.font = mono(40); g.fillStyle = '#f1f5f9'; g.fillText(v, x, y + 34);
  });

  // Contribution graph
  const cell = 21, gap = 4, step = cell + gap;
  const offset = days.length ? new Date(`${days[0].date}T00:00:00`).getDay() : 0;
  const cols = Math.ceil((days.length + offset) / 7);
  const gx = (W - cols * step) / 2 + 24, gy = 520;
  const max = Math.max(1, ...days.map((d) => d.count));
  g.font = mono(18, 400); g.fillStyle = '#8493a8';
  let lastMonth = -1, lastCol = -9;
  for (let col = 0; col < cols; col++) {
    const d = new Date(`${days[Math.min(Math.max(0, col * 7 - offset), days.length - 1)].date}T00:00:00`);
    if (d.getMonth() !== lastMonth && col - lastCol >= 3) { g.fillText(d.toLocaleDateString('en-US', { month: 'short' }).toUpperCase(), gx + col * step, gy - 14); lastCol = col; }
    lastMonth = d.getMonth();
  }
  ['MON', 'WED', 'FRI'].forEach((t, i) => g.fillText(t, gx - 54, gy + (1 + i * 2) * step + 17));
  days.forEach((d, n) => {
    const idx = n + offset, col = Math.floor(idx / 7), row = idx % 7;
    const level = d.count === 0 ? 0 : Math.min(4, 1 + Math.floor((3.99 * d.count) / max));
    g.save();
    if (level === 4) { g.shadowColor = '#39d353'; g.shadowBlur = 10; }
    g.fillStyle = HEAT[level];
    g.fillRect(gx + col * step, gy + row * step, cell, cell);
    g.restore();
    if (d.count === max && max > 1 && !days.__peak) { days.__peak = true; g.strokeStyle = CYAN; g.lineWidth = 3; g.strokeRect(gx + col * step - 3, gy + row * step - 3, cell + 6, cell + 6); }
  });
  delete days.__peak;
  // Legend and caption
  label(`${days.length ? new Date(`${days[0].date}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : ''} to ${days.length ? new Date(`${days[days.length - 1].date}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : ''}`, 80, 820, 20, '#8493a8');
  g.textAlign = 'right'; g.font = mono(18, 400); g.fillStyle = '#8493a8';
  g.fillText('LESS', W - 410, 822);
  HEAT.forEach((col, i) => { g.fillStyle = col; g.fillRect(W - 372 + i * 32, 806, 24, 24); });
  g.fillStyle = '#8493a8'; g.textAlign = 'left'; g.fillText('MORE', W - 190, 822);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

let panelEl = null;
let panelFx = null;
function showPanel(hero, profile, stats, days) {
  const scene = $('#scene');
  if (!panelEl) {
    panelEl = document.createElement('a-entity');
    panelEl.id = 'panel';
    scene.append(panelEl);
  }
  const tex = makePanel({ login: profile.login, stats, profile, hero, days });
  const w = 46, h = w * 9 / 16;
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true, fog: false, side: THREE.DoubleSide }));
  // A soft neon halo behind the panel and a scanner line that sweeps down it.
  const hc = document.createElement('canvas');
  hc.width = 256; hc.height = 144;
  const hg = hc.getContext('2d');
  const rad = hg.createRadialGradient(128, 72, 20, 128, 72, 128);
  rad.addColorStop(0, 'rgba(34,197,94,0.55)'); rad.addColorStop(0.6, 'rgba(34,197,94,0.18)'); rad.addColorStop(1, 'rgba(34,197,94,0)');
  hg.fillStyle = rad; hg.fillRect(0, 0, 256, 144);
  const haloTex = new THREE.CanvasTexture(hc);
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.3, h * 1.4), new THREE.MeshBasicMaterial({ map: haloTex, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide }));
  halo.position.z = -0.15;
  const scan = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.94, 0.22), new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide }));
  scan.position.z = 0.05;
  panelEl.object3D.traverse((o) => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose(); });
  panelEl.object3D.clear();
  panelEl.object3D.add(halo, panel, scan);
  panelFx = { halo, scan, h };
  // Between the final viewpoint and the tower, at a comfortable reading distance.
  const rig = $('#rig').object3D.position;
  const dx = hero.x - rig.x, dz = hero.z - rig.z;
  const len = Math.hypot(dx, dz) || 1;
  panelEl.object3D.position.set(rig.x + (dx / len) * 38, rig.y - 2, rig.z + (dz / len) * 38);
  panelEl.object3D.visible = true;
}

/* ------------------------------------------------------------ UI flow */
const status = (msg, err = false) => { const s = $('#vr-status'); s.textContent = msg; s.classList.toggle('err', err); };
let busy = false;
let last = null;

async function ride(login) {
  if (busy) return;
  if (!isValidUsername(login)) { status('Enter a valid GitHub username.', true); return; }
  busy = true;
  $('#vr-go').disabled = true;
  status(`Looking up @${login}…`);
  try {
    const scene = $('#scene');
    await (scene.hasLoaded ? Promise.resolve() : new Promise((r) => scene.addEventListener('loaded', r, { once: true })));
    const { profile, days } = await fetchDeveloper(login);
    const stats = summarize(days);
    const api = scene.components['gitropolis-city'].api;
    const hero = { ...pickHeroLot(login, api.N), H: heightFor(stats.total), login, total: stats.total };
    api.applyHero(hero);
    api.showTower(hero, stats.weeks);
    last = { login, hero, profile, stats, days };
    status('');
    startRide();
  } catch (err) {
    status(err instanceof GhError ? err.message : 'Something went wrong while contacting GitHub.', true);
  } finally {
    busy = false;
    $('#vr-go').disabled = false;
  }
}

function startRide() {
  const { hero, profile, stats, days } = last;
  if (panelEl) panelEl.object3D.visible = false;
  $('#vr-again').hidden = true;
  const plan = flightPlan(hero);
  R.curve = new THREE.CatmullRomCurve3(plan.pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)), false, 'centripetal');
  R.u = 0;
  R.mode = 'ride';
  const finish = () => {
    // Stop at the end of the path: no further movement, so a headset wearer can look around comfortably.
    R.mode = 'hold';
    const rig = $('#rig').object3D;
    rig.position.copy(R.curve.getPointAt(1)); // matters when the ride was skipped (reduced motion)
    rig.rotation.set(0, Math.atan2(rig.position.x - hero.x, rig.position.z - hero.z), 0, 'YXZ');
    showPanel(hero, profile, stats, days);
    $('#vr-again').hidden = false;
  };
  if (reduced) { R.u = 1; finish(); return; }
  animate(R, { u: 1, duration: 26000, ease: cubicBezier(0.2, 0, 0.5, 0.92), onComplete: finish });
}

$('#vr-form').addEventListener('submit', (e) => { e.preventDefault(); ride(parseUsername($('#vr-user').value)); });
$('#vr-again').addEventListener('click', () => last && startRide());

// Offer Enter VR only where a headset session is available.
if (navigator.xr?.isSessionSupported) {
  navigator.xr.isSessionSupported('immersive-vr').then((ok) => {
    if (!ok) return;
    const b = $('#vr-enter');
    b.hidden = false;
    b.addEventListener('click', () => $('#scene').enterVR());
  }).catch(() => {});
}

const deep = parseUsername(new URLSearchParams(location.search).get('u') || '');
if (deep && isValidUsername(deep)) { $('#vr-user').value = deep; setTimeout(() => ride(deep), 1200); }

// Create look controls after A-Frame attaches scene services on mobile.
const enableLook = () => $('#cam').setAttribute('look-controls', {reverseMouseDrag:false});
if($('#scene').hasLoaded)enableLook();
else $('#scene').addEventListener('loaded',enableLook,{once:true});
