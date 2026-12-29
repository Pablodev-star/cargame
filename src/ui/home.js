// Inicio: el planeta con tu coche, el menú de franjas y los retos.
// El sorteo del mapa ocurre en el mismo planeta.
import { audio } from '../audio/audio.js';
import { goalText, goals } from '../core/goals.js';
import { save, store } from '../core/save.js';
import { stage } from '../game/stage.js';
import { BIOMES } from '../track/biomes.js';
import { isNight, phaseName } from '../world/daycycle.js';
import { Planet } from '../world/planet.js';
import { button, coins, h, icon, ui, wait } from './dom.js';
import { gallery } from './gallery.js';
import { showroom } from './showroom.js';

/** Planeta en pantalla; se reutiliza si sigue siendo válido. */
export function planet() {
  const c = stage.cur;
  if (!(c instanceof Planet) || c.quality !== stage.quality || c.dive) stage.set(new Planet());
  return stage.cur;
}

export function home(app, settings) {
  planet();
  audio.setMood('menu', isNight(save.hour));
  const ph = phaseName(save.hour);
  const full = document.fullscreenEnabled ? button(icon('full'), 'icon.glass', () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => {})), { 'aria-label': 'Pantalla completa' }) : null;
  const list = goals();
  store();
  ui.replaceChildren(h('div.home', null,
    h('h1.logo', { 'aria-label': 'The Car Game' }, h('span.a', null, 'The'), h('span.b', null, 'Car'), h('span.c', null, 'Game')),
    h('div.top', null, coins(save.coins), full, button(icon('gear'), 'icon.glass', settings, { 'aria-label': 'Ajustes' })),
    h('nav.menu', null,
      button([icon('play'), h('span', null, 'Correr'), h('small', null, icon(ph[0]), ph[1])], 'play', () => app.play()),
      button('Garaje', 'st.s1', () => showroom(false, () => app.home())),
      button('Tienda', 'st.s2', () => showroom(true, () => app.home())),
      button('Galería', 'st.s3', () => gallery(app))),
    h('div.goals', null, h('h3', null, 'Retos'), list.map((g) => h('div.goal', null,
      h('span', null, goalText(g)), h('b', null, h('i.coin.s'), String(g.r)),
      h('i.track', { role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': g.n, 'aria-valuenow': Math.floor(g.p) }, h('i', { style: { transform: `scaleX(${Math.min(1, g.p / g.n)})` } })),
      h('em', null, `${Math.floor(g.p)}/${g.n}`))))));
}

/** El planeta gira hasta el mundo que ha tocado y enseña hora y seed. */
export async function draw(biome, seed, hour) {
  const p = planet(), b = BIOMES[biome], isNew = !p.known(biome), ph = phaseName(hour);
  let go = false;
  const name = h('h1', null, ' '), ic = h('div.ico'), chip = h('span.chip', null, 'Seed');
  const facts = h('div.facts', null, h('p', null, b.blurb), h('div.chips', null, h('span.chip', null, icon(ph[0]), ph[1]), chip));
  const el = h('div.spin', { onpointerdown: () => (go = true) }, h('div.plate', null, ic, h('div', null, name, facts)), isNew ? h('div.sticker', null, '¡Mundo nuevo!') : null);
  const show = (q) => {
    const seen = p.known(q.id);
    el.style.setProperty('--acc', seen ? BIOMES[q.id].pal.accent : '#8d97b5');
    ic.replaceChildren(icon(seen ? q.id : 'lock'));
    name.textContent = seen ? BIOMES[q.id].name : 'Sin descubrir';
  };
  show(p.parts[p.under]);
  ui.replaceChildren(el);
  await p.spin(biome, { onPass: show, hurry: () => go });
  p.reveal(biome);
  el.style.setProperty('--acc', b.pal.accent);
  ic.replaceChildren(icon(biome));
  name.textContent = b.name;
  el.classList.add('hit');
  audio.fx(isNew ? 'buy' : 'style', 1.4);
  const s = String(seed);
  for (let i = 0; i <= 10; i++) {
    const n = Math.ceil((i / 10) * s.length);
    chip.textContent = 'Seed ' + s.slice(0, n) + Array.from({ length: s.length - n }, () => (Math.random() * 10) | 0).join('');
    await wait(go ? 12 : 45);
  }
  await wait(go ? 350 : isNew ? 1300 : 750);
  p.dive = true;
  await wait(260);
}
