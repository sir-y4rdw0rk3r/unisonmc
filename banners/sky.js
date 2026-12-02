// Night sky for banners: an equirect background (gradient, horizon glow,
// stars, a faint Milky Way), a square pixel moon and voxel clouds.
import * as THREE from "three";

let s = 99;
const r = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);

export function skyTexture({ W = 4096, H = 2048 } = {}) {
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const x = c.getContext("2d");
  // vertical gradient: top of the canvas = zenith, middle = horizon
  const g = x.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, "#03051a");
  g.addColorStop(0.3, "#081038");
  g.addColorStop(0.44, "#16215a");
  g.addColorStop(0.5, "#2c2f73");
  g.addColorStop(0.53, "#171a3e");
  g.addColorStop(1, "#0a0a18");
  x.fillStyle = g;
  x.fillRect(0, 0, W, H);
  // warm glow low on the horizon
  const hz = x.createLinearGradient(0, H * 0.42, 0, H * 0.52);
  hz.addColorStop(0, "rgba(255,140,120,0)");
  hz.addColorStop(1, "rgba(160,120,220,0.12)");
  x.fillStyle = hz;
  x.fillRect(0, H * 0.42, W, H * 0.1);
  // milky way: a soft diagonal band of faint dust
  x.save();
  x.globalCompositeOperation = "screen";
  for (let i = 0; i < 26000; i++) {
    const t = r();
    const bx = t * W, by = H * (0.12 + 0.22 * Math.sin(t * Math.PI * 2) * 0.5 + 0.12) + (r() + r() + r() - 1.5) * H * 0.06;
    if (by > H * 0.46) continue;
    x.fillStyle = `rgba(${180 + r() * 60},${160 + r() * 50},${230},${0.02 + r() * 0.05})`;
    x.fillRect(bx, by, 3 + r() * 5, 3 + r() * 5);
  }
  x.restore();
  // stars, denser and brighter towards the zenith
  for (let i = 0; i < 0; i++) {
    const sx = r() * W, sy = Math.pow(r(), 0.9) * H * 0.49;
    const b = r();
    const size = b > 0.985 ? 3 : b > 0.9 ? 2 : 1;
    x.fillStyle = `rgba(${215 + r() * 40},${220 + r() * 35},255,${0.35 + b * 0.65})`;
    x.fillRect(Math.round(sx), Math.round(sy), size, size);
  }
  const t = new THREE.CanvasTexture(c);
  t.mapping = THREE.EquirectangularReflectionMapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Square pixel moon placed in the frame: dx/dy are offsets along the camera's right/up axes. */
export function moon(scene, camera, { dist = 90, dx = 30, dy = 15, size = 7 } = {}) {
  const c = document.createElement("canvas");
  c.width = c.height = 16;
  const x = c.getContext("2d");
  x.fillStyle = "#eef1ff";
  x.fillRect(0, 0, 16, 16);
  x.fillStyle = "#c9d0ee";
  for (const [a, b, w, h] of [[3, 3, 3, 2], [9, 5, 4, 3], [4, 10, 2, 2], [11, 11, 2, 2], [7, 2, 1, 1], [2, 7, 1, 1]]) x.fillRect(a, b, w, h);
  const up = document.createElement("canvas");
  up.width = up.height = 128;
  const ux = up.getContext("2d");
  ux.imageSmoothingEnabled = false;
  ux.drawImage(c, 0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(up);
  tex.magFilter = tex.minFilter = THREE.NearestFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(
    new THREE.BoxGeometry(size, size, 0.2),
    new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: "#ffffff", emissiveIntensity: 1.6, roughness: 1 }),
  );
  const fwd = new THREE.Vector3(), right = new THREE.Vector3(), upv = new THREE.Vector3();
  camera.getWorldDirection(fwd);
  right.crossVectors(fwd, camera.up).normalize();
  upv.crossVectors(right, fwd).normalize();
  m.position.copy(camera.position).addScaledVector(fwd, dist).addScaledVector(right, dx).addScaledVector(upv, dy);
  m.lookAt(camera.position);
  scene.add(m);
  return m;
}

/** Flat voxel clouds high above, built from 2×1×2 slabs like in the game. */
export function clouds(scene, { y = 22, area = [-90, 60, -110, -20], count = 9 } = {}) {
  const mat = new THREE.MeshStandardMaterial({ color: "#aeb6e6", roughness: 1 });
  const g = new THREE.BoxGeometry(2, 1.2, 2);
  for (let k = 0; k < count; k++) {
    const cx = area[0] + r() * (area[1] - area[0]), cz = area[2] + r() * (area[3] - area[2]);
    const w = 4 + Math.floor(r() * 6), d = 3 + Math.floor(r() * 4);
    for (let i = 0; i < w; i++)
      for (let j = 0; j < d; j++) {
        const edge = i === 0 || j === 0 || i === w - 1 || j === d - 1;
        if (edge && r() < 0.45) continue;
        const m = new THREE.Mesh(g, mat);
        m.position.set(cx + i * 2, y + (r() < 0.15 ? 1.2 : 0), cz + j * 2);
        scene.add(m);
      }
  }
}
