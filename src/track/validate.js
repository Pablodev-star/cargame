// Revisión de los mapas del editor: detecta lo que haría imposible correr.
import { dryRun } from '../game/sim.js';
import { CLEARANCE, findSqueezes } from './generator.js';
import { wrapS } from './layout.js';
import { customShape, makeLayout } from './layout.js';
import { tightest } from './ribbon.js';

/** Devuelve {problems:[{level,text,x,z}], shape, layout?}. deep = además lo recorre un bot. */
export function validateMap(map, deep = false) {
  const problems = [];
  const add = (level, text, p) => problems.push({ level, text, x: p?.x, z: p?.z });
  if (!map.nodes || map.nodes.length < 4) {
    add('error', 'Dibuja un circuito cerrado con el dedo o el ratón.');
    return { problems };
  }
  const shape = customShape(map, map.biome);
  const { points: p, crossings, slope, slopeAt, lim } = shape;
  const len = p.length * 3;
  if (len < 420) add('error', 'El circuito es demasiado corto: hazlo más largo.');
  if (len > 4500) add('error', 'El circuito es demasiado largo: acórtalo un poco.');
  if (crossings.length > 10) add('error', 'Hay demasiados cruces.');
  const t = tightest(p);
  if (t.r < lim + 1) add('error', 'Curva demasiado cerrada: la pista se pisa a sí misma.', p[t.at]);
  for (const c of crossings) {
    if (c.sin < 0.5) add('error', 'Cruce muy en diagonal: haz que se corten más de frente.', c);
    else if (c.gap < CLEARANCE - 1.2) add('error', 'No hay sitio para el puente: separa este cruce de los demás.', c);
  }
  if (slope > 0.34) add('error', 'Cuesta imposible: suaviza las alturas o aleja el cruce.', p[slopeAt]);
  const sq = findSqueezes(p, crossings, lim, p.map((v) => v.y));
  if (sq.length) add('error', 'Dos tramos se pisan: sepáralos.', sq[sq.length >> 1]);
  if (problems.some((q) => q.level === 'error')) return { problems, shape };

  const L = makeLayout({ biome: map.biome, seed: map.seed, custom: map });
  const at = (s, lat = 0) => L.main.at(s, lat);
  if (L.lost.length) add('warn', `${L.lost.length} objeto(s) han quedado fuera de la pista y no saldrán.`, L.lost[0]);
  const d = (a, b) => wrapS(a - b, L.length);
  for (const g of L.gaps) {
    const m = (g.s0 + g.s1) / 2;
    let bend = 0;
    for (let s = g.s0 - 30; s < g.s1 + 14; s += 3) bend = Math.max(bend, Math.abs(L.main.k[at(s).i]));
    if (bend > 1 / 42) add('error', 'Salto en plena curva: necesita recta antes y después.', at(m));
    if (Math.abs(d(m, 0)) < 62) add('error', 'Salto demasiado cerca de la meta.', at(m));
    for (const c of L.crossings) for (const q of [c.i, c.j]) if (Math.abs(d(m, q * L.main.ds)) < 34) add('error', 'Salto encima o debajo de un cruce.', at(m));
    for (const o of L.gaps) if (o !== g && d(o.s0, g.s0) > 0 && d(o.s0, g.s1) < 44) add('error', 'Dos saltos demasiado seguidos: no hay carrerilla.', at(m));
  }
  for (const it of L.items) if (Math.abs(d(it.s, -12)) < 40 && Math.abs(it.lat) < 6) {
    add('warn', 'Hay obstáculos en la parrilla de salida.', it);
    break;
  }
  let worst = Infinity, where = 0;
  for (let i = 0; i < L.main.n; i++) if (L.corridor[i] < worst) {
    worst = L.corridor[i];
    where = i;
  }
  const solid = L.items.some((it) => it.type === 'rock' && Math.abs(d(it.s, where * L.main.ds)) < 8);
  if (worst < 0.5) add(solid ? 'error' : 'warn', solid ? 'Las rocas cierran el paso por completo.' : 'Los obstáculos ocupan todo el ancho: habrá que derribarlos.', at(where * L.main.ds));
  if (deep && !problems.some((q) => q.level === 'error')) {
    const r = dryRun(L, { laps: 1, difficulty: 'normal', limit: 60 + L.length / 12 });
    if (!r.ok) add('error', 'Un bot de prueba no ha podido terminar: se atasca aquí.', at(r.reached));
    else if (r.falls > 1) add('warn', 'El bot de prueba se cae varias veces aquí.', at(r.fallAt[0]));
    return { problems, shape, layout: L, run: r };
  }
  return { problems, shape, layout: L };
}
