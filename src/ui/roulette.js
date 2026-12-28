// Animación que descubre qué mapa toca: tira de mundos, hora y seed.
import { audio } from '../audio/audio.js';
import { BIOMES, BIOME_IDS } from '../track/biomes.js';
import { phaseName } from '../world/daycycle.js';
import { h, ui, wait } from './dom.js';
import { bgOf } from './gallery.js';

export async function roulette(biome, seed, hour, isNew) {
  const b = BIOMES[biome], N = 26, W = 210;
  const seq = Array.from({ length: N + 5 }, (_, i) => BIOME_IDS[(i * 4 + 1) % BIOME_IDS.length]);
  seq[N] = biome;
  const tiles = seq.map((id) => h('div.tile', null, h('div', { style: { '--g': bgOf(id) } }, h('span', null, BIOMES[id].icon), BIOMES[id].name)));
  const strip = h('div.strip', null, tiles);
  const chip = h('span.chip', null, 'Seed ··········'), ph = phaseName(hour);
  const facts = h('div.facts', null, h('h1', null, b.name), h('div', null, b.blurb), h('div.chips', null,
    isNew ? h('span.chip', { style: { background: 'var(--go)' } }, '¡Mundo nuevo!') : null, h('span.chip', null, `${ph[2]} ${ph[1]}`), chip));
  const el = h('div.spin', null, h('div.reel', null, h('i.pin.u'), strip, h('i.pin.d')), facts);
  ui.append(el);
  const T = 2300, t0 = performance.now(), end = N * W + W / 2;
  let last = -1, go = false;
  const hurry = () => (go = true);
  el.addEventListener('pointerdown', hurry);
  await new Promise((done) => {
    const f = (t) => {
      const k = go ? 1 : Math.min(1, (t - t0) / T), e = 1 - Math.pow(1 - k, 3.2);
      const x = e * end;
      strip.style.transform = `translateX(${-x}px)`;
      const i = Math.floor(x / W);
      if (i !== last) {
        last = i;
        audio.fx('tick', k);
      }
      k < 1 ? requestAnimationFrame(f) : done();
    };
    requestAnimationFrame(f);
  });
  tiles[N].classList.add('hit');
  el.style.background = b.pal.accent;
  audio.fx('style', 1.4);
  facts.classList.add('on');
  const s = String(seed);
  for (let i = 0; i <= 12; i++) {
    const n = Math.ceil((i / 12) * s.length);
    chip.textContent = 'Seed ' + s.slice(0, n) + Array.from({ length: s.length - n }, () => (Math.random() * 10) | 0).join('');
    await wait(go ? 15 : 45);
  }
  await wait(go ? 450 : 1000);
  return el;
}
