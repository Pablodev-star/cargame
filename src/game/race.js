// Una carrera completa: presentación, cuenta atrás, vueltas y resultados.
import { CanvasTexture, DoubleSide, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace, Vector3 } from 'three';
import { audio } from '../audio/audio.js';
import { CARS } from '../cars/catalog.js';
import { Rng, clamp, lerp } from '../core/rng.js';
import { goalText, goals, progress } from '../core/goals.js';
import { mapKey, save, store } from '../core/save.js';
import { button, delta, fmt, h, icon, medal, ui, wipe } from '../ui/dom.js';
import { readInput, touchPads, wantsTouch } from '../ui/input.js';
import { wrapS } from '../track/layout.js';
import { MiniMap } from '../ui/minimap.js';
import { carShot } from '../ui/shots.js';
import { isNight, phaseName } from '../world/daycycle.js';
import { WEATHER_NAMES } from '../world/fx.js';
import { Kit } from '../world/kit.js';
import { World } from '../world/world.js';
import { DIFFICULTY } from './bot.js';
import { STEP, Sim, dryRun } from './sim.js';
import { stage } from './stage.js';
import { CarView, ChaseCam } from './view.js';

const NAMES = ['Miga', 'Trufa', 'Bolo', 'Chispa', 'Nube', 'Tito', 'Pelusa', 'Kiwi', 'Lola', 'Pepino', 'Bruma', 'Coco', 'Zeta', 'Mochi', 'Rayo', 'Uva'];
const PRIZE = [120, 85, 65, 50, 40, 30, 25, 20];
const DOTS = ['#ff6b6b', '#ffb03d', '#57cf7d', '#3fb8e8', '#8d6bf0', '#ff7fc0', '#7de0d0'];

/** Nivel de un derrape según lo que dura. */
const tier = (t) => (t > 3 ? 3 : t > 1.7 ? 2 : t > 0.75 ? 1 : 0);

export class Race {
  /**
   * @param {object} o layout, hour, map (ficha guardada), mode: 'race'|'trial'|'test',
   *   bots, difficulty, laps, onEnd(resultado), onExit()
   */
  constructor(o) {
    Object.assign(this, { mode: 'race', bots: 7, difficulty: 'normal', laps: 3 }, o);
    const L = this.layout, q = stage.quality;
    this.world = new World(L, this.hour, q);
    this.scene = this.world.scene;
    this.sim = new Sim(L, { bots: this.bots, difficulty: this.difficulty, laps: this.laps, seed: L.spec.seed });
    const rng = new Rng(L.spec.seed).fork('rivales');
    const names = rng.shuffle([...NAMES]);
    // Los rivales enseñan modelos de la tienda: sirven de escaparate.
    const pool = rng.shuffle(CARS.filter((c) => c.id !== save.car));
    this.views = this.sim.cars.map((c, i) => {
      const mine = c === this.sim.player;
      c.name = mine ? 'Tú' : names[i % names.length];
      return mine
        ? new CarView(this.world, save.car, save.paint[save.car] ?? null, { player: true, shadow: q > 0 })
        : new CarView(this.world, pool[i % pool.length].id, null, { shadow: q > 0 });
    });
    this.focus = this.sim.player;
    this.prev = this.sim.cars.map(() => ({}));
    this.snap();
    this.chase = new ChaseCam();
    this.chase.dist = save.settings.cam;
    this.chase.shakeOn = save.settings.shake;
    this.camera = this.chase.cam;
    this.chase.snap(this.focus);
    this.eye = new Vector3();
    this.acc = 0;
    this.t = 0;
    this.state = 'intro';
    this.time = 1;
    this.styleCoins = 0;
    this.driftT = 0;
    this.clean = true;
    this.cutsFound = new Set();
    this.stats = {};
    goals();
    if (this.mode === 'trial') this.setupGhost();
    this.hud();
    audio.setMood(L.biome.id, isNight(this.hour));
  }

  /** Suma a las estadísticas que alimentan los retos. */
  count(k, n = 1) {
    this.stats[k] = (this.stats[k] || 0) + n;
  }

  setupGhost() {
    const g = save.ghosts[mapKey(this.map)];
    this.rec = [];
    if (!g || g.laps !== this.laps) return;
    this.ghost = g;
    this.ghostView = new CarView(this.world, g.car, null, { ghost: true, shadow: false });
    // Avance del fantasma en cada décima, para enseñar la diferencia en directo.
    const m = this.layout.main, q = {};
    let hint = this.sim.player.mi, last = this.sim.player.s, tot = last - m.length;
    this.ghostAt = [];
    for (let i = 0; i < g.data.length; i += 4) {
      m.project(g.data[i] / 20, g.data[i + 2] / 20, hint, 26, q);
      hint = q.i;
      tot += wrapS(q.s - last, m.length);
      last = q.s;
      this.ghostAt.push(tot);
    }
    this.ghostI = 0;
  }

  snap() {
    this.sim.cars.forEach((c, i) => {
      const p = this.prev[i];
      p.x = c.x;
      p.y = c.y;
      p.z = c.z;
      p.th = c.th;
    });
  }
  flush() {
    for (const c of this.sim.cars) c.events.length = 0;
  }

  // ── HUD ────────────────────────────────────────────────────────
  hud() {
    const L = this.layout, b = L.biome, ph = phaseName(this.hour), w = WEATHER_NAMES[this.world.weatherType];
    const $ = (this.$ = {}), solo = this.sim.cars.length === 1;
    this.el = h('div.hud', { style: { '--acc': b.pal.accent } },
      ($.mini = h('canvas.mini')),
      h('div.prog', null, h('div.pips', null, ($.pips = Array.from({ length: this.laps }, () => h('i', null, h('b'))))), h('div.clock', null, ($.time = h('span', null, '0:00.00')), ($.delta = h('em')))),
      solo ? null : h('div.rankbox', null, ($.pos = h('div.roundel')), ($.lad = h('div.ladder'))),
      h('div.pause', null, button(icon('pause'), 'icon', () => this.pause(), { 'aria-label': 'Pausa' })),
      ($.pops = h('div.pops')),
      ($.drift = h('div.drift', null, h('span'), h('i', null, h('b')))),
      ($.title = h('div.title', null, h('div.bandas', null, h('i'), h('i')), h('h1', null, this.map?.name || b.name),
        h('div.chips', null, this.map?.name ? h('span.chip', null, icon(b.id), b.name) : null, h('span.chip', null, icon(ph[0]), ph[1]), w ? h('span.chip', null, w) : null, h('span.chip', null, `${this.laps} ${this.laps > 1 ? 'vueltas' : 'vuelta'}`)))),
      ($.skip = h('div.skip', null, 'Toca o pulsa una tecla para empezar')),
      save.races < 3 && !wantsTouch() ? ($.keys = h('div.keys', null,
        h('div', null, h('kbd', null, 'W'), h('kbd', null, icon('up')), 'Acelerar'), h('div', null, h('kbd', null, 'S'), h('kbd', null, icon('down')), 'Frenar'),
        h('div', null, h('kbd', null, 'A'), h('kbd', null, icon('left')), h('kbd', null, 'D'), h('kbd', null, icon('right')), 'Girar'))) : null);
    ui.append(this.el);
    const known = this.mode === 'test' || (this.map && this.map.done);
    this.mini = new MiniMap($.mini, L, known);
    if (!solo) this.setPos(this.sim.cars.length);
    this.skipFn = (e) => {
      if (this.state === 'intro' && this.t > 0.4 && !e.target.closest?.('.pause')) this.countdown();
    };
    addEventListener('pointerdown', this.skipFn);
    addEventListener('keydown', this.skipFn);
    this.keyFn = (e) => {
      if (e.code === 'Escape' || e.code === 'KeyP') this.paused ? this.resume() : this.pause();
      if (e.code === 'KeyR' && this.state === 'run' && !this.focus.falling) this.focus.respawn();
    };
    addEventListener('keydown', this.keyFn);
    this.hideFn = () => document.hidden && this.state === 'run' && this.pause();
    document.addEventListener('visibilitychange', this.hideFn);
  }
  setPos(p) {
    if (this.lastPos === p || !this.$.pos) return;
    if (this.lastPos && this.state === 'run') audio.fx(p < this.lastPos ? 'up' : 'down');
    const up = this.lastPos && p < this.lastPos;
    this.lastPos = p;
    const e = this.$.pos;
    e.innerHTML = `${p}<small>º</small>`;
    e.className = 'roundel p' + Math.min(p, 4);
    void e.offsetWidth;
    e.classList.add(up ? 'gain' : 'lose');
  }
  /** Quién va justo delante y justo detrás, y a cuántos segundos. */
  ladder() {
    const all = this.sim.ranking(), i = all.indexOf(this.focus);
    const row = (c, up) => {
      const e = h('div.' + (up ? 'a' : 'z'));
      if (!c) return e;
      const gap = c.finished ? null : Math.abs(c.total - this.focus.total) / Math.max(16, (up ? this.focus : c).speed);
      e.append(h('span', null, c.name), h('b', null, gap == null ? 'meta' : gap.toFixed(1).replace('.', ',')));
      return e;
    };
    this.$.lad.replaceChildren(row(all[i - 1], true), row(all[i + 1], false));
  }
  big(text, cls = '') {
    this.el.querySelector('.big')?.remove();
    const e = h('div.big' + cls, null, h('span', null, text));
    this.el.append(e);
    setTimeout(() => e.remove(), 1150);
  }
  pop(text, gain = 0, hot = false) {
    // Las monedas de estilo tienen tope: premian conducir bien, no dar vueltas en círculos.
    const n = this.mode === 'race' ? Math.min(gain, 70 - this.styleCoins) : 0;
    this.styleCoins += n;
    const e = h('div.pop' + (hot ? '.hot' : ''), null, h('span', null, text), n ? h('b', null, '+' + n, h('i.coin')) : null);
    this.$.pops.append(e);
    if (this.$.pops.children.length > 2) this.$.pops.firstChild.remove();
    setTimeout(() => e.remove(), 1500);
    audio.fx('style', 0.7 + Math.min(gain, 10) / 20);
  }

  countdown() {
    if (this.state !== 'intro') return;
    this.state = 'count';
    this.t = 0;
    this.lastCount = 4;
    this.$.title.remove();
    this.$.skip.remove();
    this.chase.snap(this.focus);
    this.chase.fov = 61;
    if (wantsTouch()) this.el.append(...touchPads());
    this.el.classList.add('live');
    this.el.append(h('div.flash'));
  }

  pause() {
    if (this.paused || this.state === 'done' || this.state === 'intro') return;
    this.paused = true;
    audio.car(0, 0, 0, false);
    const exit = this.mode === 'test' ? 'Volver al editor' : 'Salir';
    this.pauseEl = h('div.veil.paused', null, h('div.stack', { role: 'dialog', 'aria-label': 'Pausa' },
      h('h2', null, 'Pausa'),
      button([icon('play'), 'Seguir'], 'go', () => this.resume()),
      button([icon('undo'), 'Empezar de nuevo'], '', () => this.onRestart()),
      button(exit, 'back', () => this.onExit()),
      h('p', null, `Seed ${this.layout.spec.seed}`)));
    ui.append(this.pauseEl);
  }
  resume() {
    this.paused = false;
    this.pauseEl?.remove();
  }

  // ── Bucle ──────────────────────────────────────────────────────
  update(dt, aspect) {
    if (this.paused) return;
    this.t += dt;
    if (this.pod) return this.updatePodium(dt, aspect);
    if (this.state === 'intro') {
      this.introCam(dt, aspect);
      if (this.t > 6.5) this.countdown();
    }
    if (this.state === 'count') {
      const n = 3 - Math.floor(this.t / 0.75);
      if (n !== this.lastCount) {
        this.lastCount = n;
        this.world.setSignal(4 - n, n <= 0);
        if (n > 0) {
          this.big(String(n), '.n' + n);
          audio.fx('count');
        } else {
          this.big('¡Ya!', '.go');
          setTimeout(() => this.$.keys?.remove(), 4500);
          audio.fx('go');
          this.state = 'run';
          this.sim.running = true;
        }
      }
    }
    // Cámara lenta al cruzar la meta.
    if (this.slowmo > 0) {
      this.slowmo -= dt;
      this.time = lerp(this.time, 0.32, 0.2);
    } else this.time = lerp(this.time, 1, 0.08);
    this.simulate(dt * this.time);
    if (this.state === 'intro') return;
    const v = this.views[this.sim.cars.indexOf(this.focus)];
    this.chase.follow(v.pos, v.th, this.focus, dt * this.time, aspect);
    this.world.update(dt * this.time, v.pos, this.camera);
    this.camera.updateMatrixWorld();
    const c = this.focus;
    this.world.streaks.update(dt, this.camera, clamp((c.speed - 35) / 6, 0, 1));
    audio.car(c.speed, c.input.gas, c.grounded ? c.slip : 0, this.state === 'run' || this.state === 'count');
    if (this.state === 'run') this.hudTick(dt);
    if (this.state === 'finish' && (this.endT -= dt) <= 0) {
      this.state = 'done';
      wipe(() => this.dead || this.finish());
    }
  }

  simulate(dt) {
    this.acc += dt;
    let n = 0;
    while (this.acc >= STEP && n++ < 7) {
      this.acc -= STEP;
      this.snap();
      if (this.sim.player && this.state === 'run') readInput(this.sim.player.input);
      this.sim.step(STEP);
      this.events();
      if (this.rec && this.state === 'run') this.record();
    }
    if (n > 7) this.acc = 0;
    const f = this.acc / STEP;
    const me = this.focus;
    this.sim.cars.forEach((c, i) => {
      const v = this.views[i];
      const near = Math.hypot(c.x - me.x, c.z - me.z) < 95;
      v.g.visible = near || Math.hypot(c.x - me.x, c.z - me.z) < 260;
      v.update(c, this.prev[i], f, dt || 1e-3);
      if (dt) v.effects(c, dt, near);
    });
    if (this.ghostView) this.playGhost();
    this.world.syncProps(this.sim.props);
  }

  record() {
    const i = Math.floor(this.sim.time * 10);
    if (i < this.rec.length / 4) return;
    const c = this.sim.player;
    this.rec.push(Math.round(c.x * 20), Math.round(c.y * 20), Math.round(c.z * 20), Math.round(c.th * 100));
  }
  playGhost() {
    const d = this.ghost.data, n = d.length / 4, f = clamp(this.sim.time * 10, 0, n - 1.001), i = Math.floor(f), t = f - i;
    const g = (q) => ({ x: d[q * 4] / 20, y: d[q * 4 + 1] / 20, z: d[q * 4 + 2] / 20, th: d[q * 4 + 3] / 100 });
    const a = g(i), b = g(i + 1);
    this.ghostView.update({ ...b, speed: 20 }, a, t, 1 / 60);
  }

  events() {
    const me = this.sim.player;
    this.sim.cars.forEach((c, i) => {
      for (const e of c.events) {
        const near = Math.hypot(c.x - this.focus.x, c.z - this.focus.z) < 80;
        if (near) this.views[i].react(e, c);
        if (c === me) this.mine(e, c);
      }
      c.events.length = 0;
    });
  }

  mine(e, c) {
    const live = this.state === 'run';
    if (['smash', 'bump', 'wall'].includes(e.type)) {
      audio.fx(e.type, e.power);
      this.chase.kick(e.type === 'bump' ? 0.35 + e.power * 0.5 : e.power * 0.42);
      if (navigator.vibrate && e.power > 0.4 && save.settings.shake) navigator.vibrate(e.type === 'bump' ? 45 : 18);
      if (e.power > 0.3) this.clean = false;
      this.driftT = 0;
    }
    if (e.type === 'smash' && live) this.count('smash');
    if (e.type === 'land') {
      audio.fx('land', e.power);
      this.chase.kick(e.power * 0.36);
      if (live && e.air > 0.62) this.count('air');
      if (live && e.air > 0.62) this.pop(e.air > 1.25 ? '¡Saltazo!' : 'Buen salto', e.air > 1.25 ? 4 : 2);
    }
    if (e.type === 'fall') {
      audio.fx('fall');
      this.clean = false;
    }
    if (e.type === 'geyser') {
      audio.fx('jump');
      this.chase.kick(0.5);
      this.clean = false;
    }
    if (e.type === 'respawn') {
      audio.fx('respawn');
      this.chase.snap(c);
      this.el?.append(h('div.flash'));
    }
    if (e.type === 'cut' && live && !this.cutsFound.has(e.k)) {
      this.cutsFound.add(e.k);
      this.count('cut');
      this.pop('¡Atajo descubierto!', 12, true);
    }
    if (e.type === 'lap') {
      const best = Math.min(...c.lapTimes);
      if (this.clean) this.count('clean');
      if (e.lap < this.laps) {
        audio.fx('lap');
        this.big(e.lap === this.laps - 1 ? 'Última vuelta' : 'Vuelta ' + (e.lap + 1), '.mid');
        this.split(e.time, e.lap > 1 ? e.time - Math.min(...c.lapTimes.slice(0, -1)) : null);
        if (e.lap === this.laps - 1) audio.heat = 1;
        if (this.clean) this.pop('Vuelta limpia', 10, true);
        else if (e.lap > 1 && e.time <= best) this.pop('Mejor vuelta', 4);
      } else if (this.clean) this.pop('Vuelta limpia', 10, true);
      this.clean = true;
    }
    if (e.type === 'finish') {
      this.state = 'finish';
      this.el.classList.add('over');
      this.endT = 3;
      this.slowmo = 0.9;
      this.setPos(e.pos);
      const solo = this.sim.cars.length === 1;
      this.big(solo ? '¡Meta!' : e.pos === 1 ? '¡Victoria!' : `¡${e.pos}º!`, '.mid');
      audio.fx(e.pos === 1 ? 'win' : 'end');
      this.sim.autopilot(c);
      this.$.time.textContent = fmt(c.finishTime);
      this.el.querySelectorAll('.pad').forEach((p) => p.remove());
      for (let i = 0; i < 46; i++) {
        const cs = [0xff8fb8, 0xffd45e, 0x7fb8ff, 0x7de0a5, 0xffffff];
        this.world.puffs.add(c.x + (Math.random() - 0.5) * 16, c.y + 4 + Math.random() * 6, c.z + (Math.random() - 0.5) * 16, { vx: c.vx * 0.5 + (Math.random() - 0.5) * 9, vy: 3 + Math.random() * 7, vz: c.vz * 0.5 + (Math.random() - 0.5) * 9, g: 7, s: 0.2, life: 2.2, c: cs[i % 5] });
      }
    }
  }

  /** Tiempo de la vuelta recién hecha y diferencia con la mejor. */
  split(t, d) {
    const e = this.$.delta;
    e.textContent = fmt(t) + (d == null ? '' : ' ' + delta(d));
    e.className = 'on ' + (d == null ? '' : d < 0 ? 'good' : 'badd');
    this.splitT = 3.2;
  }

  hudTick(dt) {
    const c = this.focus, sim = this.sim;
    const f = clamp(c.total / this.layout.length, 0, this.laps);
    this.$.pips.forEach((p, i) => p.firstChild.style.transform = `scaleX(${clamp(f - i, 0, 1).toFixed(3)})`);
    if (this.splitT > 0) {
      if ((this.splitT -= dt) <= 0) this.$.delta.className = '';
    } else if (this.ghostAt && c.total > 0) {
      // Al recolocarse o ir marcha atrás hay que retroceder también en el fantasma.
      while (this.ghostI > 0 && this.ghostAt[this.ghostI - 1] >= c.total) this.ghostI--;
      while (this.ghostI < this.ghostAt.length - 1 && this.ghostAt[this.ghostI] < c.total) this.ghostI++;
      const d = sim.time - this.ghostI / 10;
      this.$.delta.textContent = delta(d);
      this.$.delta.className = 'on ' + (d < 0 ? 'good' : 'badd');
    }
    this.$.time.textContent = fmt(sim.time);
    if (sim.cars.length > 1) {
      const p = sim.position(c);
      this.posT = p === this.lastPos ? 0 : (this.posT || 0) + dt;
      if (this.posT > 0.12) this.setPos(p);
      if ((this.ladT = (this.ladT || 0) - dt) <= 0) {
        this.ladT = 0.25;
        this.ladder();
      }
    }
    this.mini.reveal(c);
    if ((this.miniT = (this.miniT || 0) + dt) > 0.05) {
      this.miniT = 0;
      this.mini.draw(sim.cars, c, (q) => (q === c ? '#ff4a2e' : DOTS[q.id % DOTS.length]));
    }
    // Derrapes largos: se premian al terminarlos sin chocar.
    if (c.grounded && Math.abs(c.slip) > 0.24 && c.speed > 18) this.driftT += dt;
    else if (this.driftT > 0) {
      if ((this.gripT = (this.gripT || 0) + dt) > 0.16) {
        this.count('drift', this.driftT);
        if (this.driftT > 0.75) this.pop(['Derrape', 'Derrapón', '¡Derrape épico!'][tier(this.driftT) - 1], [2, 4, 7][tier(this.driftT) - 1], tier(this.driftT) > 2);
        this.driftT = this.gripT = 0;
      }
    } else this.gripT = 0;
    const lv = tier(this.driftT), D = this.$.drift;
    this.views[sim.cars.indexOf(c)].tier = lv;
    D.className = 'drift' + (this.driftT > 0.3 ? ' on t' + lv : '');
    if (this.driftT > 0.3) {
      D.firstChild.textContent = this.driftT.toFixed(1).replace('.', ',') + ' s';
      D.lastChild.firstChild.style.transform = `scaleX(${clamp((this.driftT - [0, 0.75, 1.7, 3][lv]) / [0.75, 0.95, 1.3, 1][lv], 0, 1)})`;
    }
    const back = c.speed > 6 && c.vx * (c.tx || 0) + c.vz * (c.tz || 0) < -4;
    this.wrongT = back ? (this.wrongT || 0) + dt : 0;
    const w = this.el.querySelector('.wrong');
    if (this.wrongT > 0.9 && !w) this.el.append(h('div.wrong', null, 'Sentido contrario'));
    else if (!back && w) w.remove();
  }

  introCam(dt, aspect) {
    const L = this.layout, m = L.main, k = this.t / 6.5;
    // Vuelo en tres planos: panorámica, recorrido y parrilla.
    const cam = this.camera;
    const s = k < 0.62 ? m.length * (0.12 + k * 0.42) : m.length - 34 + (k - 0.62) * 24;
    if (k < 0.62) {
      const p = m.at(s, 16), q = m.at(s + 46, 0);
      cam.position.set(p.x, p.y + 17 - k * 6, p.z);
      cam.lookAt(q.x, q.y + 1, q.z);
    } else {
      const p = m.at(s, -5 + (k - 0.62) * 20), q = m.at(m.length - 16, 0);
      cam.position.set(p.x, p.y + 3.4, p.z);
      cam.lookAt(q.x, q.y + 1.2, q.z);
    }
    this.chase.set(aspect < 1 ? 82 : 60, aspect);
    const q = m.at(s + 30);
    this.world.update(dt, this.eye.set(q.x, q.y, q.z), cam);
  }

  /** Podio en plena recta de meta, con los coches de verdad. */
  podium(pos) {
    const m = this.layout.main, P = this.layout.biome.pal, solo = this.sim.cars.length === 1;
    const s0 = m.length - 27, o = m.at(s0), th = Math.atan2(-o.tx, -o.tz), k = new Kit(0.02);
    const spots = solo ? [[0, 0, 0.9]] : [[0, 0, 3.3], [-5.3, 0, 2.5], [5.3, 0, 1.9]];
    const num = (n, x, y, z) => {
      const c = document.createElement('canvas');
      c.width = c.height = 128;
      const g = c.getContext('2d');
      g.fillStyle = '#fff';
      g.beginPath();
      g.arc(64, 64, 60, 0, 7);
      g.fill();
      g.fillStyle = '#141b34';
      g.font = '92px "Bagel Fat One"';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(n, 64, 70);
      const t = new CanvasTexture(c);
      t.colorSpace = SRGBColorSpace;
      const q = new Mesh(new PlaneGeometry(1.5, 1.5), new MeshBasicMaterial({ map: t, transparent: true, side: DoubleSide }));
      q.position.set(x, y, z);
      return q;
    };
    // En el grupo, +Z mira a la cámara y +X queda a su derecha.
    spots.forEach(([x, z, y], i) => {
      k.box(5.1, y + 6, 5.8, i ? 0xffffff : P.curbA, x, y / 2 - 3, z);
      k.box(5.3, 0.3, 6, i ? P.curbA : 0xffffff, x, y - 0.1, z);
    });
    const g = k.mesh(this.world.quality > 0);
    if (!solo) spots.forEach(([x, , y], i) => g.add(num(i + 1, x, y - 1.1, 2.95)));
    g.position.set(o.x, o.y, o.z);
    g.rotation.y = th;
    this.scene.add(g);
    const place = ([x, z, y]) => ({ x: o.x + Math.cos(th) * x + Math.sin(th) * z, y: o.y + y + 0.05, z: o.z - Math.sin(th) * x + Math.cos(th) * z });
    const rank = this.sim.ranking(), show = solo ? [this.sim.player] : rank.slice(0, 3);
    this.pod = { t: 0, o, th, cars: [], party: pos <= 3 };
    const put = (c, spot, main) => {
      const v = this.views[this.sim.cars.indexOf(c)];
      this.pod.cars.push([v, { ...place(spot), th: th + 0.5 * (spot[0] > 0 ? -1 : 1), vx: 0, vy: 0, vz: 0, speed: 0, vf: 0, grounded: true, slip: 0, om: 0, st: 0, lat: 0, onCut: -1, input: {}, id: c.id }, main]);
    };
    show.forEach((c, i) => put(c, spots[i], i === 0));
    if (!show.includes(this.sim.player)) put(this.sim.player, [0.4, 7.4, 0], false);
    this.views.forEach((v) => {
      v.g.visible = this.pod.cars.some((q) => q[0] === v);
      v.trails.forEach(([t]) => (t.mesh.visible = false));
    });
    if (this.ghostView) this.ghostView.g.visible = false;
    this.world.streaks.mesh.visible = false;
  }
  updatePodium(dt, aspect) {
    const p = this.pod, tall = aspect < 1;
    p.t += dt;
    for (const [v, c, main] of p.cars) {
      const b = { ...c };
      if (main) c.th += dt * 0.45;
      // Saludo a botes de los que han subido al podio.
      const y = c.y0 ?? (c.y0 = c.y);
      c.y = y + (p.party ? Math.max(0, Math.sin(p.t * 5 + c.id * 2)) ** 3 * 0.5 : 0);
      v.update(c, b, 1, dt);
    }
    if (p.party && p.t < 9 && Math.random() < dt * 34) {
      const cs = [0xff4a2e, 0xffcc00, 0x2f8bff, 0x19c37d, 0xffffff, 0xff7fc0], a = Math.random() * 6.28, r = 4 + Math.random() * 9;
      this.world.puffs.add(p.o.x + Math.cos(a) * r, p.o.y + 11, p.o.z + Math.sin(a) * r, { vx: Math.random() * 3 - 1.5, vy: -1, vz: Math.random() * 3 - 1.5, g: 1.4, s: 0.17, life: 3.4, c: cs[(Math.random() * 6) | 0] });
    }
    const an = p.th + Math.sin(p.t * 0.22) * 0.32, e = 1 - Math.exp(-1.6 * p.t), d = (tall ? 33 : 21) + (1 - e) * 9;
    this.camera.position.set(p.o.x + Math.sin(an) * d, p.o.y + 5.6 + (1 - e) * 5, p.o.z + Math.cos(an) * d);
    this.camera.lookAt(p.o.x, p.o.y + 2.4, p.o.z);
    const W = innerWidth, H = innerHeight;
    this.camera.setViewOffset(W, H, tall ? 0 : W * 0.19, tall ? H * 0.24 : -H * 0.03, W, H);
    this.chase.set(tall ? 46 : 42, aspect);
    this.world.update(dt, this.eye.set(p.o.x, p.o.y, p.o.z), this.camera);
  }

  // ── Final ──────────────────────────────────────────────────────
  finish() {
    audio.heat = 0;
    audio.car(0, 0, 0, false);
    const c = this.sim.player, pos = c.finishPos, key = this.map && mapKey(this.map);
    const r = { pos, time: c.finishTime, best: Math.min(...c.lapTimes), gains: [], medal: 0 };
    if (this.map && this.mode !== 'test') {
      this.map.done = true;
      const rec = (save.records[key] ||= {});
      if (!rec.lap || r.best < rec.lap) rec.lap = r.best;
      if (this.mode === 'race') {
        const k = this.custom ? 0.5 * DIFFICULTY[this.difficulty].coins : 1;
        r.gains.push([`${pos}º puesto`, Math.round(PRIZE[pos - 1] * k)]);
        if (this.styleCoins) r.gains.push(['Estilo', Math.round(this.styleCoins * k)]);
        save.races++;
        if (pos === 1) save.wins++;
        this.count('races');
        if (pos <= 3) this.count('podium');
        if (pos === 1) this.count('win');
        for (const g of progress(this.stats)) r.gains.push(['Reto: ' + goalText(g), g.r, true]);
      } else {
        // El tiempo de referencia lo marca un bot difícil; el límite crece con la distancia.
        const ref = dryRun(this.layout, { laps: this.laps, difficulty: 'hard', limit: 60 + (this.laps * this.layout.length) / 12 });
        if (ref.ok) {
          r.targets = [ref.time * 0.99, ref.time * 1.06, ref.time * 1.16];
          r.medal = r.time <= r.targets[0] ? 3 : r.time <= r.targets[1] ? 2 : r.time <= r.targets[2] ? 1 : 0;
        }
        const tk = 'time' + this.laps;
        r.record = !rec[tk] || r.time < rec[tk];
        r.prevTime = rec[tk];
        if (r.record) {
          rec[tk] = r.time;
          save.ghosts[key] = { laps: this.laps, car: save.car, data: this.rec, at: Date.now() };
          const ks = Object.entries(save.ghosts).sort((a, b) => a[1].at - b[1].at);
          while (ks.length > 12) delete save.ghosts[ks.shift()[0]];
        }
        // Cada medalla paga una sola vez por mapa.
        if (r.medal > (rec.medal || 0)) {
          const pay = [0, 25, 50, 90];
          r.gains.push([['', 'Medalla de bronce', 'Medalla de plata', 'Medalla de oro'][r.medal], pay[r.medal] - pay[rec.medal || 0]]);
          rec.medal = r.medal;
        }
      }
      r.total = r.gains.reduce((a, g) => a + g[1], 0);
      save.coins += r.total;
      store();
    }
    this.el.remove();
    this.podium(pos);
    audio.setMood('menu', isNight(this.hour));
    this.results(r);
  }

  results(r) {
    const solo = this.sim.cars.length === 1, me = this.sim.player;
    const rows = solo ? [] : this.sim.ranking().map((c, i) => h('div.rank' + (c === me ? '.me' : ''), { style: { '--i': i } },
      h('b', null, String(i + 1)), h('img', { src: carShot(this.views[this.sim.cars.indexOf(c)].def.id, c === me ? save.paint[save.car] ?? null : null), alt: '' }), h('span', null, c.name), h('em', null, c.finished ? fmt(c.finishTime) : 'en pista')));
    const count = h('span', null, '0');
    const head = this.mode === 'trial' ? (r.record && r.prevTime ? '¡Nuevo récord!' : r.medal ? '¡Medalla!' : 'Contrarreloj') : solo ? 'Mapa superado'
      : ['¡Imparable!', '¡Casi, casi!', '¡Al podio!', 'Buena carrera'][Math.min(r.pos - 1, 3)];
    const again = button([icon('undo'), this.mode === 'trial' ? 'Otra vez' : 'Repetir'], '', () => this.onRestart());
    const acts = this.mode === 'test'
      ? [button('Volver al editor', 'go', () => this.onExit()), again]
      : this.mode === 'race' && !this.custom
        ? [button([icon('play'), 'Siguiente carrera'], 'go', () => this.onNext()), again, button('Inicio', 'back', () => this.onExit())]
        : [button([icon('undo'), 'Otra vez'], 'go', () => this.onRestart()), button('Salir', 'back', () => this.onExit())];
    const line = (t, v, cls = '') => h('div.gain' + cls, null, h('span', null, t), h('b', null, v));
    const el = (this.resEl = h('div.res', { style: { '--acc': this.layout.biome.pal.accent } },
      h('div.top', null,
        solo ? (r.medal ? medal(r.medal) : null) : h('div.roundel.p' + Math.min(r.pos, 4), null, String(r.pos), h('small', null, 'º')),
        h('div', null, h('h2', null, head), h('p', null, fmt(r.time)))),
      h('div.acts', null, acts),
      h('div.panel', null,
        r.total ? h('div.won', null, h('i.coin'), h('b', null, '+', count), h('span', null, 'monedas')) : null,
        h('div.scroll', null,
          rows,
          r.gains.length ? h('h3', null, 'Has ganado') : null,
          r.gains.map(([t, n, goal]) => line(t, ['+' + n], goal ? '.goal' : '')),
          h('h3', null, 'Tiempos'),
          line('Mejor vuelta', fmt(r.best)),
          r.prevTime ? line('Récord anterior', fmt(r.prevTime)) : null,
          r.targets ? r.targets.map((t, i) => h('div.gain', null, h('span', null, medal(3 - i), ['Oro', 'Plata', 'Bronce'][i]), h('b', null, fmt(t)))) : null))));
    ui.append(el);
    if (r.total) {
      const t0 = performance.now();
      let last = 0;
      const tick = (t) => {
        const k = clamp((t - t0 - 700) / 900, 0, 1);
        count.textContent = Math.round(r.total * k);
        if (k > 0 && t - last > 75 && k < 1) {
          last = t;
          audio.fx('coin');
        }
        if (k < 1 && el.isConnected) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }
  }

  dispose() {
    this.dead = true;
    removeEventListener('pointerdown', this.skipFn);
    removeEventListener('keydown', this.skipFn);
    removeEventListener('keydown', this.keyFn);
    document.removeEventListener('visibilitychange', this.hideFn);
    this.el?.remove();
    this.resEl?.remove();
    this.pauseEl?.remove();
    audio.car(0, 0, 0, false);
    this.views.forEach((v) => v.dispose());
    this.world.dispose();
  }
}
