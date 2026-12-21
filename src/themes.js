// A single palette catalogue for Babylon, the canvas fallback, posters and both pickers.
export const themes = {
  midnight: {
    name: 'Midnight',
    zenith: '#050b16',
    mid: '#101941',
    edge: '#405fb5',
    glow: '#689dff',
    windows: '#a9c9ff',
  },
  sunset: {
    name: 'Sunset',
    zenith: '#190f33',
    mid: '#622e59',
    edge: '#fe9462',
    glow: '#ffbb75',
    windows: '#ffbb78',
  },
  polar: {
    name: 'Polar',
    zenith: '#021125',
    mid: '#0a3546',
    edge: '#1c828c',
    glow: '#59f5bf',
    windows: '#7cf9f3',
  },
  neon: {
    name: 'Neon',
    zenith: '#170437',
    mid: '#461291',
    edge: '#b656fa',
    glow: '#ff4bab',
    windows: '#ff63d9',
  },
  golden: {
    name: 'Golden Hour',
    zenith: '#291934',
    mid: '#a75a20',
    edge: '#ffd575',
    glow: '#fff7ad',
    windows: '#ffda79',
  },
  rose: {
    name: 'Rose',
    zenith: '#290c21',
    mid: '#992343',
    edge: '#ff6395',
    glow: '#ffb9c3',
    windows: '#ffb3ca',
  },
  aurora: {
    name: 'Aurora',
    zenith: '#021822',
    mid: '#084c41',
    edge: '#30dd90',
    glow: '#aaffe1',
    windows: '#67ffd2',
  },
  moonlight: {
    name: 'Moonlight',
    zenith: '#101627',
    mid: '#475b78',
    edge: '#b8d5fc',
    glow: '#d7eeff',
    windows: '#d7eeff',
  },
};
export const themeIds = Object.keys(themes);
export function themeId(id) {
  return themeIds.includes(id) ? id : 'midnight';
}
export function stepTheme(id, step) {
  const n = themeIds.length;
  return themeIds[(themeIds.indexOf(themeId(id)) + (step % n) + n) % n];
}
export function previewPath(id) {
  return '/themes/' + themeId(id) + '.webp';
}
