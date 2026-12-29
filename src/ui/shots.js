// Miniaturas hechas con los modelos reales del juego: coches, objetos y maquetas de mapas.
import * as THREE from 'three';
import { CAR_MAT, buildCar } from '../cars/models.js';
import { Rng, clamp } from '../core/rng.js';
import { stage } from '../game/stage.js';
import { BIOMES, PATCHES } from '../track/biomes.js';
import { Kit } from '../world/kit.js';
import { MOVER, PLANTING, PROP } from '../world/models.js';
import { decorKit } from '../world/planet.js';

const cache = new Map();

/** Dibuja un objeto fuera de pantalla y devuelve la imagen (se guarda en memoria). */
function shoot(key, W, H, make, { fov = 26, pos, look = [0, 0, 0], sun = [3, 6, 5] }) {
  if (cache.has(key)) return cache.get(key);
  const r = stage.r, rt = new THREE.WebGLRenderTarget(W, H, { samples: 4, colorSpace: THREE.SRGBColorSpace });
  const s = new THREE.Scene(), o = make();
  const d = new THREE.DirectionalLight(0xfff1d6, 2.7);
  d.position.set(...sun);
  s.add(new THREE.HemisphereLight(0xf2f4ff, 0xa89cb0, 1.9), d, o);
  const c = new THREE.PerspectiveCamera(fov, W / H, 0.1, 400);
  c.position.set(...pos);
  c.lookAt(...look);
  const col = r.getClearColor(new THREE.Color()), al = r.getClearAlpha(), px = new Uint8Array(W * H * 4);
  r.setClearColor(0, 0);
  r.setRenderTarget(rt);
  r.clear();
  r.render(s, c);
  r.readRenderTargetPixels(rt, 0, 0, W, H, px);
  r.setRenderTarget(null);
  r.setClearColor(col, al);
  rt.dispose();
  o.traverse((q) => q.geometry?.dispose());
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const x = cv.getContext('2d'), im = x.createImageData(W, H);
  // El búfer sale del revés.
  for (let y = 0; y < H; y++) im.data.set(px.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4);
  x.putImageData(im, 0, 0);
  const url = cv.toDataURL();
  cache.set(key, url);
  return url;
}

export function carShot(id, paint = null) {
  const key = `car${id}${paint}`;
  if (cache.has(key)) return cache.get(key);
  // Sin reflejos de la escena actual, para que todos los retratos salgan iguales.
  const env = CAR_MAT.envMap;
  CAR_MAT.envMap = null;
  CAR_MAT.needsUpdate = true;
  const url = shoot(key, 264, 176, () => {
    const g = buildCar(id, paint, false);
    g.brakeMat.dispose();
    g.rotation.y = 0.7;
    return g;
  }, { pos: [0, 3.3, 11.6], look: [0, 1.12, 0] });
  CAR_MAT.envMap = env;
  CAR_MAT.needsUpdate = true;
  return url;
}

/** Objetos del editor: `cone`, `patch:mud`, `mover:sheep`, `ramp`, `gap`. */
export function itemShot(type, biome) {
  const P = BIOMES[biome].pal, [a, b] = type.split(':');
  let span = 1;
  const make = () => {
    const k = new Kit(0.05);
    if (a === 'patch') {
      const d = PATCHES[b];
      k.cyl(1.7, 1.7, 0.16, 11, d.color, 0, 0.1, 0, { glow: d.glow });
      k.cyl(1.05, 1.05, 0.05, 9, d.color2, 0.1, 0.2, 0, { glow: d.glow });
    } else if (a === 'mover') MOVER[b](k, P);
    else if (a === 'ramp') {
      k.taper(2.6, 1.3, 3, 2.6, 0.1, P.curbA, 0, 0.65, 0, { shift: 1.4 });
    } else if (a === 'gap') {
      for (const s of [-1, 1]) {
        k.box(2.8, 1, 1.1, P.rock, 0, 0.3, s * 1.25);
        k.box(2.8, 0.2, 1.1, P.road, 0, 0.9, s * 1.25);
      }
    } else PROP[a](k, P);
    const g = k.mesh(false), box = new THREE.Box3().setFromObject(g), c = box.getCenter(new THREE.Vector3());
    span = box.getSize(new THREE.Vector3()).length() / 2;
    const w = new THREE.Group();
    g.position.sub(c);
    g.scale.setScalar(1);
    w.add(g);
    w.scale.setScalar(1.55 / span);
    w.rotation.y = 0.55;
    return w;
  };
  return shoot(`item${type}${biome}`, 96, 96, make, { pos: [0, 4.4, 7.4] });
}

/** Maqueta de un circuito sobre su isla. Funciona solo con la forma guardada. */
export function mapModel(biome, shape, rise, seed = 1) {
  const b = BIOMES[biome], P = b.pal, k = new Kit(0.04), n = shape.length / 2, rng = new Rng(seed).fork('maqueta');
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (let i = 0; i < n; i++) {
    x0 = Math.min(x0, shape[i * 2]);
    x1 = Math.max(x1, shape[i * 2]);
    z0 = Math.min(z0, shape[i * 2 + 1]);
    z1 = Math.max(z1, shape[i * 2 + 1]);
  }
  const pad = 40, W = (x1 - x0) / 2 + pad, D = (z1 - z0) / 2 + pad, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const lift = (i) => 5 + (rise?.[i] ?? 0) * 1.5;
  const p = Array.from({ length: n }, (_, i) => [shape[i * 2] - cx, lift(i), shape[i * 2 + 1] - cz]);
  // Isla con las esquinas redondeadas y la roca por debajo
  const S = 40, ring = (f, y, wob = 0) => Array.from({ length: S }, (_, i) => {
    const a = (i / S) * 6.2832, c = Math.cos(a), s = Math.sin(a), e = 0.52;
    const w = f * (1 + (wob ? Math.sin(i * 2.7 + seed) * wob : 0));
    return [Math.sign(c) * Math.pow(Math.abs(c), e) * W * w, y + (wob ? Math.sin(i * 1.9) * 5 : 0), Math.sign(s) * Math.pow(Math.abs(s), e) * D * w];
  });
  const water = b.liquidLevel != null, r0 = ring(0.72, 0), r1 = ring(1, 0), r2 = ring(1, -9), r3 = ring(0.8, -30, 0.05), r4 = ring(0.42, -52, 0.1);
  for (let i = 0; i < S; i++) {
    const j = (i + 1) % S;
    k.tri([0, 0, 0], r0[j], r0[i], P.ground[0]);
    k.quad(r0[i], r0[j], r1[j], r1[i], water ? P.liquid : P.ground[0], false, 0.03);
    k.quad(r1[i], r1[j], r2[j], r2[i], water ? P.liquid : P.verge);
    k.quad(r2[i], r2[j], r3[j], r3[i], P.rock);
    k.quad(r3[i], r3[j], r4[j], r4[i], P.rock);
    k.tri(r4[i], r4[j], [0, -62, 0], P.rock);
  }
  const T = p.map((_, i) => {
    const a = p[(i - 1 + n) % n], c = p[(i + 1) % n], l = Math.hypot(c[0] - a[0], c[2] - a[2]) || 1;
    return [(c[0] - a[0]) / l, (c[2] - a[2]) / l];
  });
  const off = (i, l, y = 0) => [p[i][0] - T[i][1] * l, p[i][1] + y, p[i][2] + T[i][0] * l];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, high = p[i][1] > 16;
    for (const [a, c, col, y] of [[-15, -11, i % 2 ? P.curbA : P.curbB, 0], [-11, 11, P.road, 0], [11, 15, i % 2 ? P.curbA : P.curbB, 0], [-0.9, 0.9, P.line, 0.4]]) k.quad(off(i, a, y), off(i, c, y), off(j, c, y), off(j, a, y), col, false, 0.02);
    // Laterales: macizos a ras de suelo, finos si es un puente
    const h = high ? 6 : 0;
    for (const s of [-15, 15]) {
      const A = off(i, s), B = off(j, s), C = [B[0], h ? B[1] - h : -1, B[2]], E = [A[0], h ? A[1] - h : -1, A[2]];
      s > 0 ? k.quad(A, E, C, B, P.post) : k.quad(A, B, C, E, P.post);
    }
    if (high && i % 4 === 0) k.box(5, p[i][1], 5, P.post, p[i][0], p[i][1] / 2 - 2, p[i][2]);
  }
  // Meta
  for (let c = -3; c < 3; c++) for (let r = 0; r < 2; r++) {
    const q = (l, d) => [p[0][0] - T[0][1] * l + T[0][0] * d, p[0][1] + 0.8, p[0][2] + T[0][0] * l + T[0][1] * d];
    k.quad(q(c * 3.7, r * 5), q((c + 1) * 3.7, r * 5), q((c + 1) * 3.7, r * 5 + 5), q(c * 3.7, r * 5 + 5), (c + r) & 1 ? 0xffffff : 0x232a45, false, 0);
  }
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), y = new THREE.Vector3(0, 1, 0), taken = [];
  for (const [name, count, gap, s0, s1] of PLANTING[biome]) {
    if (name === 'flowers' || name === 'sailboat') continue;
    const want = clamp(Math.round(count / 11), 1, 14);
    for (let t = 0, c = 0; t < want * 14 && c < want; t++) {
      const x = rng.range(-W, W) * 0.94, z = rng.range(-D, D) * 0.94, s = rng.range(s0, Math.min(s1, 1.5)) * (gap > 5 ? 2.2 : 2.9), g = gap * s;
      if (Math.pow(Math.abs(x / W), 3.4) + Math.pow(Math.abs(z / D), 3.4) > (water ? 0.2 : 0.8)) continue;
      if (p.some((v) => Math.hypot(v[0] - x, v[2] - z) < 17 + g * 0.9) || taken.some((v) => Math.hypot(v[0] - x, v[1] - z) < g * 0.6 + v[2])) continue;
      taken.push([x, z, g * 0.6]);
      k.stamp(decorKit(biome, name), m.compose(new THREE.Vector3(x, 0, z), q.setFromAxisAngle(y, rng.range(0, 6.28)), new THREE.Vector3(s, s, s)));
      c++;
    }
  }
  const g = k.mesh(false), out = new THREE.Group();
  g.scale.setScalar(12.6 / Math.max(W, D * 1.2));
  out.add(g);
  return out;
}

export function mapShot(m) {
  if (!m.shape?.length) return '';
  return shoot(`map${m.biome}${m.seed}${m.id || ''}${m.shape.length}${m.shape[0]}${m.shape[9]}`, 400, 300, () => mapModel(m.biome, m.shape, m.rise, m.seed), { fov: 25, pos: [0, 31, 38], look: [0, -0.6, 0], sun: [-5, 8, 5] });
}

/** Pone la imagen cuando la tarjeta se ve, de una en una, para no dar tirones. */
const queue = [];
let busy = false;
export function lazyShot(img, make) {
  const run = () => {
    const f = queue.shift();
    busy = !!f;
    if (!f) return;
    if (f[0].isConnected) f[0].src = f[1]();
    requestAnimationFrame(run);
  };
  const io = new IntersectionObserver((e) => {
    if (!e.some((q) => q.isIntersecting)) return;
    io.disconnect();
    queue.push([img, make]);
    if (!busy) {
      busy = true;
      requestAnimationFrame(run);
    }
  }, { rootMargin: '200px' });
  io.observe(img);
  return img;
}
