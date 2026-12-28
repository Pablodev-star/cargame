// Los bots conducen con los mismos mandos y la misma física que tú.
// No se adaptan a tu posición: su ritmo depende solo de la dificultad.
import { Rng, clamp, wrapAngle } from '../core/rng.js';
import { PHYS } from './car.js';
import { wrapS } from '../track/layout.js';

export const DIFFICULTY = {
  easy: { name: 'Fácil', pace: [0.66, 0.8], corner: 0.8, wander: 1.5, react: 0.22, coins: 0.7 },
  normal: { name: 'Normal', pace: [0.8, 0.92], corner: 0.95, wander: 0.9, react: 0.12, coins: 1 },
  hard: { name: 'Difícil', pace: [0.93, 1], corner: 1.1, wander: 0.3, react: 0.04, coins: 1.5 },
};

export class Bot {
  constructor(car, difficulty, seed, rank = 0.5) {
    const d = DIFFICULTY[difficulty];
    this.car = car;
    this.rng = new Rng(seed);
    this.pace = d.pace[0] + (d.pace[1] - d.pace[0]) * rank;
    this.corner = d.corner * (0.94 + 0.12 * rank);
    this.wander = d.wander;
    this.react = d.react;
    this.lane = this.rng.range(-1, 1) * d.wander;
    this.phase = this.rng.range(0, 6.28);
    this.t = 0;
    this.stuck = 0;
    this.back = 0;
  }

  step(dt) {
    const c = this.car, L = c.L, m = L.main, inp = c.input;
    this.t += dt;
    const sp = Math.max(6, c.vf);
    const ahead = 5.5 + sp * 0.27;
    const q = c.s + ahead;
    const i = m.idx(Math.floor(q / m.ds));
    const drift = this.lane + Math.sin(this.t * 0.7 + this.phase) * this.wander * 0.5;
    // Solo se permite desviarse donde hay sitio de sobra.
    const room = clamp((L.corridor[i] - 6) / 6, 0, 1);
    const lat = clamp(L.lineOff[i] + drift * room, -m.hw + 1.4, m.hw - 1.4);
    const p = m.at(q, lat);
    const err = wrapAngle(Math.atan2(p.x - c.x, p.z - c.z) - c.th);
    inp.steer = clamp(-err * 3.1, -1, 1);

    // Velocidad máxima según la curva que viene, frenando con antelación.
    let target = PHYS.vmax * this.pace;
    for (let d = 0; d < 42; d += 3) {
      const k = Math.abs(L.lineK[m.idx(Math.floor((c.s + d + sp * this.react) / m.ds))]);
      const vc = Math.sqrt((78 * this.corner) / Math.max(k, 1e-4));
      target = Math.min(target, Math.sqrt(vc * vc + 2 * 46 * d));
    }
    // Un salto pide ir a fondo.
    let jump = false;
    for (const g of L.gaps) {
      const d = wrapS(g.s0 - c.s, L.length);
      if (d > -14 && d < 40) jump = true;
    }
    if (jump) target = PHYS.vmax;
    if (Math.abs(err) > 1) target = Math.min(target, 14);
    inp.gas = c.vf < target ? 1 : 0;
    inp.brake = c.vf > target + 5 ? 1 : 0;

    // Si se queda atascado, marcha atrás un momento.
    if (c.speed < 2.5 && c.grounded && this.t > 1) this.stuck += dt;
    else this.stuck = Math.max(0, this.stuck - dt * 2);
    if (this.stuck > 0.7) {
      this.stuck = 0;
      this.back = 0.6;
    }
    if (this.back > 0) {
      this.back -= dt;
      inp.gas = 0;
      inp.brake = 1;
      inp.steer *= -1;
    }
  }
}
