// Une trazado + obstáculos en un "layout": todo lo que hace falta para jugar,
// sin nada gráfico (por eso los tests y el editor lo pueden usar sin pantalla).
import { Rng, clamp } from '../core/rng.js';
import { BIOMES, ITEMS, MOVERS } from './biomes.js';
import { DS, assignOver, findCrossings, findShortcuts, generateMain, placeStart, solveHeights } from './generator.js';
import { Ribbon, bspline, relaxCurves, resample } from './ribbon.js';

export const CAR_R = 1.3;

/**
 * @param {{biome:string, seed:number, custom?:object}} spec
 * custom = {nodes:[{x,z,h}], items:[{type,x,z}], start:{x,z}, flips:[{x,z}], cuts} viene del editor.
 */
export function makeLayout(spec) {
  const biome = BIOMES[spec.biome];
  const g = biome.gen;
  const lim = g.hw + g.verge;
  const root = new Rng(spec.seed).fork('cosas-' + biome.id);
  const c = spec.custom;
  const pts = c ? customPoints(c, lim) : placeStart(generateMain(biome, spec.seed).pts);
  // El punto más bajo queda siempre a la misma altura (por encima del agua o la lava).
  let low = Infinity;
  for (const p of pts) low = Math.min(low, p.y);
  for (const p of pts) p.y += 3.5 - low;
  const main = new Ribbon(pts, true, g.hw, lim);
  const n = main.n;

  const crossings = findCrossings(pts);
  for (const x of crossings) {
    x.over = main.y[x.i] >= main.y[x.j] ? x.i : x.j;
    x.under = x.over === x.i ? x.j : x.i;
  }
  const bridge = new Uint8Array(n), under = new Uint8Array(n);
  for (const x of crossings) {
    for (let q = -9; q <= 9; q++) bridge[main.idx(x.over + q)] = 1;
    for (let q = -7; q <= 7; q++) under[main.idx(x.under + q)] = 1;
  }

  const L = {
    spec, biome, main, crossings, bridge, under,
    shortcuts: [], gaps: [], ramps: [], patches: [], items: [], movers: [],
    laps: 3, gravity: biome.gravity,
    // Ocupación por muestra, para no apilar cosas en el mismo sitio.
    used: new Uint8Array(n),
  };
  const mark = (a, b) => {
    for (let i = Math.floor(a); i <= Math.ceil(b); i++) L.used[main.idx(i)] = 1;
  };
  const taken = (a, b) => {
    for (let i = Math.floor(a); i <= Math.ceil(b); i++) if (L.used[main.idx(i)]) return true;
    return false;
  };
  L.taken = taken;
  mark(-17, 9); // parrilla y meta
  const cross = new Uint8Array(n);
  for (const x of crossings) for (let q = -11; q <= 11; q++) cross[main.idx(x.over + q)] = cross[main.idx(x.under + q)] = 1;

  if (c) placeCustom(L, c);
  else populate(L, root, mark, taken, cross);

  finish(L);
  return L;
}

function customPoints(c, lim) {
  let p = resample(bspline(c.nodes.map((v) => ({ x: v.x, z: v.z, y: v.h || 0 }))), true, DS);
  p = relaxCurves(p, lim + 4, DS, 30);
  if (c.start) {
    let at = 0, best = Infinity;
    p.forEach((v, i) => {
      const d = Math.hypot(v.x - c.start.x, v.z - c.start.z);
      if (d < best) {
        best = d;
        at = i;
      }
    });
    p = p.slice(at).concat(p.slice(0, at));
  }
  const cr = findCrossings(p);
  const level = (i) => {
    let best = Infinity, o = 0;
    for (const v of c.nodes) {
      const d = Math.hypot(v.x - p[i].x, v.z - p[i].z);
      if (d < best) {
        best = d;
        o = v.h || 0;
      }
    }
    return o;
  };
  for (const x of cr) {
    // `flips` guarda la posición de los cruces que el jugador ha invertido.
    let over = level(x.i) > level(x.j) ? x.i : x.j;
    if ((c.flips || []).some((f) => Math.hypot(f.x - x.x, f.z - x.z) < 26)) over = over === x.i ? x.j : x.i;
    x.over = over;
    x.under = over === x.i ? x.j : x.i;
  }
  const { h, slope, slopeAt } = solveHeights(p, p.map((v) => v.y + 6), cr, lim, 0.03);
  p.forEach((v, i) => (v.y = h[i]));
  c.report = { crossings: cr, slope, slopeAt, points: p };
  return p;
}

export function customShape(c, biome) {
  const lim = BIOMES[biome].gen.hw + BIOMES[biome].gen.verge;
  const points = customPoints(c, lim);
  return { ...c.report, points, lim };
}

function placeCustom(L, c) {
  L.lost = [];
  for (const it of c.items || []) {
    const q = L.main.projectAll(it.x, it.z, {});
    if (q.d > L.main.lim + 4) L.lost.push(it);
    else addFeature(L, it.type, q.s, q.lat);
  }
  if (c.cuts) {
    const busy = (a, b) => [...L.gaps, ...L.ramps].some((o) => {
      const m = (a + b) / 2, w = (b - a) / 2 + (o.s1 - o.s0) / L.main.ds;
      return Math.abs(wrapS(m - o.s0 / L.main.ds, L.main.n)) < w + 2;
    });
    L.shortcuts = findShortcuts(L.main, new Rng(L.spec.seed).fork('atajos'), c.cuts, busy);
  }
}

/** Añade un elemento por su tipo; lo usan el generador y el editor. */
export function addFeature(L, type, s, lat, opt = {}) {
  const hw = L.main.hw;
  if (type === 'gap') {
    // Ajustado a las muestras para que la malla y la física coincidan.
    const ds = L.main.ds;
    s = Math.round(s / ds) * ds;
    const g = Math.max(3, Math.round((opt.len || L.biome.feats.gapLen) / ds)) * ds;
    L.gaps.push({ s0: s, s1: s + g });
    L.ramps.push({ s0: s - 13, s1: s, lat0: -L.main.lim, lat1: L.main.lim, h: 2.4, full: true });
  } else if (type === 'ramp') {
    const w = opt.w || 3.2;
    const c = clamp(lat, -hw + w, hw - w);
    L.ramps.push({ s0: s, s1: s + 9, lat0: c - w, lat1: c + w, h: opt.h || 2.3 });
  } else if (type.startsWith('patch:')) {
    const w = opt.w || 3.6, len = opt.len || 14;
    const c = clamp(lat, -hw + w * 0.6, hw - w * 0.6);
    L.patches.push({ type: type.slice(6), s0: s, s1: s + len, lat: c, w });
  } else if (type.startsWith('mover:')) {
    const kind = type.slice(6);
    L.movers.push({ type: kind, s, lat, phase: opt.phase ?? (s * 0.37) % 6.28, amp: MOVERS[kind].sweep * (hw - 1), w: MOVERS[kind].w });
  } else if (ITEMS[type]) {
    L.items.push({ type, s, lat: clamp(lat, -hw, hw), path: opt.path ?? -1, rot: opt.rot ?? (s * 1.7) % 6.28 });
  }
}

/** Rectas utilizables: [inicio, fin] en muestras. */
function straights(main, maxK) {
  const out = [];
  let from = -1;
  for (let i = 0; i <= main.n; i++) {
    const ok = i < main.n && Math.abs(main.k[i]) < maxK;
    if (ok && from < 0) from = i;
    if (!ok && from >= 0) {
      out.push([from, i - 1]);
      from = -1;
    }
  }
  return out;
}

function populate(L, root, mark, taken, cross) {
  const { main, biome } = L;
  const f = biome.feats, ds = main.ds, hw = main.hw, n = main.n;
  const crossed = (a, b) => {
    for (let i = Math.floor(a); i <= Math.ceil(b); i++) if (cross[main.idx(i)]) return true;
    return false;
  };

  // Huecos: necesitan carrerilla antes y aterrizaje recto después.
  let rng = root.fork('huecos');
  const wantGaps = rng.int(f.gaps[0], f.gaps[1]);
  const gapN = Math.ceil((f.gapLen + 2) / ds);
  const pre = Math.ceil(36 / ds), post = Math.ceil((biome.gravity < 20 ? 44 : 24) / ds);
  const gapSpots = [];
  for (const [a, b] of straights(main, 1 / 75)) {
    for (let i = a + pre; i + gapN + post <= b; i += 3) gapSpots.push(i);
  }
  rng.shuffle(gapSpots);
  let made = 0;
  for (const i of gapSpots) {
    if (made >= wantGaps) break;
    if (taken(i - pre, i + gapN + post) || crossed(i - 6, i + gapN + 4)) continue;
    addFeature(L, 'gap', i * ds, 0, { len: f.gapLen + rng.range(-1, 2) });
    mark(i - pre * 0.6, i + gapN + post * 0.7);
    made++;
  }

  // Atajos (no todos los mapas tienen).
  rng = root.fork('atajos');
  const wantCuts = rng.int(f.shortcuts[0], f.shortcuts[1]);
  if (wantCuts) {
    L.shortcuts = findShortcuts(main, rng, wantCuts, (a, b) => taken(a, b) || crossed(a, b));
    L.shortcuts.forEach((sc, k) => {
      mark(sc.i - 4, sc.i + 18);
      mark(sc.j - 16, sc.j + 5);
      const len = sc.ribbon.length;
      // Los secretos se tapan con cajas que hay que derribar.
      if (sc.secret) {
        const s = entryOf(sc, main) + 3;
        for (const lat of [-3, 0, 3]) addFeature(L, 'crate', s, lat, { path: k, rot: rng.range(0, 6) });
      }
      const pool = f.items.filter(([t]) => t !== 'rock');
      for (let s = len * 0.42; s < len * 0.66; s += rng.range(9, 16)) {
        addFeature(L, rng.weighted(pool), s, rng.sign() * rng.range(1.6, 3.4), { path: k });
      }
    });
  }

  // Plataformas de salto.
  rng = root.fork('rampas');
  const wantRamps = rng.int(f.ramps[0], f.ramps[1]);
  const rampSpots = [];
  for (const [a, b] of straights(main, 1 / 60)) for (let i = a + 3; i + 14 <= b; i += 2) rampSpots.push(i);
  rng.shuffle(rampSpots);
  made = 0;
  for (const i of rampSpots) {
    if (made >= wantRamps) break;
    if (taken(i - 5, i + 16) || crossed(i, i + 14)) continue;
    addFeature(L, 'ramp', i * ds, rng.range(-1, 1) * (hw - 3.5), { h: rng.range(1.8, 2.6), w: rng.range(2.6, 3.6) });
    mark(i - 3, i + 12);
    made++;
  }

  // Zonas de suelo especial: nunca ocupan todo el ancho.
  rng = root.fork('suelos');
  const wantPatches = rng.int(f.patchN[0], f.patchN[1]);
  for (let t = 0, q = 0; t < 90 && q < wantPatches; t++) {
    const i = rng.int(12, n - 20), len = rng.range(11, 22);
    if (taken(i - 3, i + len / ds + 3)) continue;
    const w = rng.range(2.8, 4.2);
    addFeature(L, 'patch:' + rng.weighted(f.patches), i * ds, rng.sign() * rng.range(0.25, 0.8) * (hw - w), { w, len });
    mark(i - 2, i + len / ds + 2);
    q++;
  }

  rng = root.fork('moviles');
  const wantMovers = rng.int(f.moverN[0], f.moverN[1]);
  for (let t = 0, q = 0; t < 90 && q < wantMovers; t++) {
    const i = rng.int(14, n - 18);
    if (taken(i - 6, i + 6) || Math.abs(main.k[i]) > 1 / 45) continue;
    const type = rng.weighted(f.movers);
    addFeature(L, 'mover:' + type, i * ds, MOVERS[type].geyser ? rng.range(-0.6, 0.6) * hw : 0, { phase: rng.range(0, 6.28) });
    mark(i - 5, i + 5);
    q++;
  }

  // Obstáculos sueltos en patrones reconocibles.
  rng = root.fork('obstaculos');
  let i = 14;
  while (i < n - 22) {
    i += Math.round(rng.range(7, 17) / f.density);
    if (i >= n - 20 || taken(i - 2, i + 9)) continue;
    const type = rng.weighted(f.items);
    const k = main.k[main.idx(i + 3)];
    const side = Math.abs(k) > 1 / 60 ? Math.sign(k) : rng.sign();
    const s = i * ds;
    const kind = rng.weighted([['slalom', 3], ['apex', 3], ['gate', 2], ['line', 3]]);
    if (type === 'rock') addFeature(L, type, s, rng.sign() * rng.range(hw * 0.45, hw * 0.85));
    else if (kind === 'slalom') for (let q = 0; q < 3; q++) addFeature(L, type, s + q * 9, (q % 2 ? 1 : -1) * side * rng.range(1.5, 3.8));
    else if (kind === 'apex') for (let q = 0; q < 3; q++) addFeature(L, type, s + q * 3.2, side * (hw - 0.8 - q * 0.35));
    else if (kind === 'gate') for (const q of [-1, 1]) for (let w = 0; w < 2; w++) addFeature(L, type, s, q * (hw - 0.9 - w * 2.4));
    else for (let q = 0; q < 3; q++) addFeature(L, type, s + q * 1.5, side * (hw * 0.15 + q * 2.3));
    mark(i - 1, i + 7);
  }
}

/** Distancia por el atajo a la que se sale del todo de la pista principal. */
export function entryOf(sc, main) {
  const pr = {};
  for (let q = 0; q < sc.ribbon.n; q++) {
    main.project(sc.ribbon.x[q], sc.ribbon.z[q], sc.i, 30, pr);
    if (pr.d > main.lim) return q * sc.ribbon.ds;
  }
  return 0;
}

function finish(L) {
  const { main } = L, n = main.n, len = main.length;
  // Índices rápidos muestra → rampa / hueco / suelo.
  const index = (list, a, b) => {
    const at = Array.from({ length: n }, () => null);
    list.forEach((o) => {
      for (let i = Math.floor(a(o) / main.ds) - 1; i <= Math.ceil(b(o) / main.ds) + 1; i++) {
        const k = main.idx(i);
        (at[k] ||= []).push(o);
      }
    });
    return at;
  };
  L.rampAt = index(L.ramps, (o) => o.s0, (o) => o.s1);
  L.gapAt = index(L.gaps, (o) => o.s0, (o) => o.s1);
  L.patchAt = index(L.patches, (o) => o.s0, (o) => o.s1);
  L.items.forEach((it, id) => {
    const rb = it.path < 0 ? main : L.shortcuts[it.path].ribbon;
    const p = rb.at(it.s, it.lat);
    Object.assign(it, { id, x: p.x, y: p.y, z: p.z, i: p.i, r: ITEMS[it.type].r });
  });
  L.movers.forEach((m) => {
    const p = main.at(m.s, 0);
    Object.assign(m, { i: p.i, def: MOVERS[m.type] });
  });
  L.length = len;
  computeLine(L);
}

/** Diferencia de distancia sobre el circuito, en (-L/2, L/2]. */
export const wrapS = (d, len) => {
  d %= len;
  if (d > len / 2) d -= len;
  if (d < -len / 2) d += len;
  return d;
};

/** Trazada ideal de los bots: lo más recta posible esquivando obstáculos. */
function computeLine(L) {
  const { main } = L, n = main.n;
  const lo = new Float64Array(n).fill(-(main.hw - 1.4)), hi = new Float64Array(n).fill(main.hw - 1.4);
  const blocks = Array.from({ length: n }, () => []);
  const block = (s0, s1, lat, r, avoid = 1) => {
    for (let i = Math.floor(s0 / main.ds) - 2; i <= Math.ceil(s1 / main.ds) + 1; i++) blocks[main.idx(i)].push([lat - r, lat + r, avoid]);
  };
  for (const it of L.items) if (it.path < 0) block(it.s, it.s, it.lat, it.r + 1.75);
  for (const p of L.patches) block(p.s0, p.s1, p.lat, p.w + 1.1);
  for (const r of L.ramps) if (!r.full) block(r.s0, r.s1, (r.lat0 + r.lat1) / 2, (r.lat1 - r.lat0) / 2 + 1.5);
  for (const m of L.movers) if (m.def.geyser) block(m.s, m.s, m.lat, m.def.r + 1.6);
  L.corridor = new Float64Array(n);
  // Para cada muestra, el pasillo libre que mejor continúa el anterior.
  let prev = 0;
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < n; i++) {
      const free = freeIntervals(blocks[i], -(main.hw - 1.4), main.hw - 1.4);
      let best = null, bs = -Infinity;
      for (const [a, b] of free) {
        const near = clamp(prev, a, b);
        const score = Math.min(b - a, 5) * 1.2 - Math.abs(near - prev) * 1.6;
        if (score > bs) {
          bs = score;
          best = [a, b];
        }
      }
      L.corridor[i] = free.reduce((m, [a, b]) => Math.max(m, b - a), 0);
      if (best) {
        lo[i] = best[0];
        hi[i] = best[1];
        prev = clamp(prev, best[0], best[1]);
      } else {
        lo[i] = -(main.hw - 1.4);
        hi[i] = main.hw - 1.4;
      }
    }
  }
  const off = new Float64Array(n);
  for (let i = 0; i < n; i++) off[i] = clamp(0, lo[i], hi[i]);
  const px = new Float64Array(n), pz = new Float64Array(n);
  for (let it = 0; it < 500; it++) {
    for (let i = 0; i < n; i++) {
      px[i] = main.x[i] - main.tz[i] * off[i];
      pz[i] = main.z[i] + main.tx[i] * off[i];
    }
    const st = it < 250 ? 4 : 2;
    for (let i = 0; i < n; i++) {
      const a = main.idx(i - st), b = main.idx(i + st);
      const dx = (px[a] + px[b]) / 2 - px[i], dz = (pz[a] + pz[b]) / 2 - pz[i];
      off[i] = clamp(off[i] + (dx * -main.tz[i] + dz * main.tx[i]) * 0.55, lo[i], hi[i]);
    }
  }
  // Suavizado final para que los cambios de pasillo no sean escalones.
  for (let it = 0; it < 6; it++) {
    const o = Float64Array.from(off);
    for (let i = 0; i < n; i++) off[i] = (o[main.idx(i - 1)] + 2 * o[i] + o[main.idx(i + 1)]) / 4;
  }
  const pts = [];
  for (let i = 0; i < n; i++) pts.push({ x: main.x[i] - main.tz[i] * off[i], z: main.z[i] + main.tx[i] * off[i] });
  L.lineOff = off;
  L.lineK = new Ribbon(pts, true, 1, 1).k;
}

export function freeIntervals(blocks, lo, hi, min = 0.4) {
  let free = [[lo, hi]];
  for (const [a, b] of blocks) {
    const next = [];
    for (const [x, y] of free) {
      if (b <= x || a >= y) next.push([x, y]);
      else {
        if (a - x > min) next.push([x, a]);
        if (y - b > min) next.push([b, y]);
      }
    }
    free = next;
  }
  return free;
}

