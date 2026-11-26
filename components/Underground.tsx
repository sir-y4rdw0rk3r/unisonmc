"use client";

import { useEffect, useRef } from "react";
import { depthFraction, measure, type Geo } from "@/lib/depth";
import {
  B_BEDROCK as BEDROCK, B_CAVE as CAVE, B_DEEP as DEEP, B_DIRT as DIRT, B_GRASS as GRASS,
  B_LEAVES as LEAVES, B_LOG as LOG, B_SKY as SKY, B_STONE as STONE,
  T, VARIANTS, buildAtlas, type Tex,
} from "./textures";
import { breakTime, itemFor } from "./items";

// The world behind the page: a vertical slice from the surface to bedrock.
//
// Performance model:
// - The whole page's blocks and their static light (sky, text rooms, lava)
//   are computed once per layout in small typed arrays.
// - Texels are rendered lazily in chunks of CH block rows into offscreen
//   canvases, twice: lit ("stat") and full-bright warm ("full").
// - Each frame only composites: chunk canvases are scaled onto the screen by
//   the GPU; the torch is the full-bright layer masked by a tiny per-block
//   alpha map (bilinear-scaled = smooth lighting); lava is drawn from a few
//   pre-rendered looping frames; cracks, outline and particles on top.
// - Breaking a block re-renders only the 3×3 blocks around it.
// - The loop sleeps when nothing moves.

const LAVA = 9;
const CH = 12; // block rows per chunk
const MARGIN = 12; // extra columns each side, so off-screen lava can still light the view
const LIGHT = Array.from({ length: 16 }, (_, l) => Math.max(0.05, Math.pow(0.85, 15 - l)));
const LAVA_RAMP = ["#5c1000", "#9a2200", "#d14000", "#f06a00", "#ff9a1f", "#ffd24a"].map((h) => [
  parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16),
]);
const LAVA_FRAMES = 16;

function hash(x: number, y: number, s = 0) {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

function vnoise(x: number, y: number, s = 11, period = 0) {
  let xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  let xj = xi + 1, yj = yi + 1;
  if (period) {
    const m = (n: number) => ((n % period) + period) % period;
    xi = m(xi); yi = m(yi); xj = m(xj); yj = m(yj);
  }
  const a = hash(xi, yi, s), b = hash(xj, yi, s), c = hash(xi, yj, s), d = hash(xj, yj, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

const hillOffset = (bx: number) => Math.round((vnoise(bx * 0.13, 0.5) - 0.5) * 7);
const isTree = (bx: number) => {
  if (hash(bx, 0, 5) >= 0.06) return false;
  for (let k = 1; k <= 5; k++) if (hash(bx - k, 0, 5) < 0.06) return false;
  return true;
};

/** Block type * 8 + ore index, before any digging. */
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
  if (depth > 8 && f > 0.6 && f < 0.94 && vnoise(bx * 0.09, row * 0.14, 31) > 0.74) return LAVA * 8;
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

/** 10 crack stages as small transparent canvases. */
function buildCracks() {
  let seed = 77;
  const r = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
  const order: number[] = [];
  const seen = new Set<number>();
  const branches = Array.from({ length: 7 }, (_, k) => {
    const a = (k / 7) * Math.PI * 2 + r() * 0.6;
    return { x: 7.5, y: 7.5, dx: Math.cos(a), dy: Math.sin(a) };
  });
  for (let step = 0; step < 10; step++)
    for (const b of branches) {
      b.dx += (r() - 0.5) * 0.7;
      b.dy += (r() - 0.5) * 0.7;
      b.x += b.dx;
      b.y += b.dy;
      const x = Math.round(b.x), y = Math.round(b.y);
      if (x < 0 || y < 0 || x >= T || y >= T) continue;
      const i = y * T + x;
      if (!seen.has(i)) {
        seen.add(i);
        order.push(i);
      }
    }
  return Array.from({ length: 10 }, (_, s) => {
    const c = document.createElement("canvas");
    c.width = T;
    c.height = T;
    const cx = c.getContext("2d")!;
    const img = cx.createImageData(T, T);
    const n = Math.round((order.length * (s + 1)) / 10);
    for (let k = 0; k < n; k++) img.data[order[k] * 4 + 3] = 190;
    cx.putImageData(img, 0, 0);
    return c;
  });
}

/** Looping lava animation: LAVA_FRAMES frames of a seamless 4×4-block sheet. */
function buildLava() {
  const S = T * 4;
  const c = document.createElement("canvas");
  c.width = S * LAVA_FRAMES;
  c.height = S;
  const cx = c.getContext("2d")!;
  const img = cx.createImageData(c.width, S);
  for (let f = 0; f < LAVA_FRAMES; f++) {
    const a = (f / LAVA_FRAMES) * Math.PI * 2;
    const ox = Math.cos(a) * 1.6, oy = Math.sin(a) * 1.6;
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        // lattice periods (8 and 24 cells over 64 texels) make the sheet tile seamlessly
        const n = vnoise(x * 0.125 + ox, y * 0.125 + oy, 41, 8) * 0.65 + vnoise(x * 0.375 - oy * 2, y * 0.375 + ox * 2, 42, 24) * 0.35;
        const col = LAVA_RAMP[Math.max(0, Math.min(5, Math.floor(n * 6.4 - 0.4)))];
        const o = (y * c.width + f * S + x) * 4;
        img.data[o] = col[0];
        img.data[o + 1] = col[1];
        img.data[o + 2] = col[2];
        img.data[o + 3] = 255;
      }
  }
  cx.putImageData(img, 0, 0);
  return { canvas: c, sheet: img.data, width: c.width };
}

type Rect = { l: number; t: number; r: number; b: number };
type Particle = { x: number; y: number; vx: number; vy: number; life: number; max: number; size: number; c: number[]; ember: boolean };
type Chunk = { stat: HTMLCanvasElement; full: HTMLCanvasElement; lava: number[]; tops: number[] };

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
    const tmp = document.createElement("canvas"); // torch layer
    const tctx = tmp.getContext("2d")!;
    const mask = document.createElement("canvas"); // per-block torch alpha
    const mctx = mask.getContext("2d")!;
    const atlas = buildAtlas();
    const cracks = buildCracks();
    const lava = buildLava();
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const touch = !window.matchMedia("(hover: hover)").matches;

    let g: Geo = measure();
    let pockets: Rect[] = [];
    const defaultTorch = () => (touch ? { x: window.innerWidth * 0.5, y: window.innerHeight * 0.35 } : null);
    let torch: { x: number; y: number } | null = defaultTorch();
    let hover: { bx: number; row: number } | null = null;
    let pointerDown = false;
    let mining: { bx: number; row: number; start: number; dur: number; type: number; ore: number } | null = null;
    let particles: Particle[] = [];
    let lavaVisible = false;
    let visibleTops: number[] = [];

    /* ---------- world state ---------- */
    let cols = 0, GC = 0, GR = 0, sr = 0;
    let codes = new Int16Array(0);
    let light = new Float32Array(0);
    let warm = new Float32Array(0);
    let surf = new Int32Array(0);
    let chunks = new Map<number, Chunk>();
    const warming = new Set<number>();

    let mined = new Set<string>();
    let minedKey = "";
    const loadMined = () => {
      minedKey = `unison:mined:${g.B}`;
      try {
        mined = new Set(JSON.parse(localStorage.getItem(minedKey) || "[]"));
      } catch {
        mined = new Set();
      }
    };
    const saveMined = () => {
      try {
        localStorage.setItem(minedKey, JSON.stringify([...mined]));
      } catch {}
    };

    const idx = (bx: number, row: number) => bx + MARGIN + Math.max(0, Math.min(GR - 1, row)) * GC;

    const buildWorld = () => {
      const B = g.B;
      cols = Math.ceil(window.innerWidth / B) + 1;
      GC = cols + 2 * MARGIN;
      GR = Math.ceil(g.bottom / B) + 2;
      sr = Math.floor(g.surface / B);
      codes = new Int16Array(GC * GR);
      surf = new Int32Array(GC);
      const lavaD = new Int16Array(GC * GR).fill(99);
      for (let ec = 0; ec < GC; ec++) {
        const bx = ec - MARGIN;
        const s = sr + hillOffset(bx);
        surf[ec] = s;
        for (let row = 0; row < GR; row++) {
          const i = ec + row * GC;
          const code = mined.has(`${bx},${row}`) ? (row < s ? SKY : CAVE) * 8 : blockAt(bx, row, s, g, sr);
          codes[i] = code;
          if (code >> 3 === LAVA) lavaD[i] = 0;
        }
      }
      for (let row = 0; row < GR; row++)
        for (let ec = 0; ec < GC; ec++) {
          const i = ec + row * GC;
          if (ec > 0 && lavaD[i - 1] + 1 < lavaD[i]) lavaD[i] = lavaD[i - 1] + 1;
          if (row > 0 && lavaD[i - GC] + 1 < lavaD[i]) lavaD[i] = lavaD[i - GC] + 1;
        }
      for (let row = GR - 1; row >= 0; row--)
        for (let ec = GC - 1; ec >= 0; ec--) {
          const i = ec + row * GC;
          if (ec < GC - 1 && lavaD[i + 1] + 1 < lavaD[i]) lavaD[i] = lavaD[i + 1] + 1;
          if (row < GR - 1 && lavaD[i + GC] + 1 < lavaD[i]) lavaD[i] = lavaD[i + GC] + 1;
        }
      light = new Float32Array(GC * GR);
      warm = new Float32Array(GC * GR);
      for (let ec = 0; ec < GC; ec++) {
        const s = surf[ec];
        const cx = (ec - MARGIN) * B + B / 2;
        for (let row = 0; row < GR; row++) {
          const i = ec + row * GC;
          const type = codes[i] >> 3;
          let base = type === SKY || type === LOG || type === LEAVES ? 15 : Math.max(1, 15 - (row - s) * 2);
          if (base < 15) {
            const cy = row * B + B / 2;
            for (const p of pockets) {
              const dx = Math.max(p.l - cx, 0, cx - p.r) / B;
              const dy = Math.max(p.t - cy, 0, cy - p.b) / B;
              const v = 10 - Math.floor(dx) - Math.floor(dy);
              if (v > base) base = v;
            }
          }
          const ll = 15 - lavaD[i];
          light[i] = LIGHT[Math.min(15, Math.max(base, ll, 0))];
          warm[i] = ll > 0 && ll >= base ? (ll / 15) * 1.5 : 0;
        }
      }
      chunks = new Map();
    };

    /** Render texels for blocks [c0,c1) × [r0,r1) into two ImageData (lit and full-bright). */
    const renderRegion = (c0: number, c1: number, r0: number, r1: number) => {
      const w = (c1 - c0) * T, h = (r1 - r0) * T;
      const stat = new ImageData(w, h), full = new ImageData(w, h);
      const sd = stat.data, fd = full.data;
      const B = g.B;
      for (let row = r0; row < r1; row++) {
        const rowUp = Math.max(0, row - 1), rowDn = Math.min(GR - 1, row + 1);
        for (let c = c0; c < c1; c++) {
          const li = c + MARGIN + row * GC;
          const code = codes[li];
          const type = code >> 3, ore = code & 7;
          let tex: Tex | null = null;
          let dm = 1;
          if (type === CAVE) {
            const depth = row - surf[c + MARGIN];
            const wall = depth < 4 ? DIRT : depthFraction(row * B + B / 2, g) > 0.5 ? DEEP : STONE;
            tex = atlas.blocks[wall][0];
            dm = 0.38;
          } else if (type !== SKY && type !== LAVA) {
            const plain = !ore && (type === STONE || type === DEEP || type === DIRT || type === GRASS);
            const v = plain ? 0 : Math.floor(hash(c, row, 13) * VARIANTS);
            tex = ore ? atlas.ores[type][ore][v] : atlas.blocks[type][v];
          }
          for (let j = 0; j < T; j++) {
            const gy = row * T + j;
            const o0 = ((row - r0) * T + j) * w * 4 + (c - c0) * T * 4;
            if (type === SKY) {
              const tt = Math.min(1, Math.max(0, (gy * (B / T)) / Math.max(1, g.surface)));
              const r_ = 7 + 50 * tt, g_ = 10 + 34 * tt, b_ = 28 + 80 * tt;
              for (let i = 0; i < T; i++) {
                const o = o0 + i * 4;
                const star = tt < 0.85 && hash(c * T + i, gy, 21) < 0.0011;
                sd[o] = fd[o] = star ? 225 : r_;
                sd[o + 1] = fd[o + 1] = star ? 232 : g_;
                sd[o + 2] = fd[o + 2] = star ? 255 : b_;
                sd[o + 3] = fd[o + 3] = 255;
              }
              continue;
            }
            if (type === LAVA) {
              const sy = ((row & 3) * T + j) * lava.width * 4;
              for (let i = 0; i < T; i++) {
                const so = sy + ((c & 3) * T + i) * 4, o = o0 + i * 4;
                sd[o] = fd[o] = lava.sheet[so];
                sd[o + 1] = fd[o + 1] = lava.sheet[so + 1];
                sd[o + 2] = fd[o + 2] = lava.sheet[so + 2];
                sd[o + 3] = fd[o + 3] = 255;
              }
              continue;
            }
            const lv = (NB[j] < 0 ? rowUp : rowDn) * GC + c + MARGIN, wv = NW[j];
            for (let i = 0; i < T; i++) {
              const nb = NB[i], wu = NW[i];
              const k = ((light[li] * (1 - wu) + light[li + nb] * wu) * (1 - wv) + (light[lv] * (1 - wu) + light[lv + nb] * wu) * wv) * dm;
              const wm = Math.min(1.4, (warm[li] * (1 - wu) + warm[li + nb] * wu) * (1 - wv) + (warm[lv] * (1 - wu) + warm[lv + nb] * wu) * wv);
              const ti = (j * T + i) * 3, o = o0 + i * 4;
              const tr = tex![ti], tg = tex![ti + 1], tb = tex![ti + 2];
              sd[o] = tr * k * (1 + 0.24 * wm);
              sd[o + 1] = tg * k * (1 + 0.04 * wm);
              sd[o + 2] = tb * k * (1 - 0.3 * wm);
              sd[o + 3] = 255;
              fd[o] = tr * dm * 1.17;
              fd[o + 1] = tg * dm * 1.03;
              fd[o + 2] = tb * dm * 0.79;
              fd[o + 3] = 255;
            }
          }
        }
      }
      return { stat, full };
    };

    const getChunk = (ci: number) => {
      let ch = chunks.get(ci);
      if (ch) return ch;
      const r0 = ci * CH, r1 = Math.min(GR, r0 + CH);
      const stat = document.createElement("canvas"), full = document.createElement("canvas");
      stat.width = full.width = cols * T;
      stat.height = full.height = CH * T;
      const out: Chunk = { stat, full, lava: [], tops: [] };
      if (r1 > r0) {
        const { stat: s, full: f } = renderRegion(0, cols, r0, r1);
        stat.getContext("2d")!.putImageData(s, 0, 0);
        full.getContext("2d")!.putImageData(f, 0, 0);
        for (let row = r0; row < r1; row++)
          for (let c = 0; c < cols; c++)
            if (codes[c + MARGIN + row * GC] >> 3 === LAVA) {
              out.lava.push(c, row);
              if (row === 0 || codes[c + MARGIN + (row - 1) * GC] >> 3 !== LAVA) out.tops.push(c, row);
            }
      }
      chunks.set(ci, out);
      return out;
    };

    /** Re-render the 3×3 blocks around (bx,row) in any chunk already built. */
    const refreshAround = (bx: number, row: number) => {
      const c0 = Math.max(0, bx - 1), c1 = Math.min(cols, bx + 2);
      const r0 = Math.max(0, row - 1), r1 = Math.min(GR, row + 2);
      for (let ci = Math.floor(r0 / CH); ci <= Math.floor((r1 - 1) / CH); ci++) {
        const ch = chunks.get(ci);
        if (!ch) continue;
        const a = Math.max(r0, ci * CH), b = Math.min(r1, ci * CH + CH);
        const { stat, full } = renderRegion(c0, c1, a, b);
        ch.stat.getContext("2d")!.putImageData(stat, c0 * T, (a - ci * CH) * T);
        ch.full.getContext("2d")!.putImageData(full, c0 * T, (a - ci * CH) * T);
      }
    };

    const remeasure = () => {
      const prevB = g.B;
      g = measure();
      if (prevB !== g.B || !minedKey) loadMined();
      pockets = [...document.querySelectorAll<HTMLElement>(".pocket")].map((el) => {
        const r = el.getBoundingClientRect();
        return { l: r.left, r: r.right, t: r.top + window.scrollY, b: r.bottom + window.scrollY };
      });
      buildWorld();
    };

    /* ---------- compositing (cheap, every frame) ---------- */
    const composite = (now: number) => {
      const W = window.innerWidth, H = window.innerHeight, B = g.B;
      if (canvas.width !== W || canvas.height !== H) {
        canvas.width = W;
        canvas.height = H;
      }
      if (tmp.width !== W || tmp.height !== H) {
        tmp.width = W;
        tmp.height = H;
      }
      const scrollY = window.scrollY;
      const row0 = Math.floor(scrollY / B), row1 = Math.floor((scrollY + H) / B);
      const ci0 = Math.floor(row0 / CH), ci1 = Math.floor(row1 / CH);
      ctx.imageSmoothingEnabled = false;
      ctx.fillStyle = "#07080f";
      ctx.fillRect(0, 0, W, H);

      lavaVisible = false;
      visibleTops = [];
      const vis: Chunk[] = [];
      for (let ci = ci0; ci <= ci1; ci++) {
        const ch = getChunk(ci);
        vis.push(ch);
        ctx.drawImage(ch.stat, 0, ci * CH * B - scrollY, cols * B, CH * B);
      }

      // Torch: full-bright layer through a smooth per-block alpha mask
      if (torch) {
        const R = 14;
        const tbx = Math.floor(torch.x / B), trow = Math.floor((torch.y + scrollY) / B);
        const bx0 = Math.max(-1, tbx - R), bx1 = Math.min(cols, tbx + R);
        const ry0 = Math.max(row0 - 1, trow - R), ry1 = Math.min(row1 + 1, trow + R);
        const mw = bx1 - bx0 + 1, mh = ry1 - ry0 + 1;
        if (mw > 0 && mh > 0) {
          if (mask.width < mw || mask.height < mh) {
            mask.width = Math.max(mask.width, mw);
            mask.height = Math.max(mask.height, mh);
          }
          const mimg = mctx.createImageData(mw, mh);
          const md = mimg.data;
          for (let y = 0; y < mh; y++)
            for (let x = 0; x < mw; x++) {
              const bx = bx0 + x, row = ry0 + y;
              const tl = 14 - Math.abs(bx - tbx) - Math.abs(row - trow);
              const o = (y * mw + x) * 4;
              md[o] = md[o + 1] = md[o + 2] = 255;
              if (tl <= 0 || row < 0 || row >= GR) continue;
              const ls = light[idx(Math.max(-MARGIN, Math.min(cols + MARGIN - 1, bx)), row)];
              const lt = LIGHT[tl];
              md[o + 3] = lt > ls ? ((lt - ls) / (1 - ls + 1e-6)) * 255 : 0;
            }
          mctx.clearRect(0, 0, mask.width, mask.height);
          mctx.putImageData(mimg, 0, 0);

          const px0 = Math.max(0, bx0 * B), py0 = Math.max(0, ry0 * B - scrollY);
          const px1 = Math.min(W, (bx1 + 1) * B), py1 = Math.min(H, (ry1 + 1) * B - scrollY);
          const rw = px1 - px0, rh = py1 - py0;
          if (rw > 0 && rh > 0) {
            tctx.globalCompositeOperation = "source-over";
            tctx.clearRect(px0, py0, rw, rh);
            tctx.save();
            tctx.beginPath();
            tctx.rect(px0, py0, rw, rh);
            tctx.clip();
            tctx.imageSmoothingEnabled = false;
            for (let ci = ci0; ci <= ci1; ci++) tctx.drawImage(vis[ci - ci0].full, 0, ci * CH * B - scrollY, cols * B, CH * B);
            tctx.globalCompositeOperation = "destination-in";
            tctx.imageSmoothingEnabled = true;
            // mask pixel centres sit on block centres, so bilinear scaling = smooth light
            tctx.drawImage(mask, 0, 0, mw, mh, bx0 * B, ry0 * B - scrollY, mw * B, mh * B);
            tctx.restore();
            tctx.globalCompositeOperation = "source-over";
            ctx.drawImage(tmp, px0, py0, rw, rh, px0, py0, rw, rh);
          }
        }
      }

      // Lava: animated frames on top (it is its own light source)
      const frame = reduce ? 0 : Math.floor(now / 90) % LAVA_FRAMES;
      const S = T * 4;
      for (const ch of vis) {
        for (let k = 0; k < ch.lava.length; k += 2) {
          const c = ch.lava[k], row = ch.lava[k + 1];
          if (row < row0 - 1 || row > row1 + 1) continue;
          lavaVisible = true;
          ctx.drawImage(lava.canvas, frame * S + (c & 3) * T, (row & 3) * T, T, T, c * B, row * B - scrollY, B, B);
        }
        for (let k = 0; k < ch.tops.length; k += 2) {
          const row = ch.tops[k + 1];
          if (row >= row0 && row <= row1) visibleTops.push(ch.tops[k] * B, row * B);
        }
      }

      // Warm up the next chunks while idle, so scrolling never waits on a render
      const ahead = [ci1 + 1, ci0 - 1].filter((ci) => ci >= 0 && ci * CH < GR && !chunks.has(ci) && !warming.has(ci));
      if (ahead.length) {
        ahead.forEach((ci) => warming.add(ci));
        const idle = (window as unknown as { requestIdleCallback?: (cb: () => void) => number }).requestIdleCallback;
        (idle ?? ((cb: () => void) => setTimeout(cb, 30)))(() =>
          ahead.forEach((ci) => {
            warming.delete(ci);
            getChunk(ci);
          }),
        );
      }

      // Cracks on the block being mined
      if (mining) {
        const stage = Math.min(9, Math.floor(((now - mining.start) / mining.dur) * 10));
        if (stage >= 0) ctx.drawImage(cracks[stage], mining.bx * B, mining.row * B - scrollY, B, B);
      }

      // Selection outline
      if (hover && !touch) {
        const code = codes[idx(hover.bx, hover.row)];
        if (hover.bx >= 0 && hover.bx < cols && breakTime(code >> 3, code & 7) > 0) {
          ctx.strokeStyle = "rgba(0,0,0,.75)";
          ctx.lineWidth = 2;
          ctx.strokeRect(hover.bx * B + 1, hover.row * B - scrollY + 1, B - 2, B - 2);
        }
      }

      for (const p of particles) {
        const a = Math.max(0, p.life / p.max);
        ctx.globalAlpha = p.ember ? a : Math.min(1, a * 1.6);
        ctx.fillStyle = `rgb(${p.c[0]},${p.c[1]},${p.c[2]})`;
        ctx.fillRect(Math.round(p.x), Math.round(p.y - scrollY), p.size, p.size);
      }
      ctx.globalAlpha = 1;
    };

    /* ---------- digging ---------- */
    const blockUnder = (x: number, y: number) => ({ bx: Math.floor(x / g.B), row: Math.floor((y + window.scrollY) / g.B) });
    let bedrockWarned = false;

    const tryStartMining = (x: number, y: number, now: number) => {
      const { bx, row } = blockUnder(x, y);
      if (bx < 0 || bx >= cols || row < 0 || row >= GR) return void (mining = null);
      const code = codes[idx(bx, row)];
      const type = code >> 3, ore = code & 7;
      const dur = breakTime(type, ore);
      if (dur === 0) return void (mining = null);
      if (dur === Infinity) {
        mining = null;
        if (!bedrockWarned) window.dispatchEvent(new CustomEvent("unison:event", { detail: { kind: "bedrock" } }));
        bedrockWarned = true;
        return;
      }
      mining = { bx, row, start: now, dur, type, ore };
    };

    const breakBlock = (m: NonNullable<typeof mining>) => {
      mined.add(`${m.bx},${m.row}`);
      saveMined();
      const i = idx(m.bx, m.row);
      codes[i] = (m.row < surf[m.bx + MARGIN] ? SKY : CAVE) * 8;
      refreshAround(m.bx, m.row);
      const B = g.B;
      const tex = m.ore ? atlas.ores[m.type][m.ore][0] : atlas.blocks[m.type][0];
      for (let k = 0; k < 14; k++) {
        const ti = Math.floor(Math.random() * T * T) * 3;
        particles.push({
          x: m.bx * B + Math.random() * B,
          y: m.row * B + Math.random() * B,
          vx: (Math.random() - 0.5) * 260,
          vy: -80 - Math.random() * 260,
          life: 0.5 + Math.random() * 0.5,
          max: 1,
          size: Math.round(B / 9 + Math.random() * (B / 9)),
          c: [tex[ti], tex[ti + 1], tex[ti + 2]],
          ember: false,
        });
      }
      window.dispatchEvent(
        new CustomEvent("unison:loot", {
          detail: { item: itemFor(m.type, m.ore), x: m.bx * B + B / 2, y: m.row * B + B / 2 - window.scrollY },
        }),
      );
    };

    const step = (now: number, dt: number) => {
      if (mining && now - mining.start >= mining.dur) {
        const m = mining;
        mining = null;
        breakBlock(m);
        if (pointerDown && torch) tryStartMining(torch.x, torch.y, now);
      }
      if (!reduce && visibleTops.length && Math.random() < dt * Math.min(6, visibleTops.length * 0.2)) {
        const k = Math.floor(Math.random() * (visibleTops.length / 2)) * 2;
        particles.push({
          x: visibleTops[k] + Math.random() * g.B,
          y: visibleTops[k + 1],
          vx: (Math.random() - 0.5) * 20,
          vy: -40 - Math.random() * 50,
          life: 1 + Math.random(),
          max: 2,
          size: 3,
          c: Math.random() < 0.5 ? [255, 160, 40] : [255, 220, 90],
          ember: true,
        });
      }
      if (particles.length) {
        for (const p of particles) {
          p.life -= dt;
          p.vy += (p.ember ? -15 : 900) * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
        }
        particles = particles.filter((p) => p.life > 0);
      }
    };

    /* ---------- loop: only while something moves ---------- */
    let looping = false, dirty = true, lastT = 0, lastRender = 0;
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastT) / 1000);
      lastT = now;
      step(now, dt);
      const active = !!mining || particles.length > 0;
      const lavaAnim = lavaVisible && !reduce;
      if (dirty || active || (lavaAnim && now - lastRender > 85)) {
        composite(now);
        lastRender = now;
        dirty = false;
      }
      if (active || lavaAnim) requestAnimationFrame(tick);
      else looping = false;
    };
    const kick = () => {
      dirty = true;
      if (!looping) {
        looping = true;
        lastT = performance.now();
        requestAnimationFrame(tick);
      }
    };

    /* ---------- input ---------- */
    const UI = ".pocket, a, button, input, summary, .depth, .inv, .toasts, .hero__content, .topbar, .dig";
    const inWorld = (e: PointerEvent) => !(e.target instanceof Element && e.target.closest(UI));

    const onMove = (e: PointerEvent) => {
      torch = { x: e.clientX, y: e.clientY };
      hover = inWorld(e) ? blockUnder(e.clientX, e.clientY) : null;
      if (pointerDown) {
        const b = blockUnder(e.clientX, e.clientY);
        if (!mining || mining.bx !== b.bx || mining.row !== b.row) tryStartMining(e.clientX, e.clientY, performance.now());
      }
      kick();
    };
    const onDown = (e: PointerEvent) => {
      torch = { x: e.clientX, y: e.clientY };
      if (e.button === 0 && inWorld(e)) {
        if (e.pointerType === "mouse") e.preventDefault();
        pointerDown = true;
        bedrockWarned = false;
        tryStartMining(e.clientX, e.clientY, performance.now());
      }
      kick();
    };
    const onUp = () => {
      pointerDown = false;
      mining = null;
      kick();
    };
    const onLeave = () => {
      torch = defaultTorch();
      hover = null;
      onUp();
    };
    const onScroll = () => {
      if (torch && hover) hover = blockUnder(torch.x, torch.y);
      if (pointerDown) mining = null;
      kick();
    };
    let resizeTimer = 0;
    const onResize = () => {
      clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => {
        const prev = { b: g.bottom, s: g.surface, B: g.B, w: cols };
        const next = measure();
        const w = Math.ceil(window.innerWidth / next.B) + 1;
        // Rebuild only when the world itself changes, not on every tiny reflow.
        if (Math.abs(next.bottom - prev.b) > 4 || Math.abs(next.surface - prev.s) > 4 || next.B !== prev.B || w !== prev.w) remeasure();
        kick();
      }, 150);
    };
    const onReset = () => {
      mined.clear();
      saveMined();
      buildWorld();
      kick();
    };

    remeasure();
    kick();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    document.documentElement.addEventListener("pointerleave", onLeave);
    window.addEventListener("resize", onResize);
    window.addEventListener("unison:reset", onReset);
    const ro = new ResizeObserver(onResize);
    ro.observe(document.body);
    document.fonts?.ready.then(() => {
      remeasure();
      kick();
    });

    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("unison:reset", onReset);
      ro.disconnect();
      clearTimeout(resizeTimer);
    };
  }, []);

  return <canvas className="world" ref={ref} aria-hidden="true" />;
}
