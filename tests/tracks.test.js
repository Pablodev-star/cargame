// Genera muchos circuitos de cada bioma y comprueba que son correctos y se pueden terminar.
import assert from 'node:assert/strict';
import test from 'node:test';
import { dryRun } from '../src/game/sim.js';
import { ICONS } from '../src/ui/icons.js';
import { HOUR_LIST } from '../src/world/daycycle.js';
import { BIOMES, BIOME_IDS } from '../src/track/biomes.js';
import { CLEARANCE, findSqueezes } from '../src/track/generator.js';
import { makeLayout } from '../src/track/layout.js';
import { tightest } from '../src/track/ribbon.js';

const ONLY = process.env.BIOMES?.split(',') || BIOME_IDS;
const SEEDS = Array.from({ length: 12 }, (_, i) => (i * 2654435761 + 17) >>> 0);
const points = (m) => Array.from({ length: m.n }, (_, i) => ({ x: m.x[i], y: m.y[i], z: m.z[i] }));

for (const biome of ONLY) {
  test(`${biome}: trazados válidos y terminables`, () => {
    for (const seed of SEEDS) {
      const L = makeLayout({ biome, seed }), m = L.main, tag = `${biome}/${seed}`, p = points(m);
      assert.ok(m.length > 900 && m.length < 2300, `${tag} longitud ${m.length}`);
      assert.ok(tightest(p).r > m.lim, `${tag} curva imposible`);
      assert.equal(findSqueezes(p, L.crossings, m.lim).length, 0, `${tag} tramos pisados`);
      for (const c of L.crossings) assert.ok(Math.abs(m.y[c.i] - m.y[c.j]) > CLEARANCE - 1.5, `${tag} puente bajo`);
      for (const g of L.gaps) assert.ok(g.s0 > 40 && g.s1 < m.length - 40, `${tag} salto en la salida`);
      for (const difficulty of ['easy', 'normal', 'hard']) {
        const r = dryRun(L, { difficulty });
        assert.ok(r.ok, `${tag} el bot ${difficulty} no termina (s=${r.reached})`);
        assert.ok(r.falls <= 1, `${tag} demasiadas caídas (${difficulty}: ${r.falls})`);
      }
    }
  });
}

test('la misma seed da siempre el mismo mapa y otra seed, otro', () => {
  const sig = (seed) => {
    const L = makeLayout({ biome: 'jungle', seed });
    return JSON.stringify([[...L.main.x], [...L.main.y], L.items.map((i) => [i.type, i.x, i.z]), L.gaps, L.shortcuts.map((s) => s.i)]);
  };
  assert.equal(sig(99), sig(99));
  assert.notEqual(sig(99), sig(100));
});

test('cada bioma define todo lo que usa el juego', () => {
  for (const b of Object.values(BIOMES)) for (const k of ['name', 'blurb', 'gen', 'feats', 'pal', 'rail', 'weather', 'gravity']) assert.ok(b[k] != null, `${b.id}.${k}`);
  for (const n of [...Object.keys(BIOMES), ...HOUR_LIST.map((x) => x[0])]) assert.ok(ICONS[n], `icono ${n}`);
});
