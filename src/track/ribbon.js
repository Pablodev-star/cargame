// Una "cinta" es una carretera muestreada a paso constante. Toda la física se
// resuelve contra cintas (no contra mallas), así un puente y la pista que pasa
// por debajo nunca se confunden: cada coche sabe en qué tramo está.
import { clamp } from '../core/rng.js';

export class Ribbon {
  /**
   * @param {{x:number,y:number,z:number}[]} pts puntos equiespaciados
   * @param {boolean} closed circuito cerrado
   * @param {number} hw media anchura del asfalto
   * @param {number} lim distancia del centro a la valla
   */
  constructor(pts, closed, hw, lim) {
    const n = pts.length;
    this.n = n;
    this.closed = closed;
    this.hw = hw;
    this.lim = lim;
    this.x = new Float64Array(n);
    this.y = new Float64Array(n);
    this.z = new Float64Array(n);
    this.tx = new Float64Array(n);
    this.tz = new Float64Array(n);
    this.k = new Float64Array(n);
    let len = 0;
    for (let i = 0; i < n; i++) {
      this.x[i] = pts[i].x;
      this.y[i] = pts[i].y || 0;
      this.z[i] = pts[i].z;
      if (i || closed) {
        const p = pts[(i - 1 + n) % n];
        len += Math.hypot(pts[i].x - p.x, pts[i].z - p.z);
      }
    }
    this.length = len;
    this.segs = closed ? n : n - 1;
    this.ds = len / this.segs;
    for (let i = 0; i < n; i++) {
      const a = this.idx(i - 1), b = this.idx(i + 1);
      const dx = this.x[b] - this.x[a], dz = this.z[b] - this.z[a];
      const l = Math.hypot(dx, dz) || 1;
      this.tx[i] = dx / l;
      this.tz[i] = dz / l;
    }
    // Curvatura con signo (positiva = gira a la derecha), promediada.
    const raw = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const a = this.idx(i - 1), b = this.idx(i + 1);
      const cross = this.tx[a] * this.tz[b] - this.tz[a] * this.tx[b];
      raw[i] = Math.asin(clamp(cross, -1, 1)) / (2 * this.ds);
    }
    for (let i = 0; i < n; i++) {
      this.k[i] = (raw[this.idx(i - 1)] + 2 * raw[i] + raw[this.idx(i + 1)]) / 4;
    }
  }

  idx(i) {
    if (this.closed) return ((i % this.n) + this.n) % this.n;
    return i < 0 ? 0 : i >= this.n ? this.n - 1 : i;
  }

  /** Punto a distancia s del inicio y desplazado `lat` hacia la derecha. */
  at(s, lat = 0) {
    let f = s / this.ds;
    if (this.closed) f = ((f % this.n) + this.n) % this.n;
    else f = clamp(f, 0, this.segs - 1e-6);
    const i = Math.floor(f), t = f - i, j = this.idx(i + 1);
    let tx = this.tx[i] + (this.tx[j] - this.tx[i]) * t;
    let tz = this.tz[i] + (this.tz[j] - this.tz[i]) * t;
    const l = Math.hypot(tx, tz) || 1;
    tx /= l;
    tz /= l;
    return {
      x: this.x[i] + (this.x[j] - this.x[i]) * t - tz * lat,
      y: this.y[i] + (this.y[j] - this.y[i]) * t,
      z: this.z[i] + (this.z[j] - this.z[i]) * t + tx * lat,
      tx, tz, i, t,
    };
  }

  /** Proyección más cercana buscando solo alrededor de `hint`. */
  project(px, pz, hint, range, out = {}) {
    let best = Infinity, bi = 0, bt = 0;
    let from = hint - range, to = hint + range;
    if (!this.closed) {
      from = Math.max(0, from);
      to = Math.min(this.segs - 1, to);
    } else if (to - from >= this.n) {
      from = 0;
      to = this.n - 1;
    }
    for (let q = from; q <= to; q++) {
      const i = this.idx(q), j = this.idx(i + 1);
      const ax = this.x[i], az = this.z[i];
      const ex = this.x[j] - ax, ez = this.z[j] - az;
      const t = clamp(((px - ax) * ex + (pz - az) * ez) / (ex * ex + ez * ez || 1), 0, 1);
      const dx = px - ax - ex * t, dz = pz - az - ez * t;
      const d = dx * dx + dz * dz;
      if (d < best) {
        best = d;
        bi = i;
        bt = t;
      }
    }
    const j = this.idx(bi + 1);
    let tx = this.tx[bi] + (this.tx[j] - this.tx[bi]) * bt;
    let tz = this.tz[bi] + (this.tz[j] - this.tz[bi]) * bt;
    const l = Math.hypot(tx, tz) || 1;
    tx /= l;
    tz /= l;
    const cx = this.x[bi] + (this.x[j] - this.x[bi]) * bt;
    const cz = this.z[bi] + (this.z[j] - this.z[bi]) * bt;
    out.i = bi;
    out.t = bt;
    out.s = (bi + bt) * this.ds;
    out.d = Math.sqrt(best);
    out.lat = (px - cx) * -tz + (pz - cz) * tx;
    out.tx = tx;
    out.tz = tz;
    out.y = this.y[bi] + (this.y[j] - this.y[bi]) * bt;
    // Pasado el extremo de una cinta abierta ya no estamos "dentro" de ella.
    out.past = !this.closed && ((bi === 0 && bt === 0) || (bi === this.segs - 1 && bt === 1));
    return out;
  }

  projectAll(px, pz, out) {
    return this.project(px, pz, this.n >> 1, this.n, out);
  }
}

/** Remuestrea una polilínea a paso (casi) constante. */
export function resample(pts, closed, ds) {
  const n = pts.length;
  const segs = closed ? n : n - 1;
  const acc = [0];
  for (let i = 0; i < segs; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    acc.push(acc[i] + Math.hypot(b.x - a.x, b.z - a.z));
  }
  const total = acc[segs];
  const count = Math.max(closed ? 8 : 2, Math.round(total / ds));
  const out = [];
  let k = 0;
  for (let q = 0; q < (closed ? count : count + 1); q++) {
    const target = (q / count) * total;
    while (k < segs - 1 && acc[k + 1] < target) k++;
    const t = (target - acc[k]) / (acc[k + 1] - acc[k] || 1);
    const a = pts[k], b = pts[(k + 1) % n];
    out.push({
      x: a.x + (b.x - a.x) * t,
      y: (a.y || 0) + ((b.y || 0) - (a.y || 0)) * t,
      z: a.z + (b.z - a.z) * t,
    });
  }
  return out;
}

/** B-spline cúbica uniforme cerrada: redondea las esquinas de los nodos. */
export function bspline(nodes, per = 14) {
  const n = nodes.length, out = [];
  for (let i = 0; i < n; i++) {
    const a = nodes[(i - 1 + n) % n], b = nodes[i], c = nodes[(i + 1) % n], d = nodes[(i + 2) % n];
    for (let q = 0; q < per; q++) {
      const t = q / per, t2 = t * t, t3 = t2 * t;
      const w0 = (1 - 3 * t + 3 * t2 - t3) / 6;
      const w1 = (4 - 6 * t2 + 3 * t3) / 6;
      const w2 = (1 + 3 * t + 3 * t2 - 3 * t3) / 6;
      const w3 = t3 / 6;
      out.push({
        x: a.x * w0 + b.x * w1 + c.x * w2 + d.x * w3,
        y: (a.y || 0) * w0 + (b.y || 0) * w1 + (c.y || 0) * w2 + (d.y || 0) * w3,
        z: a.z * w0 + b.z * w1 + c.z * w2 + d.z * w3,
      });
    }
  }
  return out;
}

const minR = (p, i) => {
  const n = p.length, a = p[(i - 2 + n) % n], b = p[i], c = p[(i + 2) % n];
  const abx = b.x - a.x, abz = b.z - a.z, bcx = c.x - b.x, bcz = c.z - b.z;
  const cross = Math.abs(abx * bcz - abz * bcx);
  const l = Math.hypot(abx, abz) * Math.hypot(bcx, bcz) * Math.hypot(c.x - a.x, c.z - a.z);
  return cross < 1e-9 ? Infinity : l / (2 * cross);
};

/** Suaviza solo las curvas más cerradas que `rmin`. Devuelve los puntos. */
export function relaxCurves(pts, rmin, ds, rounds = 60) {
  let p = pts;
  for (let r = 0; r < rounds; r++) {
    const n = p.length;
    const w = new Float64Array(n);
    let any = false;
    for (let i = 0; i < n; i++) {
      if (minR(p, i) < rmin) {
        any = true;
        for (let q = -5; q <= 5; q++) {
          const j = (i + q + n) % n;
          w[j] = Math.max(w[j], 1 - Math.abs(q) / 7);
        }
      }
    }
    if (!any) break;
    const o = p.map((v) => ({ ...v }));
    for (let i = 0; i < n; i++) {
      if (!w[i]) continue;
      const a = p[(i - 2 + n) % n], b = p[(i + 2) % n];
      o[i].x += ((a.x + b.x) / 2 - p[i].x) * 0.6 * w[i];
      o[i].z += ((a.z + b.z) / 2 - p[i].z) * 0.6 * w[i];
    }
    p = r % 6 === 5 ? resample(o, true, ds) : o;
  }
  return resample(p, true, ds);
}

export function tightest(pts) {
  let r = Infinity, at = 0;
  for (let i = 0; i < pts.length; i++) {
    const v = minR(pts, i);
    if (v < r) {
      r = v;
      at = i;
    }
  }
  return { r, at };
}
