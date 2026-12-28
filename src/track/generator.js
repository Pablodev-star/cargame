// Crea el trazado de un circuito a partir de una seed.
//
// 1. Se dibuja un lazo en una rejilla y se le hacen "bultos" al azar hasta que
//    tiene la longitud buscada. La rejilla garantiza separación entre tramos.
// 2. Algunos bultos pasan por debajo de otro tramo: son los puentes.
// 3. Se redondea, se calculan alturas y se buscan atajos.
import { Rng, clamp, makeNoise, smooth } from '../core/rng.js';
import { Ribbon, bspline, relaxCurves, resample, tightest } from './ribbon.js';

export const DS = 3;
export const CLEARANCE = 9.5;
export const MAX_SLOPE = 0.26;

const key = (c, r) => c * 1000 + r;

function gridLoop(rng, target, crossings) {
  const size = Math.ceil(Math.sqrt(target * 2.1)) + 1;
  const mid = size >> 1;
  let loop;
  let crossed = 0;
  if (crossings > 0 && rng.chance(0.55)) {
    // Base en ocho: los dos lóbulos se cruzan en el centro.
    const a = rng.int(2, 3), b = rng.int(1, 2), c = rng.int(2, 3), d = rng.int(1, 2);
    loop = [];
    const push = (x, y) => loop.push([mid + x, mid + y]);
    for (let i = 0; i <= a; i++) push(i, 0);
    for (let i = 1; i <= b + 1; i++) push(a, i);
    for (let i = a - 1; i >= 0; i--) push(i, b + 1);
    for (let i = b; i >= -d - 1; i--) push(0, i);
    for (let i = -1; i >= -c; i--) push(i, -d - 1);
    for (let i = -d; i <= 0; i++) push(-c, i);
    for (let i = -c + 1; i < 0; i++) push(i, 0);
    crossed = 1;
  } else {
    const w = rng.int(2, 4), h = rng.int(2, 3);
    loop = [];
    for (let i = 0; i < w; i++) loop.push([mid - 1 + i, mid - 1]);
    for (let i = 0; i < h; i++) loop.push([mid - 1 + w, mid - 1 + i]);
    for (let i = w; i > 0; i--) loop.push([mid - 1 + i, mid - 1 + h]);
    for (let i = h; i > 0; i--) loop.push([mid - 1, mid - 1 + i]);
  }
  const occ = new Map();
  for (const [c, r] of loop) occ.set(key(c, r), (occ.get(key(c, r)) || 0) + 1);
  const free = (c, r) => c >= 0 && r >= 0 && c < size && r < size && !occ.has(key(c, r));

  let guard = 900;
  while (loop.length < target && guard-- > 0) {
    const i = rng.int(0, loop.length - 1);
    const a = loop[i], b = loop[(i + 1) % loop.length];
    if (occ.get(key(...a)) > 1 || occ.get(key(...b)) > 1) continue;
    const ex = b[0] - a[0], ey = b[1] - a[1];
    const s = rng.sign();
    const dx = -ey * s, dy = ex * s;
    const c1 = [a[0] + dx, a[1] + dy], c2 = [b[0] + dx, b[1] + dy];
    if (free(...c1) && free(...c2)) {
      loop.splice(i + 1, 0, c1, c2);
      occ.set(key(...c1), 1);
      occ.set(key(...c2), 1);
      continue;
    }
    if (crossed >= crossings || !rng.chance(0.85)) continue;
    // Bulto que atraviesa otro tramo recto y sale por el otro lado.
    const c3 = [a[0] + 2 * dx, a[1] + 2 * dy], c4 = [b[0] + 2 * dx, b[1] + 2 * dy];
    if (!free(...c3) || !free(...c4)) continue;
    const straight = (c) => {
      if (occ.get(key(...c)) !== 1) return false;
      const j = loop.findIndex((p) => p[0] === c[0] && p[1] === c[1]);
      const p = loop[(j - 1 + loop.length) % loop.length], q = loop[(j + 1) % loop.length];
      return Math.abs(q[0] - p[0]) === 2 * Math.abs(ex) && Math.abs(q[1] - p[1]) === 2 * Math.abs(ey);
    };
    if (!straight(c1) || !straight(c2)) continue;
    loop.splice(i + 1, 0, c1, c3, c4, c2);
    for (const c of [c1, c3, c4, c2]) occ.set(key(...c), (occ.get(key(...c)) || 0) + 1);
    crossed++;
  }
  return { loop, occ, crossed, ok: loop.length >= target };
}

/** Cruces entre tramos no contiguos de una cinta cerrada. */
export function findCrossings(p, ds = DS) {
  const n = p.length, out = [];
  const skip = Math.ceil(24 / ds);
  for (let i = 0; i < n; i++) {
    const a = p[i], b = p[(i + 1) % n];
    for (let j = i + skip; j < n; j++) {
      if (i + n - j < skip) break;
      const c = p[j];
      if (Math.abs(c.x - a.x) > 2.5 * ds || Math.abs(c.z - a.z) > 2.5 * ds) continue;
      const d = p[(j + 1) % n];
      const rx = b.x - a.x, rz = b.z - a.z, sx = d.x - c.x, sz = d.z - c.z;
      const den = rx * sz - rz * sx;
      if (Math.abs(den) < 1e-6) continue;
      const t = ((c.x - a.x) * sz - (c.z - a.z) * sx) / den;
      const u = ((c.x - a.x) * rz - (c.z - a.z) * rx) / den;
      if (t < 0 || t >= 1 || u < 0 || u >= 1) continue;
      const sin = Math.abs(den) / (Math.hypot(rx, rz) * Math.hypot(sx, sz) || 1);
      out.push({ i, j, x: a.x + rx * t, z: a.z + rz * t, sin });
    }
  }
  return out;
}

const cyc = (a, b, n) => {
  const d = Math.abs(a - b) % n;
  return Math.min(d, n - d);
};

/** Reparte quién pasa por arriba: los cruces seguidos comparten sentido. */
export function assignOver(crossings, n, rng) {
  crossings.forEach((c, q) => {
    c.over = rng.chance(0.5) ? c.i : c.j;
    for (let k = 0; k < q; k++) {
      const o = crossings[k];
      const under = o.over === o.i ? o.j : o.i;
      for (const mine of [c.i, c.j]) {
        if (cyc(mine, o.over, n) < 34) c.over = mine;
        else if (cyc(mine, under, n) < 34) c.over = mine === c.i ? c.j : c.i;
      }
    }
    c.under = c.over === c.i ? c.j : c.i;
  });
  return crossings;
}

/** Busca alturas suaves que respeten los cruces. Devuelve los fallos que queden. */
export function solveHeights(p, base, crossings, lim, hold = 0.02) {
  const n = p.length;
  let h = Float64Array.from(base);
  const win = Math.ceil((lim + 3) / DS);
  const C = CLEARANCE + 0.6;
  for (let it = 0; it < 700; it++) {
    const o = Float64Array.from(h);
    for (let i = 0; i < n; i++) {
      const a = o[(i - 1 + n) % n], b = o[(i + 1) % n];
      const aa = o[(i - 2 + n) % n], bb = o[(i + 2) % n];
      h[i] = o[i] + 0.24 * (a + b - 2 * o[i]) + 0.12 * (aa + bb - 2 * o[i]) + hold * (base[i] - o[i]);
    }
    for (const c of crossings) {
      let lo = Infinity, hi = -Infinity;
      for (let q = -win; q <= win; q++) {
        lo = Math.min(lo, h[(c.over + q + n) % n]);
        hi = Math.max(hi, h[(c.under + q + n) % n]);
      }
      const need = C - (lo - hi);
      if (need <= 0) continue;
      const reach = win * 3;
      for (let q = -reach; q <= reach; q++) {
        const w = need * 0.5 * (1 - smooth(win, reach, Math.abs(q)));
        h[(c.over + q + n) % n] += w;
        h[(c.under + q + n) % n] -= w;
      }
    }
  }
  let slope = 0, slopeAt = 0;
  for (let i = 0; i < n; i++) {
    const g = Math.abs(h[(i + 1) % n] - h[i]) / DS;
    if (g > slope) {
      slope = g;
      slopeAt = i;
    }
  }
  for (const c of crossings) {
    let lo = Infinity, hi = -Infinity;
    for (let q = -win; q <= win; q++) {
      lo = Math.min(lo, h[(c.over + q + n) % n]);
      hi = Math.max(hi, h[(c.under + q + n) % n]);
    }
    c.gap = lo - hi;
  }
  return { h, slope, slopeAt };
}

/** Tramos que casi se tocan sin llegar a cruzarse. */
export function findSqueezes(p, crossings, lim, heights) {
  const n = p.length, out = [];
  const min = lim * 2 + 1.5, skip = Math.ceil((Math.PI * min) / 1.6 / DS);
  for (let i = 0; i < n; i += 2) {
    for (let j = i + skip; j < n; j += 2) {
      if (i + n - j < skip) break;
      const dx = p[i].x - p[j].x, dz = p[i].z - p[j].z;
      if (dx * dx + dz * dz > min * min) continue;
      if (heights && Math.abs(heights[i] - heights[j]) > CLEARANCE - 1) continue;
      const near = crossings.some((c) =>
        (cyc(i, c.i, n) < 16 && cyc(j, c.j, n) < 16) || (cyc(i, c.j, n) < 16 && cyc(j, c.i, n) < 16));
      if (!near) out.push({ i, j, x: (p[i].x + p[j].x) / 2, z: (p[i].z + p[j].z) / 2 });
    }
  }
  return out;
}

export function generateMain(biome, seed) {
  const g = biome.gen;
  const root = new Rng(seed).fork('trazado-' + biome.id);
  const lim = g.hw + g.verge;
  const wanted = root.fork('puentes').int(g.cross[0], g.cross[1]);
  for (let attempt = 0; attempt < 400; attempt++) {
    const rng = root.fork('intento' + attempt);
    const target = rng.int(g.cells[0], g.cells[1]);
    // Si una combinación de puentes no sale, se va pidiendo uno menos.
    const cross = Math.max(0, wanted - Math.floor(attempt / 90));
    const { loop, occ, ok, crossed } = gridLoop(rng, target, cross);
    if (!ok || crossed < cross) continue;
    const n = loop.length;
    const tied = loop.map((c, i) => {
      for (let q = -1; q <= 1; q++) if (occ.get(key(...loop[(i + q + n) % n])) > 1) return true;
      return false;
    });
    const nodes = loop.map(([c, r], i) => ({
      x: c * g.cell + (tied[i] ? 0 : rng.range(-1, 1) * g.jitter),
      z: r * g.cell + (tied[i] ? 0 : rng.range(-1, 1) * g.jitter),
    }));
    let p = resample(bspline(nodes), true, DS);
    p = relaxCurves(p, lim + 5.5, DS);
    if (tightest(p).r < lim + 3) continue;
    const cr = findCrossings(p);
    if (cr.some((c) => c.sin < 0.8)) continue;
    assignOver(cr, p.length, rng);
    if (findSqueezes(p, cr, lim).length) continue;
    // Centrado en el origen.
    let mx = 0, mz = 0;
    for (const v of p) {
      mx += v.x / p.length;
      mz += v.z / p.length;
    }
    for (const v of p) {
      v.x -= mx;
      v.z -= mz;
    }
    const noise = makeNoise(rng.int(1, 1e9));
    const base = p.map((v) => noise.fbm(v.x * g.freq * 1.3, v.z * g.freq * 1.3, 2) * g.hill * 1.5 + g.hill * 0.8);
    const { h, slope } = solveHeights(p, base, cr, lim);
    if (slope > MAX_SLOPE || cr.some((c) => c.gap < CLEARANCE - 1)) continue;
    p.forEach((v, i) => (v.y = h[i]));
    return { pts: p, attempt, rng: root };
  }
  throw new Error('Sin trazado para ' + biome.id + ' ' + seed);
}

/** Rota los puntos para que la meta quede en la recta más larga y llana. */
export function placeStart(p) {
  const n = p.length;
  const r = new Ribbon(p, true, 1, 1);
  const cross = findCrossings(p);
  let best = -Infinity, at = 0;
  const back = Math.round(48 / DS), fwd = Math.round(30 / DS);
  for (let i = 0; i < n; i++) {
    let bend = 0;
    for (let q = -back; q <= fwd; q++) bend += Math.abs(r.k[(i + q + n) % n]);
    const near = cross.some((c) => cyc(i, c.i, n) < back + 4 || cyc(i, c.j, n) < back + 4) ? 40 : 0;
    const score = -bend * 100 - Math.abs(r.y[(i + 5) % n] - r.y[(i - 12 + n) % n]) - near;
    if (score > best) {
      best = score;
      at = i;
    }
  }
  return p.slice(at).concat(p.slice(0, at));
}

/** Busca caminos cortos entre dos puntos del circuito que no pisen nada. */
export function findShortcuts(main, rng, count, taken) {
  const out = [];
  const n = main.n, HW = 4.6, LIM = 5.8;
  const tries = [];
  for (let i = 14; i < n - 30; i += 3) {
    for (let j = i + 34; j < Math.min(n - 14, i + 170); j += 3) {
      const dx = main.x[j] - main.x[i], dz = main.z[j] - main.z[i];
      const d = Math.hypot(dx, dz), arc = (j - i) * main.ds;
      if (d < 46 || d > 150 || arc < d * 1.7) continue;
      if (Math.abs(main.y[j] - main.y[i]) > d * 0.17) continue;
      const out1 = (main.tx[i] * dx + main.tz[i] * dz) / d;
      const in1 = (main.tx[j] * dx + main.tz[j] * dz) / d;
      if (out1 < 0.1 || in1 < 0.1) continue;
      tries.push([i, j, d, out1 + in1 + rng.next() * 0.9]);
    }
  }
  tries.sort((a, b) => b[3] - a[3]);
  for (const [i, j, d] of tries.slice(0, 260)) {
    if (out.length >= count) break;
    if (out.some((o) => Math.abs(o.i - i) < 40 || Math.abs(o.j - j) < 40 || (i < o.j && j > o.i))) continue;
    if (taken(i - 4, i + 16) || taken(j - 14, j + 6)) continue;
    const a = { x: main.x[i], y: main.y[i], z: main.z[i] }, b = { x: main.x[j], y: main.y[j], z: main.z[j] };
    const L = d * 0.42;
    const sl = (q) => (main.y[main.idx(q + 1)] - main.y[main.idx(q - 1)]) / (2 * main.ds);
    const c1 = { x: a.x + main.tx[i] * L, y: a.y + sl(i) * L, z: a.z + main.tz[i] * L };
    const c2 = { x: b.x - main.tx[j] * L, y: b.y - sl(j) * L, z: b.z - main.tz[j] * L };
    let pts = [];
    for (let q = 0; q <= 60; q++) {
      const t = q / 60, u = 1 - t;
      const w = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
      const f = (k) => a[k] * w[0] + c1[k] * w[1] + c2[k] * w[2] + b[k] * w[3];
      pts.push({ x: f('x'), y: f('y'), z: f('z') });
    }
    pts = resample(pts, false, DS);
    const rb = new Ribbon(pts, false, HW, LIM);
    if (rb.length > (j - i) * main.ds * 0.78) continue;
    let bad = false, freeRun = 0;
    const pr = {};
    for (let q = 0; q < rb.n && !bad; q++) {
      if (Math.abs(rb.k[q]) > 1 / 12) bad = true;
      if (q && Math.abs(rb.y[q] - rb.y[q - 1]) / DS > 0.3) bad = true;
      for (let m = 0; m < n && !bad; m++) {
        const dd = Math.hypot(main.x[m] - rb.x[q], main.z[m] - rb.z[q]);
        const nearEnd = (Math.abs(m - i) < 26 && q < 26) || (Math.abs(m - j) < 26 && q > rb.n - 27);
        if (nearEnd) continue;
        if (dd < main.lim + LIM + 1.5) bad = true;
      }
      if (!bad) {
        // Cerca de los extremos se funde con la altura de la pista principal.
        const near = q < rb.n / 2 ? i : j;
        main.project(rb.x[q], rb.z[q], near, 26, pr);
        const w = smooth(main.lim - 1, main.lim + 12, pr.d);
        rb.y[q] = pr.y + (rb.y[q] - pr.y) * w;
        if (pr.d > main.lim + LIM) freeRun++;
      }
    }
    if (bad || freeRun < 5) continue;
    out.push({ i, j, ribbon: rb, secret: rng.chance(0.5) });
  }
  return out.sort((a, b) => a.i - b.i);
}
