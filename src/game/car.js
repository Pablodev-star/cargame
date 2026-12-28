// Física arcade. Todos los coches usan exactamente estas constantes.
import { ITEMS, PATCHES } from '../track/biomes.js';
import { CAR_R, wrapS } from '../track/layout.js';
import { clamp, lerp, wrapAngle } from '../core/rng.js';

export const PHYS = {
  vmax: 41, // velocidad punta
  accel: 48, // 0 → punta en menos de 1 s
  coast: 26, // al soltar, se para enseguida
  brake: 78,
  reverse: 15,
  yaw: 2.35, // giro máximo (rad/s)
  gripHi: 8.5, // agarre sin derrapar
  gripLo: 2.9, // agarre en pleno derrape
};

export class Car {
  constructor(layout, slot = 0) {
    this.L = layout;
    this.input = { steer: 0, gas: 0, brake: 0 };
    this.events = [];
    this.place(slot);
  }

  /** Coloca el coche en la parrilla (slot 0 = primero). */
  place(slot) {
    const m = this.L.main;
    const s = m.length - 7 - slot * 5.2;
    this.putAt(s, slot % 2 ? 3.4 : -3.4);
    this.total = s - m.length; // negativo hasta cruzar la meta
    this.lap = 0;
    this.finished = false;
    this.finishTime = 0;
    this.lapTimes = [];
    this.lapStart = 0;
    this.best = this.total;
  }

  putAt(s, lat) {
    const p = this.L.main.at(s, lat);
    this.x = p.x;
    this.y = p.y;
    this.z = p.z;
    this.th = Math.atan2(p.tx, p.tz);
    this.vx = this.vz = this.vy = 0;
    this.om = 0;
    this.st = 0;
    this.drift = 0;
    this.slip = 0;
    this.speed = 0;
    this.vf = 0;
    this.air = 0;
    this.grounded = true;
    this.falling = 0;
    this.onCut = -1;
    this.mi = p.i;
    this.s = ((s % this.L.length) + this.L.length) % this.L.length;
    this.lat = lat;
    this.pitch = 0;
    this.patch = null;
    this.hitCool = 0;
    this.lastItem = -1;
    this.safe = this.s;
    this.stun = 0;
    this.cutMi = 0;
  }

  emit(type, data) {
    this.events.push({ type, ...data });
  }

  /** Altura del suelo bajo el coche en la pista principal (rampas incluidas). */
  floor(pr) {
    const L = this.L, len = L.length;
    let y = pr.y;
    this.overGap = null;
    const gaps = L.gapAt[pr.i];
    if (gaps) for (const g of gaps) {
      const d = wrapS(pr.s - g.s0, len);
      if (d > 0 && d < g.s1 - g.s0) this.overGap = g;
    }
    this.onRamp = null;
    const ramps = L.rampAt[pr.i];
    if (ramps) for (const r of ramps) {
      const d = wrapS(pr.s - r.s0, len), w = r.s1 - r.s0;
      if (d <= 0 || d >= w || pr.lat < r.lat0 - 0.6 || pr.lat > r.lat1 + 0.6) continue;
      const h = (r.h * d) / w;
      // Entrar de lado contra una rampa alta es un muro, no un escalón.
      if (pr.y + h > this.y + 1.1 && !r.full && this.grounded) this.rampWall = r;
      else {
        y += h;
        this.onRamp = r;
      }
    }
    return y;
  }

  step(dt, world) {
    const L = this.L, m = L.main, P = PHYS, inp = this.input;
    if (this.falling > 0) return this.stepFall(dt);
    this.stun = Math.max(0, this.stun - dt);
    this.hitCool = Math.max(0, this.hitCool - dt);
    const fx = Math.sin(this.th), fz = Math.cos(this.th);
    let vf = this.vx * fx + this.vz * fz;
    let vs = this.vx * -fz + this.vz * fx;
    const before = Math.hypot(vf, vs);

    // Suelo especial
    let vm = P.vmax, gm = 1;
    this.patch = null;
    if (this.grounded) {
      if (this.onCut >= 0) vm *= 0.88;
      else {
        if (Math.abs(this.lat) > m.hw) vm *= 0.8;
        const list = L.patchAt[this.mi];
        if (list) for (const p of list) {
          const c = (p.s0 + p.s1) / 2, h = (p.s1 - p.s0) / 2;
          const u = wrapS(this.s - c, L.length) / h, w = (this.lat - p.lat) / p.w;
          if (u * u + w * w < 1) {
            this.patch = p.type;
            vm *= PATCHES[p.type].v;
            gm *= PATCHES[p.type].grip;
          }
        }
      }
    }

    // Giro: responde al instante, con el derrape creciendo mientras se mantiene.
    const steer = clamp(inp.steer, -1, 1);
    this.st += (steer - this.st) * (1 - Math.exp(-15 * dt));
    const turning = Math.abs(this.st) > 0.45 && vf > 17 && this.grounded;
    const rate = turning ? (inp.brake ? 4.5 : 1.5) : -3.6;
    this.drift = clamp(this.drift + rate * dt, 0, 1);
    const low = clamp(Math.abs(vf) / 9, 0, 1);
    const yaw = P.yaw * low * lerp(1, 0.86, clamp(vf / P.vmax, 0, 1)) * (1 + 0.1 * this.drift) * (this.grounded ? 1 : 0.55);
    const want = -this.st * yaw * (vf < -0.5 ? -1 : 1);
    this.om += (want - this.om) * (1 - Math.exp(-13 * dt));

    if (this.grounded) {
      const grip = lerp(P.gripHi, P.gripLo, this.drift) * gm;
      vs *= Math.exp(-grip * dt);
      // Lo que se pierde de lado se recupera hacia delante: derrapar no castiga.
      const after = Math.hypot(vf, vs);
      if (vf > 5) vf += (before - after) * 0.92;
      // El tope cuenta la velocidad total: derrapar nunca es un turbo encubierto.
      const cap = vm * (1 - 0.05 * this.drift);
      const top = Math.sqrt(Math.max(cap * cap * 0.2, cap * cap - vs * vs));
      if (inp.gas && !inp.brake) {
        if (vf < top) vf = Math.min(top, vf + P.accel * dt);
      } else if (inp.brake && !inp.gas) {
        if (vf > 0.5) vf = Math.max(0, vf - P.brake * dt);
        else vf = Math.max(-P.reverse, vf - 34 * dt);
      } else {
        const d = (inp.gas ? 16 : P.coast) * dt;
        vf = Math.abs(vf) < d ? 0 : vf - Math.sign(vf) * d;
      }
      if (vf > top) vf = Math.max(top, vf - (this.patch ? 95 : 34) * dt);
    }
    this.th = wrapAngle(this.th + this.om * dt);
    this.vx = fx * vf - fz * vs;
    this.vz = fz * vf + fx * vs;
    this.x += this.vx * dt;
    this.z += this.vz * dt;
    this.vf = vf;
    this.slip = before > 6 ? Math.atan2(vs, Math.abs(vf)) : 0;

    this.locate(dt);
    this.vertical(dt);
    if (world && !this.ghost) world.collide(this, dt);
    this.speed = Math.hypot(this.vx, this.vz);
  }

  /** Decide en qué cinta está el coche y lo mantiene entre las vallas. */
  locate() {
    const L = this.L, m = L.main, R = CAR_R * 0.7;
    const pm = this._pm ||= {}, pc = this._pc ||= {};
    this.rampWall = null;
    let hint = this.mi;
    if (this.onCut >= 0) {
      const sc = L.shortcuts[this.onCut];
      hint = this.cutMi < sc.ribbon.n / 2 ? sc.i : sc.j;
      m.project(this.x, this.z, hint, 24, pm);
    } else m.project(this.x, this.z, hint, 8, pm);
    let ex = Math.abs(pm.lat) - (m.lim - R);
    if (this.onCut >= 0 && pm.d > m.lim + 0.1) ex = Math.max(ex, pm.d - (m.lim - R));
    let on = -1, pr = pm;
    if (ex > 0) {
      for (let k = 0; k < L.shortcuts.length; k++) {
        const sc = L.shortcuts[k];
        const near = this.onCut === k || Math.abs(wrapS(pm.i - sc.i, m.n)) < 34 || Math.abs(wrapS(pm.i - sc.j, m.n)) < 34;
        if (!near) continue;
        const q = sc.ribbon.projectAll(this.x, this.z, pc);
        if (q.past) continue;
        const e = Math.abs(q.lat) - (sc.ribbon.lim - R);
        if (e < ex) {
          ex = e;
          on = k;
          pr = { ...pc };
        }
      }
    }
    if (ex > 0) this.wall(pr, ex);
    if (on >= 0) {
      const sc = L.shortcuts[on];
      if (this.onCut !== on) this.emit('cut', { k: on });
      this.onCut = on;
      this.cutMi = pr.i;
      this.advance(sc.i * m.ds + (pr.s / sc.ribbon.length) * (sc.j - sc.i) * m.ds);
      this.mi = m.idx(Math.floor(this.s / m.ds));
    } else {
      this.onCut = -1;
      this.mi = pm.i;
      this.advance(pm.s);
    }
    this.lat = pr.lat;
    this.tx = pr.tx;
    this.tz = pr.tz;
    this._pr = pr;
  }

  advance(s) {
    this.total += wrapS(s - this.s, this.L.length);
    this.s = s;
  }

  wall(pr, ex) {
    const sg = Math.sign(pr.lat) || 1;
    const nx = -pr.tz * sg, nz = pr.tx * sg; // hacia fuera
    this.x -= nx * ex;
    this.z -= nz * ex;
    const vn = this.vx * nx + this.vz * nz;
    if (vn > 0) {
      this.vx -= nx * vn * 1.28;
      this.vz -= nz * vn * 1.28;
      const drag = 1 - clamp(vn / 60, 0.004, 0.42);
      this.vx *= drag;
      this.vz *= drag;
      // Empujoncito para volver a mirar hacia la pista.
      const dir = this.vx * pr.tx + this.vz * pr.tz >= 0 ? 1 : -1;
      const along = Math.atan2(pr.tx * dir, pr.tz * dir);
      const diff = wrapAngle(along - this.th);
      if (Math.abs(diff) < 1.4 && this.vf > 0) this.th = wrapAngle(this.th + diff * clamp(vn / 40, 0.03, 0.3));
      if (vn > 5 && this.hitCool <= 0) {
        this.hitCool = 0.25;
        this.emit('wall', { power: clamp(vn / 28, 0.15, 1), nx, nz });
      }
    }
    pr.lat -= ex * sg;
  }

  vertical(dt) {
    const L = this.L, g = L.gravity;
    let floor;
    if (this.onCut >= 0) {
      floor = this._pr.y;
      this.overGap = this.onRamp = null;
    } else {
      floor = this.floor(this._pr);
      if (this.rampWall) {
        const r = this.rampWall, pr = this._pr;
        const side = pr.lat > (r.lat0 + r.lat1) / 2 ? 1 : -1;
        const d = (side > 0 ? r.lat1 : r.lat0) + side * 0.65 - pr.lat;
        this.x += -pr.tz * d * 0.5;
        this.z += pr.tx * d * 0.5;
        this.vx *= 0.93;
        this.vz *= 0.93;
      }
    }
    const old = this.y;
    if (this.overGap) {
      this.grounded = false;
      this.air += dt;
      this.vy -= g * dt;
      this.y += this.vy * dt;
      if (this.y < floor - 1.6) {
        this.falling = 1.15;
        this.emit('fall', {});
      }
      return;
    }
    this.vy -= g * dt;
    const next = this.y + this.vy * dt;
    // En el suelo se pega un poco a los baches; las rampas sí despegan.
    const stick = this.grounded && !this._wasRamp ? (g < 20 ? 0.1 : 0.32) : 0;
    if (next <= floor + stick) {
      if (!this.grounded) {
        if (this.air > 0.32) this.emit('land', { air: this.air, power: clamp(-this.vy / 22, 0.1, 1) });
        this.air = 0;
      }
      this.y = floor;
      this.vy = clamp((floor - old) / dt, -14, 13);
      this.grounded = true;
      if (!this.onRamp) this.safe = this.s;
    } else {
      this.y = next;
      this.grounded = false;
      this.air += dt;
    }
    this._wasRamp = !!this.onRamp;
  }

  stepFall(dt) {
    this.falling -= dt;
    this.vy -= this.L.gravity * dt;
    this.y += this.vy * dt;
    this.x += this.vx * dt * 0.4;
    this.z += this.vz * dt * 0.4;
    this.om = 0;
    if (this.falling <= 0) this.respawn();
  }

  /** Reaparece en la pista, con carrerilla suficiente si había un hueco. */
  respawn() {
    const len = this.L.length;
    let s = this.safe - 6;
    for (const g of this.L.gaps) {
      const d = wrapS(s - g.s0, len);
      if (d > -46 && d < g.s1 - g.s0 + 3) s = g.s0 - 46;
    }
    const total = this.total + wrapS(s - this.s, len);
    const lat = this.L.lineOff[this.L.main.idx(Math.round(s / this.L.main.ds))];
    this.putAt(s, lat);
    this.total = total;
    this.y += 2.2;
    this.grounded = false;
    this.air = 0;
    this.emit('respawn', {});
  }
}

export { ITEMS };
