// Terreno que se amolda a la pista: baja bajo los puentes, se hunde en los
// saltos y crece en colinas lejos del asfalto.
import * as THREE from 'three';
import { clamp, lerp, makeNoise, smooth } from '../core/rng.js';
import { MAT } from './kit.js';

const CELL = 6;

export class Terrain {
  constructor(L) {
    this.L = L;
    const b = L.biome, m = L.main;
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let i = 0; i < m.n; i++) {
      x0 = Math.min(x0, m.x[i]);
      x1 = Math.max(x1, m.x[i]);
      z0 = Math.min(z0, m.z[i]);
      z1 = Math.max(z1, m.z[i]);
    }
    const pad = b.floating ? 48 : 105;
    this.x0 = x0 - pad;
    this.z0 = z0 - pad;
    this.nx = Math.ceil((x1 - x0 + 2 * pad) / CELL) + 1;
    this.nz = Math.ceil((z1 - z0 + 2 * pad) / CELL) + 1;
    this.radius = Math.hypot(x1 - x0, z1 - z0) / 2;
    this.cx = (x0 + x1) / 2;
    this.cz = (z0 + z1) / 2;
    const N = this.nx * this.nz;
    this.h = new Float32Array(N);
    this.d = new Float32Array(N).fill(1e9);
    const sw = new Float64Array(N), sy = new Float64Array(N), cap = new Float32Array(N).fill(1e9);
    this.noise = makeNoise((L.spec.seed ^ 0x5bd1e995) >>> 0);

    const splat = (x, y, z, lim, R, weight, pit) => {
      const c0 = Math.max(0, Math.floor((x - R - this.x0) / CELL)), c1 = Math.min(this.nx - 1, Math.ceil((x + R - this.x0) / CELL));
      const r0 = Math.max(0, Math.floor((z - R - this.z0) / CELL)), r1 = Math.min(this.nz - 1, Math.ceil((z + R - this.z0) / CELL));
      for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
        const k = r * this.nx + c;
        const d = Math.hypot(this.x0 + c * CELL - x, this.z0 + r * CELL - z);
        if (d > R) continue;
        const e = d - lim;
        if (e < this.d[k]) this.d[k] = e;
        if (weight) {
          const w = weight / (d * d * d * d + 60);
          sw[k] += w;
          sy[k] += w * y;
        }
        if (e < CELL * 1.25) cap[k] = Math.min(cap[k], y - 0.5);
        if (pit && d < lim + 9) cap[k] = Math.min(cap[k], y - 10);
      }
    };
    for (let i = 0; i < m.n; i++) {
      const s = i * m.ds;
      const pit = L.gaps.some((g) => s > g.s0 + 2 && s < g.s1 - 2);
      splat(m.x[i], m.y[i], m.z[i], m.lim, 62, L.bridge[i] ? 0 : 1, pit);
    }
    for (const sc of L.shortcuts) for (let i = 0; i < sc.ribbon.n; i++) {
      splat(sc.ribbon.x[i], sc.ribbon.y[i], sc.ribbon.z[i], sc.ribbon.lim, 40, 0.8, false);
    }
    const water = b.liquidLevel;
    for (let r = 0; r < this.nz; r++) for (let c = 0; c < this.nx; c++) {
      const k = r * this.nx + c, x = this.x0 + c * CELL, z = this.z0 + r * CELL;
      const n = this.noise.fbm(x * 0.013, z * 0.013, 3), far = Math.max(0, this.d[k] === 1e9 ? 62 : this.d[k]);
      let nat;
      if (water != null) nat = water + (b.id === 'coast' ? 3.2 : 5) + n * (b.id === 'coast' ? 9 : 13) - smooth(30, 100, far) * (b.id === 'coast' ? 9 : 4);
      else nat = 6 + n * b.gen.hill * 1.1 + smooth(24, 100, far) * (6 + n * 12);
      const near = sw[k] ? sy[k] / sw[k] - 0.7 : nat;
      let h = lerp(near, nat, smooth(3, 38, far));
      h += far > 5 ? this.noise(x * 0.09, z * 0.09) * 0.9 : 0;
      this.h[k] = Math.min(h, cap[k]);
    }
  }

  /** Altura aproximada del terreno en cualquier punto. */
  at(x, z) {
    const fx = clamp((x - this.x0) / CELL, 0, this.nx - 1.001), fz = clamp((z - this.z0) / CELL, 0, this.nz - 1.001);
    const c = Math.floor(fx), r = Math.floor(fz), u = fx - c, v = fz - r, n = this.nx, h = this.h, k = r * n + c;
    return lerp(lerp(h[k], h[k + 1], u), lerp(h[k + n], h[k + n + 1], u), v);
  }
  dist(x, z) {
    const c = clamp(Math.round((x - this.x0) / CELL), 0, this.nx - 1), r = clamp(Math.round((z - this.z0) / CELL), 0, this.nz - 1);
    return this.d[r * this.nx + c];
  }
  edge(x, z) {
    return 15 + (this.noise(x * 0.03, z * 0.03) + 1) * 8;
  }

  mesh() {
    const b = this.L.biome, P = b.pal, { nx, nz } = this;
    const pos = [], col = [];
    const G = P.ground.map((c) => new THREE.Color(c));
    const rock = new THREE.Color(P.rock), high = new THREE.Color(P.high), verge = new THREE.Color(P.verge);
    const C = new THREE.Color(), water = b.liquidLevel;
    const put = (a, bb, c, color) => {
      for (const v of [a, bb, c]) pos.push(v[0], v[1], v[2]);
      for (let i = 0; i < 3; i++) col.push(color.r, color.g, color.b);
    };
    const under = [];
    const V = (c, r) => {
      const k = r * nx + c, x = this.x0 + c * CELL, z = this.z0 + r * CELL;
      return [x, this.h[k], z, this.d[k]];
    };
    const face = (a, bb, c, q) => {
      if (b.floating) {
        const e = [a, bb, c].map((v) => this.edge(v[0], v[2]) - v[3]);
        if (Math.min(...e) < 0) return;
        const low = [a, bb, c].map((v, i) => [v[0], v[1] - Math.pow(e[i], 1.25) * 0.62 - (e[i] > 5 ? 3 + this.noise(v[0] * 0.08, v[2] * 0.08) * 5 : 0), v[2]]);
        under.push(low);
      }
      const ux = bb[0] - a[0], uy = bb[1] - a[1], uz = bb[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      const ny = uz * vx - ux * vz, len = Math.hypot(uy * vz - uz * vy, ny, ux * vy - uy * vx) || 1;
      const flat = ny / len, y = (a[1] + bb[1] + c[1]) / 3, d = (a[3] + bb[3] + c[3]) / 3;
      const n = this.noise(a[0] * 0.05 + q, a[2] * 0.05);
      C.copy(G[(Math.floor((n + 1) * 7) + q) % 3]);
      if (d < 7) C.lerp(verge, 0.75 * (1 - Math.max(0, d) / 7));
      if (y > 17) C.lerp(high, smooth(17, 27, y));
      if (flat < 0.8) C.lerp(rock, smooth(0.8, 0.62, flat));
      if (water != null && y < water + 1) C.lerp(rock, 0.35);
      const s = 1 + n * 0.045;
      C.multiplyScalar(s);
      put(a, bb, c, C);
    };
    for (let r = 0; r < nz - 1; r++) for (let c = 0; c < nx - 1; c++) {
      const a = V(c, r), bb = V(c + 1, r), d = V(c, r + 1), e = V(c + 1, r + 1);
      if ((r + c) % 2) {
        face(a, d, bb, 0);
        face(bb, d, e, 1);
      } else {
        face(a, d, e, 0);
        face(a, e, bb, 1);
      }
    }
    for (const [a, bb, c] of under) put(a, c, bb, C.copy(rock).multiplyScalar(0.86 + this.noise(a[0] * 0.2, a[2] * 0.2) * 0.12));
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, MAT.solid);
    m.receiveShadow = true;
    return m;
  }
}
