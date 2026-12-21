import { airfieldZ, phases } from '../scene/route.js';

// Top-down view, facing along +Z like the pilot at takeoff. Cache the city
// and planned route separately from the moving icons.
export function flightNav(panel, city) {
  const canvas = panel.querySelector('canvas'),
    ctx = canvas.getContext('2d');
  const label = panel.querySelector('strong'),
    dest = panel.querySelector('span');
  const bar = panel.querySelector('i'),
    alt = panel.querySelector('small');
  const { N, lot, lots } = city.getMapData(),
    edge = (N * lot) / 2;
  const base = document.createElement('canvas'),
    bg = base.getContext('2d');
  const w = (base.width = canvas.width),
    h = (base.height = canvas.height);
  const sx = (w - 42) / (edge * 2),
    sy = (h - 52) / (edge - airfieldZ(N));
  const x = (v) => w / 2 - v * sx,
    y = (v) => 24 + (edge - v) * sy;
  const mint = '#57ffc0',
    blue = '#84caff';
  let lastLine,
    lastPhase,
    lastTime = 0;
  function route(g, line, limit) {
    g.beginPath();
    g.moveTo(x(0), y(airfieldZ(N)));
    for (let i = 0; i < line.pts.length && line.len[i] <= limit; i += 3) {
      const p = line.pts[i];
      g.lineTo(x(p.x), y(p.z));
    }
  }
  function disc(g, p, r, color) {
    g.beginPath();
    g.arc(x(p.x), y(p.z), r, 0, Math.PI * 2);
    g.fillStyle = color;
    g.fill();
  }
  function prepare(line) {
    bg.clearRect(0, 0, w, h);
    for (const l of lots) {
      bg.fillStyle = l.H > 65 ? '#607c9b' : '#344760';
      bg.fillRect(x(l.x) - lot * sx * 0.38, y(l.z) - lot * sy * 0.38, lot * sx * 0.76, lot * sy * 0.76);
    }
    bg.fillStyle = '#324660';
    bg.fillRect(w / 2 - 10, y(airfieldZ(N) + 260), 20, 260 * sy);
    bg.font = 'bold 21px monospace';
    bg.fillStyle = '#acbfd3';
    bg.fillText('RWY 01', w / 2 + 24, h - 25);
    route(bg, line, Infinity);
    bg.strokeStyle = '#d3e8ffad';
    bg.lineWidth = 3;
    bg.setLineDash([7, 7]);
    bg.stroke();
    bg.setLineDash([]);
    lastLine = line;
    lastPhase = -1;
  }
  return (login) => {
    const { line, progress: p, hero, plane, heading, sweeps } = city.getMapState();
    if (!p || !plane || !line || panel.hidden) return;
    const now = performance.now();
    if (lastLine !== line) {
      prepare(line);
      dest.textContent = '@' + login;
    }
    const caption = p.phase === 3 ? 'Scanning ' + (p.sector + 1) + ' / 3' : phases[p.phase];
    if (lastPhase !== caption) {
      label.textContent = caption;
      lastPhase = caption;
    } else if (now - lastTime < 45) return;
    lastTime = now;
    alt.textContent = Math.round(plane.y) + ' m';
    bar.style.transform = 'scaleX(' + p.ratio + ')';
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(base, 0, 0);
    const pulse = (now % 1300) / 1300;
    for (let i = 0; i < sweeps.length; i++) {
      if (p.sector < i) break;
      const searching = p.sector === i;
      disc(ctx, sweeps[i], searching ? 16 + 26 * pulse : 27, '#56cdff38');
      disc(ctx, sweeps[i], 5, blue);
    }
    route(ctx, line, p.distance);
    ctx.lineTo(x(plane.x), y(plane.z));
    ctx.strokeStyle = blue;
    ctx.lineWidth = 4;
    ctx.stroke();
    disc(ctx, hero, 15 + pulse * 15, '#56ffc035');
    disc(ctx, hero, 12, '#0b2631');
    disc(ctx, hero, 8, mint);
    ctx.save();
    ctx.translate(x(plane.x), y(plane.z));
    ctx.rotate(-heading);
    ctx.beginPath();
    for (const [a, b] of [
      [0, -21],
      [5, -6],
      [19, 4],
      [19, 9],
      [4, 5],
      [3, 13],
      [9, 18],
      [9, 21],
      [0, 19],
      [-9, 21],
      [-9, 18],
      [-3, 13],
      [-4, 5],
      [-19, 9],
      [-19, 4],
      [-5, -6],
    ])
      ctx.lineTo(a, b);
    ctx.closePath();
    ctx.strokeStyle = '#091929';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.fillStyle = 'white';
    ctx.fill();
    ctx.restore();
  };
}
