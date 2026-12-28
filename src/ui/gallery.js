// Galería: mapas descubiertos, mapas propios y carreras a medida.
import { audio } from '../audio/audio.js';
import { parseSeed, randomSeed } from '../core/rng.js';
import { mapKey, save, store } from '../core/save.js';
import { stage } from '../game/stage.js';
import { BIOMES, BIOME_IDS } from '../track/biomes.js';
import { HOURS, HOUR_LIST, phaseOf } from '../world/daycycle.js';
import { button, coins, confirmSheet, fmt, h, icon, seg, sheet, toast, ui } from './dom.js';
import { shapeSvg } from './minimap.js';

const hex = (c) => '#' + c.toString(16).padStart(6, '0');
export const bgOf = (b) => `linear-gradient(160deg, ${hex(BIOMES[b].pal.ground[2])}, ${hex(BIOMES[b].pal.ground[1])})`;
const MEDAL = ['', '🥉', '🥈', '🥇'];

export function gallery(app, tab = 'seen') {
  stage.set(null);
  const list = h('div.maps.scroll');
  const tabs = h('div.tabs');
  const draw = () => {
    tabs.replaceChildren(...[['seen', `Descubiertos (${save.maps.length})`], ['mine', `Mis mapas (${save.mine.length})`]].map(([id, t]) => h('button' + (id === tab ? '.on' : ''), {
      onclick: () => {
        tab = id;
        audio.fx('click');
        draw();
      },
    }, t)));
    const maps = tab === 'seen' ? [...save.maps].reverse() : [...save.mine].reverse();
    list.replaceChildren(...(maps.length ? maps.map((m) => card(m, () => detail(app, m, draw))) : [h('div.empty', null, tab === 'seen'
      ? 'Aquí se guardan los mapas que vas jugando. Corre tu primera carrera para estrenarla.'
      : 'Todavía no has creado ningún mapa. Dibuja uno con el editor: solo tienes que trazar el circuito con el dedo.')]));
  };
  draw();
  ui.replaceChildren(h('div.screen.solid', null,
    h('div.bar', null, button(icon('back'), 'icon.back', () => app.home(), { 'aria-label': 'Volver' }), h('h2', null, 'Galería'), coins(save.coins)),
    h('div.bar', { style: { flexWrap: 'wrap' } }, tabs, h('span', { style: { flex: 1 } }),
      button([icon('plus'), 'Crear mapa'], 'go.small', () => app.edit()), button('Carrera a medida', 'acc.small', () => custom(app))),
    list));
}

function card(m, fn) {
  const rec = save.records[mapKey(m)] || {}, b = BIOMES[m.biome];
  return h('button.map', { onclick: () => {
    audio.fx('click');
    fn();
  } },
    h('div.pic', { style: { '--g': bgOf(m.biome) }, html: shapeSvg(m.shape) }, h('i', null, b.icon), h('em', null, MEDAL[rec.medal || 0])),
    h('div.t', null, h('b', null, m.name || b.name), h('small', null, m.id ? b.name : 'Seed ' + m.seed), h('br'), h('small', null, rec.lap ? 'Mejor vuelta ' + fmt(rec.lap) : 'Sin tiempo aún')));
}

const hourSeg = (v, fn) => seg(HOUR_LIST.map(([id, n, i]) => [id, `${i} ${n}`]), v, fn);
const modeFields = (o) => {
  const diff = h('div.field', null, h('span.lb', null, 'Rivales'), seg([['easy', 'Fácil'], ['normal', 'Normal'], ['hard', 'Difícil']], o.difficulty, (v) => (o.difficulty = v)));
  const vis = () => (diff.style.display = o.mode === 'race' ? '' : 'none');
  vis();
  return [
    h('div.field', null, h('span.lb', null, 'Modo'), seg([['race', 'Carrera'], ['trial', 'Contrarreloj']], o.mode, (v) => {
      o.mode = v;
      vis();
    })),
    diff,
    h('div.field', null, h('span.lb', null, 'Vueltas'), seg([[1, '1'], [2, '2'], [3, '3'], [5, '5']], o.laps, (v) => (o.laps = v))),
  ];
};

function detail(app, m, redraw) {
  const o = { mode: 'trial', difficulty: 'normal', laps: 3, hour: phaseOf(m.hour) };
  const rec = save.records[mapKey(m)] || {}, b = BIOMES[m.biome];
  sheet(m.name || b.name, [
    h('div.map', { style: { boxShadow: 'none', flexShrink: 0 } }, h('div.pic', { style: { '--g': bgOf(m.biome), height: '130px' }, html: shapeSvg(m.shape) })),
    h('div.field', null, h('span.lb', null, 'Récords'), h('span', null, `Vuelta ${fmt(rec.lap)} · 3 vueltas ${fmt(rec.time3)} ${MEDAL[rec.medal || 0]}`)),
    h('div.field', null, h('span.lb', null, 'Seed'), h('span', { style: { userSelect: 'text' } }, String(m.seed)), button('Copiar', 'small', async () => {
      try {
        await navigator.clipboard.writeText(String(m.seed));
        toast('Seed copiada');
      } catch {
        toast('Seed: ' + m.seed);
      }
    })),
    ...modeFields(o),
    h('div.field', null, h('span.lb', null, 'Hora'), hourSeg(o.hour, (v) => (o.hour = v))),
  ], (close) => [
    m.id ? button('Borrar', 'bad', () => {
      close();
      confirmSheet('¿Borrar este mapa?', `«${m.name}» y sus récords desaparecerán para siempre.`, 'Borrar', () => {
        save.mine = save.mine.filter((q) => q !== m);
        delete save.records[mapKey(m)];
        delete save.ghosts[mapKey(m)];
        store();
        redraw();
      });
    }) : null,
    button(m.id ? 'Editar' : 'Editar una copia', '', () => {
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
  sheet('Carrera a medida', [
    h('div.field', null, h('span.lb', null, 'Mapa'), seg(known.map((b) => [b, `${BIOMES[b].icon} ${BIOMES[b].name}`]), o.biome, (v) => (o.biome = v))),
    known.length < BIOME_IDS.length ? h('p', { style: { color: 'var(--ink2)', fontSize: '13px' } }, `Te quedan ${BIOME_IDS.length - known.length} mundos por descubrir jugando carreras.`) : null,
    h('div.field', null, h('span.lb', null, 'Seed'), inp, button('Al azar', 'small', () => (inp.value = randomSeed()))),
    ...modeFields(o),
    h('div.field', null, h('span.lb', null, 'Hora'), hourSeg(o.hour, (v) => (o.hour = v))),
  ].filter(Boolean), (close) => [button('Cancelar', 'back', close), button([icon('play'), 'Correr'], 'go', () => {
    close();
    const seed = parseSeed(inp.value);
    const old = save.maps.find((m) => m.biome === o.biome && m.seed === seed);
    app.start(old || { biome: o.biome, seed, hour: HOURS[o.hour] }, { ...o, hour: HOURS[o.hour] });
  })]);
}
