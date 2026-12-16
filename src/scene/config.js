// Shared constants and helpers for the city. One scene unit is about one metre.
export const LOT = 14; // distance between lot centres: one building plot plus its share of the street
export const ROAD_EVERY = 4; // every 4th grid line is a road, so each block is 3 x 3 plots
export const MAJOR_EVERY = 8; // every 8th line is a major avenue (double yellow line, wider traffic)
export const AVENUE_EVERY = ROAD_EVERY; // kept for older imports
export const SCALE = LOT / 5.2; // the flight and camera numbers were first tuned at a smaller grid

/** One rule for every tower in the city, including the visitor's: more contributions, taller tower. */
export const heightFor = (total) => {
  const h = 2.5 + 1.25 * Math.pow(Math.max(total, 0), 0.56);
  // Up to 160 m the height follows the formula exactly; above that it flattens toward 200 m but never stops rising.
  return Math.max(9, h <= 160 ? h : 160 + 40 * (1 - Math.exp(-(h - 160) / 40)));
};

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (t) => t * t * (3 - 2 * t);

/** Towers near the visitor's tower are capped so it stands out and the plane has room to fly. d = distance in scene units. */
export const capHeight = (heroH, d) => Math.max(14, 0.45 * heroH) + (Math.max(0, d - 14 * SCALE) * 1.1) / SCALE;
