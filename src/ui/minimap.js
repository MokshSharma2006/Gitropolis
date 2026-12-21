// One cached plan and a lightweight moving camera marker. No second WebGL context.
export function minimap(canvas, city, jump) {
  const data = city.getMapData(),
    span = data.N * data.lot;
  const base = document.createElement('canvas');
  const size = (base.width = base.height = canvas.width);
  const px = (x) => size * (0.5 + x / span);
  const b = base.getContext('2d'),
    g = canvas.getContext('2d');
  for (const l of data.lots) {
    b.fillStyle = l.dev ? 'white' : l.H > 50 ? '#7786a9' : '#3e4f6d';
    b.fillRect(px(l.x) - 1, px(l.z) - 1, 2.8, 2.8);
  }
  canvas.onclick = (e) => {
    const r = canvas.getBoundingClientRect();
    jump(((e.clientX - r.left) / r.width - 0.5) * span, ((e.clientY - r.top) / r.height - 0.5) * span);
  };
  let last = 0;
  return () => {
    if (canvas.hidden || performance.now() - last < 90) return;
    last = performance.now();
    const { cam, hero } = city.getMapState();
    g.clearRect(0, 0, size, size);
    g.drawImage(base, 0, 0);
    if (hero) {
      g.fillStyle = '#52ffac';
      g.beginPath();
      g.arc(px(hero.x), px(hero.z), 8, 0, 7);
      g.fill();
    }
    g.save();
    g.translate(px(cam.x), px(cam.z));
    g.rotate(-cam.yaw);
    g.fillStyle = '#8addff';
    g.beginPath();
    g.moveTo(-8, -7);
    g.lineTo(8, -7);
    g.lineTo(0, 12);
    g.fill();
    g.restore();
  };
}
