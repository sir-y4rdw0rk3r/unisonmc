// Hand-tuned procedural 16×16 block textures. Each material has its own
// limited palette ("ramp", dark → light) and its own pattern rules, so the
// blocks read as pixel art rather than random noise. Everything is seeded,
// so the textures are identical on every visit.

export const T = 16; // texels per block side
export type Tex = Uint8ClampedArray; // T*T*3, RGB

type RGB = [number, number, number];
const hex = (h: string): RGB => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const ramp = (...hs: string[]) => hs.map(hex);

function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function h2(x: number, y: number, s: number) {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

function noise(x: number, y: number, s: number) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = h2(xi, yi, s), b = h2(xi + 1, yi, s), c = h2(xi, yi + 1, s), d = h2(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

const pick = (r: RGB[], n: number) => r[Math.max(0, Math.min(r.length - 1, Math.floor(n * r.length)))];

function make(fn: (x: number, y: number) => RGB): Tex {
  const t = new Uint8ClampedArray(T * T * 3);
  for (let y = 0; y < T; y++)
    for (let x = 0; x < T; x++) {
      const c = fn(x, y);
      const o = (y * T + x) * 3;
      t[o] = c[0];
      t[o + 1] = c[1];
      t[o + 2] = c[2];
    }
  return t;
}
const set = (t: Tex, x: number, y: number, c: RGB) => {
  if (x < 0 || y < 0 || x >= T || y >= T) return;
  const o = (y * T + x) * 3;
  t[o] = c[0];
  t[o + 1] = c[1];
  t[o + 2] = c[2];
};
const shadeAt = (t: Tex, x: number, y: number, k: number) => {
  if (x < 0 || y < 0 || x >= T || y >= T) return;
  const o = (y * T + x) * 3;
  t[o] *= k;
  t[o + 1] *= k;
  t[o + 2] *= k;
};

/* ---------- Palettes ---------- */
const STONE = ramp("#48484d", "#5a5a5f", "#6b6b70", "#7c7c81", "#8e8e93", "#a3a3a8");
const DEEP = ramp("#1f1f26", "#2b2b33", "#373740", "#44444e", "#53535e", "#666671");
const DIRT = ramp("#47301b", "#5a3d24", "#6c4a2d", "#7e5836", "#916642", "#a6774f");
const GRASS = ramp("#335f22", "#3f7629", "#4b8b31", "#5aa03a", "#6cb546", "#80c752");
const BARK = ramp("#3e2a17", "#4d341d", "#5c3f24", "#6b4a2b", "#7a5532");
const LEAF = ramp("#1d4217", "#25541d", "#2e6624", "#38782b", "#448a34", "#529c3e");
const BED = ramp("#161618", "#2a2a2d", "#424246", "#5e5e63", "#7d7d83");

export const ORE_PAL: RGB[][] = [
  [],
  ramp("#141414", "#262626", "#3b3b3b"), // coal
  ramp("#9c7058", "#d4a988", "#efd4bf"), // iron
  ramp("#8f4a30", "#d9744a", "#f3a678"), // copper
  ramp("#a57a0c", "#f0bf38", "#fff0a0"), // gold
  ramp("#7d0d0d", "#dc2424", "#ff8282"), // redstone
  ramp("#1a2b80", "#2c4fd0", "#7a95ff"), // lapis
  ramp("#16807a", "#4fe0cb", "#d8fff8"), // diamond
];

/* ---------- Materials ---------- */
function stone(seed: number) {
  const r = rng(seed);
  const t = make((x, y) => pick(STONE, noise(x * 0.5, y * 0.5, seed) * 0.5 + r() * 0.5));
  // light and dark blotches, 2–3 texels each
  for (let k = 0; k < 7; k++) {
    const x = Math.floor(r() * T), y = Math.floor(r() * T);
    const c = k % 2 ? STONE[4] : STONE[1];
    set(t, x, y, c);
    set(t, x + 1, y, c);
    if (r() < 0.6) set(t, x, y + 1, c);
  }
  // hairline cracks
  for (let k = 0; k < 3; k++) {
    let x = Math.floor(r() * T), y = Math.floor(r() * T);
    const dx = r() < 0.5 ? 1 : 0, dy = dx ? (r() < 0.5 ? 1 : 0) : 1;
    for (let s = 0, n = 2 + Math.floor(r() * 3); s < n; s++) {
      set(t, x, y, STONE[0]);
      set(t, x + 1, y + 1, STONE[1]);
      x += dx;
      y += dy;
    }
  }
  for (let k = 0; k < 4; k++) set(t, Math.floor(r() * T), Math.floor(r() * T), STONE[5]);
  return t;
}

function deepslate(seed: number) {
  const r = rng(seed);
  const t = make((x, y) => {
    const band = noise(x * 0.12, y * 0.7, seed); // horizontal layering
    return pick(DEEP, band * 0.5 + r() * 0.5);
  });
  for (let y = 2; y < T; y += 3 + Math.floor(r() * 2))
    for (let x = 0; x < T; x++)
      if (r() < 0.7) {
        set(t, x, y, DEEP[0]);
        if (r() < 0.5) set(t, x, y - 1, DEEP[5]);
      }
  return t;
}

function dirt(seed: number) {
  const r = rng(seed);
  const t = make((x, y) => pick(DIRT, noise(x * 0.5, y * 0.5, seed) * 0.45 + r() * 0.55));
  for (let k = 0; k < 4; k++) {
    const x = Math.floor(r() * T), y = Math.floor(r() * T);
    set(t, x, y, DIRT[5]);
    if (r() < 0.5) set(t, x + 1, y, DIRT[4]);
    set(t, x, y + 1, DIRT[1]);
  }
  for (let k = 0; k < 5; k++) set(t, Math.floor(r() * T), Math.floor(r() * T), DIRT[0]);
  return t;
}

function grassSide(seed: number) {
  const t = dirt(seed + 50);
  const r = rng(seed);
  for (let x = 0; x < T; x++) {
    const drip = 2 + Math.floor(r() * 2) + (r() < 0.25 ? 2 : 0);
    for (let y = 0; y < drip; y++) set(t, x, y, pick(GRASS, 0.35 + r() * 0.65 - y * 0.08));
    set(t, x, drip, GRASS[0]); // shadow under the overhang
  }
  for (let x = 0; x < T; x++) if (r() < 0.4) set(t, x, 0, GRASS[5]);
  return t;
}

function log(seed: number) {
  const r = rng(seed);
  const t = make((x, y) => pick(BARK, noise(x * 1.1, y * 0.14, seed) * 0.75 + r() * 0.25));
  for (let x = 0; x < T; x++) if (h2(x, 0, seed) < 0.22) for (let y = 0; y < T; y++) if (r() < 0.8) set(t, x, y, BARK[0]);
  return t;
}

function leaves(seed: number) {
  const r = rng(seed);
  return make((x, y) => (r() < 0.14 ? hex("#122a10") : pick(LEAF, noise(x * 0.5, y * 0.5, seed) * 0.45 + r() * 0.55)));
}

function bedrock(seed: number) {
  const r = rng(seed);
  return make((x, y) => pick(BED, noise(x * 0.45, y * 0.45, seed) * 0.55 + r() * 0.45));
}

function cave(seed: number) {
  const r = rng(seed);
  return make(() => {
    const v = 10 + r() * 6;
    return [v, v, v + 5];
  });
}

/** Stamp ore nuggets with a highlight, mid tone, shadow and a drop shadow. */
function ore(base: Tex, pal: RGB[], seed: number) {
  const t = new Uint8ClampedArray(base);
  const r = rng(seed);
  const shapes = [
    [[1, 0], [0, 1], [1, 1], [2, 1], [1, 2], [2, 2]],
    [[0, 0], [1, 0], [0, 1], [1, 1], [2, 1], [1, 2]],
    [[0, 0], [1, 0], [2, 0], [1, 1], [2, 1]],
    [[0, 0], [1, 0], [0, 1], [1, 1]],
    [[1, 0], [2, 0], [0, 1], [1, 1], [1, 2]],
  ];
  const spots = [[1, 1], [9, 1], [5, 6], [11, 8], [1, 10], [7, 12]];
  const n = 4 + Math.floor(r() * 2);
  for (let k = 0; k < n; k++) {
    const [bx, by] = spots[Math.floor(r() * spots.length)];
    const sx = bx + Math.floor(r() * 2), sy = by + Math.floor(r() * 2);
    const sh = shapes[Math.floor(r() * shapes.length)];
    const has = (x: number, y: number) => sh.some(([a, b]) => a === x && b === y);
    for (const [a, b] of sh) {
      if (!has(a + 1, b)) shadeAt(t, sx + a + 1, sy + b, 0.72);
      if (!has(a, b + 1)) shadeAt(t, sx + a, sy + b + 1, 0.72);
    }
    for (const [a, b] of sh) {
      const up = has(a, b - 1), left = has(a - 1, b), down = has(a, b + 1), right = has(a + 1, b);
      const c = !up && !left ? pal[2] : !down && !right ? pal[0] : pal[1];
      set(t, sx + a, sy + b, c);
    }
  }
  return t;
}

/* ---------- Atlas ---------- */
export const VARIANTS = 4;
// Block ids, shared with the renderer
export const B_SKY = 0, B_GRASS = 1, B_DIRT = 2, B_STONE = 3, B_DEEP = 4, B_BEDROCK = 5, B_LOG = 6, B_LEAVES = 7, B_CAVE = 8;

export function buildAtlas() {
  const gen: Record<number, (s: number) => Tex> = {
    [B_GRASS]: grassSide,
    [B_DIRT]: dirt,
    [B_STONE]: stone,
    [B_DEEP]: deepslate,
    [B_BEDROCK]: bedrock,
    [B_LOG]: log,
    [B_LEAVES]: leaves,
    [B_CAVE]: cave,
  };
  const blocks: Tex[][] = [];
  for (const id of Object.keys(gen).map(Number))
    blocks[id] = Array.from({ length: VARIANTS }, (_, v) => gen[id](id * 100 + v * 7 + 1));
  // ores[base][oreIndex][variant]
  const ores: Tex[][][] = [];
  for (const base of [B_STONE, B_DEEP]) {
    ores[base] = ORE_PAL.map((pal, oi) =>
      oi === 0 ? [] : Array.from({ length: VARIANTS }, (_, v) => ore(blocks[base][v], pal, base * 1000 + oi * 31 + v)),
    );
  }
  return { blocks, ores };
}
