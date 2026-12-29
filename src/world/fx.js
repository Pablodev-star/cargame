// Partículas facetadas, marcas de derrape, estelas y clima.
import * as THREE from 'three';

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3();
const C = new THREE.Color();

export class Particles {
  constructor(scene, max, glow) {
    this.max = max;
    const g = new THREE.IcosahedronGeometry(1, 0);
    const mat = glow ? new THREE.MeshBasicMaterial() : new THREE.MeshLambertMaterial({ flatShading: true, emissive: 0x8a86a0 });
    this.mesh = new THREE.InstancedMesh(g, mat, max);
    this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.setColorAt(0, C.set(0xffffff));
    this.mesh.count = 0;
    scene.add(this.mesh);
    this.list = [];
  }
  add(x, y, z, o) {
    if (this.list.length >= this.max) this.list.shift();
    this.list.push({ x, y, z, vx: o.vx || 0, vy: o.vy || 0, vz: o.vz || 0, g: o.g || 0, s: o.s || 0.3, grow: o.grow || 0, life: o.life || 0.6, t: 0, c: o.c, r: Math.random() * 6, drag: o.drag || 0 });
  }
  update(dt, eye) {
    let n = 0;
    const L = this.list;
    for (let i = 0; i < L.length; i++) {
      const p = L[i];
      p.t += dt;
      if (p.t >= p.life) continue;
      p.vy -= p.g * dt;
      const k = Math.exp(-p.drag * dt);
      p.vx *= k;
      p.vz *= k;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const f = p.t / p.life;
      // Nada de humo pegado a la cámara tapando la vista.
      const e = eye ? Math.min(1, Math.max(0, (Math.hypot(p.x - eye.x, p.y - eye.y, p.z - eye.z) - 4.5) / 4)) : 1;
      const s = Math.max(0.001, e * (p.s + p.grow * f) * (f < 0.12 ? f / 0.12 : f > 0.55 ? (1 - f) / 0.45 : 1));
      M.compose(P.set(p.x, p.y, p.z), Q.setFromEuler(E.set(p.r + p.t * 2, p.r, p.t)), S.set(s, s, s));
      this.mesh.setMatrixAt(n, M);
      this.mesh.setColorAt(n, C.set(p.c));
      L[n++] = p;
    }
    L.length = n;
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}

/** Marcas de goma en el suelo: un único búfer circular de cuadriláteros. */
export class Skids {
  constructor(scene, max = 900, color = 0x2b2440) {
    this.max = max;
    this.i = 0;
    this.pos = new Float32Array(max * 12);
    const idx = [];
    for (let i = 0; i < max; i++) idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
    this.g = new THREE.BufferGeometry();
    this.g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.g.setIndex(idx);
    this.mesh = new THREE.Mesh(this.g, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
    this.last = new Map();
  }
  mark(key, x, y, z, rx, rz, w) {
    const a = [x - rx * w, y + 0.05, z - rz * w], b = [x + rx * w, y + 0.05, z + rz * w];
    const l = this.last.get(key);
    if (l) {
      if (Math.hypot(l.x - x, l.z - z) < 0.55) return;
      this.pos.set([...l.a, ...l.b, ...b, ...a], this.i * 12);
      this.i = (this.i + 1) % this.max;
      this.g.attributes.position.needsUpdate = true;
    }
    this.last.set(key, { a, b, x, z });
  }
  stop(key) {
    this.last.delete(key);
  }
}

/** Estela continua que sigue a un coche (efecto cosmético). */
export class Trail {
  constructor(scene, colors, { len = 22, width = 0.5, y = 0.5 } = {}) {
    this.len = len;
    this.width = width;
    this.y = y;
    this.pts = [];
    this.pos = new Float32Array(len * 6);
    this.col = new Float32Array(len * 8);
    const idx = [];
    for (let i = 0; i < len - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 2);
    this.g = new THREE.BufferGeometry();
    this.g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.g.setAttribute('color', new THREE.BufferAttribute(this.col, 4));
    this.g.setIndex(idx);
    this.colors = colors.map((c) => new THREE.Color(c));
    this.mesh = new THREE.Mesh(this.g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
    this.mesh.frustumCulled = false;
    this.scene = scene;
    scene.add(this.mesh);
  }
  push(x, y, z, rx, rz, on) {
    const l = this.pts[0];
    if (l && Math.hypot(l.x - x, l.z - z) > 12) this.pts.length = 0;
    if (!l || Math.hypot(l.x - x, l.z - z) > 0.7 || !on) this.pts.unshift({ x, y: y + this.y, z, rx, rz, on: on ? 1 : 0 });
    else Object.assign(l, { x, y: y + this.y, z });
    if (this.pts.length > this.len) this.pts.length = this.len;
    const n = this.pts.length;
    for (let i = 0; i < this.len; i++) {
      const p = this.pts[Math.min(i, n - 1)], f = 1 - i / this.len, w = this.width * f;
      this.pos.set([p.x - p.rx * w, p.y, p.z - p.rz * w, p.x + p.rx * w, p.y, p.z + p.rz * w], i * 6);
      const c = this.colors[Math.floor((i / this.len) * this.colors.length)];
      const a = i >= n ? 0 : f * 0.8 * p.on;
      this.col.set([c.r, c.g, c.b, a, c.r, c.g, c.b, a], i * 8);
    }
    this.g.attributes.position.needsUpdate = true;
    this.g.attributes.color.needsUpdate = true;
  }
  /** El suelo se mueve y el coche no (planeta y expositor): arrastra la cola. */
  drift(dx, dz, bend) {
    for (let i = 1; i < this.pts.length; i++) {
      const p = this.pts[i];
      p.x += dx;
      p.z += dz;
      if (bend) p.y = this.y + Math.sqrt(Math.max(1, bend * bend - p.z * p.z)) - bend;
    }
    const [a, b] = this.pts;
    if (a && (!b || Math.hypot(a.x - b.x, a.z - b.z) > 0.7)) this.pts.unshift({ ...a });
  }
  dispose() {
    this.scene.remove(this.mesh);
    this.g.dispose();
    this.mesh.material.dispose();
  }
}

/** Líneas de aire que pasan junto a la cámara al ir rápido. Solo adorno. */
export class Streaks {
  constructor(scene, n) {
    this.n = n;
    this.mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, fog: false });
    this.mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.035, 0.035, 1), this.mat, n);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    scene.add(this.mesh);
    this.p = Array.from({ length: n }, () => this.fresh({ z: -Math.random() * 50 }));
    this.a = 0;
  }
  fresh(p) {
    const a = Math.random() * 6.28, r = 5 + Math.random() * 6;
    return Object.assign(p, { x: Math.cos(a) * r * 1.5, y: Math.sin(a) * r * 0.8 + 1.4, l: 2 + Math.random() * 4 });
  }
  update(dt, cam, k) {
    this.a += (k - this.a) * (1 - Math.exp(-4 * dt));
    this.mesh.visible = this.a > 0.02;
    if (!this.mesh.visible) return;
    this.mat.opacity = this.a * 0.34;
    for (let i = 0; i < this.n; i++) {
      const p = this.p[i];
      p.z += dt * 74;
      if (p.z > 2) {
        this.fresh(p);
        p.z = -46 - Math.random() * 14;
      }
      M.compose(P.set(p.x, p.y, p.z), Q.identity(), S.set(1, 1, p.l)).premultiply(cam.matrixWorld);
      this.mesh.setMatrixAt(i, M);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

const WEATHER = {
  snow: { n: 420, c: 0xffffff, s: [0.1, 0.2], v: [2, -5, 1], w: 1.6 },
  blizzard: { n: 700, c: 0xffffff, s: [0.1, 0.24], v: [19, -8, 6], w: 2, fog: 0.42, tint: 0xe6f1ff },
  rain: { n: 520, c: 0xbfe4ff, s: [0.045, 0.06], v: [2, -44, 0], w: 0, long: 9, fog: 0.75, tint: 0x9fb4d0 },
  sandstorm: { n: 620, c: 0xffd08a, s: [0.07, 0.18], v: [30, -1, 9], w: 3, long: 3, fog: 0.27, tint: 0xe8ac62 },
  petals: { n: 160, c: 0xffc4dc, s: [0.12, 0.2], v: [3, -2.2, 1], w: 2.4 },
  embers: { n: 240, c: 0xff9a3d, s: [0.06, 0.15], v: [2, 4, 1], w: 2, glow: true },
  fireflies: { n: 130, c: 0xf6ff8a, s: [0.07, 0.13], v: [0.4, 0.2, 0.3], w: 2.8, glow: true },
  stardust: { n: 200, c: 0xd9ceff, s: [0.05, 0.1], v: [0.5, -0.6, 0.2], w: 0.8, glow: true },
};
export const WEATHER_NAMES = { snow: 'Nevada', blizzard: 'Ventisca', rain: 'Lluvia', sandstorm: 'Tormenta de arena', petals: 'Brisa de pétalos' };

/** Clima en una caja que se mueve con la cámara. */
export class Weather {
  constructor(scene, type, quality) {
    this.def = WEATHER[type];
    this.type = type;
    if (!this.def) return;
    const d = this.def, n = Math.round(d.n * (quality === 0 ? 0.4 : quality === 1 ? 0.75 : 1));
    this.n = n;
    this.mesh = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1, 0), new THREE.MeshBasicMaterial({ color: d.c, transparent: !d.glow, opacity: d.glow ? 1 : 0.85 }), n);
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
    this.p = Array.from({ length: n }, () => [Math.random() * 90, Math.random() * 46, Math.random() * 90, d.s[0] + Math.random() * (d.s[1] - d.s[0]), Math.random() * 6]);
    const dir = new THREE.Vector3(...d.v).normalize();
    this.q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    this.t = 0;
  }
  /** Las tormentas van y vienen a ratos: 0 = despejado, 1 = en pleno apogeo. */
  power() {
    if (!this.def?.fog) return 0;
    return this.type === 'rain' ? 1 : 0.55 + 0.45 * Math.sin(this.t * 0.22 - 0.6);
  }
  update(dt, cam) {
    if (!this.def) return;
    this.t += dt;
    const d = this.def, wrap = (v, c, r) => ((((v - c) % r) + r * 1.5) % r) - r / 2 + c;
    for (let i = 0; i < this.n; i++) {
      const p = this.p[i];
      p[0] += (d.v[0] + Math.sin(this.t + p[4]) * d.w) * dt;
      p[1] += (d.v[1] + Math.sin(this.t * 1.3 + p[4] * 2) * d.w * 0.4) * dt;
      p[2] += (d.v[2] + Math.cos(this.t * 0.8 + p[4]) * d.w) * dt;
      P.set(wrap(p[0], cam.x, 90), wrap(p[1], cam.y + 5, 46), wrap(p[2], cam.z, 90));
      M.compose(P, this.q, S.set(p[3], p[3] * (d.long || 1), p[3]));
      this.mesh.setMatrixAt(i, M);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
