// Carrera pura, sin gráficos ni sonido: la usan el juego, los tests y el editor.
import { Car } from './car.js';
import { Bot } from './bot.js';
import { Props } from './props.js';

export const STEP = 1 / 60;

export class Sim {
  constructor(layout, { bots = 0, difficulty = 'normal', player = true, laps = 3, seed = 1 } = {}) {
    this.L = layout;
    this.laps = laps;
    this.props = new Props(layout);
    this.cars = [];
    this.bots = [];
    this.time = 0;
    this.running = false;
    this.order = 0;
    const total = bots + (player ? 1 : 0);
    if (player) this.player = this.add(total - 1);
    for (let i = 0; i < bots; i++) {
      const car = this.add(i);
      // El ritmo se reparte al azar por la parrilla, siempre igual para la misma seed.
      const rank = bots > 1 ? ((i * 3 + (seed % bots)) % bots) / (bots - 1) : 0.7;
      this.bots.push(new Bot(car, difficulty, seed + i * 977, Math.min(1, rank)));
    }
  }

  add(slot) {
    const car = new Car(this.L, slot);
    car.id = this.cars.length;
    this.cars.push(car);
    return car;
  }

  /** Al terminar, el coche del jugador sigue solo. */
  autopilot(car) {
    this.bots.push(new Bot(car, 'normal', 5, 0.3));
  }

  step(dt = STEP) {
    this.props.step(dt);
    if (!this.running) return;
    this.time += dt;
    for (const b of this.bots) b.step(dt);
    for (const c of this.cars) {
      c.step(dt, this.props);
      const lap = Math.floor(c.total / this.L.length);
      if (lap > c.lap && c.total > 0) {
        // Interpolación para tiempos con centésimas reales.
        const over = (c.total - lap * this.L.length) / Math.max(5, c.speed);
        const t = this.time - Math.min(over, dt);
        c.lap = lap;
        c.lapTimes.push(t - c.lapStart);
        c.lapStart = t;
        if (!c.finished) {
          c.emit('lap', { lap, time: c.lapTimes[c.lapTimes.length - 1] });
          if (lap >= this.laps) {
            c.finished = true;
            c.finishTime = t;
            c.finishPos = ++this.order;
            c.emit('finish', { pos: c.finishPos });
          }
        }
      }
    }
  }

  ranking() {
    return [...this.cars].sort((a, b) => {
      if (a.finished && b.finished) return a.finishPos - b.finishPos;
      if (a.finished !== b.finished) return a.finished ? -1 : 1;
      return b.total - a.total;
    });
  }

  position(car) {
    if (car.finished) return car.finishPos;
    let p = 1;
    for (const c of this.cars) if (c !== car && (c.finished || c.total > car.total)) p++;
    return p;
  }
}

/** Hace correr un bot en solitario y cuenta lo que pasa. */
export function dryRun(layout, { laps = 1, difficulty = 'hard', limit = 120 } = {}) {
  const sim = new Sim(layout, { bots: 1, player: false, laps, difficulty });
  sim.running = true;
  const car = sim.cars[0];
  const stats = { falls: 0, walls: 0, smashes: 0, bumps: 0, fallAt: [] };
  while (sim.time < limit && !car.finished) {
    sim.step();
    for (const e of car.events) {
      if (e.type === 'fall') {
        stats.falls++;
        stats.fallAt.push(car.s);
      }
      if (e.type === 'wall') stats.walls++;
      if (e.type === 'smash') stats.smashes++;
      if (e.type === 'bump') stats.bumps++;
    }
    car.events.length = 0;
  }
  return { ok: car.finished, time: car.finishTime, reached: car.s, ...stats };
}
