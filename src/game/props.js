// Objetos de la pista: se pueden derribar y salen volando, pero siempre frenan.
import { ITEMS } from '../track/biomes.js';
import { CAR_R } from '../track/layout.js';
import { clamp } from '../core/rng.js';

const RESET = 9; // segundos hasta que un objeto derribado vuelve a su sitio

export class Props {
  constructor(layout) {
    this.L = layout;
    this.time = 0;
    this.moving = new Set();
    this.dirty = new Set();
    this.items = layout.items.map((it) => ({
      ...it, def: ITEMS[it.type], hx: it.x, hy: it.y, hz: it.z, hrot: it.rot,
      rx: 0, rz: 0, vx: 0, vy: 0, vz: 0, wx: 0, wz: 0, down: 0, scale: 1,
    }));
    // Rejilla espacial por muestra de pista.
    this.grid = new Map();
    for (const it of this.items) this.cellAdd(it);
    this.movers = layout.movers.map((m) => ({ ...m, x: 0, y: 0, z: 0, on: true, dir: 1, cool: 0 }));
    this.moveMovers();
  }

  cellAdd(it) {
    const k = Math.round(it.hx / 8) * 4096 + Math.round(it.hz / 8);
    if (!this.grid.has(k)) this.grid.set(k, []);
    this.grid.get(k).push(it);
  }

  *near(x, z) {
    const cx = Math.round(x / 8), cz = Math.round(z / 8);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const l = this.grid.get((cx + a) * 4096 + cz + b);
      if (l) yield* l;
    }
  }

  moveMovers() {
    const m = this.L.main;
    for (const o of this.movers) {
      const a = this.time * o.w + o.phase;
      if (o.def.geyser) {
        const c = ((a / 6.283) % 1 + 1) % 1;
        o.power = c < 0.36 ? Math.sin((c / 0.36) * Math.PI) : 0;
        o.warn = c > 0.78 ? (c - 0.78) / 0.22 : 0;
        o.on = o.power > 0.35;
        const p = m.at(o.s, o.lat);
        o.x = p.x;
        o.y = p.y;
        o.z = p.z;
        o.rot = 0;
      } else {
        const lat = Math.sin(a) * o.amp;
        const p = m.at(o.s, lat);
        o.dir = Math.cos(a);
        o.x = p.x;
        o.y = p.y;
        o.z = p.z;
        o.rot = Math.atan2(-p.tz * Math.sign(o.dir), p.tx * Math.sign(o.dir));
        o.clat = lat;
      }
    }
  }

  step(dt) {
    this.time += dt;
    this.moveMovers();
    for (const it of this.moving) {
      it.down += dt;
      if (it.down > RESET) {
        Object.assign(it, { x: it.hx, y: it.hy, z: it.hz, rot: it.hrot, rx: 0, rz: 0, vx: 0, vy: 0, vz: 0, down: 0, scale: 1 });
        this.moving.delete(it);
        this.dirty.add(it);
        continue;
      }
      if (it.down > RESET - 0.35) it.scale = clamp((RESET - it.down) / 0.35, 0.01, 1);
      else if (!it.still) {
        it.vy -= this.L.gravity * 0.9 * dt;
        it.x += it.vx * dt;
        it.y += it.vy * dt;
        it.z += it.vz * dt;
        it.rx += it.wx * dt;
        it.rz += it.wz * dt;
        if (it.y < it.hy && it.vy < 0) {
          it.y = it.hy;
          it.vy *= -0.42;
          it.vx *= 0.62;
          it.vz *= 0.62;
          it.wx *= 0.5;
          it.wz *= 0.5;
          if (Math.abs(it.vy) < 1.5) it.still = true;
        }
      }
      this.dirty.add(it);
    }
  }

  collide(car) {
    const sp = Math.hypot(car.vx, car.vz);
    for (const it of this.near(car.x, car.z)) {
      if (it.down || Math.abs(car.y - it.y) > 2.4) continue;
      const dx = it.x - car.x, dz = it.z - car.z, R = it.r + CAR_R, d2 = dx * dx + dz * dz;
      if (d2 > R * R) continue;
      const d = Math.sqrt(d2) || 1, nx = dx / d, nz = dz / d;
      const vn = car.vx * nx + car.vz * nz;
      if (sp >= it.def.min && vn > 0) {
        // Sale volando en función de la velocidad; el coche pierde impulso.
        const p = sp / 41, spin = ((it.id * 7919) % 100) / 50 - 1;
        Object.assign(it, {
          down: 1e-4, still: false,
          vx: car.vx * 0.75 + nx * sp * 0.45, vz: car.vz * 0.75 + nz * sp * 0.45, vy: it.def.up * (0.55 + p * 0.75),
          wx: 6 * p + spin * 4, wz: spin * 9 * p + 2,
        });
        this.moving.add(it);
        const keep = 1 - it.def.loss;
        car.vx *= keep;
        car.vz *= keep;
        car.emit('smash', { item: it.type, x: it.x, y: it.y, z: it.z, power: p });
      } else {
        car.x -= nx * (R - d);
        car.z -= nz * (R - d);
        if (vn > 0) {
          car.vx -= nx * vn * 1.35;
          car.vz -= nz * vn * 1.35;
          car.vx *= 0.7;
          car.vz *= 0.7;
          if (vn > 3 && car.hitCool <= 0) {
            car.hitCool = 0.3;
            car.emit('bump', { item: it.type, power: clamp(vn / 28, 0.2, 1), x: it.x, y: it.y, z: it.z });
          }
        }
      }
    }
    for (const o of this.movers) {
      if (!o.on || Math.abs(car.y - o.y) > 2.6) continue;
      const dx = car.x - o.x, dz = car.z - o.z, R = o.def.r + CAR_R, d2 = dx * dx + dz * dz;
      if (d2 > R * R) continue;
      if (o.def.geyser) {
        if (car.grounded && car.hitCool <= 0) {
          car.hitCool = 0.8;
          car.vy = 13;
          car.y += 0.4;
          car.grounded = false;
          car.vx *= 0.55;
          car.vz *= 0.55;
          car.emit('geyser', { power: 0.8 });
        }
        continue;
      }
      const d = Math.sqrt(d2) || 1, nx = dx / d, nz = dz / d;
      const vn = car.vx * nx + car.vz * nz;
      if (o.def.soft) {
        if (car.hitCool <= 0) {
          car.hitCool = 0.6;
          car.vx *= 0.72;
          car.vz *= 0.72;
          car.emit('bump', { item: o.type, power: 0.3, x: o.x, y: o.y, z: o.z });
        }
        continue;
      }
      car.x += nx * (R - d);
      car.z += nz * (R - d);
      if (vn < 0) {
        car.vx = (car.vx - nx * vn * 1.4) * 0.6;
        car.vz = (car.vz - nz * vn * 1.4) * 0.6;
        if (car.hitCool <= 0) {
          car.hitCool = 0.35;
          car.emit('bump', { item: o.type, power: clamp(-vn / 28, 0.3, 1), x: o.x, y: o.y, z: o.z });
        }
      }
    }
  }
}
