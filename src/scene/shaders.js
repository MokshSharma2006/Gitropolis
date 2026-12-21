// GLSL for the city, written for Babylon.js ShaderMaterial. Colours are sRGB values written straight to the canvas.
import { Effect } from '@babylonjs/core/Materials/effect';

const HASH = /* glsl */ `
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
`;
const FOG = /* glsl */ `
uniform vec3 uFogColor; uniform float uFogDensity;
float fogAmount(float d){ float x = d * uFogDensity; return 1.0 - exp(-x * x); }
`;
// Traffic signal timing, identical to signalState() in traffic-sim.js: 0 red, 1 yellow, 2 green.
const SIGNAL = /* glsl */ `
float signalState(float axis, float t){
  float p = mod(t + (axis > 0.5 ? 15.0 : 0.0), 30.0);
  return p < 13.0 ? 2.0 : (p < 15.0 ? 1.0 : 0.0);
}
`;
const HEAD = 'precision highp float;\n';
// Rotate a local vector about Y so that local +z points along (sin h, cos h).
const ROT = /* glsl */ `
vec3 rotY(vec3 v, float h){ float c = cos(h), s = sin(h); return vec3(v.x * c + v.z * s, v.y, -v.x * s + v.z * c); }
`;

const SHADERS = {
  /* ------------------------------------------------------------ buildings */
  building: {
    vertex: HEAD + /* glsl */ `
attribute vec3 position; attribute vec3 normal;
attribute vec3 aOffset; attribute vec3 aSize; attribute vec4 aMeta;
uniform mat4 viewProjection; uniform mat4 view; uniform float uRise;
varying vec2 vUv; varying vec3 vNormal; varying vec3 vSize; varying vec4 vMeta; varying vec3 vWorld; varying float vDist;
void main(){
  float r = clamp((uRise * 1.7 - aMeta.y) / 0.7, 0.0, 1.0);
  float k = 1.0 - pow(1.0 - r, 3.0);
  vec3 p = vec3(position.x * aSize.x, position.y * aSize.y * k, position.z * aSize.z);
  vec3 world = p + aOffset;
  vSize = vec3(aSize.x, aSize.y * k, aSize.z);
  vUv = abs(normal.y) > 0.5 ? position.xz + 0.5 : vec2(abs(normal.x) > 0.5 ? position.z + 0.5 : position.x + 0.5, position.y);
  vNormal = normal; vMeta = aMeta; vWorld = world;
  vDist = length((view * vec4(world, 1.0)).xyz);
  gl_Position = viewProjection * vec4(world, 1.0);
}`,
    fragment: HEAD + /* glsl */ `
uniform float uTime; uniform vec4 uScan; uniform vec3 uScanColor; uniform vec3 uWindows;
varying vec2 vUv; varying vec3 vNormal; varying vec3 vSize; varying vec4 vMeta; varying vec3 vWorld; varying float vDist;
${HASH}${FOG}
void main(){
  vec3 n = normalize(vNormal);
  float seed = floor(vMeta.x * 256.0 + 0.5) * 0.00390625;
  float tall = vMeta.z;
  float kind = hash(vec2(seed, 1.7));
  // 0 brick, 1 concrete, 2 glass: low blocks are brick or concrete, towers are glass.
  float type = tall > 0.5 ? 2.0 : (tall > 0.2 ? (kind > 0.45 ? 2.0 : 1.0) : (kind > 0.55 ? 0.0 : 1.0));
  vec3 wall = type < 0.5 ? vec3(0.12, 0.14, 0.21) : (type < 1.5 ? vec3(0.10, 0.145, 0.225) : vec3(0.045, 0.08, 0.11));
  wall *= 0.8 + 0.4 * hash(vec2(seed, 9.1));
  float moon = max(dot(n, normalize(vec3(-0.55, 0.45, -0.7))), 0.0);
  vec3 col;
  float y = vUv.y * vSize.y;
  if (n.y > 0.5) {
    vec2 rp = vUv * vec2(vSize.x, vSize.z);
    float edge = min(min(rp.x, vSize.x - rp.x), min(rp.y, vSize.z - rp.y));
    vec3 roof = vec3(0.06, 0.065, 0.07) * (0.8 + 0.4 * hash(floor(rp * 1.5)));
    if (edge < 0.5) roof = vec3(0.17, 0.18, 0.19);
    float unit = step(0.86, hash(floor(rp / 2.8) + seed * 13.0)) * step(0.8, edge);
    roof = mix(roof, vec3(0.12, 0.125, 0.13), unit);
    col = mix(roof, vec3(0.9, 0.96, 1.0), vMeta.w * 0.85);
  } else if (n.y < -0.5) {
    col = wall * 0.3;
  } else {
    float fw = abs(n.x) > 0.5 ? vSize.z : vSize.x;
    vec2 cs = type < 0.5 ? vec2(3.4, 3.2) : (type < 1.5 ? vec2(3.8, 3.9) : vec2(1.7, 3.0));
    vec2 cell = vec2(vUv.x * fw / cs.x, y / cs.y);
    vec2 id = floor(cell); vec2 f = fract(cell);
    vec2 ws = type < 0.5 ? vec2(0.55, 0.55) : (type < 1.5 ? vec2(0.78, 0.55) : vec2(0.74, 0.68));
    vec2 mg = (1.0 - ws) * 0.5;
    float win = step(mg.x, f.x) * step(f.x, 1.0 - mg.x) * step(mg.y, f.y) * step(f.y, 1.0 - mg.y);
    float h1 = hash(id + seed * 57.3 + (abs(n.x) > 0.5 ? 11.0 : 0.0));
    float busy = 0.45 + 0.9 * hash(vec2(seed, 4.4));
    float litP = clamp((type < 0.5 ? 0.5 : (type < 1.5 ? 0.38 : 0.45)) * busy, 0.08, 0.8);
    float lit = step(1.0 - litP, h1);
    float ck = hash(id * 3.7 + seed);
    vec3 lc = type < 0.5 ? (ck < 0.75 ? vec3(1.0, 0.76, 0.48) : vec3(0.5, 0.68, 1.0)) : (ck < 0.4 ? vec3(1.0, 0.8, 0.55) : (ck < 0.92 ? vec3(0.84, 0.93, 1.0) : vec3(0.5, 0.68, 1.0)));
    lc = mix(lc,uWindows,ck<0.43?0.15:0.64);
    // Ground floor: shop fronts with a continuous lit band.
    float shop = step(y, 4.6) * step(1.0, y);
    float shopLit = step(0.25, hash(vec2(floor(vUv.x * fw / 4.0), seed * 31.0)));
    win = max(win, shop * step(0.5, f.y) * 0.0 + shop * step(0.1, fract(vUv.x * fw / 4.0)) * step(fract(vUv.x * fw / 4.0), 0.9) * step(1.0, y) * step(y, 3.9));
    lit = max(lit * (1.0 - shop), shop * shopLit);
    vec3 glassDark = vec3(0.025, 0.04, 0.06) + vec3(0.03, 0.05, 0.07) * vUv.y;
    col = wall * (0.55 + 0.9 * moon);
    col *= 1.0 - 0.18 * step(f.y, 0.06);
    col += vec3(1.0, 0.65, 0.35) * 0.09 * smoothstep(10.0, 0.0, y);
    vec3 base = col;
    col = mix(col, glassDark, win * (1.0 - lit));
    col = mix(col, lc * (0.58 + 0.35 * h1) * (shop > 0.5 ? 1.1 : 1.0), win * lit);
    // Far away, individual windows shimmer: blend toward the average brightness of the facade instead.
    vec3 avg = mix(base, uWindows * 0.60, ws.x * ws.y * litP * 0.8);
    col = mix(avg, col, (1.0-smoothstep(145.0, 435.0, vDist)));
    float dt = vSize.y - y;
    col = mix(col, vec3(0.9, 0.96, 1.0), vMeta.w * smoothstep(2.4, 0.0, dt) * 0.9);
  }
  float d = distance(vWorld.xz, uScan.xy);
  float ring = smoothstep(26.0, 0.0, abs(d - uScan.z)) * uScan.w;
  col += uScanColor * ring * (n.y > 0.5 ? 1.2 : 0.5);
  col = mix(col, uFogColor, fogAmount(vDist));
  gl_FragColor = vec4(col, 1.0);
}`,
  },

  /* --------------------------------------------------------------- ground: roads, kerbs, parks */
  ground: {
    vertex: HEAD + /* glsl */ `
attribute vec3 position;
uniform mat4 world; uniform mat4 viewProjection; uniform mat4 view;
varying vec3 vWorld; varying vec3 groundView;
void main(){
  vec4 w = world * vec4(position, 1.0);
  vWorld = w.xyz;
  groundView = (view * w).xyz;
  gl_Position = viewProjection * w;
}`,
    fragment: HEAD + /* glsl */ `
uniform sampler2D uLots;
uniform float uTime; uniform float uN; uniform float uLot;
uniform vec3 uHero; uniform vec3 uGreen;
varying vec3 vWorld; varying vec3 groundView;
${HASH}${FOG}
void main(){
  vec2 g = vWorld.xz / uLot + (uN - 1.0) * 0.5;
  vec2 cell = floor(g + 0.5);
  vec2 f = g - cell;
  vec2 m = f * uLot;
  float inCity = smoothstep(-2.0, 0.0, g.x + 0.5) * smoothstep(-2.0, 0.0, g.y + 0.5) * smoothstep(-2.0, 0.0, uN - 0.5 - g.x) * smoothstep(-2.0, 0.0, uN - 0.5 - g.y);
  float rx = step(mod(cell.x + 0.01, 4.0), 0.5);
  float rz = step(mod(cell.y + 0.01, 4.0), 0.5);
  float road = max(rx, rz);
  float junction = rx * rz;
  float cls = floor(texture2D(uLots, (cell + 0.5) / uN).r * 255.0 + 0.5);
  float grain = hash(floor(vWorld.xz * 1.3));
  vec3 col;
  vec3 warm = vec3(1.0, 0.7, 0.42);
  float pools = 0.0;

  if (road > 0.5) {
    col = vec3(0.062, 0.067, 0.077) * (0.85 + 0.3 * grain);
    if (junction < 0.5) {
      bool alongZ = rx > 0.5;
      float lat = alongZ ? m.x : m.y;
      float along = alongZ ? m.y : m.x;
      float cellAlong = alongZ ? cell.y : cell.x;
      float major = alongZ ? step(mod(cell.x + 0.01, 8.0), 0.5) : step(mod(cell.y + 0.01, 8.0), 0.5);
      float aLat = abs(lat);
      float dbl = major * step(abs(aLat - 0.22), 0.07);
      float cdash = (1.0 - major) * step(aLat, 0.1) * step(fract(along / 8.0 + 0.5), 0.45);
      float ldash = step(abs(aLat - 3.8), 0.08) * step(fract((along + 4.0) / 9.0), 0.35);
      float edge = step(abs(aLat - 6.55), 0.07);
      col = mix(col, vec3(0.8, 0.62, 0.1), dbl);
      col = mix(col, vec3(0.72, 0.74, 0.78), max(max(cdash, ldash), edge));
      float k = mod(cellAlong + 0.01, 4.0);
      float d = k < 2.0 ? along + 7.0 : 7.0 - along;
      float armEnd = step(k, 1.5) + step(2.5, k);
      float zebra = armEnd * step(0.4, d) * step(d, 3.2) * step(aLat, 6.6) * step(0.5, fract(lat / 1.2));
      float towardsLow = k < 2.0 ? 1.0 : 0.0;
      float approachSide = towardsLow > 0.5 ? step(lat, 0.0) : step(0.0, lat);
      float stopLine = armEnd * step(3.6, d) * step(d, 4.0) * step(aLat, 6.5) * approachSide;
      col = mix(col, vec3(0.78, 0.8, 0.84), max(zebra, stopLine));
      // Street lamps stand on both kerbs once per plot.
      float dl = length(vec2(aLat - 7.6, along));
      pools = exp(-dl * dl / 70.0);
    } else {
      vec2 ac = abs(m);
      float dl = length(ac - vec2(7.6));
      pools = exp(-dl * dl / 70.0);
    }
    col += warm * pools * 0.42;
  } else {
    float dx = mod(cell.x + 0.01, 4.0) < 1.5 ? (f.x + 0.5) * uLot : (mod(cell.x + 0.01, 4.0) > 2.5 ? (0.5 - f.x) * uLot : 99.0);
    float dz = mod(cell.y + 0.01, 4.0) < 1.5 ? (f.y + 0.5) * uLot : (mod(cell.y + 0.01, 4.0) > 2.5 ? (0.5 - f.y) * uLot : 99.0);
    float d = min(dx, dz);
    float along = dx < dz ? m.y : m.x;
    if (cls > 1.5) {
      // Park: lawn with a cross of paths.
      col = vec3(0.04, 0.13, 0.055) * (0.8 + 0.5 * grain);
      float path = max(step(abs(m.x), 0.9), step(abs(m.y), 0.9));
      col = mix(col, vec3(0.2, 0.19, 0.16), path);
    } else {
      col = vec3(0.07, 0.075, 0.083) * (0.85 + 0.3 * grain);
    }
    if (d < 3.0) {
      float tile = step(0.05, fract((dx < dz ? m.y : m.x) / 1.8 + 0.5)) * step(0.05, fract(d / 1.1));
      col = vec3(0.27, 0.28, 0.29) * (0.8 + 0.3 * tile) * (0.9 + 0.2 * grain);
      col = mix(col, vec3(0.3, 0.31, 0.32), step(d, 0.28));
      float dl = length(vec2(d - 0.6, along));
      col += warm * exp(-dl * dl / 70.0) * 0.3;
    }
  }

  float hd = distance(vWorld.xz, uHero.xy);
  col += uGreen * (exp(-hd * 0.018) * 0.38 + smoothstep(2.5, 0.0, abs(hd - 30.0)) * 0.3) * uHero.z;
  col = mix(uFogColor * 0.7, col, inCity);
  col = mix(col, uFogColor, fogAmount(length(groundView)));
  gl_FragColor = vec4(col, 1.0);
}`,
  },

  /* --------------------------------------------------------------------- cars */
  car: {
    vertex: HEAD + ROT + /* glsl */ `
attribute vec3 position; attribute vec3 normal; attribute float aPart;
attribute vec4 aDyn; attribute vec3 aColor; attribute vec3 aDim;
uniform mat4 viewProjection; uniform mat4 view;
varying vec3 vNormal; varying float vPart; varying vec3 vColor; varying float vBrake; varying float vDist; varying float vY;
void main(){
  vec3 p = rotY(position * aDim, aDyn.z);
  vec3 world = p + vec3(aDyn.x, 0.0, aDyn.y);
  vNormal = rotY(normal, aDyn.z); vPart = aPart; vColor = aColor; vBrake = aDyn.w; vY = position.y;
  vDist = length((view * vec4(world, 1.0)).xyz);
  gl_Position = viewProjection * vec4(world, 1.0);
}`,
    fragment: HEAD + /* glsl */ `
varying vec3 vNormal; varying float vPart; varying vec3 vColor; varying float vBrake; varying float vDist; varying float vY;
${FOG}
void main(){
  vec3 n = normalize(vNormal);
  float lightL = 0.38 + 0.3 * n.y + 0.3 * max(dot(n, normalize(vec3(-0.4, 0.6, 0.5))), 0.0);
  vec3 col;
  if (vPart < 1.5) col = vColor * lightL * 0.85;                       // paint
  else if (vPart < 2.5) col = n.y > 0.5 ? vColor * lightL * 0.85 : vec3(0.025, 0.04, 0.06) + vec3(0.06, 0.08, 0.1) * (0.5 + n.y); // glass, painted roof
  else if (vPart < 3.5) col = vec3(0.02);                                // tyres
  else if (vPart < 4.5) col = vec3(1.0, 0.95, 0.8) * 1.5;                // headlights
  else col = vec3(0.9, 0.04, 0.04) * (0.7 + 1.6 * vBrake);               // tail lights, brighter when braking
  col = mix(col, uFogColor, fogAmount(vDist));
  gl_FragColor = vec4(col, 1.0);
}`,
  },

  /* ------------------------------------------------- lamp posts, traffic signals, trees, masts */
  prop: {
    // One shader for instanced props. aInfo.x = kind: 0 lamp, 1 signal, 2 tree, 3 aviation mast.
    vertex: HEAD + ROT + /* glsl */ `
attribute vec3 position; attribute vec3 normal; attribute float aPart;
attribute vec4 aPos; attribute vec4 aInfo;
uniform mat4 viewProjection; uniform mat4 view; uniform float uKind;
varying vec3 vNormal; varying float vPart; varying vec4 vInfo; varying float vDist; varying vec3 vWorld;
void main(){
  vec3 p = position;
  if (uKind > 1.5 && uKind < 2.5) p *= aPos.w;                                   // trees are scaled
  if (uKind > 3.5 && uKind < 4.5) p = position * aInfo.xyz;                      // pavement slabs: unit box scaled to size
  if (uKind > 4.5 && aPart > 2.5) p.z += sin(aPos.w) * 0.3 * sign(position.x);  // walking: legs swing
  vec3 world = rotY(p, aPos.z) + vec3(aPos.x, 0.0, aPos.y);
  if (uKind < 3.5 || uKind > 4.5) world.y += 0.18;                                // stand on top of the pavement
  if (uKind > 2.5 && uKind < 3.5) world.y += aInfo.w;
  vNormal = rotY(normal, aPos.z); vPart = aPart; vInfo = aInfo; vWorld = world;
  vDist = length((view * vec4(world, 1.0)).xyz);
  gl_Position = viewProjection * vec4(world, 1.0);
}`,
    fragment: HEAD + SIGNAL + HASH + /* glsl */ `
uniform float uTime; uniform float uKind;
varying vec3 vNormal; varying float vPart; varying vec4 vInfo; varying float vDist; varying vec3 vWorld;
${FOG}
void main(){
  vec3 n = normalize(vNormal);
  float lightL = 0.4 + 0.35 * n.y + 0.35 * max(dot(n, normalize(vec3(-0.55, 0.45, -0.7))), 0.0);
  vec3 col = vec3(0.12, 0.125, 0.135) * lightL;
  if (uKind < 0.5) {
    if (vPart > 1.5) col = vec3(1.0, 0.78, 0.5) * 1.7;                      // lamp head
  } else if (uKind < 1.5) {
    float st = signalState(vInfo.y, uTime);
    if (vPart > 2.5 && vPart < 3.5) col = st < 0.5 ? vec3(1.0, 0.1, 0.08) * 1.8 : vec3(0.14, 0.02, 0.02);
    else if (vPart > 3.5 && vPart < 4.5) col = (st > 0.5 && st < 1.5) ? vec3(1.0, 0.7, 0.1) * 1.8 : vec3(0.14, 0.1, 0.02);
    else if (vPart > 4.5) col = st > 1.5 ? vec3(0.1, 1.0, 0.4) * 1.8 : vec3(0.02, 0.12, 0.05);
    else if (vPart > 1.5) col = vec3(0.04, 0.045, 0.05);
  } else if (uKind < 2.5) {
    if (vPart < 1.5) col = vec3(0.1, 0.07, 0.045) * lightL * 1.3;           // trunk
    else {
      float v = hash(vec2(vInfo.x, 3.3));
      col = vec3(0.035 + 0.05 * v, 0.12 + 0.1 * v, 0.045) * (0.6 + 0.9 * lightL);
      col += vec3(1.0, 0.7, 0.4) * 0.05 * smoothstep(8.0, 0.0, vWorld.y);
    }
  } else if (uKind < 3.5) {
    if (vPart > 1.5) { float b = step(0.0, sin(uTime * 2.2 + vInfo.x * 10.0)); col = vec3(1.0, 0.1, 0.08) * (0.25 + 2.2 * b); }
  } else if (uKind < 4.5) {
    // Pavement slab: paving slabs on top, a lighter kerb face on the sides.
    if (n.y > 0.5) {
      float tile = step(0.035, fract(vWorld.x / 1.5)) * step(0.035, fract(vWorld.z / 1.5));
      col = vec3(0.3, 0.31, 0.325) * (0.8 + 0.2 * tile) * (0.9 + 0.2 * hash(floor(vWorld.xz / 1.5))) + vec3(1.0, 0.7, 0.4) * 0.04;
    } else col = vec3(0.46, 0.47, 0.48) * (0.7 + 0.5 * lightL);
  } else {
    // Pedestrian
    col = vPart < 1.5 ? vInfo.rgb * lightL : (vPart < 2.5 ? vec3(0.62, 0.46, 0.38) * lightL : vec3(0.06, 0.08, 0.13) * lightL);
  }
  col = mix(col, uFogColor, fogAmount(vDist));
  gl_FragColor = vec4(col, 1.0);
}`,
  },

  /* ---------------------------------------------------------------- sky and stars */
  sky: {
    vertex: HEAD + /* glsl */ `
attribute vec3 position;
uniform mat4 world; uniform mat4 viewProjection;
varying vec3 vDir;
void main(){ vDir = normalize(position); gl_Position = viewProjection * world * vec4(position, 1.0); }`,
    fragment: HEAD + /* glsl */ `
uniform vec3 uZenith; uniform vec3 uMid; uniform vec3 uHorizon; uniform vec3 uGlow; uniform vec3 uFogColor;
varying vec3 vDir;
void main(){
  float h = normalize(vDir).y;
  vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.32, h));
  col = mix(col, uZenith, smoothstep(0.22, 0.85, h));
  col += uGlow * exp(-abs(h) * 14.0) * 0.32; // light from the city on the horizon
  vec3 m = normalize(vec3(-0.55, 0.36, -0.75));
  float d = dot(vDir, m);
  col += vec3(0.85, 0.9, 1.0) * smoothstep(0.9984, 0.9991, d);
  col += vec3(0.4, 0.55, 0.75) * pow(max(d, 0.0), 80.0) * 0.3;
  col = mix(col, uFogColor, 1.0 - smoothstep(-0.042, 0.13, h));
  gl_FragColor = vec4(col, 1.0);
}`,
  },

  stars: {
    vertex: HEAD + /* glsl */ `
attribute vec3 position; attribute float aSize; attribute float aTw;
uniform mat4 world; uniform mat4 viewProjection; uniform float uTime; uniform float uScale;
varying float vA;
void main(){
  vA = 0.5 + 0.4 * sin(uTime * (0.6 + aTw) + aTw * 40.0);
  gl_PointSize = clamp(aSize * uScale, 1.0, 3.0);
  gl_Position = viewProjection * world * vec4(position, 1.0);
}`,
    fragment: HEAD + /* glsl */ `
varying float vA;
void main(){
  float d = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.0, d) * vA * 0.7;
  gl_FragColor = vec4(vec3(0.82, 0.88, 1.0) * a, a);
}`,
  },

  /* ----------------------------------------------------- the visitor's beacon and plane trail */
  beam: {
    vertex: HEAD + /* glsl */ `
attribute vec3 position;
uniform mat4 worldViewProjection; uniform float uHeight;
varying float vY;
void main(){ vY = position.y / uHeight + 0.5; gl_Position = worldViewProjection * vec4(position, 1.0); }`,
    fragment: HEAD + /* glsl */ `
uniform vec3 uColor; uniform float uOpacity; uniform float uTime; varying float vY;
void main(){
  float fade = pow(1.0 - clamp(vY, 0.0, 1.0), 1.6);
  float pulse = 0.85 + 0.15 * sin(uTime * 2.0 + vY * 18.0);
  float a = fade * pulse * uOpacity;
  gl_FragColor = vec4(uColor * a, a);
}`,
  },

  trail: {
    vertex: HEAD + /* glsl */ `
attribute vec3 position; attribute float aAge;
uniform mat4 viewProjection; uniform mat4 view; uniform float uScale;
varying float vA;
void main(){
  vA = clamp(1.0 - aAge, 0.0, 1.0);
  float dist = length((view * vec4(position, 1.0)).xyz);
  gl_PointSize = clamp((0.7 + 1.5 * vA) * uScale / max(dist, 1.0), 1.0, 44.0);
  gl_Position = viewProjection * vec4(position, 1.0);
}`,
    fragment: HEAD + /* glsl */ `
uniform vec3 uColor; varying float vA;
void main(){
  float d = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.0, d) * vA * 0.8;
  vec3 c = mix(uColor, vec3(0.7, 0.9, 1.0), 1.0 - vA);
  gl_FragColor = vec4(c * a, a);
}`,
  },
};

/** Put every shader into Babylon's store once; materials refer to them by name. */
export function registerShaders() {
  for (const [name, { vertex, fragment }] of Object.entries(SHADERS)) {
    Effect.ShadersStore[`${name}VertexShader`] = vertex;
    Effect.ShadersStore[`${name}FragmentShader`] = fragment;
  }
}

/** Fragment shaders shared with the A-Frame (three.js) VR city. They only declare their own uniforms and varyings. */
export const FRAGMENTS = { building: SHADERS.building.fragment, ground: SHADERS.ground.fragment, car: SHADERS.car.fragment, prop: SHADERS.prop.fragment };
