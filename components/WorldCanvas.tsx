"use client";

import { useEffect, useRef } from "react";

// Procedural pixel landscape: night sky, stars, moon, drifting clouds,
// two mountain layers, and a block terrain with ores, trees and water.
// Terrain is pre-rendered once per resize; only the sky animates.

const P = 4; // size of one texture pixel in CSS px
const T = 4; // texture pixels per block → 16px blocks

function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shade(hex: string, amt: number) {
  const n = parseInt(hex.slice(1), 16);
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v * (1 + amt))));
  return `rgb(${c(n >> 16)},${c((n >> 8) & 255)},${c(n & 255)})`;
}

const COL = {
  grass: "#5bbf3a",
  dirt: "#8b5a2b",
  stone: "#7b7f86",
  deep: "#4d4f57",
  coal: "#1f2023",
  iron: "#d8af93",
  gold: "#fcd34d",
  diamond: "#5eead4",
  log: "#6d4520",
  leaves: "#2f8a2a",
  water: "#2f5bd3",
  sand: "#dbcf8e",
};

export default function WorldCanvas() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext("2d")!;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let W = 0, H = 0, raf = 0, visible = true, last = 0;
    let terrain: HTMLCanvasElement | null = null;
    let sky: CanvasGradient | null = null;
    let stars: { x: number; y: number; s: number; p: number }[] = [];
    let clouds: { x: number; y: number; w: number; h: number; v: number }[] = [];

    const block = (g: CanvasRenderingContext2D, bx: number, by: number, base: string, r: () => number, special?: string) => {
      for (let i = 0; i < T; i++)
        for (let j = 0; j < T; j++) {
          let col = shade(base, (r() - 0.5) * 0.22);
          if (special && r() < 0.32) col = shade(special, (r() - 0.5) * 0.15);
          g.fillStyle = col;
          g.fillRect(bx + i * P, by + j * P, P, P);
        }
    };

    const build = () => {
      const dpr = 1; // pixel art looks right at 1:1; keeps it fast
      W = canvas.clientWidth;
      H = canvas.clientHeight;
      if (W < 1 || H < 1) { terrain = null; return; }
      canvas.width = W * dpr;
      canvas.height = H * dpr;
      ctx.imageSmoothingEnabled = false;

      const r = rng(2026);
      sky = ctx.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, "#070b1d");
      sky.addColorStop(0.55, "#16205a");
      sky.addColorStop(1, "#3b2a6e");

      stars = Array.from({ length: Math.floor((W * H) / 5200) }, () => ({
        x: Math.floor((r() * W) / P) * P,
        y: Math.floor((r() * H * 0.6) / P) * P,
        s: r() < 0.15 ? P : P / 2,
        p: r() * Math.PI * 2,
      }));
      clouds = Array.from({ length: 6 }, () => ({
        x: r() * W,
        y: 40 + r() * H * 0.25,
        w: (6 + Math.floor(r() * 10)) * 4 * P,
        h: (2 + Math.floor(r() * 2)) * 2 * P,
        v: 0.06 + r() * 0.12,
      }));

      const off = document.createElement("canvas");
      off.width = W;
      off.height = H;
      const g = off.getContext("2d")!;
      const B = P * T;
      const cols = Math.ceil(W / B) + 1;
      const rows = Math.ceil(H / B) + 1;

      // Mountains (two parallax layers)
      const ph = [r() * 9, r() * 9, r() * 9];
      ([["#1a2352", 0.55, 0.9], ["#222d66", 0.66, 1.4]] as const).forEach(([c, lvl, f], li) => {
        g.fillStyle = c;
        for (let x = 0; x < cols; x++) {
          const h =
            H * lvl +
            Math.sin(x * 0.11 * f + ph[li]) * B * 3 +
            Math.sin(x * 0.27 * f + ph[2]) * B * 1.5;
          const top = Math.floor(h / B) * B;
          g.fillRect(x * B, top, B, H - top);
        }
      });

      // Terrain heightmap
      const sea = Math.floor((H * 0.8) / B);
      const hp = [r() * 10, r() * 10, r() * 10];
      const heights: number[] = [];
      for (let x = 0; x < cols; x++) {
        const n =
          Math.sin(x * 0.07 + hp[0]) * 4 +
          Math.sin(x * 0.17 + hp[1]) * 2 +
          Math.sin(x * 0.41 + hp[2]) * 0.8;
        heights.push(Math.round(sea - 1 + n));
      }
      // Keep the center flatter so the text sits over calm land
      for (let x = 0; x < cols; x++) {
        const d = Math.abs(x - cols / 2) / (cols / 2);
        if (d < 0.35) heights[x] = Math.round(heights[x] * d / 0.35 + (sea - 1) * (1 - d / 0.35));
      }

      for (let x = 0; x < cols; x++) {
        const top = heights[x];
        const beach = top >= sea - 1 && top <= sea;
        for (let y = Math.max(0, top); y < rows; y++) {
          const depth = y - top;
          const bx = x * B, by = y * B;
          if (depth === 0) {
            if (beach) block(g, bx, by, COL.sand, r);
            else {
              block(g, bx, by, COL.dirt, r);
              g.fillStyle = COL.grass;
              for (let i = 0; i < T; i++) {
                g.fillStyle = shade(COL.grass, (r() - 0.5) * 0.2);
                g.fillRect(bx + i * P, by, P, P * (r() < 0.4 ? 2 : 1));
              }
            }
          } else if (depth < 3) block(g, bx, by, beach ? COL.sand : COL.dirt, r);
          else {
            const deep = depth > 7;
            const roll = r();
            let ore: string | undefined;
            if (roll < 0.06) ore = COL.coal;
            else if (roll < 0.09) ore = COL.iron;
            else if (deep && roll < 0.105) ore = COL.gold;
            else if (deep && roll < 0.12) ore = COL.diamond;
            block(g, bx, by, deep ? COL.deep : COL.stone, r, ore);
          }
        }
        // Water fills below sea level
        if (top > sea) {
          g.fillStyle = "rgba(47,91,211,.82)";
          g.fillRect(x * B, sea * B + P, B, (top - sea) * B - P);
          g.fillStyle = "rgba(147,197,253,.5)";
          g.fillRect(x * B, sea * B + P, B, P);
        }
      }

      // Trees
      for (let x = 2; x < cols - 2; x++) {
        const top = heights[x];
        const center = Math.abs(x - cols / 2) < cols * 0.18;
        if (top >= sea - 1 || center || r() > 0.09) continue;
        const hgt = 4 + Math.floor(r() * 2);
        for (let k = 1; k <= hgt; k++) block(g, x * B, (top - k) * B, COL.log, r);
        const cy = top - hgt;
        for (let dx = -2; dx <= 2; dx++)
          for (let dy = -2; dy <= 1; dy++) {
            if (Math.abs(dx) === 2 && (dy === -2 || dy === 1)) continue;
            if (dx === 0 && dy >= 0) continue;
            block(g, (x + dx) * B, (cy + dy) * B, COL.leaves, r);
          }
        x += 4;
      }
      terrain = off;
    };

    const draw = (t: number) => {
      if (!terrain || !sky || !terrain.width || !terrain.height) return;
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, W, H);

      // Stars
      for (const s of stars) {
        const a = reduce ? 0.8 : 0.45 + 0.55 * Math.abs(Math.sin(t / 1400 + s.p));
        ctx.fillStyle = `rgba(255,255,255,${a})`;
        ctx.fillRect(s.x, s.y, s.s, s.s);
      }

      // Moon (square, of course)
      const m = P * 10, mx = Math.min(W * 0.87, W - m - P * 5), my = W < 700 ? P * 6 : H * 0.09;
      ctx.fillStyle = "rgba(226,232,255,.12)";
      ctx.fillRect(mx - P * 3, my - P * 3, m + P * 6, m + P * 6);
      ctx.fillStyle = "#eef2ff";
      ctx.fillRect(mx, my, m, m);
      ctx.fillStyle = "#c7cff0";
      ctx.fillRect(mx + P * 2, my + P * 2, P * 2, P * 2);
      ctx.fillRect(mx + P * 6, my + P * 5, P * 3, P * 2);
      ctx.fillRect(mx + P * 3, my + P * 7, P, P);

      // Clouds
      ctx.fillStyle = "rgba(220,228,255,.16)";
      for (const c of clouds) {
        const x = reduce ? c.x : ((c.x + t * c.v * 0.06) % (W + c.w)) - c.w;
        ctx.fillRect(Math.floor(x / P) * P, c.y, c.w, c.h);
        ctx.fillRect(Math.floor(x / P) * P + c.w * 0.2, c.y - c.h * 0.5, c.w * 0.5, c.h * 0.5);
      }

      ctx.drawImage(terrain, 0, 0);
    };

    const loop = (t: number) => {
      raf = requestAnimationFrame(loop);
      if (!visible || t - last < 33) return; // ~30 fps is plenty
      last = t;
      draw(t);
    };

    build();
    draw(0);
    if (!reduce) raf = requestAnimationFrame(loop);

    let resizeTimer = 0;
    const onResize = () => {
      clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => { build(); draw(performance.now()); }, 120);
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(canvas);
    const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting));
    io.observe(canvas);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
    };
  }, []);

  return <canvas id="world" ref={ref} aria-hidden="true" />;
}
