// 16×16 block textures for the banners, ported from the site's
// components/textures.ts and extended (grass top, log rings, obsidian, planks).
// Each generator returns a Uint8ClampedArray of 16*16*3 RGB values.

export const TS = 16;

function rng(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function h2(x, y, s) {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
function noise(x, y, s) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = h2(xi, yi, s), b = h2(xi + 1, yi, s), c = h2(xi, yi + 1, s), d = h2(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const ramp = (...h) => h.map(hex);
const pick = (r, n) => r[Math.max(0, Math.min(r.length - 1, Math.floor(n * r.length)))];
function make(fn) {
  const t = new Uint8ClampedArray(TS * TS * 3);
  for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) set(t, x, y, fn(x, y));
  return t;
}
function set(t, x, y, c) {
  if (x < 0 || y < 0 || x >= TS || y >= TS) return;
  const o = (y * TS + x) * 3;
  t[o] = c[0]; t[o + 1] = c[1]; t[o + 2] = c[2];
}
export const rgbAt = (t, x, y) => { const o = (y * TS + x) * 3; return [t[o], t[o + 1], t[o + 2]]; };

const STONE = ramp("#48484d", "#5a5a5f", "#6b6b70", "#7c7c81", "#8e8e93", "#a3a3a8");
const DIRT = ramp("#47301b", "#5a3d24", "#6c4a2d", "#7e5836", "#916642", "#a6774f");
const GRASS = ramp("#335f22", "#3f7629", "#4b8b31", "#5aa03a", "#6cb546", "#80c752");
const BARK = ramp("#3e2a17", "#4d341d", "#5c3f24", "#6b4a2b", "#7a5532");
const WOOD = ramp("#7a5a32", "#8e6b3d", "#a07c48", "#b18c55");
const LEAF = ramp("#1d4217", "#25541d", "#2e6624", "#38782b", "#448a34", "#529c3e");
const OBS = ramp("#0b0812", "#120d1d", "#1a1328", "#231a36");
const OAK = ramp("#5e4224", "#6f4f2c", "#815d34", "#936b3d", "#a47a47");

export function stone(seed) {
  const r = rng(seed);
  const t = make((x, y) => pick(STONE, noise(x * 0.5, y * 0.5, seed) * 0.5 + r() * 0.5));
  for (let k = 0; k < 7; k++) {
    const x = Math.floor(r() * TS), y = Math.floor(r() * TS), c = k % 2 ? STONE[4] : STONE[1];
    set(t, x, y, c); set(t, x + 1, y, c);
    if (r() < 0.6) set(t, x, y + 1, c);
  }
  for (let k = 0; k < 3; k++) {
    let x = Math.floor(r() * TS), y = Math.floor(r() * TS);
    const dx = r() < 0.5 ? 1 : 0, dy = dx ? (r() < 0.5 ? 1 : 0) : 1;
    for (let s = 0, n = 2 + Math.floor(r() * 3); s < n; s++) { set(t, x, y, STONE[0]); set(t, x + 1, y + 1, STONE[1]); x += dx; y += dy; }
  }
  for (let k = 0; k < 4; k++) set(t, Math.floor(r() * TS), Math.floor(r() * TS), STONE[5]);
  return t;
}

export function dirt(seed) {
  const r = rng(seed);
  const t = make((x, y) => pick(DIRT, noise(x * 0.5, y * 0.5, seed) * 0.45 + r() * 0.55));
  for (let k = 0; k < 4; k++) {
    const x = Math.floor(r() * TS), y = Math.floor(r() * TS);
    set(t, x, y, DIRT[5]);
    if (r() < 0.5) set(t, x + 1, y, DIRT[4]);
    set(t, x, y + 1, DIRT[1]);
  }
  for (let k = 0; k < 5; k++) set(t, Math.floor(r() * TS), Math.floor(r() * TS), DIRT[0]);
  return t;
}

export function grassSide(seed) {
  const t = dirt(seed + 50);
  const r = rng(seed);
  for (let x = 0; x < TS; x++) {
    const drip = 2 + Math.floor(r() * 2) + (r() < 0.25 ? 2 : 0);
    for (let y = 0; y < drip; y++) set(t, x, y, pick(GRASS, 0.35 + r() * 0.65 - y * 0.08));
    set(t, x, drip, GRASS[0]);
  }
  for (let x = 0; x < TS; x++) if (r() < 0.4) set(t, x, 0, GRASS[5]);
  return t;
}

export function grassTop(seed) {
  const r = rng(seed);
  const t = make((x, y) => pick(GRASS, noise(x * 0.45, y * 0.45, seed) * 0.5 + r() * 0.5));
  // short light blades and dark gaps
  for (let k = 0; k < 9; k++) { const x = Math.floor(r() * TS), y = Math.floor(r() * TS); set(t, x, y, GRASS[5]); set(t, x, y + 1, GRASS[3]); }
  for (let k = 0; k < 6; k++) set(t, Math.floor(r() * TS), Math.floor(r() * TS), GRASS[0]);
  return t;
}

export function log(seed) {
  const r = rng(seed);
  const t = make((x, y) => pick(BARK, noise(x * 1.1, y * 0.14, seed) * 0.75 + r() * 0.25));
  for (let x = 0; x < TS; x++) if (h2(x, 0, seed) < 0.22) for (let y = 0; y < TS; y++) if (r() < 0.8) set(t, x, y, BARK[0]);
  return t;
}

export function logTop(seed) {
  const r = rng(seed);
  return make((x, y) => {
    if (x === 0 || y === 0 || x === TS - 1 || y === TS - 1) return pick(BARK, r());
    const d = Math.hypot(x - 7.5, y - 7.5);
    return pick(WOOD, (Math.sin(d * 1.7) + 1) / 2 * 0.8 + r() * 0.2);
  });
}

export function leaves(seed) {
  const r = rng(seed);
  return make((x, y) => (r() < 0.14 ? hex("#122a10") : pick(LEAF, noise(x * 0.5, y * 0.5, seed) * 0.45 + r() * 0.55)));
}

export function obsidian(seed) {
  const r = rng(seed);
  const t = make((x, y) => pick(OBS, noise(x * 0.4, y * 0.4, seed) * 0.6 + r() * 0.4));
  for (let k = 0; k < 6; k++) {
    const x = Math.floor(r() * TS), y = Math.floor(r() * TS);
    set(t, x, y, hex("#5b3f8f")); set(t, x + 1, y, hex("#3b2a60"));
    if (r() < 0.5) set(t, x, y + 1, hex("#3b2a60"));
  }
  return t;
}

export function planks(seed) {
  const r = rng(seed);
  const joint = [3, 11, 7, 13];
  return make((x, y) => {
    const row = Math.floor(y / 4);
    if (y % 4 === 3) return OAK[0];
    if (x === joint[row]) return OAK[1];
    return pick(OAK, 0.3 + noise(x * 0.25, y * 1.2 + row * 9, seed) * 0.55 + r() * 0.15);
  });
}
