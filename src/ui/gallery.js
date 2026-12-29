// Galería: mapas descubiertos, mapas propios y carreras a medida.
import { audio } from '../audio/audio.js';
import { parseSeed, randomSeed } from '../core/rng.js';
import { mapKey, save, store } from '../core/save.js';
import { stage } from '../game/stage.js';
import { BIOMES, BIOME_IDS } from '../track/biomes.js';
import { HOURS, HOUR_LIST, phaseOf } from '../world/daycycle.js';
import { button, coins, confirmSheet, field, fmt, h, icon, medal, seg, sheet, toast, ui } from './dom.js';
import { lazyShot, mapShot } from './shots.js';

const hex = (c) => '#' + c.toString(16).padStart(6, '0');
/** Fondo del editor: el suelo del mundo. */
export const bgOf = (b) => hex(BIOMES[b].pal.ground[1]);
const shot = (m) => lazyShot(h('img.dio', { alt: '', draggable: false }), () => mapShot(m));

export function gallery(app, tab = 'seen') {
  stage.set(null);
  const list = h('div.maps.scroll');
  const tabs = h('div.tabs');
  const draw = () => {
    tabs.replaceChildren(...[['seen', 'Descubiertos', save.maps.length], ['mine', 'Mis mapas', save.mine.length]].map(([id, t, n]) => h('button' + (id === tab ? '.on' : ''), {
      'aria-pressed': String(id === tab),
      onclick: () => {
        tab = id;
        audio.fx('click');
        draw();
      },
    }, t, h('small', null, String(n)))));
    const maps = tab === 'seen' ? [...save.maps].reverse() : [...save.mine].reverse();
    list.replaceChildren(...(maps.length ? maps.map((m) => card(m, () => detail(app, m, draw))) : [h('div.empty', null, tab === 'seen'
      ? 'Aquí se guardan los mapas que vas jugando. Corre tu primera carrera para estrenarla.'
      : 'Todavía no has creado ningún mapa. Dibuja uno con el editor: solo tienes que trazar el circuito con el dedo.')]));
  };
  draw();
  const known = BIOME_IDS.filter((b) => b === 'meadow' || save.seen.includes(b));
  ui.replaceChildren(h('div.screen.solid', null,
    h('div.bar', null, button(icon('back'), 'icon.back', () => app.home(), { 'aria-label': 'Volver' }), h('h2', null, 'Galería'), coins(save.coins)),
    h('div.bar.sub', null, tabs,
      h('div.worlds', { role: 'img', 'aria-label': `${known.length} de ${BIOME_IDS.length} mundos descubiertos` }, BIOME_IDS.map((b) => h('i' + (known.includes(b) ? '.on' : ''), { style: { '--c': BIOMES[b].pal.accent } }, icon(known.includes(b) ? b : 'lock')))),
      button([icon('plus'), 'Crear mapa'], 'go', () => app.edit()), button([icon('dice'), 'A medida'], 'ink', () => custom(app))),
    list));
}

function card(m, fn) {
  const rec = save.records[mapKey(m)] || {}, b = BIOMES[m.biome];
  return h('button.map', { style: { '--c': b.pal.accent }, onclick: () => {
    audio.fx('click');
    fn();
  } },
    shot(m), rec.medal ? medal(rec.medal) : null,
    h('div.t', null, h('b', null, icon(b.id), h('span', null, m.name || b.name)), h('small', null, h('span', null, m.id ? (m.ok ? b.name : 'Borrador') : 'Seed ' + m.seed), h('em', null, rec.lap ? fmt(rec.lap) : 'Sin tiempo'))));
}

const hourSeg = (v, fn) => seg(HOUR_LIST.map(([id, n]) => [id, n, id]), v, fn);
const modeFields = (o) => {
  const diff = field('Rivales', seg([['easy', 'Fácil'], ['normal', 'Normal'], ['hard', 'Difícil']], o.difficulty, (v) => (o.difficulty = v)));
  const vis = () => (diff.style.display = o.mode === 'race' ? '' : 'none');
  vis();
  return [
    field('Modo', seg([['race', 'Carrera'], ['trial', 'Contrarreloj']], o.mode, (v) => {
      o.mode = v;
      vis();
    })),
    diff,
    field('Vueltas', seg([[1, '1'], [2, '2'], [3, '3'], [5, '5']], o.laps, (v) => (o.laps = v))),
  ];
};

function detail(app, m, redraw) {
  const o = { mode: 'trial', difficulty: 'normal', laps: 3, hour: phaseOf(m.hour) };
  const rec = save.records[mapKey(m)] || {}, b = BIOMES[m.biome];
  sheet(m.name || b.name, [
    h('div.hero', { style: { '--c': b.pal.accent } }, shot(m), rec.medal ? medal(rec.medal) : null,
      h('dl', null, h('dt', null, 'Mejor vuelta'), h('dd', null, fmt(rec.lap)), h('dt', null, '3 vueltas'), h('dd', null, fmt(rec.time3)))),
    field('Seed', h('span.sel', null, String(m.seed)), button('Copiar', 'small.line', async () => {
      try {
        await navigator.clipboard.writeText(String(m.seed));
        toast('Seed copiada');
      } catch {
        toast('Seed: ' + m.seed);
      }
    })),
    ...modeFields(o),
    field('Hora', hourSeg(o.hour, (v) => (o.hour = v))),
  ], (close) => [
    m.id ? button([icon('bin'), 'Borrar'], 'line.bad', () => {
      close();
      confirmSheet('¿Borrar este mapa?', `«${m.name}» y sus récords desaparecerán para siempre.`, 'Borrar', () => {
        save.mine = save.mine.filter((q) => q !== m);
        delete save.records[mapKey(m)];
        delete save.ghosts[mapKey(m)];
        store();
        redraw();
      });
    }) : null,
    button([icon('pen'), m.id ? 'Editar' : 'Editar una copia'], 'line', () => {
      close();
      app.edit(m);
    }),
    button([icon('play'), 'Correr'], 'go', () => {
      if (m.id && !m.ok) return toast('Este mapa es un borrador con errores: ábrelo en el editor para arreglarlo.');
      close();
      app.start(m, { ...o, hour: HOURS[o.hour] });
    }),
  ].filter(Boolean));
}

function custom(app) {
  const known = BIOME_IDS.filter((b) => b === 'meadow' || save.seen.includes(b));
  const o = { mode: 'race', difficulty: 'normal', laps: 3, hour: 'noon', biome: known[0] };
  const inp = h('input', { type: 'text', maxLength: 24, value: String(randomSeed()), 'aria-label': 'Seed', autocomplete: 'off' });
  const tiles = BIOME_IDS.map((b) => {
    const ok = known.includes(b);
    return h('button' + (b === o.biome ? '.on' : ''), { disabled: !ok, style: { '--c': BIOMES[b].pal.accent }, onclick: (e) => {
      audio.fx('click');
      o.biome = b;
      tiles.forEach((q) => q.classList.toggle('on', q === e.currentTarget));
    } }, icon(ok ? b : 'lock'), h('span', null, ok ? BIOMES[b].name : '???'));
  });
  sheet('Carrera a medida', [
    h('div.pick', { role: 'group', 'aria-label': 'Mundo' }, tiles),
    known.length < BIOME_IDS.length ? h('p.hint', null, `Te quedan ${BIOME_IDS.length - known.length} mundos por descubrir jugando carreras.`) : null,
    field('Seed', inp, button([icon('dice'), 'Al azar'], 'small.line', () => (inp.value = randomSeed()))),
    ...modeFields(o),
    field('Hora', hourSeg(o.hour, (v) => (o.hour = v))),
  ].filter(Boolean), (close) => [button('Cancelar', 'line.back', close), button([icon('play'), 'Correr'], 'go', () => {
    close();
    const seed = parseSeed(inp.value);
    const old = save.maps.find((m) => m.biome === o.biome && m.seed === seed);
    app.start(old || { biome: o.biome, seed, hour: HOURS[o.hour] }, { ...o, hour: HOURS[o.hour] });
  })]);
}
