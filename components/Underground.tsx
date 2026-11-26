"use client";

import { useEffect, useRef } from "react";
import { depthFraction, measure, type Geo } from "@/lib/depth";
import {
  B_BEDROCK as BEDROCK, B_CAVE as CAVE, B_DEEP as DEEP, B_DIRT as DIRT, B_GRASS as GRASS,
  B_LEAVES as LEAVES, B_LOG as LOG, B_SKY as SKY, B_STONE as STONE,
  T, VARIANTS, buildAtlas, type Tex,
} from "./textures";

// A fixed full-screen canvas that draws the slice of the world behind the
// current scroll position. Blocks are deterministic, so the world stays put
// while you scroll. Light works like in the game: levels 0–15, a torch at the
// cursor, light dropping by 1 per block (Manhattan distance), the text rooms
// glowing softly, and smooth lighting blended across block corners.

// Light level → brightness, roughly the game's curve.
const LIGHT = Array.from({ length: 16 }, (_, l) => Math.max(0.05, Math.pow(0.85, 15 - l)));

function hash(x: number, y: number, s = 0) {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

function vnoise(x: number, y: number) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi, 11), b = hash(xi + 1, yi, 11), c = hash(xi, yi + 1, 11), d = hash(xi + 1, yi + 1, 11);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

const hillOffset = (bx: number) => Math.round((vnoise(bx * 0.13, 0.5) - 0.5) * 7);
const isTree = (bx: number) => {
  if (hash(bx, 0, 5) >= 0.06) return false;
  for (let k = 1; k <= 5; k++) if (hash(bx - k, 0, 5) < 0.06) return false;
  return true;
};

/** Returns block type * 8 + ore index. */
function blockAt(bx: number, row: number, s: number, g: Geo, surfaceRow: number): number {
  if (row < s) {
    for (let dx = -2; dx <= 2; dx++) {
      const tx = bx + dx;
      if (!isTree(tx)) continue;
      const ts = surfaceRow + hillOffset(tx);
      const up = ts - row;
      if (dx === 0 && up >= 1 && up <= 4) return LOG * 8;
      if ((up === 4 || up === 5) && Math.abs(dx) <= 2 && !(dx === 0 && up === 4)) {
        if (Math.abs(dx) === 2 && hash(tx, up, 6) < 0.4) continue;
        return LEAVES * 8;
      }
      if (up === 6 && Math.abs(dx) <= 1) return LEAVES * 8;
    }
    return SKY * 8;
  }
  const depth = row - s;
  if (depth === 0) return GRASS * 8;
  if (depth < 4) return DIRT * 8;

  const f = depthFraction(row * g.B + g.B / 2, g);
  if (f >= 0.985) return BEDROCK * 8;
  if (f > 0.95 && hash(bx, row, 2) < (f - 0.95) / 0.035) return BEDROCK * 8;
  if (depth > 6 && f < 0.95 && vnoise(bx * 0.11, row * 0.17) > 0.66) return CAVE * 8;

  const deep = f > 0.5 + (hash(bx, row, 4) - 0.5) * 0.06;
  const h = hash(bx, row, 3);
  let ore = 0;
  if (!deep) {
    if (h < 0.045) ore = 1;
    else if (h < 0.07) ore = 2;
    else if (h < 0.085) ore = 3;
  } else {
    if (h < 0.02) ore = 2;
    else if (h < 0.032) ore = 4;
    else if (h < 0.05) ore = 5;
    else if (h < 0.06) ore = 6;
    else if (f > 0.7 && h < 0.072) ore = 7;
  }
  return (deep ? DEEP : STONE) * 8 + ore;
}

type Rect = { l: number; t: number; r: number; b: number };

// Per-texel smooth-lighting weights: which neighbour to blend toward and how much.
const NB = new Int8Array(T), NW = new Float32Array(T);
for (let i = 0; i < T; i++) {
  const u = (i + 0.5) / T - 0.5;
  NB[i] = u < 0 ? -1 : 1;
  NW[i] = Math.abs(u);
}

export default function Underground() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext("2d")!;
    const off = document.createElement("canvas");
    const octx = off.getContext("2d")!;
    const atlas = buildAtlas();
    let img: ImageData | null = null;
    let g: Geo = measure();
    let pockets: Rect[] = [];
    // On touch screens there is no hover, so the torch rides along with the
    // screen (and jumps to wherever you tap).
    const touch = !window.matchMedia("(hover: hover)").matches;
    const defaultTorch = () => (touch ? { x: window.innerWidth * 0.5, y: window.innerHeight * 0.35 } : null);
    let torch: { x: number; y: number } | null = defaultTorch(); // client coords
    let pending = false;

    const remeasure = () => {
      g = measure();
      pockets = [...document.querySelectorAll<HTMLElement>(".pocket")].map((el) => {
        const r = el.getBoundingClientRect();
        return { l: r.left, r: r.right, t: r.top + window.scrollY, b: r.bottom + window.scrollY };
      });
    };

    const render = () => {
      pending = false;
      const W = window.innerWidth, H = window.innerHeight, B = g.B;
      if (canvas.width !== W || canvas.height !== H) {
        canvas.width = W;
        canvas.height = H;
      }
      const cols = Math.ceil(W / B) + 1, rows = Math.ceil(H / B) + 2;
      const iw = cols * T, ih = rows * T;
      if (!img || img.width !== iw || img.height !== ih) {
        off.width = iw;
        off.height = ih;
        img = octx.createImageData(iw, ih);
      }
      const d = img.data;
      const scrollY = window.scrollY;
      const row0 = Math.floor(scrollY / B);
      const surfaceRow = Math.floor(g.surface / B);
      const tb = torch ? { bx: Math.floor(torch.x / B), row: Math.floor((torch.y + scrollY) / B) } : null;

      // 1. Blocks and light for the visible grid plus a 1-block border.
      const LW = cols + 2, LH = rows + 2;
      const light = new Float32Array(LW * LH);
      const warm = new Float32Array(LW * LH);
      const texGrid: (Tex | null)[] = new Array(cols * rows).fill(null);
      const dim = new Float32Array(cols * rows).fill(1);
      for (let c = -1; c <= cols; c++) {
        const bx = c;
        const s = surfaceRow + hillOffset(bx);
        const cx = bx * B + B / 2;
        for (let r = -1; r <= rows; r++) {
          const row = row0 + r;
          const code = blockAt(bx, row, s, g, surfaceRow);
          const type = code >> 3, ore = code & 7;
          const cy = row * B + B / 2;

          let base = type === SKY || type === LOG || type === LEAVES ? 15 : Math.max(1, 15 - (row - s) * 2);
          if (base < 15) {
            for (const p of pockets) {
              const dx = Math.max(p.l - cx, 0, cx - p.r) / B;
              const dy = Math.max(p.t - cy, 0, cy - p.b) / B;
              base = Math.max(base, 10 - Math.floor(dx) - Math.floor(dy));
            }
          }
          const tl = tb ? 14 - Math.abs(tb.bx - bx) - Math.abs(tb.row - row) : 0;
          const l = Math.min(15, Math.max(base, tl));
          const li = (c + 1) + (r + 1) * LW;
          light[li] = LIGHT[l];
          warm[li] = tl > 0 && tl >= base ? tl / 14 : 0;

          if (c >= 0 && c < cols && r >= 0 && r < rows && type !== SKY) {
            // Like the game, plain blocks share one texture so the grid reads
            // clearly; ores and bedrock vary.
            const plain = !ore && (type === STONE || type === DEEP || type === DIRT || type === GRASS);
            const v = plain ? 0 : Math.floor(hash(bx, row, 13) * VARIANTS);
            if (type === CAVE) {
              // Caves show the far wall: the surrounding rock, much darker.
              const deep = depthFraction(cy, g) > 0.5;
              texGrid[c + r * cols] = atlas.blocks[deep ? DEEP : STONE][v];
              dim[c + r * cols] = 0.38;
            } else texGrid[c + r * cols] = ore ? atlas.ores[type][ore][v] : atlas.blocks[type][v];
          }
        }
      }

      // 2. Texels, with light blended toward the nearest neighbouring blocks.
      for (let r = 0; r < rows; r++) {
        const row = row0 + r;
        for (let c = 0; c < cols; c++) {
          const tex = texGrid[c + r * cols];
          const li = (c + 1) + (r + 1) * LW;
          const dm = dim[c + r * cols];
          for (let j = 0; j < T; j++) {
            const gy = row * T + j;
            const o0 = ((r * T + j) * iw + c * T) * 4;
            if (!tex) {
              // Sky: vertical gradient and a few small stars.
              const t = Math.min(1, Math.max(0, (gy * (B / T)) / Math.max(1, g.surface)));
              const sr = 7 + 50 * t, sg = 10 + 34 * t, sb = 28 + 80 * t;
              for (let i = 0; i < T; i++) {
                const o = o0 + i * 4;
                const star = t < 0.85 && hash(c * T + i, gy, 21) < 0.0011;
                d[o] = star ? 225 : sr;
                d[o + 1] = star ? 232 : sg;
                d[o + 2] = star ? 255 : sb;
                d[o + 3] = 255;
              }
              continue;
            }
            const lv = li + NB[j] * LW, wv = NW[j];
            for (let i = 0; i < T; i++) {
              const lh = li + NB[i], wu = NW[i];
              const l0 = light[li] * (1 - wu) + light[lh] * wu;
              const l1 = light[lv] * (1 - wu) + light[lv + NB[i]] * wu;
              const k = (l0 * (1 - wv) + l1 * wv) * dm;
              const w0 = warm[li] * (1 - wu) + warm[lh] * wu;
              const w1 = warm[lv] * (1 - wu) + warm[lv + NB[i]] * wu;
              const w = w0 * (1 - wv) + w1 * wv;
              const ti = (j * T + i) * 3;
              const o = o0 + i * 4;
              d[o] = tex[ti] * k * (1 + 0.22 * w);
              d[o + 1] = tex[ti + 1] * k * (1 + 0.06 * w);
              d[o + 2] = tex[ti + 2] * k * (1 - 0.22 * w);
              d[o + 3] = 255;
            }
          }
        }
      }
      octx.putImageData(img, 0, 0);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(off, 0, row0 * B - scrollY, cols * B, rows * B);
    };

    const schedule = () => {
      if (!pending) {
        pending = true;
        requestAnimationFrame(render);
      }
    };
    const onMove = (e: PointerEvent) => {
      torch = { x: e.clientX, y: e.clientY };
      schedule();
    };
    const onLeave = () => {
      torch = defaultTorch();
      schedule();
    };
    const onResize = () => {
      remeasure();
      schedule();
    };

    remeasure();
    render();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerdown", onMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);
    window.addEventListener("resize", onResize);
    const ro = new ResizeObserver(onResize);
    ro.observe(document.body);
    document.fonts?.ready.then(onResize);

    return () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onMove);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("resize", onResize);
      ro.disconnect();
    };
  }, []);

  return <canvas className="world" ref={ref} aria-hidden="true" />;
}
