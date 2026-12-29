import assert from 'node:assert/strict';
import test from 'node:test';
import { CARS } from '../src/cars/catalog.js';
import { PHYS } from '../src/game/car.js';
import { goalText, goals, progress } from '../src/core/goals.js';
import { save, trackKey } from '../src/core/save.js';
import { STEP, Sim, dryRun } from '../src/game/sim.js';
import { makeLayout } from '../src/track/layout.js';
import { validateMap } from '../src/track/validate.js';
import { nextHour, phaseOf } from '../src/world/daycycle.js';

const drive = (L, n, f) => {
  const sim = new Sim(L, { bots: 0 });
  sim.running = true;
  for (let i = 0; i < n; i++) {
    f(sim.player, i * STEP, sim);
    sim.step();
  }
  return sim;
};
const L = makeLayout({ biome: 'meadow', seed: 7919 });

test('se alcanza la velocidad punta en menos de 1 s y se frena rápido', () => {
  let s = drive(L, 60, (c) => (c.input.gas = 1));
  assert.ok(s.player.speed > PHYS.vmax * 0.97);
  s = drive(L, 100, (c, t) => Object.assign(c.input, { gas: t < 1 ? 1 : 0, brake: t < 1 ? 0 : 1 }));
  assert.ok(s.player.vf < 1);
});

test('derrapar nunca supera la velocidad punta', () => {
  let top = 0;
  drive(L, 60 * 40, (c, t) => {
    Object.assign(c.input, { gas: 1, steer: Math.sin(t * 2.3) > 0 ? 1 : -1 });
    top = Math.max(top, c.speed);
  });
  assert.ok(top <= PHYS.vmax * 1.03, `llega a ${top}`);
});

test('conducir a lo loco no saca al coche de la pista', () => {
  for (const [biome, seed] of [['jungle', 5], ['city', 8], ['sky', 3], ['desert', 12]]) {
    const M = makeLayout({ biome, seed });
    let x = seed;
    drive(M, 60 * 90, (c, t, sim) => {
      if (sim.time % 0.4 < STEP) {
        x = (x * 16807) % 2147483647;
        Object.assign(c.input, { gas: x % 7 ? 1 : 0, brake: x % 11 === 0 ? 1 : 0, steer: (x % 3) - 1 });
      }
      assert.ok(Number.isFinite(c.x + c.y + c.z + c.speed));
      if (!c.falling) assert.ok(Math.abs(c.lat) <= (c.onCut < 0 ? M.main.lim : M.shortcuts[c.onCut].ribbon.lim) + 0.5, `${biome} fuera: ${c.lat}`);
    });
  }
});

test('dar marcha atrás por la meta no regala vueltas', () => {
  const s = drive(L, 60 * 12, (c, t) => Object.assign(c.input, { gas: 0, brake: 1, steer: 0 }));
  assert.equal(s.player.lap, 0);
});

test('los atajos cuentan como avance continuo', () => {
  let tried = 0;
  for (let seed = 1; seed < 14; seed++) {
    const M = makeLayout({ biome: 'desert', seed });
    M.shortcuts.forEach((sc, k) => {
      tried++;
      const sim = new Sim(M, { bots: 0 });
      sim.running = true;
      const c = sim.player;
      c.putAt(sc.i * M.main.ds, 0);
      c.total = c.s;
      let used = false, far = c.total;
      for (let i = 0; i < 60 * 14; i++) {
        const r = sc.ribbon, q = r.projectAll(c.x, c.z, {}), p = r.at(q.s + 8);
        const e = Math.atan2(Math.sin(Math.atan2(p.x - c.x, p.z - c.z) - c.th), Math.cos(Math.atan2(p.x - c.x, p.z - c.z) - c.th));
        Object.assign(c.input, { gas: c.vf < 20 ? 1 : 0, brake: 0, steer: Math.max(-1, Math.min(1, -e * 3)) });
        sim.step();
        used ||= c.onCut === k;
        assert.ok(c.total > far - 40, 'retrocede');
        far = Math.max(far, c.total);
        if (q.s > r.length - 6) break;
      }
      assert.ok(used, `desierto/${seed} atajo ${k}: no se puede entrar`);
      assert.ok(c.total > (sc.j - 14) * M.main.ds, `desierto/${seed} atajo ${k}: no se puede salir`);
    });
  }
  assert.ok(tried > 5);
});

test('la dificultad de los bots marca diferencias', () => {
  const t = ['easy', 'normal', 'hard'].map((difficulty) => dryRun(L, { difficulty }).time);
  assert.ok(t[0] > t[1] && t[1] > t[2], t.join(' '));
});

test('el editor detecta mapas imposibles y acepta los buenos', () => {
  const ring = (n, f) => Array.from({ length: n }, (_, i) => f((i / n) * 2 * Math.PI));
  const base = { biome: 'meadow', seed: 5, items: [] };
  const errors = (m) => validateMap({ ...base, ...m }, true).problems.filter((p) => p.level === 'error').length;
  const oval = ring(14, (a) => ({ x: Math.cos(a) * 170, z: Math.sin(a) * 100 }));
  assert.equal(errors({ nodes: oval }), 0);
  assert.equal(errors({ nodes: ring(18, (a) => ({ x: Math.sin(a) * 190, z: Math.sin(2 * a) * 110 })) }), 0, 'ocho con puente');
  assert.ok(errors({ nodes: [] }) > 0);
  assert.ok(errors({ nodes: ring(8, (a) => ({ x: Math.cos(a) * 40, z: Math.sin(a) * 40 })) }) > 0, 'diminuto');
  assert.ok(errors({ nodes: [[-200, 0], [0, 0], [200, 0], [200, 12], [0, 12], [-200, 12]].map(([x, z]) => ({ x, z })) }) > 0, 'pisado');
  const M = makeLayout({ biome: 'meadow', seed: 5, custom: { ...base, nodes: oval } });
  const wall = [-8, -5, -2, 1, 4, 7].map((lat) => ({ type: 'rock', ...M.main.at(300, lat) }));
  assert.ok(errors({ nodes: oval, items: wall }) > 0, 'muro de rocas');
});

test('el ciclo de día varía y respeta las duraciones', () => {
  let h = 9, day = 0, night = 0, nights = 0, dawns = 0, prev = '';
  for (let i = 0; i < 6000; i++) {
    const p = phaseOf(h);
    p === 'night' ? night++ : day++;
    if (p === 'night' && prev !== 'night') nights++;
    if (p === 'dawn') dawns++;
    prev = p;
    h = nextHour(h);
  }
  assert.ok(night / nights > 2.4 && night / nights < 3.6, `noche: ${night / nights}`);
  assert.ok(day / nights > 4 && day / nights < 6.2, `día: ${day / nights}`);
  assert.ok(dawns > nights * 0.3 && dawns < nights * 0.95, 'el amanecer no sale siempre');
});

test('hay tres coches gratis y nombres únicos', () => {
  assert.equal(CARS.filter((c) => c.price === 0).length, 3);
  assert.equal(new Set(CARS.map((c) => c.name)).size, CARS.length);
});

test('la referencia de las medallas se termina incluso en mapas largos a 5 vueltas', () => {
  // Circuito casi tan largo como permite el editor.
  const nodes = Array.from({ length: 40 }, (_, i) => {
    const a = (i / 40) * Math.PI * 2, r = 560 + 60 * Math.sin(a * 5);
    return { x: Math.cos(a) * r, z: Math.sin(a) * r, h: 0 };
  });
  const map = { biome: 'meadow', seed: 3, nodes, items: [], flips: [], cuts: 0, start: { x: nodes[0].x, z: nodes[0].z } };
  const { layout, problems } = validateMap(map);
  assert.deepEqual(problems.filter((p) => p.level === 'error'), []);
  assert.ok(layout.length > 3000);
  const ref = dryRun(layout, { laps: 5, difficulty: 'hard', limit: 60 + (5 * layout.length) / 12 });
  assert.ok(ref.ok && ref.time > 400, `ok=${ref.ok} t=${ref.time}`);
});

test('los récords de un mapa propio caducan con cualquier cambio de la pista', () => {
  const m = { name: 'A', hour: 9, biome: 'meadow', seed: 1, nodes: [{ x: 0, z: 0 }], items: [], cuts: 0, start: { x: 0, z: 0 }, flips: [] };
  assert.equal(trackKey(m), trackKey({ ...m, name: 'B', hour: 20 }));
  for (const c of [{ biome: 'snow' }, { seed: 2 }, { cuts: 2 }, { start: { x: 5, z: 0 } }, { flips: [{ x: 1, z: 1 }] }, { nodes: [{ x: 1, z: 0 }] }]) assert.notEqual(trackKey(m), trackKey({ ...m, ...c }), Object.keys(c)[0]);
});

test('hay tres retos distintos, se cumplen una sola vez y se renuevan', () => {
  const g = goals();
  assert.equal(new Set(g.map((q) => q.t)).size, 3);
  g.forEach((q) => assert.ok(goalText(q).length > 5 && q.r > 0));
  const first = g[0];
  assert.deepEqual(progress({ [first.t]: 999 }), [first]);
  assert.deepEqual(progress({ [first.t]: 999 }), []);
  assert.ok(!goals().includes(first));
  assert.equal(save.goals.length, 3);
});
