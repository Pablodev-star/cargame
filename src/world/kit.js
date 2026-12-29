// Constructor de mallas low poly: acumula piezas con color por cara y las
// entrega como una sola geometría (pocas llamadas de dibujo = fluido en móvil).
import * as THREE from 'three';

const C = new THREE.Color();
const V = new THREE.Vector3();
const cache = new Map();
const prim = (k, make) => {
  if (!cache.has(k)) {
    const g = make();
    cache.set(k, g.index ? g.toNonIndexed() : g);
  };
  return cache.get(k);
};

export class Kit {
  constructor(jitter = 0.03) {
    this.p = [];
    this.c = [];
    this.gp = [];
    this.gc = [];
    this.jitter = jitter;
    this.m = new THREE.Matrix4();
    this.seed = 1;
  }
  rnd() {
    this.seed = (this.seed * 16807) % 2147483647;
    return this.seed / 2147483647;
  }
  /** Color lineal con una variación mínima por cara: da textura sin texturas. */
  shade(color, jit = this.jitter) {
    C.set(color);
    const k = 1 + (this.rnd() - 0.5) * 2 * jit;
    return [C.r * k, C.g * k, C.b * k];
  }
  tri(a, b, c, color, glow = false, jit) {
    const col = Array.isArray(color) ? color : this.shade(color, jit);
    const P = glow ? this.gp : this.p, K = glow ? this.gc : this.c;
    P.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    for (let i = 0; i < 3; i++) K.push(col[0], col[1], col[2]);
  }
  quad(a, b, c, d, color, glow = false, jit) {
    const col = this.shade(color, jit);
    this.tri(a, b, c, col, glow);
    this.tri(a, c, d, col, glow);
  }
  /** Cuadrilátero con un color por esquina: degradados suaves sobre malla facetada. */
  quadC(a, b, c, d, ca, cb, cc, cd) {
    this.p.push(...a, ...b, ...c, ...a, ...c, ...d);
    this.c.push(...ca, ...cb, ...cc, ...ca, ...cc, ...cd);
  }
  /** Copia otro kit ya transformado. `paint` permite teñir cada color. */
  stamp(src, m, paint) {
    for (const [p, c, P, K] of [[src.p, src.c, this.p, this.c], [src.gp, src.gc, this.gp, this.gc]]) {
      for (let i = 0; i < p.length; i += 3) {
        V.set(p[i], p[i + 1], p[i + 2]).applyMatrix4(m);
        P.push(V.x, V.y, V.z);
        // Más oscuro junto al suelo: asienta las piezas sin calcular sombras.
        const k = P === this.p ? 0.74 + 0.26 * Math.min(1, Math.max(0, p[i + 1]) / 2.2) : 1;
        K.push(c[i] * k, c[i + 1] * k, c[i + 2] * k);
      }
    }
    return this;
  }
  /** Viga entre dos puntos con sección w × h. */
  beam(a, b, w, h, color, glow = false) {
    const dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1;
    const nx = (-dz / l) * w * 0.5, nz = (dx / l) * w * 0.5, t = h * 0.5;
    const v = (p, s, u) => [p[0] + nx * s, p[1] + t * u, p[2] + nz * s];
    this.quad(v(a, -1, 1), v(a, 1, 1), v(b, 1, 1), v(b, -1, 1), color, glow);
    this.quad(v(a, 1, 1), v(a, 1, -1), v(b, 1, -1), v(b, 1, 1), color, glow);
    this.quad(v(a, -1, -1), v(a, -1, 1), v(b, -1, 1), v(b, -1, -1), color, glow);
    this.quad(v(a, 1, -1), v(a, -1, -1), v(b, -1, -1), v(b, 1, -1), color, glow);
  }
  geo(g, color, x, y, z, o = {}) {
    const s = o.s ?? 1;
    const sc = Array.isArray(s) ? s : [s, s, s];
    this.m.compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ')),
      new THREE.Vector3(...sc),
    );
    const pos = g.attributes.position;
    const P = o.glow ? this.gp : this.p, K = o.glow ? this.gc : this.c;
    for (let i = 0; i < pos.count; i += 3) {
      const col = this.shade(color, o.jit);
      for (let q = 0; q < 3; q++) {
        V.fromBufferAttribute(pos, i + q);
        if (o.warp) o.warp(V);
        V.applyMatrix4(this.m);
        P.push(V.x, V.y, V.z);
        K.push(col[0], col[1], col[2]);
      }
    }
    return this;
  }
  box(w, h, d, color, x = 0, y = 0, z = 0, o = {}) {
    return this.geo(prim('box', () => new THREE.BoxGeometry(1, 1, 1)), color, x, y, z, { ...o, s: [w, h, d] });
  }
  /** Caja con la tapa más pequeña que la base. */
  taper(w, h, d, tw, td, color, x = 0, y = 0, z = 0, o = {}) {
    const warp = (v) => {
      if (v.y > 0) {
        v.x *= tw / w;
        v.z = v.z * (td / d) + (o.shift || 0) / d;
      }
    };
    return this.geo(prim('box', () => new THREE.BoxGeometry(1, 1, 1)), color, x, y, z, { ...o, s: [w, h, d], warp });
  }
  cyl(rt, rb, h, n, color, x = 0, y = 0, z = 0, o = {}) {
    return this.geo(prim(`cyl${rt},${rb},${h},${n}`, () => new THREE.CylinderGeometry(rt, rb, h, n)), color, x, y, z, o);
  }
  cone(r, h, n, color, x = 0, y = 0, z = 0, o = {}) {
    return this.geo(prim(`cone${r},${h},${n}`, () => new THREE.ConeGeometry(r, h, n)), color, x, y, z, o);
  }
  ico(r, color, x = 0, y = 0, z = 0, o = {}) {
    return this.geo(prim('ico' + (o.d || 0), () => new THREE.IcosahedronGeometry(1, o.d || 0)), color, x, y, z, {
      ...o, s: Array.isArray(r) ? r : [r, r, r],
    });
  }
  torus(r, t, color, x = 0, y = 0, z = 0, o = {}) {
    const k = [r, t, o.a || 5, o.b || 10, o.arc || Math.PI * 2];
    return this.geo(prim('tor' + k, () => new THREE.TorusGeometry(...k)), color, x, y, z, o);
  }
  /** Casco por secciones: [{z, y0, y1, w0, w1}] de atrás hacia delante. */
  loft(sec, color, o = {}) {
    const ring = (s) => [
      [-s.w0, s.y0, s.z], [-(s.wm ?? s.w0), s.ym ?? (s.y0 + s.y1) / 2, s.z], [-s.w1, s.y1, s.z],
      [s.w1, s.y1, s.z], [s.wm ?? s.w0, s.ym ?? (s.y0 + s.y1) / 2, s.z], [s.w0, s.y0, s.z],
    ].map((v) => [v[0] + (o.x || 0), v[1] + (o.y || 0), v[2] + (o.z || 0)]);
    const top = o.top ?? color;
    for (let i = 0; i < sec.length - 1; i++) {
      const a = ring(sec[i]), b = ring(sec[i + 1]);
      for (let q = 0; q < 6; q++) {
        const r = (q + 1) % 6;
        this.quad(a[q], b[q], b[r], a[r], q === 2 ? top : color, o.glow);
      }
    }
    const cap = (r, flip) => {
      for (let q = 1; q < 5; q++) flip ? this.tri(r[0], r[q + 1], r[q], color, o.glow) : this.tri(r[0], r[q], r[q + 1], color, o.glow);
    };
    cap(ring(sec[0]), false);
    cap(ring(sec[sec.length - 1]), true);
    return this;
  }
  static toGeometry(p, c) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
    g.computeVertexNormals();
    g.computeBoundingSphere();
    return g;
  }
  solid() {
    return Kit.toGeometry(this.p, this.c);
  }
  glow() {
    return this.gp.length ? Kit.toGeometry(this.gp, this.gc) : null;
  }
  /** Grupo listo para usar con los materiales compartidos. */
  mesh(shadow = true, solidMat = MAT.solid) {
    const g = new THREE.Group();
    if (this.p.length) {
      const m = new THREE.Mesh(this.solid(), solidMat);
      m.castShadow = shadow;
      m.receiveShadow = true;
      g.add(m);
    }
    const e = this.glow();
    if (e) g.add(new THREE.Mesh(e, MAT.glow));
    return g;
  }
}

/** Reloj compartido del viento. */
export const WIND = { value: 0 };
const windy = new THREE.MeshLambertMaterial({ vertexColors: true });
windy.onBeforeCompile = (s) => {
  s.uniforms.wind = WIND;
  s.vertexShader = 'uniform float wind;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
    #ifdef USE_INSTANCING
      float up = max(0., transformed.y - .5); up = min(up * up, 60.) * .0042;
      vec3 ip = instanceMatrix[3].xyz;
      transformed.x += (sin(wind * 1.5 + ip.x * .09 + ip.z * .05) + .4 * sin(wind * 3.7 + ip.z * .3)) * up;
      transformed.z += sin(wind * 1.2 + ip.z * .08) * up * .7;
    #endif`);
};

/** Sombreado de contacto para piezas instanciadas. */
export function groundShade(g, h = 2.4, dark = 0.7) {
  const p = g.attributes.position, c = g.attributes.color;
  for (let i = 0; i < p.count; i++) {
    const k = dark + (1 - dark) * Math.min(1, Math.max(0, p.getY(i)) / h);
    c.setXYZ(i, c.getX(i) * k, c.getY(i) * k, c.getZ(i) * k);
  }
  return g;
}

export const MAT = {
  windy,
  solid: new THREE.MeshLambertMaterial({ vertexColors: true }),
  double: new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }),
  glow: new THREE.MeshBasicMaterial({ vertexColors: true }),
  decal: new THREE.MeshLambertMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
};
