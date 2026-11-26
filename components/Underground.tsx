"use client";

import { useEffect, useRef } from "react";
import { depthFraction, measure, type Geo } from "@/lib/depth";

// A fixed full-screen canvas that draws the slice of the world behind the
// current scroll position. Everything is deterministic per block, so the
// world stays the same while you scroll. Light works like in the game:
// 0–15 levels, a torch at the cursor, light dropping by 1 per block
// (Manhattan distance), and cave "rooms" (the text blocks) glowing softly.

const S = 4; // texture pixels per block side

const SKY = 0, GRASS = 1, DIRT = 2, STONE = 3, DEEP = 4, BEDROCK = 5, LOG = 6, LEAVES = 7, CAVE = 8;

const BASE: number[][] = [
  [0, 0, 0],
  [91, 170, 52],
  [128, 90, 60],
  [122, 122, 126],
  [76, 76, 84],
  [70, 70, 72],
  [104, 74, 44],
  [52, 118, 40],
  [18, 18, 24],
];
// none, coal, iron, copper, gold, redstone, lapis, diamond
const ORE: number[][] = [
  [0, 0, 0],
  [26, 26, 28],
  [214, 170, 140],
  [222, 122, 82],
  [250, 212, 70],
  [214, 36, 36],
  [44, 76, 210],
  [94, 234, 212],
];

// Light level → brightness, roughly the game's curve.
const LIGHT = Array.from({ length: 16 }, (_, l) => Math.max(0.035, Math.pow(0.8, 15 - l)));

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
      const up = ts - row; // blocks above that tree's ground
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

export default function Underground() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext("2d")!;
    const off = document.createElement("canvas");
    const octx = off.getContext("2d")!;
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
      if (!img || img.width !== cols * S || img.height !== rows * S) {
        off.width = cols * S;
        off.height = rows * S;
        img = octx.createImageData(cols * S, rows * S);
      }
      const d = img.data, iw = cols * S;
      const scrollY = window.scrollY;
      const row0 = Math.floor(scrollY / B);
      const surfaceRow = Math.floor(g.surface / B);
      const px = B / S;
      const tb = torch ? { bx: Math.floor(torch.x / B), row: Math.floor((torch.y + scrollY) / B) } : null;

      for (let c = 0; c < cols; c++) {
        const bx = c;
        const s = surfaceRow + hillOffset(bx);
        const cx = bx * B + B / 2;
        for (let r = 0; r < rows; r++) {
          const row = row0 + r;
          const code = blockAt(bx, row, s, g, surfaceRow);
          const type = code >> 3, ore = code & 7;
          const cy = row * B + B / 2;

          // Light level for this block
          let l = type === SKY || type === LOG || type === LEAVES ? 15 : Math.max(1, 15 - (row - s) * 2);
          if (l < 15) {
            for (const p of pockets) {
              const dx = Math.max(p.l - cx, 0, cx - p.r) / B;
              const dy = Math.max(p.t - cy, 0, cy - p.b) / B;
              l = Math.max(l, 9 - Math.floor(dx) - Math.floor(dy));
            }
            if (tb) l = Math.max(l, 14 - Math.abs(tb.bx - bx) - Math.abs(tb.row - row));
          }
          const k = LIGHT[Math.min(15, Math.max(0, l))];

          for (let j = 0; j < S; j++) {
            for (let i = 0; i < S; i++) {
              const gx = bx * S + i, gy = row * S + j;
              let col: number[];
              let lit = k;
              if (type === SKY) {
                const t = Math.min(1, Math.max(0, (gy * px) / Math.max(1, g.surface)));
                col = [7 + 50 * t, 10 + 34 * t, 28 + 80 * t];
                if (t < 0.8 && hash(gx, gy, 21) < 0.0018) col = [230, 235, 255];
                lit = 1;
              } else if (type === GRASS) {
                col = j === 0 || (j === 1 && hash(gx, gy, 8) < 0.5) ? BASE[GRASS] : BASE[DIRT];
              } else if (type === BEDROCK) {
                col = hash(gx, gy, 9) < 0.5 ? [44, 44, 46] : [104, 104, 108];
              } else {
                col = BASE[type];
                if (ore && hash(gx, gy, 10) < 0.34 && i > 0 && j > 0) col = ORE[ore];
                if (type === LEAVES && hash(gx, gy, 12) < 0.25) col = [36, 90, 30];
              }
              const v = type === SKY ? 1 : 1 + (hash(gx, gy, 7) - 0.5) * 0.2;
              const o = ((r * S + j) * iw + (c * S + i)) * 4;
              d[o] = col[0] * v * lit;
              d[o + 1] = col[1] * v * lit;
              d[o + 2] = col[2] * v * lit;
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
