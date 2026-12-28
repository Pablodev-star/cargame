// Una carrera completa: presentación, cuenta atrás, vueltas y resultados.
import { Vector3 } from 'three';
import { audio } from '../audio/audio.js';
import { CARS } from '../cars/catalog.js';
import { Rng, clamp, lerp } from '../core/rng.js';
import { mapKey, save, store } from '../core/save.js';
import { button, fmt, h, icon, ui } from '../ui/dom.js';
import { readInput, touchPads, wantsTouch } from '../ui/input.js';
import { MiniMap } from '../ui/minimap.js';
import { isNight, phaseName } from '../world/daycycle.js';
import { WEATHER_NAMES } from '../world/fx.js';
import { World } from '../world/world.js';
import { DIFFICULTY } from './bot.js';
import { STEP, Sim, dryRun } from './sim.js';
import { stage } from './stage.js';
import { CarView, ChaseCam } from './view.js';

const NAMES = ['Miga', 'Trufa', 'Bolo', 'Chispa', 'Nube', 'Tito', 'Pelusa', 'Kiwi', 'Lola', 'Pepino', 'Bruma', 'Coco', 'Zeta', 'Mochi', 'Rayo', 'Uva'];
const PRIZE = [120, 85, 65, 50, 40, 30, 25, 20];
const DOTS = ['#ff6b6b', '#ffb03d', '#57cf7d', '#3fb8e8', '#8d6bf0', '#ff7fc0', '#7de0d0'];

export class Race {
  /**
   * @param {object} o layout, hour, map (ficha guardada), mode: 'race'|'trial'|'test'|'demo',
   *   bots, difficulty, laps, onEnd(resultado), onExit()
   */
  constructor(o) {
    Object.assign(this, { mode: 'race', bots: 7, difficulty: 'normal', laps: 3 }, o);
    const L = this.layout, q = stage.quality, demo = this.mode === 'demo';
    this.world = new World(L, this.hour, q);
    this.scene = this.world.scene;
    this.sim = new Sim(L, { bots: this.bots, difficulty: this.difficulty, laps: demo ? 1e9 : this.laps, seed: L.spec.seed, player: !demo });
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
    this.focus = this.sim.player || this.sim.cars[Math.min(2, this.sim.cars.length - 1)];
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
    this.state = demo ? 'demo' : 'intro';
    this.time = 1;
    this.styleCoins = 0;
    this.styleLog = {};
    this.driftT = 0;
    this.clean = true;
    this.cutsFound = new Set();
    if (demo) {
      this.sim.running = true;
      for (let i = 0; i < 240; i++) this.sim.step();
      this.flush();
      this.snap();
      this.demoT = 0;
      return;
    }
    if (this.mode === 'trial') this.setupGhost();
    this.hud();
    audio.setMood(L.biome.id, isNight(this.hour));
  }

  setupGhost() {
    const g = save.ghosts[mapKey(this.map)];
    this.rec = [];
    if (!g || g.laps !== this.laps) return;
    this.ghost = g;
    this.ghostView = new CarView(this.world, g.car, null, { ghost: true, shadow: false });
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
    const $ = (this.$ = {});
    this.el = h('div.hud', { style: { '--acc': b.pal.accent } },
      ($.mini = h('canvas.mini')),
      h('div.laps', null, ($.lap = h('div.pill')), ($.time = h('div.pill'))),
      ($.pos = h('div.pos')),
      h('div.pause', null, button(icon('pause'), 'icon', () => this.pause(), { 'aria-label': 'Pausa' })),
      ($.pops = h('div.pops')),
      ($.title = h('div.title', null, h('h1', null, this.map?.name || b.name), h('span.pill', null, `${ph[2]} ${ph[1]}${w ? ' · ' + w : ''}`))),
      ($.skip = h('div.skip', null, 'Toca o pulsa cualquier tecla para empezar')));
    ui.append(this.el);
    const known = this.mode === 'test' || (this.map && this.map.done);
    this.mini = new MiniMap($.mini, L, known);
    this.setLap(1);
    $.time.innerHTML = '0:00.00';
    if (this.sim.cars.length > 1) this.setPos(this.sim.cars.length);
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
  setLap(n) {
    this.$.lap.innerHTML = `<small>VUELTA</small>${Math.min(n, this.laps)}/${this.laps}`;
  }
  setPos(p) {
    if (this.lastPos === p) return;
    if (this.lastPos && this.state === 'run') audio.fx(p < this.lastPos ? 'up' : 'down');
    this.lastPos = p;
    this.$.pos.innerHTML = `${p}º<small>/${this.sim.cars.length}</small>`;
    this.$.pos.classList.remove('bump');
    void this.$.pos.offsetWidth;
    this.$.pos.classList.add('bump');
  }
  big(text, cls = '') {
    this.el.querySelector('.big')?.remove();
    const e = h('div.big' + cls, null, text);
    this.el.append(e);
    setTimeout(() => e.remove(), 1100);
  }
  pop(text, gain = 0, hot = false) {
    // Las monedas de estilo tienen tope: premian conducir bien, no dar vueltas en círculos.
    const n = this.mode === 'race' ? Math.min(gain, 70 - this.styleCoins) : 0;
    this.styleCoins += n;
    const e = h('div.pop' + (hot ? '.hot' : ''), null, text, n ? h('i.coin.s') : null, n ? '+' + n : null);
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
    this.el.append(h('div.flash'));
  }

  pause() {
    if (this.paused || this.state === 'done' || this.state === 'intro') return;
    this.paused = true;
    audio.car(0, 0, 0, false);
    const exit = this.mode === 'test' ? 'Volver al editor' : 'Salir';
    this.pauseEl = h('div.veil', null, h('div.panel.sheet', { style: { width: '330px' }, role: 'dialog', 'aria-label': 'Pausa' },
      h('h2', null, 'Pausa'),
      button([icon('play'), 'Seguir'], 'go', () => this.resume()),
      button('Empezar de nuevo', '', () => this.onRestart()),
      button(exit, 'ink.back', () => this.onExit()),
      h('p', { style: { color: 'var(--ink2)', fontSize: '13px' } }, `Seed: ${this.layout.spec.seed}`)));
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
    if (this.state === 'demo') return this.updateDemo(dt, aspect);
    if (this.state === 'intro') {
      this.introCam(dt, aspect);
      if (this.t > 6.5) this.countdown();
    }
    if (this.state === 'count') {
      const n = 3 - Math.floor(this.t / 0.75);
      if (n !== this.lastCount) {
        this.lastCount = n;
        if (n > 0) {
          this.big(String(n));
          audio.fx('count');
        } else {
          this.big('¡YA!');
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
    const c = this.focus;
    audio.car(c.speed, c.input.gas, c.grounded ? c.slip : 0, this.state === 'run' || this.state === 'count');
    if (this.state === 'run') this.hudTick(dt);
    if (this.state === 'finish' && (this.endT -= dt) <= 0) this.finish();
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
    if (e.type === 'land') {
      audio.fx('land', e.power);
      this.chase.kick(e.power * 0.36);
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
      this.pop('¡Atajo descubierto!', 12, true);
    }
    if (e.type === 'lap') {
      const best = Math.min(...c.lapTimes);
      if (e.lap < this.laps) {
        this.setLap(e.lap + 1);
        audio.fx('lap');
        this.big(e.lap === this.laps - 1 ? '¡Última vuelta!' : fmt(e.time), '.mid');
        if (e.lap === this.laps - 1) audio.heat = 1;
        if (this.clean) this.pop('Vuelta limpia', 10, true);
        else if (e.lap > 1 && e.time <= best) this.pop('Mejor vuelta', 4);
      } else if (this.clean) this.pop('Vuelta limpia', 10, true);
      this.clean = true;
    }
    if (e.type === 'finish') {
      this.state = 'finish';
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

  hudTick(dt) {
    const c = this.focus, sim = this.sim;
    this.$.time.textContent = fmt(sim.time);
    if (sim.cars.length > 1) {
      const p = sim.position(c);
      this.posT = p === this.lastPos ? 0 : (this.posT || 0) + dt;
      if (this.posT > 0.12) this.setPos(p);
    }
    this.mini.reveal(c);
    if ((this.miniT = (this.miniT || 0) + dt) > 0.05) {
      this.miniT = 0;
      this.mini.draw(sim.cars, c, (q) => (q === c ? '#ff7f3f' : DOTS[q.id % DOTS.length]));
    }
    // Derrapes largos: se premian al terminarlos sin chocar.
    if (c.grounded && Math.abs(c.slip) > 0.24 && c.speed > 18) this.driftT += dt;
    else if (this.driftT > 0) {
      if ((this.gripT = (this.gripT || 0) + dt) > 0.16) {
        if (this.driftT > 0.75) this.pop(this.driftT > 1.7 ? '¡Derrapón!' : 'Derrape', this.driftT > 1.7 ? 4 : 2);
        this.driftT = this.gripT = 0;
      }
    } else this.gripT = 0;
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

  updateDemo(dt, aspect) {
    this.simulate(dt);
    this.flush();
    this.demoT += dt;
    const v = this.views[this.sim.cars.indexOf(this.focus)], c = this.focus;
    const a = c.th + Math.PI * 0.8 + Math.sin(this.demoT * 0.13) * 0.9, d = 12.5 + Math.sin(this.demoT * 0.21) * 2;
    const cam = this.camera;
    this.dy = lerp(this.dy ?? c.y, c.y, 1 - Math.exp(-5 * dt));
    this.da = this.da == null ? a : this.da + Math.atan2(Math.sin(a - this.da), Math.cos(a - this.da)) * (1 - Math.exp(-1.6 * dt));
    cam.position.set(v.pos.x + Math.sin(this.da) * d, this.dy + 3.6, v.pos.z + Math.cos(this.da) * d);
    // El coche queda a la derecha para dejar sitio al menú.
    const sx = Math.cos(this.da), sz = -Math.sin(this.da), off = aspect < 1 ? 0 : -3.6;
    cam.lookAt(v.pos.x + sx * off, this.dy + (aspect < 1 ? -1 : 1.5), v.pos.z + sz * off);
    this.chase.set(aspect < 1 ? 74 : 52, aspect);
    this.world.update(dt, v.pos, cam);
  }

  // ── Final ──────────────────────────────────────────────────────
  finish() {
    this.state = 'done';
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
      } else {
        const ref = dryRun(this.layout, { laps: this.laps, difficulty: 'hard', limit: 400 }).time || 1e9;
        r.targets = [ref * 0.99, ref * 1.06, ref * 1.16];
        r.medal = r.time <= r.targets[0] ? 3 : r.time <= r.targets[1] ? 2 : r.time <= r.targets[2] ? 1 : 0;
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
    this.results(r);
  }

  results(r) {
    const rows = this.sim.ranking().map((c, i) => h('div.rank' + (c === this.sim.player ? '.me' : ''), null,
      h('b', null, String(i + 1)), h('span', null, c.name), h('span', null, c.finished ? fmt(c.finishTime) : 'en pista')));
    const solo = this.sim.cars.length === 1;
    const medal = ['', '🥉', '🥈', '🥇'][r.medal];
    const count = h('span', null, '0');
    const head = this.mode === 'trial' ? (r.record && r.prevTime ? '¡Nuevo récord!' : medal ? '¡Medalla!' : 'Contrarreloj')
      : ['¡Imparable!', '¡Casi, casi!', '¡Al podio!', '¡Buena carrera!'][Math.min(r.pos - 1, 3)];
    const again = button(this.mode === 'trial' ? 'Otra vez' : 'Repetir', '', () => this.onRestart());
    const acts = this.mode === 'test'
      ? [button('Volver al editor', 'go', () => this.onExit()), again]
      : this.mode === 'race' && !this.custom
        ? [button([icon('play'), 'Siguiente carrera'], 'go', () => this.onNext()), again, button('Inicio', 'ink.back', () => this.onExit())]
        : [button('Otra vez', 'go', () => this.onRestart()), button('Salir', 'ink.back', () => this.onExit())];
    const el = (this.resEl = h('div.res', { style: { '--acc': this.layout.biome.pal.accent } },
      h('div.left', null,
        h('div.place', { style: solo ? { fontSize: 'clamp(50px,17vh,110px)' } : {} }, solo ? medal || fmt(r.time) : `${r.pos}º`),
        h('h2', null, head),
        r.total ? h('div.coins', null, h('i.coin'), count) : null,
        h('div.acts', null, acts)),
      h('div.panel.scroll.table', null,
        solo ? null : rows,
        h('div.gain', { style: { marginTop: '6px' } }, h('span', null, 'Tiempo total'), h('span', null, fmt(r.time))),
        h('div.gain', null, h('span', null, 'Mejor vuelta'), h('span', null, fmt(r.best))),
        r.prevTime ? h('div.gain', null, h('span', null, 'Récord anterior'), h('span', null, fmt(r.prevTime))) : null,
        r.targets ? r.targets.map((t, i) => h('div.gain', null, h('span', null, ['🥇 Oro', '🥈 Plata', '🥉 Bronce'][i]), h('span', null, fmt(t)))) : null,
        r.gains.map(([t, n]) => h('div.gain', null, h('span', null, t), h('span', null, h('i.coin.s'), '+' + n))),
        r.total ? h('div.gain.sum', null, h('span', null, 'Total'), h('span', null, h('i.coin'), '+' + r.total)) : null)));
    ui.append(el);
    if (r.total) {
      const t0 = performance.now(), from = save.coins - r.total;
      let last = 0;
      const tick = (t) => {
        const k = clamp((t - t0 - 350) / 900, 0, 1);
        count.textContent = Math.round(from + r.total * k);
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
