// More 16×16 block textures for the post scenes, drawn from scratch in the
// same way as textures.js. Each generator returns 16*16*3 RGB values.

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
export const ramp = (...h) => h.map(hex);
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
const get = (t, x, y) => { const o = (y * TS + x) * 3; return [t[o], t[o + 1], t[o + 2]]; };
const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);

/* generic noisy fill from a palette */
export function noisy(pal, seed = 1, scale = 0.5, grain = 0.5) {
  const r = rng(seed);
  return make((x, y) => pick(ramp(...pal), noise(x * scale, y * scale, seed) * (1 - grain) + r() * grain));
}

export const sand = (s = 1) => noisy(["#cdb57c", "#d8c28a", "#e1cb94", "#e8d4a0", "#efdcab"], s, 0.45, 0.6);
export function sandstoneSide(s = 2) {
  const P = ramp("#c9ad72", "#d6bc82", "#dfc68e", "#e7d09a");
  const r = rng(s);
  return make((x, y) => {
    if (y === 3 || y === 11) return [176, 148, 96];
    if (y < 3) return pick(P, 0.55 + r() * 0.45);
    return pick(P, noise(x * 0.6, y * 0.3, s) * 0.6 + r() * 0.4);
  });
}
export const sandstoneTop = (s = 3) => noisy(["#d6bc82", "#dfc68e", "#e7d09a", "#eed8a4"], s, 0.3, 0.35);
export const snow = (s = 4) => noisy(["#e6eef7", "#eef4fb", "#f5f9fd", "#ffffff"], s, 0.4, 0.5);
export function ice(s = 5) {
  const r = rng(s);
  const t = noisy(["#8fb8ef", "#9cc3f3", "#a9cdf6", "#b6d6f8"], s, 0.3, 0.3);
  for (let k = 0; k < 3; k++) { let x = Math.floor(r() * TS), y = Math.floor(r() * TS); for (let i = 0; i < 6; i++) { set(t, x, y, [214, 233, 252]); x += r() < 0.5 ? 1 : 0; y += 1; } }
  return t;
}
export function cobble(s = 6, pal = ["#5d5d63", "#6d6d73", "#7e7e84", "#8f8f95", "#a2a2a8"]) {
  const P = ramp(...pal), r = rng(s);
  // stones = cells of a jittered grid, gaps darker
  const pts = [];
  for (let gy = 0; gy < 4; gy++) for (let gx = 0; gx < 4; gx++) pts.push([gx * 4 + 1 + r() * 2, gy * 4 + 1 + r() * 2, r()]);
  return make((x, y) => {
    let d1 = 1e9, d2 = 1e9, v = 0;
    for (const [px, py, pv] of pts) for (const ox of [-16, 0, 16]) for (const oy of [-16, 0, 16]) {
      const d = Math.hypot(x - px - ox, y - py - oy);
      if (d < d1) { d2 = d1; d1 = d; v = pv; } else if (d < d2) d2 = d;
    }
    if (d2 - d1 < 0.9) return P[0];
    return pick(P, 0.25 + v * 0.5 + (y % 4 === 0 ? 0.1 : 0) + r() * 0.2);
  });
}
export function mossy(base, s = 7) {
  const r = rng(s), M = ramp("#4d6b2a", "#5c7d33", "#6b8f3c");
  const t = base.slice();
  for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) if (noise(x * 0.35, y * 0.35, s) > 0.58) set(t, x, y, pick(M, r()));
  return t;
}
export function stoneBricks(s = 8, pal = ["#5f5f66", "#6f6f76", "#7d7d84", "#8a8a91"]) {
  const P = ramp(...pal), r = rng(s);
  return make((x, y) => {
    const row = Math.floor(y / 8), off = row % 2 ? 4 : 0;
    if (y % 8 === 7) return [64, 64, 70];
    if ((x + off) % 8 === 7) return [70, 70, 76];
    if (y % 8 === 0 || (x + off) % 8 === 0) return pick(P, 0.85 + r() * 0.15);
    return pick(P, noise(x * 0.5, y * 0.5, s) * 0.5 + r() * 0.4);
  });
}
export function deepslate(s = 9) {
  const P = ramp("#3a3a44", "#43434e", "#4c4c57", "#565662"), r = rng(s);
  return make((x, y) => pick(P, noise(x * 0.8, y * 0.25, s) * 0.6 + r() * 0.4));
}
export const gravel = (s = 10) => noisy(["#6a6460", "#7d7672", "#8f8884", "#a29b96", "#5a5450"], s, 0.9, 0.8);
export function ore(base, color, s = 11) {
  const r = rng(s), C = ramp(...color);
  const t = base.slice();
  for (let k = 0; k < 5; k++) {
    const cx = 2 + Math.floor(r() * 12), cy = 2 + Math.floor(r() * 12);
    for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1], [-1, 0]]) if (r() < 0.85) set(t, cx + dx, cy + dy, pick(C, r()));
    set(t, cx, cy, C[C.length - 1]);
  }
  return t;
}
export const netherrack = (s = 12) => noisy(["#5a1f1f", "#6e2626", "#7f2e2c", "#8f3a36", "#a24440"], s, 0.9, 0.75);
export function crimsonTop(s = 13) { return noisy(["#7a1418", "#8f1b1f", "#a3242a", "#b52e33"], s, 0.5, 0.6); }
export function magma(s = 14) {
  const r = rng(s), B = ramp("#3a1a14", "#4a1f16", "#5a261a"), H = ramp("#c2410c", "#ea580c", "#fb923c");
  return make((x, y) => (noise(x * 0.45, y * 0.45, s) > 0.62 ? pick(H, r()) : pick(B, r())));
}
export const glowstone = (s = 15) => noisy(["#9a6a2a", "#c8913a", "#e6b44c", "#f8d36a", "#ffe9a0"], s, 0.7, 0.7);
export function endStone(s = 16) {
  const r = rng(s);
  const t = noisy(["#d9d79c", "#e0dea6", "#e7e5b0", "#eeecba"], s, 0.5, 0.4);
  for (let k = 0; k < 10; k++) set(t, Math.floor(r() * TS), Math.floor(r() * TS), [196, 192, 136]);
  return t;
}
export function bricks(s = 17) {
  const P = ramp("#8a3b2c", "#9a4433", "#a94e3b", "#b65a45"), r = rng(s);
  return make((x, y) => {
    const row = Math.floor(y / 4), off = row % 2 ? 4 : 0;
    if (y % 4 === 3 || (x + off) % 8 === 7) return [176, 168, 156];
    return pick(P, r());
  });
}
export const wool = (pal, s = 18) => {
  const P = ramp(...pal), r = rng(s);
  return make((x, y) => pick(P, ((x + y * 3) % 5) / 8 + noise(x * 0.7, y * 0.7, s) * 0.4 + r() * 0.25));
};
export const concrete = (c, s = 19) => {
  const r = rng(s), b = hex(c);
  return make(() => b.map((v) => v * (0.96 + r() * 0.06)));
};
export function metalBlock(pal, s = 20) {
  const P = ramp(...pal), r = rng(s);
  return make((x, y) => {
    if (x === 0 || y === 0) return P[P.length - 1];
    if (x === 15 || y === 15) return P[0];
    if ((x === 1 || y === 1) && r() < 0.6) return P[P.length - 2];
    return pick(P, 0.35 + noise(x * 0.3, y * 0.3, s) * 0.35 + (x + y < 12 ? 0.1 : 0));
  });
}
export const goldBlock = () => metalBlock(["#b8860b", "#d4a017", "#e8b923", "#f5cd3a", "#fff08a"], 21);
export const ironBlock = () => metalBlock(["#a8a8b0", "#bcbcc4", "#cdcdd4", "#dcdce2", "#f2f2f6"], 22);
export const diamondBlock = () => metalBlock(["#2a9d8f", "#3cc0b0", "#5ad8c8", "#86ecdf", "#d4fff8"], 23);
export function water(s = 24) {
  const r = rng(s), P = ramp("#1f4fa8", "#2a5fbd", "#3570cf", "#4384df", "#5a9bea");
  return make((x, y) => pick(P, (Math.sin(x * 0.8 + y * 0.35 + noise(x * 0.3, y * 0.3, s) * 3) + 1) / 2 * 0.8 + r() * 0.2));
}
export function lava(s = 25) {
  const r = rng(s), P = ramp("#c2410c", "#ea580c", "#f97316", "#fb923c", "#fdba74", "#fde68a");
  return make((x, y) => pick(P, (Math.sin(x * 0.6 - y * 0.4 + noise(x * 0.25, y * 0.25, s) * 4) + 1) / 2 * 0.75 + r() * 0.25));
}
export function logSide(pal, s = 26, stripes = 0.22) {
  const P = ramp(...pal), r = rng(s);
  const t = make((x, y) => pick(P, noise(x * 1.1, y * 0.14, s) * 0.75 + r() * 0.25));
  for (let x = 0; x < TS; x++) if (h2(x, 0, s) < stripes) for (let y = 0; y < TS; y++) if (r() < 0.8) set(t, x, y, P[0]);
  return t;
}
export function birchSide(s = 27) {
  const r = rng(s);
  const t = noisy(["#d8d4c8", "#e2ded2", "#ebe8dd", "#f2efe6"], s, 0.3, 0.3);
  for (let k = 0; k < 7; k++) { const x = Math.floor(r() * 13), y = Math.floor(r() * TS), w = 2 + Math.floor(r() * 3); for (let i = 0; i < w; i++) set(t, x + i, y, [40, 40, 40]); }
  return t;
}
export function planks(pal, s = 28) {
  const P = ramp(...pal), r = rng(s), joint = [3, 11, 7, 13];
  return make((x, y) => {
    const row = Math.floor(y / 4);
    if (y % 4 === 3) return P[0];
    if (x === joint[row]) return P[1];
    return pick(P, 0.3 + noise(x * 0.25, y * 1.2 + row * 9, s) * 0.55 + r() * 0.15);
  });
}
export function leaves(pal, s = 29, holes = 0.14, hole = "#122a10") {
  const P = ramp(...pal), r = rng(s);
  return make(() => (r() < holes ? hex(hole) : pick(P, r())));
}
export function bookshelf(s = 30) {
  const r = rng(s), wood = ramp("#5e4224", "#6f4f2c", "#815d34");
  const books = ramp("#7a1f1f", "#1f4a7a", "#2f6a2f", "#7a6a1f", "#5a2f7a", "#a65a1f");
  return make((x, y) => {
    if (y === 0 || y === 15 || y === 7 || y === 8) return pick(wood, r());
    const shelf = y < 8 ? 0 : 1, col = Math.floor((x + shelf * 2) / 2);
    const bk = books[Math.floor(h2(col, shelf, s) * books.length)];
    if ((x + shelf * 2) % 2 === 1 && r() < 0.2) return [40, 30, 20];
    return mix(bk, [255, 255, 255], y % 7 === 1 ? 0.15 : 0);
  });
}
export function hay(s = 31) {
  const P = ramp("#a8841c", "#c29c26", "#d6b032", "#e6c444"), r = rng(s);
  return make((x, y) => (y === 3 || y === 12 ? [110, 70, 20] : pick(P, noise(x * 1.2, y * 0.2, s) * 0.6 + r() * 0.4)));
}
export function lamp(on, s = 32) {
  const r = rng(s);
  const P = on ? ramp("#8a4a1a", "#e8a040", "#ffd27a", "#fff2c4") : ramp("#3a2414", "#5a3a22", "#6e4a2c", "#4a2e1a");
  return make((x, y) => {
    if (x === 0 || y === 0 || x === 15 || y === 15) return P[0];
    const c = Math.abs(x - 7.5) + Math.abs(y - 7.5);
    return pick(P, (c < 5 ? 0.75 : 0.35) + r() * 0.25);
  });
}
export function stripes(a, b, s = 33) {
  const A = hex(a), B = hex(b), r = rng(s);
  return make((x, y) => (Math.floor((x + y) / 4) % 2 ? A : B).map((v) => v * (0.93 + r() * 0.07)));
}
export function crate(s = 34) {
  // red "explosives" crate of our own design: planks with a dark band
  const P = ramp("#8f1d1d", "#a62626", "#bb3030"), r = rng(s);
  return make((x, y) => {
    if (y >= 6 && y <= 9) return y === 6 || y === 9 ? [30, 30, 30] : [228, 220, 200];
    if (x % 5 === 0) return [100, 20, 20];
    return pick(P, r());
  });
}
export function path(s = 35) { return noisy(["#7a6234", "#8a7040", "#9a7e4a", "#a88a54"], s, 0.6, 0.5); }
export function scaffold(s = 36) {
  const r = rng(s), P = ramp("#a88a3a", "#bf9f48", "#d4b456");
  return make((x, y) => (x <= 1 || x >= 14 || y <= 1 || y >= 14 || Math.abs(x - y) <= 1 ? pick(P, r()) : null) ?? [0, 0, 0]);
}
