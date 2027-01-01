import { themes, themeId } from './themes.js';
import { mulberry32, heightFor } from './scene/config.js';

// Orthographic skyline. A fixed seed keeps the same neighbouring towers across sizes.
export function drawSky(
  canvas,
  { home = false, theme = 'midnight', people = [], poster = false, seed = 72 } = {},
) {
  const w = canvas.clientWidth || canvas.width,
    h = canvas.clientHeight || canvas.height;
  const dpr = poster ? 1 : Math.min(devicePixelRatio || 1, 2, Math.sqrt(3900000 / (w * h)));
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  // The static landing illustration shares startup time with the WebGL renderer.
  // Prefer a CPU-backed canvas here so its many small fills don't queue ahead of 3D.
  const g = canvas.getContext('2d', home ? { willReadFrequently: true } : undefined),
    rand = mulberry32(seed);
  g.scale(dpr, dpr);
  const small = w < 800,
    // Reserve room on the left where the floating profile card sits.
    withCard = !home && !poster && w >= 900 && innerHeight > 550,
    cx = w * (home && !small ? 0.716 : withCard ? 0.62 : 0.5),
    cy = h * (home ? 0.71 : 0.73);
  const s = Math.min(h / 815, w / (small ? 600 : 1100)) * (small ? 1.14 : 1);
  const { zenith, mid, edge: horizon, glow: aura, windows } = themes[themeId(theme)];
  const sky = g.createLinearGradient(0, 0, 0, h);
  [
    [0, zenith],
    [0.26, mid],
    [0.49, horizon],
    [0.75, '#0f1730'],
    [1, '#050919'],
  ].forEach(([p, c]) => sky.addColorStop(p, c));
  g.fillStyle = sky;
  g.fillRect(0, 0, w, h);
  function glow(x, y, r, c, a = 1) {
    const f = g.createRadialGradient(x, y, 0, x, y, r);
    f.addColorStop(0, c);
    f.addColorStop(1, c + '00');
    g.save();
    g.globalAlpha *= a;
    g.fillStyle = f;
    g.fillRect(x - r, y - r, 2 * r, 2 * r);
    g.restore();
  }
  function line(x, y, X, Y, c, t = 1) {
    g.strokeStyle = c;
    g.lineWidth = t;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(X, Y);
    g.stroke();
  }
  glow(cx, 0.51 * h, 0.58 * h, aura, 0.58);
  for (let i = 0; i < (w * h) / 3700; i++) {
    let x = rand() * w,
      y = rand() * h * 0.5,
      r = rand() ** 4;
    g.fillStyle = 'rgba(186,221,255,' + (0.22 + r * 0.65) + ')';
    g.fillRect(x, y, 0.7 + r, 0.7 + r);
    if (r > 0.91) glow(x, y, 4, '#8aaaef', 0.58);
  }
  g.save();
  g.translate(cx, cy);
  g.scale(s, s);
  const edge = Math.max(w - cx, cx) / s + 120;
  // Layers of distant lights, masts and haze
  for (let layer = 0; layer < 4; layer++) {
    for (let x = -edge; x < edge;) {
      const u = 4 + rand() * 13 + layer * 3,
        y = -165 + layer * 27 - rand() ** 2 * 65;
      g.fillStyle = ['#344784', '#22376b', '#182957', '#111d42'][layer];
      g.fillRect(x, y, u, 300);
      if (rand() < 0.3) {
        line(x + u / 2, y, x + u / 2, y - 18, g.fillStyle);
        g.fillStyle = '#ff938a';
        g.fillRect(x + u / 2, y - 18, 1, 1);
      }
      g.fillStyle = windows + '77';
      for (let t = 0; t < 17; t++) g.fillRect(x + rand() * u, y + rand() * 94, 1.5, 1);
      x += u + rand() * 2;
    }
  }
  glow(0, -165, 435, aura, 0.43);
  // Each facade has its own basis so rows follow the perspective of the roof.
  function block(x, y, r, H, accent, levels, lit = true) {
    const rise = r * 0.425,
      hue = rand(),
      light = accent || (hue < 0.21 ? '#ffc783' : hue < 0.77 ? windows : '#8cb6ff');
    for (const side of [-1, 1]) {
      g.save();
      g.transform(side, -0.425, 0, 1, x, y - H);
      const f = g.createLinearGradient(0, 0, r, H);
      if (accent) {
        f.addColorStop(0, side < 0 ? '#25766b' : '#144259');
        f.addColorStop(1, '#07162b');
      } else {
        f.addColorStop(0, side < 0 ? '#1d3260' : '#101c3a');
        f.addColorStop(1, side < 0 ? '#0b162e' : '#070e20');
      }
      g.fillStyle = f;
      g.fillRect(0, 0, r + 0.3, H);
      const cols = Math.max(2, Math.floor(r / (accent ? 6 : 5))),
        rows = levels?.length || Math.floor(H / (accent ? 6 : 7));
      const top = Math.max(1, ...(levels || []));
      if (lit)
        for (let a = 0; a < rows; a++) {
          const rh = H / rows,
            cw = r / cols,
            Y = a * rh;
          let k = levels ? levels[rows - a - 1] / top : rand();
          g.fillStyle = accent ? accent : light;
          if (accent) {
            g.globalAlpha =
              (levels?.length ? 0.14 + 0.82 * Math.sqrt(k) : 0.42 + rand() * 0.55) *
              (side === 1 ? 0.74 : 1);
            g.fillRect(0, Y, r, rh * 0.63);
          }
          for (let b = 0; b < cols; b++) {
            g.globalAlpha = accent ? rand() * 0.32 : rand() < 0.28 + k * 0.15 ? 0.4 + rand() * 0.6 : 0.04;
            g.fillRect(cw * (b + 0.17), Y + 0.2, cw * 0.59, rh * 0.48);
          }
          if (!accent && a % 5 === 0) {
            g.globalAlpha = 0.18;
            g.fillRect(0, Y, r, 0.6);
          }
        }
      g.globalAlpha = 1;
      if (accent) {
        line(0, 0, 0, H, accent, 2);
        line(r - 1, 0, r - 1, H, accent, 1.6);
      } else line(0, 0, 0, H, '#6389c643', 1);
      g.restore();
    }
    const y0 = y - H;
    g.beginPath();
    g.moveTo(x, y0);
    g.lineTo(x - r, y0 - rise);
    g.lineTo(x, y0 - rise * 2);
    g.lineTo(x + r, y0 - rise);
    g.closePath();
    g.fillStyle = accent ? '#1b5861' : '#263c67';
    g.fill();
    g.lineWidth = accent ? 2 : 0.8;
    g.strokeStyle = accent || '#5671a788';
    g.stroke();
    return y0 - rise;
  }
  function tower(x, y, r, H, color, weeks) {
    if (color) {
      glow(x, y - H * 0.7, H * 0.68, color, 0.24);
      glow(x, y - H, 120, color, 0.35);
    }
    const y1 = block(x, y, r, H, color, weeks);
    let roof = y1;
    if (color || rand() > 0.38) {
      roof = block(x, y1 + r * 0.24, r * 0.56, color ? 21 : 5 + rand() * 11, color, null, !!color);
      if (color) roof = block(x, roof + r * 0.12, r * 0.28, 15, color, null, true);
    }
    if (color || H > 113) {
      const tip = roof - (color ? 48 : 10 + rand() * 32);
      line(x, roof, x, tip, color || '#5474ad', color ? 2 : 1);
      glow(x, tip, color ? 20 : 6, color || '#ff365c', 0.95);
      g.fillStyle = color ? '#eefff6' : '#ff818a';
      g.fillRect(x - 1.3, tip - 1.3, 2.6, 2.6);
      if (color) {
        glow(x, y - H * 0.46, r * 2.2, color, 0.1);
        line(x, tip - 6, x, tip - 78, color + '44', 1);
      }
    }
  }
  // Lit street grid and tiered plazas anchor the raised towers.
  const roads = mulberry32(52);
  g.save();
  g.beginPath();
  g.rect(-edge, -145, edge * 2, h / s + 300);
  g.clip();
  const ground = g.createLinearGradient(0, -160, 0, 260);
  ground.addColorStop(0, '#13275a');
  ground.addColorStop(1, '#050917');
  g.fillStyle = ground;
  g.fillRect(-edge, -160, edge * 2, h / s + 300);
  for (const side of [-1, 1]) {
    g.save();
    g.transform(side, 0.425, 0, 1, 0, 0);
    for (let y = -420; y < 500; y += 80) {
      line(-edge, y, edge, y, '#091023', 13);
      line(-edge, y - 6, edge, y - 6, '#475382', 1);
      line(-edge, y + 6, edge, y + 6, '#475382', 1);
      for (let x = -edge; x < edge; x += 16) {
        line(x, y, x + 6, y, '#6887b088', 0.8);
        if (roads() < 0.44) {
          const z = roads() > 0.5 ? 1 : -1,
            lamp = z === 1 ? '#ff8d50' : windows;
          line(x, y + 3 * z, x + 6, y + 3 * z, lamp, 1.5);
          glow(x, y + 3 * z, 7, lamp, 0.5);
        }
      }
    }
    g.restore();
  }
  g.restore();
  const count = people.length || 1;
  const anchors = count === 2 ? [-100, 100] : [0];
  const maxHeight = Math.max(1, ...people.map((p) => p.fullHeight ?? heightFor(p.total)));
  for (let row = -7; row <= 8; row++) {
    const step = 94,
      offset = ((row % 2) * step) / 2,
      Y = row * 22;
    for (let i = -Math.ceil(edge / step); i <= Math.ceil(edge / step); i++) {
      const x = i * step + offset,
        r = 20 + rand() * 20;
      if (anchors.some((a) => Math.abs(a - x) < (row >= 0 ? 100 : 74) && Math.abs(row) < 3)) continue;
      const dist = Math.min(...anchors.map((a) => Math.abs(a - x)));
      const H =
        (30 + rand() ** 2 * 196) * (row > 1 ? Math.min(0.77, dist / 270) : 1) * (row < -3 ? 0.62 : 1);
      if (row > 1 && dist < 80 && row < 6) continue;
      tower(x, Y, r, Math.max(H, 12));
    }
    if (row === 0)
      anchors.forEach((x, i) => {
        const person = people[i],
          H = person ? (350 * heightFor(person.total)) / Math.max(maxHeight, count === 2 ? 1 : 65) : 343;
        const rr = count === 2 ? 51 : 60;
        block(x, 24, rr + 21, 9, null, null, false);
        block(x, 14, rr + 11, 10, i ? '#77baff' : '#47ffad', null, false);
        tower(x, 0, count === 2 ? 51 : 60, H, i ? '#77baff' : '#47ffad', person?.weeks);
      });
    if (row === -3 || row === -1) glow(0, -130, 420, aura, 0.14);
  }
  g.restore();
  const fade = g.createLinearGradient(0, h * 0.69, 0, h);
  fade.addColorStop(0, '#060a1400');
  fade.addColorStop(1, '#060a14');
  g.fillStyle = fade;
  g.fillRect(0, 0, w, h);
  if (home && !small) {
    const mask = g.createLinearGradient(0, 0, w * 0.73, 0);
    mask.addColorStop(0, '#060a14');
    mask.addColorStop(0.34, '#060a14fa');
    mask.addColorStop(0.57, '#060a14dd');
    mask.addColorStop(0.86, '#060a1419');
    mask.addColorStop(1, '#060a1400');
    g.fillStyle = mask;
    g.fillRect(0, 0, w, h);
  }
}
