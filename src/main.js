import '@fontsource/bagel-fat-one/latin-400.css';
import '@fontsource-variable/rubik/wght.css';
import './ui/style.css';
import { audio } from './audio/audio.js';
import { randomSeed } from './core/rng.js';
import { canSave, exportCode, importCode, mapKey, replaceSave, save, store } from './core/save.js';
import { Race } from './game/race.js';
import { stage } from './game/stage.js';
import { BIOMES, BIOME_IDS } from './track/biomes.js';
import { makeLayout } from './track/layout.js';
import { button, confirmSheet, field as F, h, seg, sheet, toast, ui, wait, wipe } from './ui/dom.js';
import { editor } from './ui/editor.js';
import { gallery } from './ui/gallery.js';
import { draw, home, planet } from './ui/home.js';
import { riseOf, shapeOf } from './ui/minimap.js';
import { nextHour } from './world/daycycle.js';
import { Planet } from './world/planet.js';

const app = {
  busy: false,

  home() {
    home(this, settings);
  },

  /** Carrera normal: mapa al azar, a la hora que marque el ciclo. */
  async play() {
    if (this.busy) return;
    this.busy = true;
    try {
      const fresh = !save.races && !save.maps.length;
      const pool = BIOME_IDS.filter((b) => b !== save.last?.biome);
      const biome = fresh ? 'meadow' : pool[(Math.random() * pool.length) | 0];
      const seed = randomSeed(), hour = save.hour;
      if (!(stage.cur instanceof Planet)) await wipe(() => {
        ui.replaceChildren();
        planet();
      });
      const spin = draw(biome, seed, hour);
      // Se monta la pista en cuanto el giro ya se ve en marcha.
      await wait(120);
      const layout = makeLayout({ biome, seed });
      await spin;
      const map = { biome, seed, hour, shape: shapeOf(layout), rise: riseOf(layout) };
      save.hour = nextHour(save.hour);
      await wipe(() => this.launch({ layout, map, hour, mode: 'race', normal: true }));
    } finally {
      this.busy = false;
    }
  },

  /** Carrera desde la galería o a medida. */
  async start(m, o) {
    if (this.busy) return;
    this.busy = true;
    try {
      const layout = makeLayout({ biome: m.biome, seed: m.seed, custom: m.nodes ? m : undefined });
      m.shape ||= shapeOf(layout);
      m.rise ||= riseOf(layout);
      await wipe(() => this.launch({ layout, map: m, hour: o.hour, mode: o.mode, difficulty: o.difficulty, laps: o.laps, bots: o.mode === 'race' ? 7 : 0, custom: true, back: () => gallery(app, m.id ? 'mine' : 'seen') }));
    } finally {
      this.busy = false;
    }
  },

  launch(cfg) {
    const m = cfg.map;
    if (cfg.mode !== 'test' && !m.nodes) {
      if (!save.seen.includes(m.biome)) save.seen.push(m.biome);
      const old = save.maps.find((q) => q.biome === m.biome && q.seed === m.seed);
      if (old) cfg.map = old;
      else {
        save.maps.push(m);
        // Los más antiguos sin récord se van para no llenar el almacenamiento.
        while (save.maps.length > 150) {
          const i = save.maps.findIndex((q) => !save.records[mapKey(q)]?.medal);
          save.maps.splice(Math.max(0, i), 1);
        }
      }
      save.last = { biome: m.biome, seed: m.seed };
      store();
    }
    ui.replaceChildren();
    const again = () => wipe(() => this.launch({ ...cfg, layout: makeLayout(cfg.layout.spec) }));
    const race = new Race({
      ...cfg,
      onRestart: again,
      onNext: () => this.play(),
      onExit: () => wipe(() => {
        if (cfg.back) {
          stage.set(null);
          cfg.back();
        } else this.home();
      }),
    });
    stage.set(race);
  },

  edit(m) {
    editor(this, m);
  },
};

function settings() {
  const s = save.settings, set = (k, v) => {
    s[k] = v;
    store();
  };
  const range = (k, min, max, step, fn) => h('input', { type: 'range', min, max, step, value: s[k], 'aria-label': k, oninput: (e) => {
    set(k, +e.target.value);
    fn?.();
  } });
  const vol = () => audio.volumes(s.music, s.sfx);
  sheet('Ajustes', [
    F('Música', range('music', 0, 1, 0.05, vol)),
    F('Efectos', range('sfx', 0, 1, 0.05, () => {
      vol();
      audio.fx('click');
    })),
    F('Gráficos', seg([[null, 'Auto'], [0, 'Baja'], [1, 'Media'], [2, 'Alta']], s.quality, (v) => {
      set('quality', v);
      stage.scale = 1;
      stage.slow = 0;
    })),
    F('Cámara', seg([[0.85, 'Cerca'], [1, 'Normal'], [1.22, 'Lejos']], s.cam, (v) => set('cam', v))),
    F('Flechas táctiles', seg([['auto', 'Auto'], ['on', 'Siempre'], ['off', 'Nunca']], s.controls, (v) => set('controls', v))),
    F('Tamaño', range('touch', 0.75, 1.35, 0.05)),
    F('Disposición', seg([[false, 'Girar a la izquierda'], [true, 'Girar a la derecha']], s.swap, (v) => set('swap', v))),
    F('Vibración', seg([[true, 'Sí'], [false, 'No']], s.shake, (v) => set('shake', v))),
    h('p.hint', null, 'Teclado: WASD o flechas para conducir, R para recolocarte y Esc para pausar.'),
    canSave() ? null : h('p.hint.warn', null, 'Este navegador no permite guardar aquí: copia tu código de progreso antes de salir.'),
    F('Progreso', button('Copiar código', 'small', async () => {
      const c = exportCode();
      try {
        await navigator.clipboard.writeText(c);
        toast('Código copiado. Guárdalo en un sitio seguro.');
      } catch {
        // Sin permiso de portapapeles: se enseña para copiarlo a mano.
        const box = h('textarea', { readOnly: true, rows: 5, 'aria-label': 'Código de progreso', style: { width: '100%' }, onfocus: (e) => e.target.select() });
        box.value = c;
        sheet('Tu código', [h('p', null, 'Mantén pulsado el texto para copiarlo entero.'), box], (close) => [button('Listo', 'go', close)]);
      }
    }), button('Cargar código', 'small', () => loadCode()), button('Borrar todo', 'small.bad', () => confirmSheet('¿Borrar todo el progreso?', 'Perderás coches, monedas, mapas y récords. No se puede deshacer.', 'Borrar todo', () => {
      replaceSave(null);
      ui.querySelectorAll('.veil').forEach((v) => v.remove());
      app.home();
    }))),
  ].filter(Boolean), (close) => [button('Listo', 'go', close)], () => app.home());
}

function loadCode() {
  const t = h('input', { type: 'text', placeholder: 'Pega aquí tu código', 'aria-label': 'Código de progreso' });
  sheet('Cargar progreso', [h('p', null, 'Sustituirá lo que tengas ahora mismo.'), h('div.field', null, t)], (close) => [button('Cancelar', 'line.back', close), button('Cargar', 'go', () => {
    try {
      importCode(t.value);
      close();
      toast('Progreso cargado');
    } catch {
      toast('Ese código no es válido. Cópialo entero y prueba otra vez.');
    }
  })]);
}

audio.volumes(save.settings.music, save.settings.sfx);
for (const e of ['pointerdown', 'keydown', 'touchend']) addEventListener(e, () => audio.unlock(), { passive: true });
document.addEventListener('gesturestart', (e) => e.preventDefault());
document.addEventListener('dblclick', (e) => e.preventDefault());

// Los carteles 3D dibujan letras en un lienzo: la fuente debe estar lista antes.
document.fonts?.load('40px "Bagel Fat One"').catch(() => {});

try {
  stage.init(document.getElementById('view'));
  app.home();
} catch (e) {
  console.error(e);
  ui.replaceChildren(h('div.screen.solid', null, h('div.empty', null, h('h2', null, 'No se ha podido iniciar el 3D'), h('p', null, 'Tu navegador necesita WebGL 2. Actualízalo o activa la aceleración gráfica.'))));
}
if (import.meta.env.DEV) window.__game = { app, stage, save, BIOMES };
