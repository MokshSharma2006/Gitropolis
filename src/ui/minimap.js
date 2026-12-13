// The minimap, drawn with PixiJS (a 2D renderer) in its own small canvas above the 3D city.
import { Application, Graphics, Container } from 'pixi.js';

const COLOURS = { bg: 0x0d1626, road: 0x2b3b52, park: 0x1c5a37, low: 0x5b6b82, mid: 0x7b8da6, high: 0x9fb2cc, tall: 0xcfe0f5, dev: 0xffffff, you: 0x22c55e, cam: 0x7dd3fc };

export async function createMinimap(host, city, { onSelect } = {}) {
  const size = host.clientWidth || 168;
  const app = new Application();
  await app.init({ width: size, height: size, backgroundAlpha: 0, antialias: true, resolution: Math.min(window.devicePixelRatio || 1, 2), autoDensity: true });
  app.canvas.setAttribute('aria-hidden', 'true');
  host.append(app.canvas);

  const data = city.getMapData();
  const span = data.N * data.lot;
  const pad = 8;
  const k = (size - pad * 2) / span; // pixels per metre
  const px = (x) => size / 2 + x * k;

  // Static layer: roads, parks and every building, drawn once.
  const base = new Graphics();
  base.roundRect(0, 0, size, size, 12).fill(COLOURS.bg);
  const roadW = Math.max(1.4, data.lot * k * 0.55);
  for (let i = 0; i < data.N; i += 4) {
    const c = px((i - data.half) * data.lot);
    base.rect(c - roadW / 2, pad, roadW, size - pad * 2).fill(COLOURS.road);
    base.rect(pad, c - roadW / 2, size - pad * 2, roadW).fill(COLOURS.road);
  }
  for (const p of data.parks) base.rect(px(p.x) - data.lot * k * 0.4, px(p.z) - data.lot * k * 0.4, data.lot * k * 0.8, data.lot * k * 0.8).fill(COLOURS.park);
  for (const l of data.lots) {
    const w = Math.max(1.2, l.w * k * 1.05);
    const colour = l.dev ? COLOURS.dev : l.H < 22 ? COLOURS.low : l.H < 60 ? COLOURS.mid : l.H < 100 ? COLOURS.high : COLOURS.tall;
    base.rect(px(l.x) - w / 2, px(l.z) - w / 2, w, w).fill(colour);
  }
  app.stage.addChild(base);

  // Live layer: where you are looking, the plane, and your tower.
  const live = new Container();
  const cone = new Graphics();
  const marks = new Graphics();
  live.addChild(cone, marks);
  app.stage.addChild(live);

  app.ticker.maxFPS = 30;
  app.ticker.add(() => {
    const s = city.getMapState();
    cone.clear();
    marks.clear();
    const cx = Math.max(4, Math.min(size - 4, px(s.cam.x)));
    const cz = Math.max(4, Math.min(size - 4, px(s.cam.z)));
    const len = 30;
    const a = s.cam.yaw;
    const half = 0.62; // half field of view, radians
    cone.moveTo(cx, cz)
      .lineTo(cx + Math.sin(a - half) * len, cz + Math.cos(a - half) * len)
      .lineTo(cx + Math.sin(a + half) * len, cz + Math.cos(a + half) * len)
      .closePath().fill({ color: COLOURS.cam, alpha: 0.28 });
    marks.circle(cx, cz, 2.6).fill(COLOURS.cam).stroke({ color: 0x0b1220, width: 1 });
    if (s.hero) {
      const pulse = (performance.now() / 1200) % 1;
      marks.circle(px(s.hero.x), px(s.hero.z), 3 + pulse * 9).stroke({ color: COLOURS.you, width: 1.4, alpha: 1 - pulse });
      marks.circle(px(s.hero.x), px(s.hero.z), 3).fill(COLOURS.you);
    }
    if (s.plane) marks.circle(px(s.plane.x), px(s.plane.z), 2.2).fill(0xffffff);
  });

  app.canvas.addEventListener('pointerdown', (e) => {
    const r = app.canvas.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width * size - size / 2) / k;
    const z = ((e.clientY - r.top) / r.height * size - size / 2) / k;
    onSelect?.(x, z);
  });
  app.canvas.style.cursor = 'pointer';
  return { destroy: () => app.destroy(true) };
}
