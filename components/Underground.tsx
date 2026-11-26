"use client";

import { useEffect, useRef } from "react";
import { depthFraction, measure, type Geo } from "@/lib/depth";
import {
  B_BEDROCK as BEDROCK, B_CAVE as CAVE, B_DEEP as DEEP, B_DIRT as DIRT, B_GRASS as GRASS,
  B_LEAVES as LEAVES, B_LOG as LOG, B_SKY as SKY, B_STONE as STONE,
  T, VARIANTS, buildAtlas, type Tex,
} from "./textures";
import { breakTime, itemFor } from "./items";

// A fixed full-screen canvas that draws the slice of the world behind the
// current scroll position. Blocks are deterministic, so the world stays put
// while you scroll — until you dig: hold the mouse on a block to break it.
//
// Light works like in the game: levels 0–15, dropping by 1 per block
// (Manhattan distance). Sources: the sky near the surface, a torch at the
// cursor, the text rooms, and lava, which also animates and throws embers.

const LAVA = 9;
const LIGHT = Array.from({ length: 16 }, (_, l) => Math.max(0.05, Math.pow(0.85, 15 - l)));
const LAVA_RAMP = ["#5c1000", "#9a2200", "#d14000", "#f06a00", "#ff9a1f", "#ffd24a"].map((h) => [
  parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16),
]);

function hash(x: number, y: number, s = 0) {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

function vnoise(x: number, y: number, s = 11) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi, s), b = hash(xi + 1, yi, s), c = hash(xi, yi + 1, s), d = hash(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

const hillOffset = (bx: number) => Math.round((vnoise(bx * 0.13, 0.5) - 0.5) * 7);
const isTree = (bx: number) => {
  if (hash(bx, 0, 5) >= 0.06) return false;
  for (let k = 1; k <= 5; k++) if (hash(bx - k, 0, 5) < 0.06) return false;
  return true;
};

/** Returns block type * 8 + ore index (before any digging). */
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

/** 10 crack stages: masks that grow outward from the centre of the block. */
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
    const m = new Uint8Array(T * T);
    const n = Math.round((order.length * (s + 1)) / 10);
    for (let k = 0; k < n; k++) m[order[k]] = 1;
    return m;
  });
}

type Rect = { l: number; t: number; r: number; b: number };
type Particle = { x: number; y: number; vx: number; vy: number; life: number; max: number; size: number; c: number[]; ember: boolean };

// Smooth-lighting weights per texel: which neighbour to blend toward and how much.
const NB = new Int8Array(T), NW = new Float32Array(T);
for (let i = 0; i < T; i++) {
  const u = (i + 0.5) / T - 0.5;
  NB[i] = u < 0 ? -1 : 1;
  NW[i] = Math.abs(u);
}

const MARGIN = 12; // blocks beyond the screen that can still cast lava light

export default function Underground() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext("2d")!;
    const off = document.createElement("canvas");
    const octx = off.getContext("2d")!;
    const atlas = buildAtlas();
    const cracks = buildCracks();
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const touch = !window.matchMedia("(hover: hover)").matches;

    let img: ImageData | null = null;
    let g: Geo = measure();
    let pockets: Rect[] = [];
    const defaultTorch = () => (touch ? { x: window.innerWidth * 0.5, y: window.innerHeight * 0.35 } : null);
    let torch: { x: number; y: number } | null = defaultTorch();
    let hover: { bx: number; row: number } | null = null;
    let pointerDown = false;
    let mining: { bx: number; row: number; start: number; dur: number; type: number; ore: number } | null = null;
    let particles: Particle[] = [];
    let lavaTops: { x: number; y: number }[] = [];
    let lavaVisible = false;

    /* ---------- dug-out blocks, saved per block size ---------- */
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

    const remeasure = () => {
      const prevB = g.B;
      g = measure();
      if (prevB !== g.B || !minedKey) loadMined();
      pockets = [...document.querySelectorAll<HTMLElement>(".pocket")].map((el) => {
        const r = el.getBoundingClientRect();
        return { l: r.left, r: r.right, t: r.top + window.scrollY, b: r.bottom + window.scrollY };
      });
    };

    const surfaceRow = () => Math.floor(g.surface / g.B);
    const codeAt = (bx: number, row: number) => {
      const sr = surfaceRow();
      const s = sr + hillOffset(bx);
      if (mined.has(`${bx},${row}`)) return (row < s ? SKY : CAVE) * 8;
      return blockAt(bx, row, s, g, sr);
    };

    /* ---------- rendering ---------- */
    const render = (now: number) => {
      const t = reduce ? 0 : now / 1000;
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
      const sr = surfaceRow();
      const tb = torch ? { bx: Math.floor(torch.x / B), row: Math.floor((torch.y + scrollY) / B) } : null;

      // 1. Blocks in an extended grid (lava off-screen still lights the view)
      const M = MARGIN, EW = cols + 2 * M, EH = rows + 2 * M;
      const codes = new Int16Array(EW * EH);
      const lavaD = new Int16Array(EW * EH).fill(99);
      const surf = new Int32Array(EW);
      for (let ec = 0; ec < EW; ec++) {
        const bx = ec - M;
        const s = sr + hillOffset(bx);
        surf[ec] = s;
        for (let er = 0; er < EH; er++) {
          const row = row0 + er - M;
          const code = mined.has(`${bx},${row}`) ? (row < s ? SKY : CAVE) * 8 : blockAt(bx, row, s, g, sr);
          codes[ec + er * EW] = code;
          if (code >> 3 === LAVA) lavaD[ec + er * EW] = 0;
        }
      }
      // Manhattan distance to the nearest lava (two-pass sweep)
      for (let er = 0; er < EH; er++)
        for (let ec = 0; ec < EW; ec++) {
          const i = ec + er * EW;
          if (ec > 0) lavaD[i] = Math.min(lavaD[i], lavaD[i - 1] + 1);
          if (er > 0) lavaD[i] = Math.min(lavaD[i], lavaD[i - EW] + 1);
        }
      for (let er = EH - 1; er >= 0; er--)
        for (let ec = EW - 1; ec >= 0; ec--) {
          const i = ec + er * EW;
          if (ec < EW - 1) lavaD[i] = Math.min(lavaD[i], lavaD[i + 1] + 1);
          if (er < EH - 1) lavaD[i] = Math.min(lavaD[i], lavaD[i + EW] + 1);
        }

      // 2. Light for the visible grid plus a 1-block border
      const LW = cols + 2, LH = rows + 2;
      const light = new Float32Array(LW * LH);
      const warm = new Float32Array(LW * LH);
      for (let c = -1; c <= cols; c++) {
        const ec = c + M, bx = c;
        const s = surf[ec];
        const cx = bx * B + B / 2;
        for (let r = -1; r <= rows; r++) {
          const er = r + M, row = row0 + r;
          const type = codes[ec + er * EW] >> 3;
          const cy = row * B + B / 2;
          let base = type === SKY || type === LOG || type === LEAVES ? 15 : Math.max(1, 15 - (row - s) * 2);
          if (base < 15)
            for (const p of pockets) {
              const dx = Math.max(p.l - cx, 0, cx - p.r) / B;
              const dy = Math.max(p.t - cy, 0, cy - p.b) / B;
              base = Math.max(base, 10 - Math.floor(dx) - Math.floor(dy));
            }
          const tl = tb ? 14 - Math.abs(tb.bx - bx) - Math.abs(tb.row - row) : 0;
          const ll = 15 - lavaD[ec + er * EW];
          const l = Math.min(15, Math.max(base, tl, ll));
          const li = c + 1 + (r + 1) * LW;
          light[li] = LIGHT[Math.max(0, l)];
          warm[li] = Math.max(tl > 0 && tl >= base ? tl / 14 : 0, ll > 0 && ll >= base ? (ll / 15) * 1.5 : 0);
        }
      }

      // 3. Texels
      lavaTops = [];
      lavaVisible = false;
      const mk = mining && mining.bx >= 0 && mining.bx < cols && mining.row >= row0 && mining.row < row0 + rows ? mining : null;
      const stage = mk ? Math.min(9, Math.floor(((now - mk.start) / mk.dur) * 10)) : -1;
      for (let r = 0; r < rows; r++) {
        const row = row0 + r;
        for (let c = 0; c < cols; c++) {
          const bx = c;
          const code = codes[c + M + (r + M) * EW];
          const type = code >> 3, ore = code & 7;
          const li = c + 1 + (r + 1) * LW;
          const v = !ore && (type === STONE || type === DEEP || type === DIRT || type === GRASS) ? 0 : Math.floor(hash(bx, row, 13) * VARIANTS);
          let tex: Tex | null = null;
          let dm = 1;
          if (type === CAVE) {
            const depth = row - surf[c + M];
            const wall = depth < 4 ? DIRT : depthFraction(row * B + B / 2, g) > 0.5 ? DEEP : STONE;
            tex = atlas.blocks[wall][0];
            dm = 0.38;
          } else if (type !== SKY && type !== LAVA) {
            tex = ore ? atlas.ores[type][ore][v] : atlas.blocks[type][v];
          }
          if (type === LAVA) {
            lavaVisible = true;
            if (codes[c + M + (r + M - 1) * EW] >> 3 !== LAVA) lavaTops.push({ x: bx * B, y: row * B });
          }
          const crack = mk && mk.bx === bx && mk.row === row && stage >= 0 ? cracks[stage] : null;

          for (let j = 0; j < T; j++) {
            const gy = row * T + j;
            const o0 = ((r * T + j) * iw + c * T) * 4;
            if (type === SKY) {
              const tt = Math.min(1, Math.max(0, (gy * (B / T)) / Math.max(1, g.surface)));
              const sr_ = 7 + 50 * tt, sg = 10 + 34 * tt, sb = 28 + 80 * tt;
              for (let i = 0; i < T; i++) {
                const o = o0 + i * 4;
                const star = tt < 0.85 && hash(c * T + i, gy, 21) < 0.0011;
                d[o] = star ? 225 : sr_;
                d[o + 1] = star ? 232 : sg;
                d[o + 2] = star ? 255 : sb;
                d[o + 3] = 255;
              }
              continue;
            }
            if (type === LAVA) {
              for (let i = 0; i < T; i++) {
                const gx = bx * T + i;
                const n = vnoise(gx * 0.16 + t * 0.5, gy * 0.16 - t * 0.22, 41) * 0.65 + vnoise(gx * 0.45 - t * 0.8, gy * 0.45, 42) * 0.35;
                const col = LAVA_RAMP[Math.max(0, Math.min(5, Math.floor(n * 6.4 - 0.4)))];
                const o = o0 + i * 4;
                d[o] = col[0];
                d[o + 1] = col[1];
                d[o + 2] = col[2];
                d[o + 3] = 255;
              }
              continue;
            }
            const lv = li + NB[j] * LW, wv = NW[j];
            for (let i = 0; i < T; i++) {
              const lh = li + NB[i], wu = NW[i];
              const l0 = light[li] * (1 - wu) + light[lh] * wu;
              const l1 = light[lv] * (1 - wu) + light[lv + NB[i]] * wu;
              let k = (l0 * (1 - wv) + l1 * wv) * dm;
              const w0 = warm[li] * (1 - wu) + warm[lh] * wu;
              const w1 = warm[lv] * (1 - wu) + warm[lv + NB[i]] * wu;
              const w = Math.min(1.4, w0 * (1 - wv) + w1 * wv);
              if (crack && crack[j * T + i]) k *= 0.3;
              const ti = (j * T + i) * 3;
              const o = o0 + i * 4;
              d[o] = tex![ti] * k * (1 + 0.24 * w);
              d[o + 1] = tex![ti + 1] * k * (1 + 0.04 * w);
              d[o + 2] = tex![ti + 2] * k * (1 - 0.3 * w);
              d[o + 3] = 255;
            }
          }
        }
      }
      octx.putImageData(img, 0, 0);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(off, 0, row0 * B - scrollY, cols * B, rows * B);

      // Selection outline on the block under the cursor
      if (hover && !touch) {
        const code = codeAt(hover.bx, hover.row);
        if (breakTime(code >> 3, code & 7) > 0) {
          ctx.strokeStyle = "rgba(0,0,0,.75)";
          ctx.lineWidth = 2;
          ctx.strokeRect(hover.bx * B + 1, hover.row * B - scrollY + 1, B - 2, B - 2);
        }
      }

      // Particles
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
      const code = codeAt(bx, row);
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
      const B = g.B;
      const tex = m.ore ? atlas.ores[m.type][m.ore][0] : atlas.blocks[m.type][0];
      for (let k = 0; k < 16; k++) {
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
      const item = itemFor(m.type, m.ore);
      window.dispatchEvent(
        new CustomEvent("unison:loot", {
          detail: { item, x: m.bx * B + B / 2, y: m.row * B + B / 2 - window.scrollY },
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
      // embers from lava
      if (!reduce && lavaTops.length && Math.random() < dt * Math.min(6, lavaTops.length * 0.4)) {
        const top = lavaTops[Math.floor(Math.random() * lavaTops.length)];
        particles.push({
          x: top.x + Math.random() * g.B,
          y: top.y,
          vx: (Math.random() - 0.5) * 20,
          vy: -40 - Math.random() * 50,
          life: 1 + Math.random(),
          max: 2,
          size: 3,
          c: Math.random() < 0.5 ? [255, 160, 40] : [255, 220, 90],
          ember: true,
        });
      }
      for (const p of particles) {
        p.life -= dt;
        p.vy += (p.ember ? -15 : 900) * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }
      particles = particles.filter((p) => p.life > 0);
    };

    /* ---------- loop: runs only while something is moving ---------- */
    let looping = false, dirty = true, lastT = 0, lastRender = 0;
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastT) / 1000);
      lastT = now;
      step(now, dt);
      const active = !!mining || particles.length > 0;
      const lavaAnim = lavaVisible && !reduce;
      if (dirty || active || (lavaAnim && now - lastRender > 66)) {
        render(now);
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
      if (torch) hover = hover ? blockUnder(torch.x, torch.y) : null;
      if (pointerDown && torch) mining = null;
      kick();
    };
    const onResize = () => {
      remeasure();
      kick();
    };
    const onReset = () => {
      mined.clear();
      saveMined();
      kick();
    };

    remeasure();
    render(performance.now());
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
    document.fonts?.ready.then(onResize);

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
    };
  }, []);

  return <canvas className="world" ref={ref} aria-hidden="true" />;
}
