// Malla de la carretera, bordillos, vallas, puentes, rampas y meta.
import * as THREE from 'three';
import { Rng } from '../core/rng.js';
import { PATCHES } from '../track/biomes.js';
import { wrapS } from '../track/layout.js';
import { Kit, MAT } from './kit.js';

const inGap = (L, s) => L.gaps.some((g) => {
  const d = wrapS(s - g.s0, L.length);
  return d > -0.01 && d < g.s1 - g.s0 - 0.01;
});

export function buildTrack(L, terrain) {
  const g = new THREE.Group();
  const road = new Kit(0.025), side = new Kit(0.03), decal = new Kit(0.05);
  mainRoad(L, road, side, terrain);
  cuts(L, road, side);
  for (const r of L.ramps) ramp(L, side, r);
  startArch(L, side, road);
  chevrons(L, side);
  for (const p of L.patches) patch(L, decal, p);
  for (const [k, shadow] of [[road, false], [side, true]]) g.add(k.mesh(shadow));
  const d = decal.mesh(false, MAT.decal);
  d.traverse((o) => {
    if (o.isMesh && o.material === MAT.glow) o.material = GLOW_DECAL;
  });
  g.add(d);
  return g;
}

const GLOW_DECAL = new THREE.MeshBasicMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });

function mainRoad(L, road, side, terrain) {
  const m = L.main, P = L.biome.pal, n = m.n, hw = m.hw, lim = m.lim;
  const pt = (i, lat, dy = 0) => [m.x[i] - m.tz[i] * lat, m.y[i] + dy, m.z[i] + m.tx[i] * lat];
  const cw = 1.15, W = lim + 1.4;
  const c1 = new THREE.Color(P.road), c2 = new THREE.Color(P.road2);
  const tar = (i, lat) => {
    const d = lat - (L.lineOff?.[i] ?? 0), edge = Math.abs(lat) / hw;
    const k = 1.05 - 0.2 * Math.exp(-(d * d) / 5) * (0.55 + 0.45 * Math.min(1, Math.abs(m.k[i]) * 46)) - 0.07 * edge * edge;
    const t = 0.5 + 0.5 * Math.sin(i * 0.37) * Math.sin(i * 0.11 + 1);
    return [(c1.r + (c2.r - c1.r) * t) * k, (c1.g + (c2.g - c1.g) * t) * k, (c1.b + (c2.b - c1.b) * t) * k];
  };
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, s = i * m.ds;
    if (inGap(L, s)) {
      if (!inGap(L, s - m.ds)) wallEnd(L, side, i, 1);
      if (!inGap(L, s + m.ds)) wallEnd(L, side, j, -1);
      continue;
    }
    const strip = (a, b, color, da = 0, db = 0, jit) => road.quad(pt(i, a, da), pt(i, b, db), pt(j, b, db), pt(j, a, da), color, false, jit);
    const alt = Math.floor(i / 2) % 2;
    // Asfalto con la trazada buena algo más oscura, como el caucho de verdad:
    // quien se fija en ella aprende a tomar las curvas.
    const lanes = 8, step = ((hw - cw) * 2) / lanes;
    for (let q = 0; q < lanes; q++) {
      const a = -hw + cw + q * step, b = a + step;
      road.quadC(pt(i, a), pt(i, b), pt(j, b), pt(j, a), tar(i, a), tar(i, b), tar(j, b), tar(j, a));
    }
    for (const e of [-hw + cw + 0.32, hw - cw - 0.32]) road.quad(pt(i, e - 0.1, 0.02), pt(i, e + 0.1, 0.02), pt(j, e + 0.1, 0.02), pt(j, e - 0.1, 0.02), P.line);
    for (const sg of [-1, 1]) {
      const c = alt ? P.curbA : P.curbB;
      // Bordillo un pelín levantado
      if (sg < 0) {
        strip(-hw, -hw + cw, c, 0.13, 0.03);
        strip(-W, -hw, L.bridge[i] ? P.rail : P.verge, 0.02, 0.1);
      } else {
        strip(hw - cw, hw, c, 0.03, 0.13);
        strip(hw, W, L.bridge[i] ? P.rail : P.verge, 0.1, 0.02);
      }
      const e = sg * W, deep = L.bridge[i] ? 1.3 : 7;
      const a = pt(i, e), b = pt(j, e), low = pt(j, e * (L.bridge[i] ? 0.96 : 1.02), -deep), d = pt(i, e * (L.bridge[i] ? 0.96 : 1.02), -deep);
      const wall = L.bridge[i] ? P.post : P.rock;
      sg > 0 ? side.quad(a, d, low, b, wall) : side.quad(a, b, low, d, wall);
    }
    if (L.bridge[i]) {
      side.quad(pt(i, -W * 0.96, -1.3), pt(j, -W * 0.96, -1.3), pt(j, W * 0.96, -1.3), pt(i, W * 0.96, -1.3), P.post);
      if (i % 5 === 0) for (const sg of [-1, 1]) {
        const a = pt(i, sg * (hw - 1), -1);
        // Ningún pilar cae sobre la pista de abajo.
        const hit = L.crossings.some((c) => {
          const pr = m.project(a[0], a[2], c.under, 12, {});
          return Math.abs(wrapS(i - c.over, n)) < 14 && Math.abs(pr.lat) < lim + 1.6;
        });
        const y = terrain.at(a[0], a[2]) - 2;
        if (!hit && a[1] - y > 2) side.box(1.7, a[1] - y, 1.7, P.post, a[0], (a[1] + y) / 2, a[2]);
      }
    }
    // Línea central discontinua
    if (i % 4 < 2) road.quad(pt(i, -0.16, 0.025), pt(i, 0.16, 0.025), pt(j, 0.16, 0.025), pt(j, -0.16, 0.025), P.line);
  }
  // Vallas, abiertas donde empieza o termina un atajo.
  const open = (x, z, i) => L.shortcuts.some((sc) => {
    if (Math.abs(wrapS(i - sc.i, n)) > 30 && Math.abs(wrapS(i - sc.j, n)) > 30) return false;
    const p = sc.ribbon.projectAll(x, z, {});
    return !p.past && Math.abs(p.lat) < sc.ribbon.lim + 0.35;
  });
  for (const sg of [-1, 1]) for (let i = 0; i < n; i += 2) {
    const j = (i + 2) % n, a = pt(i, sg * (lim + 0.35)), b = pt(j, sg * (lim + 0.35));
    if (i + 2 > n) continue;
    if (inGap(L, i * m.ds) || inGap(L, (i + 1) * m.ds)) continue;
    if (open(a[0], a[2], i) || open(b[0], b[2], i)) continue;
    rail(side, L, a, b, i, sg, L.bridge[i]);
  }
}

function wallEnd(L, k, i, dir) {
  const m = L.main, P = L.biome.pal, W = m.lim + 1.4;
  const p = (lat, dy) => [m.x[i] - m.tz[i] * lat, m.y[i] + dy, m.z[i] + m.tx[i] * lat];
  const q = [p(-W, 0), p(W, 0), p(W, -9), p(-W, -9)];
  dir > 0 ? k.quad(q[0], q[1], q[2], q[3], P.rock) : k.quad(q[0], q[3], q[2], q[1], P.rock);
  if (dir < 0) k.beam(p(-m.hw, 0.05), p(m.hw, 0.05), 0.7, 0.16, P.curbA);
}

function rail(k, L, a, b, i, sg, bridge) {
  const P = L.biome.pal, type = L.biome.rail;
  const up = (p, h) => [p[0], p[1] + h, p[2]];
  const alt = (i >> 1) % 2;
  if (type === 'wall' && !bridge) {
    k.beam(up(a, 0.45), up(b, 0.45), 0.9, 1.1, alt ? P.rail : P.post);
    k.beam(up(a, 1.08), up(b, 1.08), 1.15, 0.22, P.rail);
  } else if (type === 'neon') {
    k.beam(up(a, 0.35), up(b, 0.35), 0.7, 0.9, P.post);
    k.beam(up(a, 0.92), up(b, 0.92), 0.26, 0.22, sg > 0 ? P.curbA : P.curbB, true);
  } else {
    k.box(0.36, 1.5, 0.36, P.post, a[0], a[1] + 0.6, a[2]);
    if (type === 'fence') {
      k.beam(up(a, 0.62), up(b, 0.62), 0.16, 0.26, P.rail);
      k.beam(up(a, 1.12), up(b, 1.12), 0.16, 0.26, P.rail);
      k.cone(0.3, 0.3, 4, P.rail, a[0], a[1] + 1.48, a[2]);
    } else k.beam(up(a, 0.95), up(b, 0.95), 0.34, 0.5, alt ? P.rail : P.curbA);
  }
}

function cuts(L, road, side) {
  const m = L.main, P = L.biome.pal;
  for (const sc of L.shortcuts) {
    const r = sc.ribbon, W = r.lim + 1;
    const pt = (i, lat, dy = 0) => [r.x[i] - r.tz[i] * lat, r.y[i] + dy, r.z[i] + r.tx[i] * lat];
    const inside = (p, i, margin = 0) => {
      const q = m.project(p[0], p[2], i < r.n / 2 ? sc.i : sc.j, 30, {});
      return q.d < m.lim + margin;
    };
    for (let i = 0; i < r.n - 1; i++) {
      const j = i + 1;
      const corners = [pt(i, -W), pt(i, W), pt(j, W), pt(j, -W)];
      const inn = corners.map((p) => inside(p, i, 0.6));
      if (inn.every(Boolean)) continue;
      const dy = inn.some(Boolean) ? -0.03 : 0;
      const strip = (a, b, c) => road.quad(pt(i, a, dy), pt(i, b, dy), pt(j, b, dy), pt(j, a, dy), c, false, 0.05);
      const lane = r.hw / 1.5;
      for (let q = 0; q < 3; q++) strip(-r.hw + q * lane, -r.hw + (q + 1) * lane, (i + q) % 2 ? P.dirt : new THREE.Color(P.dirt).multiplyScalar(0.94).getHex());
      strip(-W, -r.hw, P.verge);
      strip(r.hw, W, P.verge);
      for (const sg of [-1, 1]) {
        const a = pt(i, sg * W), b = pt(j, sg * W);
        if (inside(a, i, 1) || inside(b, j, 1)) continue;
        const c = pt(j, sg * W, -6), d = pt(i, sg * W, -6);
        sg > 0 ? side.quad(a, d, c, b, P.rock) : side.quad(a, b, c, d, P.rock);
      }
    }
    for (const sg of [-1, 1]) for (let i = 0; i + 2 < r.n; i += 2) {
      const a = pt(i, sg * (r.lim + 0.35)), b = pt(i + 2, sg * (r.lim + 0.35));
      if (inside(a, i, 0.2) || inside(b, i + 2, 0.2)) continue;
      side.box(0.34, 1.3, 0.34, P.post, a[0], a[1] + 0.5, a[2]);
      side.beam([a[0], a[1] + 0.8, a[2]], [b[0], b[1] + 0.8, b[2]], 0.16, 0.24, P.post);
    }
  }
}

function ramp(L, k, r) {
  const P = L.biome.pal, m = L.main;
  const len = r.s1 - r.s0, N = Math.max(3, Math.round(len / 2.4));
  const at = (q, lat) => {
    const p = m.at(r.s0 + (len * q) / N, lat);
    return [p.x, p.y, p.z, (r.h * q) / N];
  };
  const up = (p, d = 0) => [p[0], p[1] + p[3] + 0.04 + d, p[2]], lo = (p) => [p[0], p[1] - 0.2, p[2]];
  const a = r.lat0, b = r.lat1, mid = (a + b) / 2;
  const main = r.full ? P.dirt : P.curbA, arrow = 0xffffff;
  for (let q = 0; q < N; q++) {
    k.quad(up(at(q, a)), up(at(q, b)), up(at(q + 1, b)), up(at(q + 1, a)), main);
    // Flecha hacia delante
    if (q % 2 === 0 || !r.full) {
      const w = r.full ? 3.4 : (b - a) * 0.3, t = 0.02;
      for (const s of [-1, 1]) {
        const p0 = up(at(q + 0.05, mid + s * w), t), p1 = up(at(q + 0.42, mid + s * w), t), p2 = up(at(q + 0.9, mid), t), p3 = up(at(q + 0.53, mid), t);
        s > 0 ? k.quad(p3, p0, p1, p2, arrow) : k.quad(p0, p3, p2, p1, arrow);
      }
    }
    const A = at(q, a), A2 = at(q + 1, a), B = at(q, b), B2 = at(q + 1, b);
    k.quad(up(A), up(A2), lo(A2), lo(A), P.post);
    k.quad(up(B), lo(B), lo(B2), up(B2), P.post);
  }
  const A = at(N, a), B = at(N, b);
  k.quad(up(A), up(B), lo(B), lo(A), P.post);
  k.beam(up(A, 0.03), up(B, 0.03), 0.4, 0.2, P.curbB);
}

function patch(L, k, p) {
  const def = PATCHES[p.type], m = L.main;
  const c = (p.s0 + p.s1) / 2, h = (p.s1 - p.s0) / 2, N = 18;
  const rng = new Rng(Math.round(p.s0 * 10) + 7);
  const ring = [], inner = [], R = [];
  for (let i = 0; i < N; i++) R.push(rng.range(0.9, 1.08));
  const at = (i, f) => {
    const a = (i / N) * 6.2832, q = f * R[i % N];
    const v = m.at(c + Math.sin(a) * h * q, p.lat + Math.cos(a) * p.w * q);
    return [v.x, v.y + 0.045, v.z];
  };
  for (let i = 0; i < N; i++) {
    ring.push(at(i, 1));
    inner.push(at(i, 0.62));
  }
  const o = m.at(c, p.lat), O = [o.x, o.y + 0.045, o.z];
  for (let i = 0; i < N; i++) {
    const j = (i + 1) % N;
    k.quad(ring[i], ring[j], inner[j], inner[i], def.color, def.glow);
    k.tri(O, inner[i], inner[j], def.color2, def.glow);
  }
}

function startArch(L, k, road) {
  const m = L.main, P = L.biome.pal;
  // Línea de meta a cuadros en diagonal, marca de la casa.
  const cell = (m.hw - 1.2) / 6;
  for (let r = 0; r < 3; r++) for (let c = -6; c < 6; c++) {
    const q = (s, l) => {
      const p = m.at(s + l * 0.06, l);
      return [p.x, p.y + 0.03, p.z];
    };
    const s0 = -2.1 + r * 1.4, l0 = c * cell;
    road.quad(q(s0, l0), q(s0, l0 + cell), q(s0 + 1.4, l0 + cell), q(s0 + 1.4, l0), (r + c) & 1 ? 0xffffff : P.curbA);
  }
  for (let slot = 0; slot < 8; slot++) {
    const s = m.length - 7 - slot * 5.2, lat = slot % 2 ? 3.4 : -3.4;
    const q = (ds, l) => {
      const p = m.at(s + ds, lat + l);
      return [p.x, p.y + 0.028, p.z];
    };
    road.quad(q(2.5, -1.5), q(2.5, 1.5), q(2.8, 1.5), q(2.8, -1.5), P.line);
    for (const a of [-1.5, 1.25]) road.quad(q(0.9, a), q(0.9, a + 0.25), q(2.5, a + 0.25), q(2.5, a), P.line);
  }
  const a = m.at(0, -(m.lim + 1.1)), b = m.at(0, m.lim + 1.1);
  const H = 8.2, up = (p, h) => [p.x, p.y + h, p.z];
  for (const p of [a, b]) {
    k.box(1.7, 1.2, 1.7, P.post, p.x, p.y + 0.4, p.z, { ry: Math.atan2(p.tx, p.tz) });
    for (let i = 0; i < 6; i++) k.cyl(0.55, 0.55, 1.25, 8, i % 2 ? P.curbB : P.curbA, p.x, p.y + 1.6 + i * 1.2, p.z);
    k.ico(0.8, P.curbA, p.x, p.y + H + 0.9, p.z, { d: 1 });
  }
  // Guirnalda de banderines entre los postes
  k.beam(up(a, H - 0.2), up(b, H - 0.2), 0.6, 1.6, P.curbB);
  const N = 14;
  for (let i = 0; i < N; i++) {
    const f = (i + 0.5) / N, x = a.x + (b.x - a.x) * f, z = a.z + (b.z - a.z) * f, y = a.y + H - 1.0;
    const wx = ((b.x - a.x) / N) * 0.42, wz = ((b.z - a.z) / N) * 0.42;
    const c = [0xff8fb8, 0xffd45e, 0x7fb8ff, 0x7de0a5][i % 4];
    k.tri([x - wx, y, z - wz], [x, y - 1, z], [x + wx, y, z + wz], c);
    k.tri([x - wx, y, z - wz], [x + wx, y, z + wz], [x, y - 1, z], c);
  }
}

/** Paneles de aviso por fuera de las curvas cerradas. */
function chevrons(L, k) {
  const m = L.main, P = L.biome.pal;
  let last = -99;
  for (let i = 4; i < m.n - 4; i++) {
    if (Math.abs(m.k[i]) < 1 / 34 || i - last < 4) continue;
    const sg = -Math.sign(m.k[i]);
    const p = m.at(i * m.ds, sg * (m.lim + 1.5));
    if (inGap(L, i * m.ds)) continue;
    if (L.shortcuts.some((sc) => Math.abs(i - sc.i) < 26 || Math.abs(i - sc.j) < 26)) continue;
    if (L.under[i] || L.bridge[i]) continue;
    last = i;
    // Mirando a quien llega: contra el sentido de la marcha y algo hacia dentro.
    const ry = Math.atan2(-p.tx - -p.tz * sg * 0.7, -p.tz - p.tx * sg * 0.7);
    const f = [Math.sin(ry), Math.cos(ry)], r = [Math.cos(ry), -Math.sin(ry)];
    const v = (x, y, z) => [p.x + r[0] * x + f[0] * z, p.y + y, p.z + r[1] * x + f[1] * z];
    k.box(0.22, 1.8, 0.22, P.post, p.x, p.y + 0.6, p.z);
    k.box(2.3, 1.5, 0.22, P.curbB, p.x, p.y + 1.95, p.z, { ry });
    // La flecha apunta hacia donde gira la pista.
    const dir = m.k[i] > 0 ? -1 : 1;
    for (const s of [-1, 1]) {
      const q = [v(-0.55 * dir, 1.95 + 0.55 * s, 0.13), v(-0.05 * dir, 1.95 + 0.55 * s, 0.13), v(0.6 * dir, 1.95, 0.13), v(0.1 * dir, 1.95, 0.13)];
      k.tri(q[0], q[1], q[2], P.curbA);
      k.tri(q[0], q[2], q[1], P.curbA);
      k.tri(q[0], q[2], q[3], P.curbA);
      k.tri(q[0], q[3], q[2], P.curbA);
    }
  }
}
