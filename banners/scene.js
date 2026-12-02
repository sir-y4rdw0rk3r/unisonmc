import * as TX from "./textures.js";
// Shared toolkit for UNISONMC voxel banners: pixel textures, blocks,
// characters, trees, lights, post-processing and the text overlay.
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { BokehPass } from "three/addons/postprocessing/BokehPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";

export { THREE };

/* ---------- seeded random ---------- */
let seed = 7;
export const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
export const reseed = (s) => (seed = s);

/* ---------- 16×16 pixel textures ---------- */
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const ramp = (...h) => h.map(hex);
const pick = (r, n) => r[Math.max(0, Math.min(r.length - 1, Math.floor(n * r.length)))];

function canvasTex(size, fn, rim = 0) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const x = c.getContext("2d");
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      let col = fn(i, j);
      if (!col) continue;
      if (rim && (i === 0 || j === 0 || i === size - 1 || j === size - 1)) col = col.map((v) => v * (1 - rim));
      x.fillStyle = `rgb(${col[0]},${col[1]},${col[2]})`;
      x.fillRect(i, j, 1, 1);
    }
  const up = document.createElement("canvas");
  up.width = up.height = size * 8;
  const ux = up.getContext("2d");
  ux.imageSmoothingEnabled = false;
  ux.drawImage(c, 0, 0, up.width, up.height);
  const t = new THREE.CanvasTexture(up);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export const P = {
  grass: ramp("#3a6b26", "#47812e", "#559936", "#64ad3f", "#76c04b"),
  dirt: ramp("#4a321d", "#5d3f25", "#6f4c2d", "#825a36", "#956841"),
  stone: ramp("#4f4f55", "#606066", "#707076", "#828288", "#96969c"),
  log: ramp("#3c2915", "#4b331b", "#5b3e22", "#6b4a29", "#7b5631"),
  logTop: ramp("#8a6a3e", "#9c7a49", "#ae8b56"),
  leaf: ramp("#1d4317", "#25561d", "#2f6a25", "#3a7d2d", "#478f37"),
  obsidian: ramp("#0c0914", "#150f22", "#1f1630", "#2a1e40", "#3a2a58"),
  plank: ramp("#6e4f2c", "#816035", "#93703e", "#a47f48"),
  wool: ramp("#7a1f1f", "#9a2a2a", "#b53636"),
};

const from16 = (arr, rim = 0.14) => canvasTex(16, (i, j) => TX.rgbAt(arr, i, j), rim);
export const T = {
  grassTop: from16(TX.grassTop(11)),
  grassSide: from16(TX.grassSide(12)),
  dirt: from16(TX.dirt(13)),
  stone: from16(TX.stone(14), 0.18),
  log: from16(TX.log(15), 0.1),
  logTop: from16(TX.logTop(16), 0),
  leaf: from16(TX.leaves(17), 0.12),
  obsidian: from16(TX.obsidian(18), 0.18),
  plank: from16(TX.planks(19), 0.12),
};

const std = (map, extra = {}) => new THREE.MeshStandardMaterial({ map, roughness: 0.95, metalness: 0, ...extra });

/* Multi-face blocks use ONE material with a texture atlas (one tile per distinct
   face texture) and remapped UVs, so every renderer — including the path
   tracer — sees a single material per mesh. Face order: px, nx, py, ny, pz, nz. */
export function atlas(faces, extra = {}) {
  const uniq = [...new Set(faces)];
  const tile = 128;
  const c = document.createElement("canvas");
  c.width = tile * uniq.length;
  c.height = tile;
  const x = c.getContext("2d");
  x.imageSmoothingEnabled = false;
  uniq.forEach((t, i) => x.drawImage(t.image, i * tile, 0, tile, tile));
  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  return { isAtlas: true, material: std(tex, extra), tiles: faces.map((f) => uniq.indexOf(f)), n: uniq.length };
}
export const solid = (hexColor) => canvasTex(2, () => hex(hexColor));
const geoCache = new Map();
export function boxGeo(w, h, d, m) {
  const key = `${w},${h},${d},${m?.isAtlas ? m.material.uuid : "plain"}`;
  if (geoCache.has(key)) return geoCache.get(key);
  const g = new THREE.BoxGeometry(w, h, d);
  if (m?.isAtlas) {
    const uv = g.attributes.uv;
    for (let f = 0; f < 6; f++) for (let v = 0; v < 4; v++) uv.setX(f * 4 + v, (m.tiles[f] + uv.getX(f * 4 + v)) / m.n);
  }
  geoCache.set(key, g);
  return g;
}
const matOf = (m) => (m?.isAtlas ? m.material : m);

export const M = {
  grass: atlas([T.grassSide, T.grassSide, T.grassTop, T.dirt, T.grassSide, T.grassSide]),
  dirt: std(T.dirt),
  stone: std(T.stone),
  log: atlas([T.log, T.log, T.logTop, T.logTop, T.log, T.log]),
  leaf: std(T.leaf),
  obsidian: std(T.obsidian, { roughness: 0.4 }),
  plank: std(T.plank),
};

/* ---------- geometry helpers ---------- */
export function block(scene, mat, x, y, z) {
  const m = new THREE.Mesh(boxGeo(1, 1, 1, mat), matOf(mat));
  m.position.set(x, y + 0.5, z);
  m.castShadow = m.receiveShadow = true;
  scene.add(m);
  return m;
}

export function cuboid(parent, w, h, d, mat, x, y, z) {
  const m = new THREE.Mesh(boxGeo(w, h, d, mat), matOf(mat));
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
}

export function tree(scene, x, z, h = 5, y = 0) {
  for (let k = 0; k < h; k++) block(scene, M.log, x, y + k, z);
  for (let dx = -2; dx <= 2; dx++)
    for (let dz = -2; dz <= 2; dz++)
      for (const dy of [h - 2, h - 1]) {
        if (Math.abs(dx) === 2 && Math.abs(dz) === 2 && rnd() < 0.6) continue;
        if (dx === 0 && dz === 0 && dy < h) continue;
        block(scene, M.leaf, x + dx, y + dy, z + dz);
      }
  for (let dx = -1; dx <= 1; dx++)
    for (let dz = -1; dz <= 1; dz++) {
      if (Math.abs(dx) + Math.abs(dz) === 2 && rnd() < 0.5) continue;
      block(scene, M.leaf, x + dx, y + h, z + dz);
    }
  block(scene, M.leaf, x, y + h + 1, z);
}

/* ---------- characters ---------- */
function faceTex(skin, hair, eyes, mouth) {
  const S = hex(skin), H = hex(hair), E = hex(eyes), Mo = hex(mouth), W = [240, 240, 240];
  return canvasTex(8, (i, j) => {
    if (j < 2) return H;
    if (j === 2 && (i < 1 || i > 6)) return H;
    if (j === 4 && (i === 1 || i === 5)) return W;
    if (j === 4 && (i === 2 || i === 6)) return E;
    if (j === 6 && i >= 3 && i <= 4) return Mo;
    return S;
  });
}
const flat = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9 });

/* ---------- player skins (64×64, or legacy 64×32) ---------- */
// Copy a w×h region mirrored left-to-right (used to build left limbs of old skins).
function copyFlip(x, src, sx, sy, w, h, dx, dy) {
  x.save(); x.translate(dx + w, dy); x.scale(-1, 1);
  x.drawImage(src, sx, sy, w, h, 0, 0, w, h);
  x.restore();
}
const hasAlpha = (x, sx, sy, w, h) => {
  const d = x.getImageData(sx, sy, w, h).data;
  for (let i = 3; i < d.length; i += 4) if (d[i]) return true;
  return false;
};

/**
 * Load a Minecraft skin and bake its outer layer onto the base layer, so every
 * body part is one opaque box with one texture (the path tracer handles that best).
 * Returns { mat, slim } for character({ sk }).
 */
export async function loadSkin(url) {
  const img = new Image(); img.src = url; await img.decode();
  const c = document.createElement("canvas"); c.width = c.height = 64;
  const x = c.getContext("2d"); x.imageSmoothingEnabled = false;
  x.drawImage(img, 0, 0);
  if (img.height === 32) {
    // old format: left leg and arm are mirrored copies of the right ones
    const src = document.createElement("canvas"); src.width = 64; src.height = 32;
    src.getContext("2d").drawImage(img, 0, 0);
    for (const [sx, sy, w, h, dx, dy] of [
      [4, 16, 4, 4, 20, 48], [8, 16, 4, 4, 24, 48], [0, 20, 4, 12, 24, 52], [4, 20, 4, 12, 20, 52], [8, 20, 4, 12, 16, 52], [12, 20, 4, 12, 28, 52],
      [44, 16, 4, 4, 36, 48], [48, 16, 4, 4, 40, 48], [40, 20, 4, 12, 40, 52], [44, 20, 4, 12, 36, 52], [48, 20, 4, 12, 32, 52], [52, 20, 4, 12, 44, 52],
    ]) copyFlip(x, src, sx, sy, w, h, dx, dy);
    // a fully opaque hat on an old skin means "no hat"
    const d = x.getImageData(32, 0, 32, 16).data; let opaque = true;
    for (let i = 3; i < d.length; i += 4) if (d[i] < 128) { opaque = false; break; }
    if (opaque) x.clearRect(32, 0, 32, 16);
  }
  const slim = !hasAlpha(x, 50, 16, 2, 4) && !hasAlpha(x, 54, 20, 2, 12);
  const aw = slim ? 3 : 4;
  // bake the outer layer (hat, jacket, sleeves, trousers) onto the base layer
  const layer = document.createElement("canvas"); layer.width = layer.height = 64;
  layer.getContext("2d").drawImage(c, 0, 0);
  const base = document.createElement("canvas"); base.width = base.height = 64;
  const b = base.getContext("2d");
  b.fillStyle = "#000"; b.fillRect(0, 0, 64, 64);
  b.drawImage(c, 0, 0);
  for (const [bu, bv, ou, ov, w, h] of [
    [0, 0, 32, 0, 32, 16],            // head → hat
    [16, 16, 16, 32, 24, 16],          // body → jacket
    [40, 16, 40, 32, 8 + 2 * aw, 16],  // right arm → sleeve
    [32, 48, 48, 48, 8 + 2 * aw, 16],  // left arm → sleeve
    [0, 16, 0, 32, 16, 16],            // right leg → trouser
    [16, 48, 0, 48, 16, 16],           // left leg → trouser
  ]) b.drawImage(layer, ou, ov, w, h, bu, bv, w, h);
  const up = document.createElement("canvas"); up.width = up.height = 512;
  const ux = up.getContext("2d"); ux.imageSmoothingEnabled = false;
  ux.drawImage(base, 0, 0, 512, 512);
  const tex = new THREE.CanvasTexture(up);
  tex.magFilter = tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  return { mat: std(tex), slim };
}

/** One body-part box in skin pixels (w, h, d), UVs taken from the skin net at (u, v). */
function skinBox(parent, sk, u, v, w, h, d, x, y, z) {
  const g = new THREE.BoxGeometry(w / 16, h / 16, d / 16);
  // face order px (character's left), nx (right), py (top), ny (bottom), pz (front), nz (back)
  const R = [[u + d + w, v + d, d, h], [u, v + d, d, h], [u + d, v, w, d], [u + d + w, v, w, d], [u + d, v + d, w, h], [u + 2 * d + w, v + d, w, h]];
  const uv = g.attributes.uv, e = 0.06; // tiny inset so edges never sample the neighbouring pixel
  for (let f = 0; f < 6; f++) {
    const [rx, ry, rw, rh] = R[f];
    for (let k = 0; k < 4; k++) {
      const i = f * 4 + k;
      uv.setXY(i, (rx + e + uv.getX(i) * (rw - 2 * e)) / 64, 1 - (ry + e + (1 - uv.getY(i)) * (rh - 2 * e)) / 64);
    }
  }
  const m = new THREE.Mesh(g, sk.mat);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}

/** A player wearing a real skin, same proportions and pose options as character(). */
function skinCharacter(scene, o) {
  const sk = o.sk, aw = sk.slim ? 3 : 4, P = 1 / 16;
  const g = new THREE.Group();
  const leg = (side, u, v, rot) => {
    const L = new THREE.Group();
    L.position.set(side * 2 * P, 12 * P, 0);
    skinBox(L, sk, u, v, 4, 12, 4, 0, -6 * P, 0);
    L.rotation.x = rot ?? 0;
    g.add(L);
  };
  leg(-1, 0, 16, o.legL);
  leg(1, 16, 48, o.legR);
  skinBox(g, sk, 16, 16, 8, 12, 4, 0, 18 * P, 0);
  const arm = (side, u, v, rot, rotZ) => {
    const A = new THREE.Group();
    A.position.set(side * (4 + aw / 2) * P, 22 * P, 0);
    skinBox(A, sk, u, v, aw, 12, 4, 0, -4 * P, 0);
    A.rotation.x = rot ?? 0;
    A.rotation.z = rotZ ?? 0;
    g.add(A);
    return A;
  };
  const armL = arm(-1, 40, 16, o.armL, o.armLz);
  const armR = arm(1, 32, 48, o.armR, o.armRz);
  const head = new THREE.Group();
  head.position.set(0, 24 * P, 0);
  skinBox(head, sk, 0, 0, 8, 8, 8, 0, 4 * P, 0);
  head.rotation.y = o.headY ?? 0;
  head.rotation.x = o.headX ?? 0;
  g.add(head);
  if (o.item) o.item(o.itemArm === "L" ? armL : armR);
  g.position.set(o.x, o.y ?? 0, o.z);
  g.rotation.y = o.rot ?? 0;
  g.traverse((m) => m.isMesh && (m.castShadow = m.receiveShadow = true));
  scene.add(g);
  return g;
}

/**
 * A blocky character, 2 blocks tall, facing +z. Pass { sk } from loadSkin() to wear a real skin.
 * pose: { armL, armR, legL, legR } rotations in radians around x.
 */
export function character(scene, o) {
  if (o.sk) return skinCharacter(scene, o);
  const g = new THREE.Group();
  const skin = o.skin ?? "#e0b088";
  const shirt = std(canvasTex(8, (i, j) => pick(ramp(o.shirt, o.shirt2 ?? o.shirt), (j % 3 === 0 ? 0.2 : 0.7) + rnd() * 0.3)));
  const pants = std(canvasTex(8, () => pick(ramp(o.pants ?? "#2b3a6e", o.pants2 ?? o.pants ?? "#34477f"), rnd())));
  const boots = flat(o.boots ?? "#3a2a1e");
  const skinM = flat(skin);
  const faceT = faceTex(skin, o.hair, o.eyes ?? "#2b4a8a", o.mouth ?? "#7a4030");

  const legs = (side, rot) => {
    const leg = new THREE.Group();
    leg.position.set(side * 0.125, 0.75, 0);
    cuboid(leg, 0.25, 0.6, 0.25, pants, 0, -0.3, 0);
    cuboid(leg, 0.26, 0.15, 0.26, boots, 0, -0.675, 0);
    leg.rotation.x = rot ?? 0;
    g.add(leg);
  };
  legs(-1, o.legL);
  legs(1, o.legR);
  cuboid(g, 0.5, 0.75, 0.25, shirt, 0, 1.125, 0);
  const arm = (side, rot, rotZ) => {
    const a = new THREE.Group();
    a.position.set(side * 0.375, 1.45, 0);
    cuboid(a, 0.25, 0.5, 0.25, shirt, 0, -0.2, 0);
    cuboid(a, 0.24, 0.25, 0.24, skinM, 0, -0.575, 0);
    a.rotation.x = rot ?? 0;
    a.rotation.z = rotZ ?? 0;
    g.add(a);
    return a;
  };
  const armL = arm(-1, o.armL, o.armLz);
  const armR = arm(1, o.armR, o.armRz);
  const head = new THREE.Group();
  head.position.set(0, 1.5, 0);
  const skinT = solid(skin), hairT = solid(o.hair);
  cuboid(head, 0.5, 0.5, 0.5, atlas([skinT, skinT, hairT, skinT, faceT, hairT]), 0, 0.25, 0);
  head.rotation.y = o.headY ?? 0;
  head.rotation.x = o.headX ?? 0;
  g.add(head);
  if (o.item) {
    o.item(o.itemArm === "L" ? armL : armR);
  }
  g.position.set(o.x, o.y ?? 0, o.z);
  g.rotation.y = o.rot ?? 0;
  g.traverse((m) => m.isMesh && (m.castShadow = m.receiveShadow = true));
  scene.add(g);
  return g;
}

/* ---------- lights and glow ---------- */
export function glowCube(scene, size, color, x, y, z, intensity = 3) {
  const m = new THREE.Mesh(
    new THREE.BoxGeometry(size, size, size),
    new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: intensity }),
  );
  m.position.set(x, y, z);
  scene.add(m);
  return m;
}

export function torch(scene, x, y, z) {
  cuboid(scene, 0.12, 0.6, 0.12, flat("#6b4a29"), x, y + 0.3, z);
  glowCube(scene, 0.16, "#ffb347", x, y + 0.68, z, 6);
  const l = new THREE.PointLight("#ffa040", 6, 7, 1.6);
  l.position.set(x, y + 0.9, z);
  scene.add(l);
}

/* ---------- sky ---------- */
export function nightSky(scene, top = "#050817", bottom = "#2d2366") {
  const c = document.createElement("canvas");
  c.width = 2;
  c.height = 256;
  const x = c.getContext("2d");
  const g = x.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, top);
  g.addColorStop(1, bottom);
  x.fillStyle = g;
  x.fillRect(0, 0, 2, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  scene.background = t;
  const pts = [];
  for (let i = 0; i < 700; i++) {
    const a = rnd() * Math.PI * 2, e = 0.15 + rnd() * 1.2, r = 90;
    pts.push(Math.cos(a) * Math.cos(e) * r, Math.sin(e) * r, Math.sin(a) * Math.cos(e) * r);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
  scene.add(new THREE.Points(geo, new THREE.PointsMaterial({ color: "#dfe6ff", size: 0.35, sizeAttenuation: true, fog: false })));
}

/* ---------- render + overlay ---------- */
export async function render({ scene, camera, W = 1280, H = 533, S = 2, focus, aperture = 0.0004, maxblur = 0.006, bloom = [0.6, 0.55, 0.8], exposure = 1, overlay, name }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(W * S, H * S, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = exposure;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const composer = new EffectComposer(renderer);
  composer.setPixelRatio(1);
  composer.setSize(W * S, H * S);
  composer.addPass(new RenderPass(scene, camera));
  if (focus) composer.addPass(new BokehPass(scene, camera, { focus, aperture, maxblur }));
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(W * S, H * S), ...bloom));
  composer.addPass(new OutputPass());
  composer.render();

  const out = document.createElement("canvas");
  out.width = W * S;
  out.height = H * S;
  const x = out.getContext("2d");
  x.drawImage(renderer.domElement, 0, 0);
  if (overlay) {
    await Promise.all([
      document.fonts.load("800 150px Handjet", "ОТКРЫТИЕ UNISON"),
      document.fonts.load("400 38px Tiny5", "23 ДЕКАБРЯ 0123456789"),
      document.fonts.load("500 20px Geologica", "unisonmc.online"),
    ]);
    x.save();
    x.scale(S, S);
    overlay(x, W, H);
    x.restore();
  }
  const url = out.toDataURL("image/png");
  document.getElementById("preview").src = url;
  if (name) await fetch(`/save?name=${name}`, { method: "POST", body: url });
  return url;
}

/** Standard UNISONMC text block: darkened left side, title, subtitle, logo. */
export function textBlock(x, W, H, { title, title2, subtitle, accent = "#5eead4", subColor = "#f5c04a" }) {
  const g = x.createLinearGradient(0, 0, W * 0.62, 0);
  g.addColorStop(0, "rgba(5,7,20,.78)");
  g.addColorStop(0.65, "rgba(5,7,20,.35)");
  g.addColorStop(1, "rgba(5,7,20,0)");
  x.fillStyle = g;
  x.fillRect(0, 0, W, H);

  x.textBaseline = "alphabetic";
  x.fillStyle = "#fff";
  x.shadowColor = "rgba(0,0,0,.45)";
  x.shadowOffsetY = 5;
  x.font = "800 132px Handjet";
  x.fillText(title, 54, 150);
  if (title2) x.fillText(title2, 54, 262);
  x.shadowColor = "transparent";
  x.font = "400 38px Tiny5";
  x.fillStyle = subColor;
  x.fillText(subtitle, 60, title2 ? 322 : 212);

  // logo
  x.font = "800 52px Handjet";
  x.fillStyle = "#fff";
  x.fillText("UNISON", 58, H - 44);
  const w = x.measureText("UNISON").width;
  x.fillStyle = accent;
  x.fillText("MC", 58 + w, H - 44);
  const w2 = x.measureText("MC").width;
  x.font = "500 20px Geologica";
  x.fillStyle = "rgba(255,255,255,.75)";
  x.fillText("unisonmc.online", 58 + w + w2 + 22, H - 52);
}

/* ---------- path-traced render ---------- */
export async function renderPT({ scene, camera, W = 1280, H = 533, S = 1.6, samples = 300, exposure = 1, bounces = 5, tiles = 4, textureSize = 128, post = {}, sky, overlay, name, onProgress }) {
  const { WebGLPathTracer } = await import("three-gpu-pathtracer");
  const renderer = new THREE.WebGLRenderer({ preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(Math.round(W * S), Math.round(H * S), false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = exposure;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const pt = new WebGLPathTracer(renderer);
  pt.renderDelay = 0;
  pt.fadeDuration = 0;
  pt.minSamples = 0;
  pt.bounces = bounces;
  pt.filterGlossyFactor = 0.5;
  pt.textureSize.set(textureSize, textureSize);
  // Small tiles + a short pause per sample keep each GPU job short, so the
  // browser does not reset the WebGL context on big frames.
  pt.tiles.set(tiles, tiles);
  pt.setScene(scene, camera);
  let lost = false;
  renderer.domElement.addEventListener("webglcontextlost", () => (lost = true));
  await new Promise((res, rej) => {
    const step = () => {
      if (lost) return rej(new Error("WebGL context lost, nothing saved"));
      pt.renderSample();
      onProgress?.(pt.samples);
      if (pt.samples >= samples) res();
      else setTimeout(step, 4);
    };
    step();
  });

  const w = Math.round(W * S), h = Math.round(H * S);
  const out = document.createElement("canvas");
  out.width = w;
  out.height = h;
  const x = out.getContext("2d");
  x.drawImage(renderer.domElement, 0, 0);
  if (sky) crispSky(x, w, h, { scene, camera, exposure, ...sky });
  postFx(x, w, h, post);
  if (overlay) {
    await Promise.all([
      document.fonts.load("800 150px Handjet", "ОТКРЫТИЕ UNISON"),
      document.fonts.load("400 38px Tiny5", "23 ДЕКАБРЯ 0123456789"),
      document.fonts.load("500 20px Geologica", "unisonmc.online"),
    ]);
    x.save();
    x.scale(w / W, h / H);
    overlay(x, W, H);
    x.restore();
  }
  const url = out.toDataURL("image/png");
  document.getElementById("preview").src = url;
  if (name) await fetch(`/save?name=${name}`, { method: "POST", body: url });
  return url;
}

/** Bloom from bright pixels, stars in dark sky pixels, vignette. */
function postFx(x, w, h, { bloom = 0.55, threshold = 0.72, stars = 220, vignette = 0.45 } = {}) {
  const img = x.getImageData(0, 0, w, h);
  const d = img.data;
  // stars only where the pixel is dark and bluish (the sky)
  for (let i = 0; i < stars; i++) {
    const sx = Math.floor(rnd() * w), sy = Math.floor(rnd() * h * 0.55);
    const o = (sy * w + sx) * 4;
    if (d[o + 2] > d[o + 1] && d[o] + d[o + 1] + d[o + 2] < 160) {
      const big = rnd() < 0.15 ? 2 : 1, a = 0.5 + rnd() * 0.5;
      for (let yy = 0; yy < big + 1; yy++)
        for (let xx = 0; xx < big + 1; xx++) {
          const q = ((sy + yy) * w + sx + xx) * 4;
          d[q] += (230 - d[q]) * a; d[q + 1] += (236 - d[q + 1]) * a; d[q + 2] += (255 - d[q + 2]) * a;
        }
    }
  }
  x.putImageData(img, 0, 0);
  // bloom: threshold on a small copy, blur, screen it back
  const sw = Math.round(w / 4), sh = Math.round(h / 4);
  const b = document.createElement("canvas");
  b.width = sw; b.height = sh;
  const bx = b.getContext("2d");
  bx.drawImage(x.canvas, 0, 0, sw, sh);
  const bi = bx.getImageData(0, 0, sw, sh);
  for (let i = 0; i < bi.data.length; i += 4) {
    const l = Math.max(bi.data[i], bi.data[i + 1], bi.data[i + 2]) / 255;
    const k = Math.max(0, (l - threshold) / (1 - threshold));
    bi.data[i] *= k; bi.data[i + 1] *= k; bi.data[i + 2] *= k;
  }
  bx.putImageData(bi, 0, 0);
  x.save();
  x.globalCompositeOperation = "screen";
  for (const [r, a] of [[6, bloom], [18, bloom * 0.8], [40, bloom * 0.5]]) {
    x.globalAlpha = a;
    x.filter = `blur(${r * (w / 1280)}px)`;
    x.drawImage(b, 0, 0, w, h);
  }
  x.restore();
  // vignette
  const v = x.createRadialGradient(w * 0.6, h * 0.5, h * 0.3, w * 0.55, h * 0.5, w * 0.75);
  v.addColorStop(0, "rgba(0,0,0,0)");
  v.addColorStop(1, `rgba(0,0,10,${vignette})`);
  x.fillStyle = v;
  x.fillRect(0, 0, w, h);
}

/**
 * Depth of field blurs the background, which washes out stars and the moon.
 * So the sky is drawn again, sharp: a raster pass gives the sky gradient and a
 * mask of where geometry is; stars and a pixel moon are painted in screen
 * space and composited only where the mask says "sky".
 */
function crispSky(x, w, h, { scene, camera, exposure, tex, stars = 900, moon, top, mid, bottom }) {
  const r2 = new THREE.WebGLRenderer({ preserveDrawingBuffer: true, antialias: true });
  r2.setPixelRatio(1);
  r2.setSize(w, h, false);
  r2.outputColorSpace = THREE.SRGBColorSpace;
  const black = new THREE.MeshBasicMaterial({ color: 0x000000 });
  const bg = scene.background;
  scene.overrideMaterial = black;
  // pass 1: sharp sky, painted in screen space (gradient + faint milky way)
  const skyC = document.createElement("canvas");
  skyC.width = w; skyC.height = h;
  const sx = skyC.getContext("2d");
  const grad = sx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, top ?? "#0a1240");
  grad.addColorStop(0.55, mid ?? "#1d2868");
  grad.addColorStop(1, bottom ?? "#3a3482");
  sx.fillStyle = grad;
  sx.fillRect(0, 0, w, h);
  sx.save();
  sx.globalCompositeOperation = "screen";
  for (let i = 0; i < 2600; i++) {
    const t = rnd();
    const px = t * w, py = h * (0.08 + 0.3 * t) + (rnd() + rnd() + rnd() - 1.5) * h * 0.09;
    sx.fillStyle = `rgba(${170 + rnd() * 60},${150 + rnd() * 60},235,${0.015 + rnd() * 0.04})`;
    const sz = (4 + rnd() * 10) * (w / 1280);
    sx.fillRect(px, py, sz, sz);
  }
  sx.restore();
  // pass 2: mask (white sky, black geometry)
  r2.toneMapping = THREE.NoToneMapping;
  scene.background = new THREE.Color(0xffffff);
  r2.render(scene, camera);
  const maskC = document.createElement("canvas");
  maskC.width = w; maskC.height = h;
  const mx = maskC.getContext("2d");
  mx.filter = `blur(${Math.max(1, w / 1280) * 1.5}px)`; // soften to sit with the blurred edges
  mx.drawImage(r2.domElement, 0, 0);
  scene.background = bg;
  scene.overrideMaterial = null;
  r2.dispose();

  // stars in screen space, denser and brighter near the top
  const k = w / 1280;
  for (let i = 0; i < stars; i++) {
    const px = rnd() * w, py = Math.pow(rnd(), 1.3) * h * 0.75;
    const b = rnd(), size = (b > 0.97 ? 3 : b > 0.85 ? 2 : 1) * Math.max(1, Math.round(k));
    sx.fillStyle = `rgba(${220 + rnd() * 35},${225 + rnd() * 30},255,${0.35 + b * 0.6})`;
    sx.fillRect(Math.round(px), Math.round(py), size, size);
  }
  // square pixel moon with a soft halo
  if (moon) {
    const mxp = moon.x * w, myp = moon.y * h, ms = moon.size * k;
    const halo = sx.createRadialGradient(mxp, myp, ms * 0.4, mxp, myp, ms * 2.6);
    halo.addColorStop(0, "rgba(200,210,255,.35)");
    halo.addColorStop(1, "rgba(200,210,255,0)");
    sx.fillStyle = halo;
    sx.fillRect(mxp - ms * 3, myp - ms * 3, ms * 6, ms * 6);
    sx.fillStyle = "#f1f3ff";
    sx.fillRect(mxp - ms / 2, myp - ms / 2, ms, ms);
    sx.fillStyle = "#cfd5f0";
    const u = ms / 16;
    for (const [a, b, cw, ch] of [[3, 3, 3, 2], [9, 5, 4, 3], [4, 10, 2, 2], [11, 11, 2, 2], [7, 2, 1, 1], [2, 7, 1, 1]])
      sx.fillRect(mxp - ms / 2 + a * u, myp - ms / 2 + b * u, cw * u, ch * u);
  }

  // composite: final = render * (1 - mask) + sharpSky * mask
  const base = x.getImageData(0, 0, w, h), sk = sx.getImageData(0, 0, w, h), m = mx.getImageData(0, 0, w, h);
  const d = base.data, e = sk.data, f = m.data;
  for (let i = 0; i < d.length; i += 4) {
    const a = f[i] / 255;
    if (a <= 0) continue;
    d[i] = d[i] * (1 - a) + e[i] * a;
    d[i + 1] = d[i + 1] * (1 - a) + e[i + 1] * a;
    d[i + 2] = d[i + 2] * (1 - a) + e[i + 2] * a;
  }
  x.putImageData(base, 0, 0);
}
