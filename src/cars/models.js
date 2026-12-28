// Carrocerías low poly construidas por código. Miden unas 4.2 unidades de largo.
import * as THREE from 'three';
import { Kit, MAT } from '../world/kit.js';
import { CAR } from './catalog.js';

const GLASS = 0x35406e, DARK = 0x39355a, CHROME = 0xdfe4f2, LIGHT = 0xfff3c4, RED = 0xff4a4a;
const mix = (c, k) => {
  const q = new THREE.Color(c);
  return k > 0 ? q.lerp(new THREE.Color(0xffffff), k).getHex() : q.lerp(new THREE.Color(0x2a1f4a), -k).getHex();
};

const lights = (k, x, y, z, r = 0.2) => {
  for (const s of [-1, 1]) k.cyl(r, r, 0.12, 8, LIGHT, s * x, y, z, { rx: Math.PI / 2, glow: true });
};
const eyes = (k, x, y, z, r = 0.3) => {
  for (const s of [-1, 1]) {
    k.ico(r, 0xffffff, s * x, y, z, { d: 1 });
    k.ico(r * 0.5, 0x2e2850, s * x, y, z + r * 0.72);
  }
};
const base = (k, c, w = 0.95, y0 = 0.42, y1 = 0.72) =>
  k.loft([{ z: -1.95, y0, y1, w0: w * 0.8, w1: w * 0.88 }, { z: -1.4, y0, y1, w0: w, w1: w }, { z: 1.4, y0, y1, w0: w, w1: w }, { z: 1.95, y0, y1, w0: w * 0.75, w1: w * 0.82 }], c);
const pipes = (k, y = 0.5, z = -2.1, x = 0.45) => {
  for (const s of [-1, 1]) k.cyl(0.14, 0.17, 0.4, 7, CHROME, s * x, y, z, { rx: Math.PI / 2 });
};

const BODY = {
  pipo(k, c) {
    k.loft([{ z: -2, y0: 0.5, y1: 1, w0: 0.75, w1: 0.72 }, { z: -1.6, y0: 0.38, y1: 1.2, w0: 1, w1: 0.86, wm: 1.12 }, { z: 1.3, y0: 0.38, y1: 1.16, w0: 1, w1: 0.86, wm: 1.12 }, { z: 1.9, y0: 0.45, y1: 0.98, w0: 0.82, w1: 0.7 }, { z: 2.05, y0: 0.52, y1: 0.8, w0: 0.6, w1: 0.55 }], c);
    k.loft([{ z: -1.5, y0: 1.15, y1: 1.5, w0: 0.84, w1: 0.6 }, { z: -1, y0: 1.15, y1: 1.98, w0: 0.88, w1: 0.68 }, { z: 0.3, y0: 1.15, y1: 1.98, w0: 0.88, w1: 0.68 }, { z: 0.95, y0: 1.13, y1: 1.22, w0: 0.84, w1: 0.72 }], GLASS, { top: 0xfff6ea });
    k.box(1.3, 0.09, 1.35, 0xfff6ea, 0, 2.02, -0.35);
    k.box(0.36, 0.05, 1.0, 0xfff6ea, 0, 1.14, 1.4, { rx: 0.18 });
    lights(k, 0.66, 0.82, 1.95, 0.23);
    k.box(1.5, 0.2, 0.2, CHROME, 0, 0.48, 2.02);
    k.box(1.5, 0.2, 0.2, CHROME, 0, 0.5, -2);
    k.box(0.5, 0.3, 0.14, 0xd9a05f, 0, 2.2, -0.35, { rx: 0.1 });
    pipes(k, 0.42);
  },
  tacha(k, c) {
    base(k, DARK, 1.02, 0.42, 0.66);
    k.taper(2.16, 0.62, 1.4, 2.0, 1.2, c, 0, 0.98, 1.35);
    k.taper(2.1, 0.62, 1.3, 2.05, 1.25, c, 0, 0.98, 0.15);
    k.taper(1.9, 0.72, 1.25, 1.55, 0.85, GLASS, 0, 1.62, 0.12);
    k.box(1.66, 0.12, 1, 0xffffff, 0, 2.02, 0.12);
    for (const s of [-1, 1]) k.box(0.16, 0.62, 1.75, c, s * 0.98, 1.0, -1.25);
    k.box(2.1, 0.62, 0.16, c, 0, 1, -2.05);
    k.box(1.8, 0.1, 1.6, 0xc99360, 0, 0.76, -1.2);
    k.box(0.72, 0.62, 0.72, 0xe6b877, -0.4, 1.12, -1.4, { ry: 0.2 });
    k.box(0.55, 0.5, 0.55, 0xff8fb8, 0.42, 1.06, -0.95, { ry: -0.3 });
    lights(k, 0.72, 0.98, 2.04, 0.2);
    k.box(1.0, 0.26, 0.08, DARK, 0, 0.94, 2.06);
    k.box(2, 0.2, 0.2, CHROME, 0, 0.56, 2.05);
    for (const s of [-1, 0, 1]) k.box(0.24, 0.12, 0.16, LIGHT, s * 0.45, 2.15, 0.35, { glow: true });
  },
  zumbi(k, c) {
    k.loft([{ z: -1.7, y0: 0.5, y1: 0.95, w0: 0.6, w1: 0.6 }, { z: -0.6, y0: 0.42, y1: 1.0, w0: 0.78, w1: 0.76 }, { z: 0.8, y0: 0.42, y1: 0.95, w0: 0.74, w1: 0.62 }, { z: 1.95, y0: 0.52, y1: 0.74, w0: 0.4, w1: 0.34 }], c);
    k.taper(1.1, 0.5, 1.1, 0.8, 0.8, GLASS, 0, 1.2, -0.15);
    const b = (p, q) => k.beam(p, q, 0.13, 0.13, 0xfff6ea);
    for (const s of [-1, 1]) {
      b([s * 0.72, 0.95, 0.65], [s * 0.6, 1.85, 0]);
      b([s * 0.6, 1.85, 0], [s * 0.6, 1.85, -0.8]);
      b([s * 0.6, 1.85, -0.8], [s * 0.62, 0.9, -1.6]);
      b([s * 0.6, 0.62, 1.35], [s * 1.0, 0.55, 1.4]);
      b([s * 0.6, 0.7, -1.4], [s * 1.0, 0.6, -1.4]);
    }
    k.box(1.3, 0.12, 0.13, 0xfff6ea, 0, 1.85, 0);
    k.box(1.3, 0.12, 0.13, 0xfff6ea, 0, 1.85, -0.8);
    k.box(0.9, 0.55, 0.7, DARK, 0, 1.05, -1.5);
    for (const s of [-1, 1]) k.cyl(0.13, 0.16, 0.8, 6, CHROME, s * 0.3, 1.35, -1.75, { rx: 0.6 });
    lights(k, 0.36, 0.95, 1.4, 0.2);
    k.box(0.05, 1.5, 0.05, 0xffffff, -0.5, 2.1, -1.4);
    k.box(0.05, 0.3, 0.5, 0xff6f6f, -0.5, 2.7, -1.65);
  },
  gajo(k, c) {
    base(k, DARK, 0.92, 0.4, 0.62);
    k.geo(half(), c, 0, 0.62, 0, { s: [1.18, 1.5, 1.95] });
    k.geo(half(), 0xfff0cc, 0, 0.6, -0.02, { s: [1.21, 0.22, 2.0] });
    for (let i = 0; i < 5; i++) k.box(0.05, 0.05, 1.5, 0xfff0cc, Math.sin((i - 2) * 0.5) * 0.98, 0.62 + Math.cos((i - 2) * 0.5) * 1.45, 0);
    k.cyl(0.08, 0.1, 0.4, 5, 0x7a5636, 0, 2.25, 0);
    k.ico([0.5, 0.09, 0.26], 0x6cc45a, 0.45, 2.4, 0, { rz: 0.3 });
    k.taper(1.5, 0.55, 0.9, 1.1, 0.5, GLASS, 0, 1.55, 0.95, { shift: -0.3 });
    lights(k, 0.55, 0.92, 1.72, 0.22);
    pipes(k);
  },
  tostadin(k, c) {
    base(k, DARK, 0.98, 0.4, 0.64);
    k.loft([{ z: -1.75, y0: 0.62, y1: 1.6, w0: 0.92, w1: 0.72 }, { z: -1.45, y0: 0.62, y1: 1.92, w0: 1.02, w1: 0.78, wm: 1.04 }, { z: 1.45, y0: 0.62, y1: 1.92, w0: 1.02, w1: 0.78, wm: 1.04 }, { z: 1.8, y0: 0.62, y1: 1.6, w0: 0.92, w1: 0.72 }], c);
    for (const s of [-1, 1]) {
      k.box(0.3, 0.06, 2.3, DARK, s * 0.36, 1.94, 0);
      k.box(0.2, 0.75, 1.7, 0xf2c27a, s * 0.36, 2.15, 0);
      k.box(0.24, 0.72, 1.86, 0xc07f3e, s * 0.36, 2.06, 0);
      k.box(0.06, 0.3, 1.2, 0xff8a5f, s * 1.05, 1.05, 0);
    }
    k.box(1.4, 0.45, 0.1, GLASS, 0, 1.42, 1.72, { rx: -0.3 });
    lights(k, 0.6, 0.9, 1.82, 0.2);
    k.box(0.5, 0.16, 0.3, DARK, 0, 1.3, -1.9);
    k.box(0.05, 0.4, 0.05, DARK, 0.2, 0.7, -2);
  },
  flecha(k, c) {
    k.loft([{ z: -2.1, y0: 0.5, y1: 1.0, w0: 0.9, w1: 0.92 }, { z: -1.2, y0: 0.34, y1: 1.08, w0: 1.06, w1: 0.95, wm: 1.16 }, { z: 0.4, y0: 0.34, y1: 0.88, w0: 1.02, w1: 0.9, wm: 1.06 }, { z: 2.25, y0: 0.36, y1: 0.5, w0: 0.72, w1: 0.6 }], c);
    k.loft([{ z: -1.6, y0: 1, y1: 1.12, w0: 0.78, w1: 0.6 }, { z: -0.6, y0: 0.95, y1: 1.52, w0: 0.82, w1: 0.56 }, { z: 0.1, y0: 0.9, y1: 1.5, w0: 0.82, w1: 0.55 }, { z: 1.1, y0: 0.76, y1: 0.82, w0: 0.74, w1: 0.62 }], GLASS);
    k.box(0.3, 0.05, 1.6, 0xffffff, 0, 0.78, 1.35, { rx: 0.19 });
    for (const s of [-1, 1]) {
      k.box(0.12, 0.5, 0.5, c, s * 0.75, 1.25, -1.9, { rx: -0.3 });
      k.box(0.5, 0.08, 0.2, LIGHT, s * 0.62, 0.6, 1.95, { rx: 0.1, ry: s * 0.4, glow: true });
      k.box(0.12, 0.2, 1.7, mix(c, -0.4), s * 1.06, 0.45, -0.2);
    }
    k.taper(2.3, 0.1, 0.55, 2.2, 0.4, mix(c, -0.35), 0, 1.52, -2.05);
    pipes(k, 0.62, -2.1, 0.25);
  },
  banerola(k, c) {
    k.loft([{ z: -2, y0: 0.75, y1: 1.45, w0: 0.6, w1: 0.8 }, { z: -1.5, y0: 0.5, y1: 1.4, w0: 0.75, w1: 1.1 }, { z: 1.3, y0: 0.5, y1: 1.4, w0: 0.75, w1: 1.1 }, { z: 2, y0: 0.75, y1: 1.6, w0: 0.6, w1: 0.85 }], c, { top: 0x8fe0f5 });
    for (const s of [-1, 1]) k.beam([s * 1.08, 1.46, -1.6], [s * 1.08, 1.46, 1.4], 0.22, 0.18, 0xffe08a);
    k.beam([-0.86, 1.5, -1.98], [0.86, 1.5, -1.98], 0.22, 0.18, 0xffe08a);
    k.beam([-0.9, 1.62, 1.98], [0.9, 1.62, 1.98], 0.22, 0.18, 0xffe08a);
    for (const [x, z, r] of [[-0.5, -0.9, 0.42], [0.4, -1.1, 0.5], [0, -0.4, 0.36], [0.6, 0.5, 0.4], [-0.55, 0.4, 0.46], [-0.1, 1.1, 0.38]]) k.ico(r, 0xffffff, x, 1.5, z, { d: 1 });
    k.ico([0.34, 0.3, 0.42], 0xffd23d, 0.05, 1.95, 0.3, { d: 1 });
    k.ico(0.24, 0xffd23d, 0.05, 2.3, 0.5, { d: 1 });
    k.cone(0.1, 0.24, 4, 0xff8a3c, 0.05, 2.28, 0.78, { rx: Math.PI / 2 });
    k.cyl(0.08, 0.08, 1, 6, CHROME, 0, 2.05, 1.85);
    k.cyl(0.08, 0.08, 0.6, 6, CHROME, 0, 2.5, 1.6, { rx: Math.PI / 2 });
    lights(k, 0.5, 1.05, 1.98, 0.18);
  },
  sandia(k, c) {
    base(k, DARK, 0.9, 0.4, 0.6);
    k.geo(half(), c, 0, 1.45, 0, { s: [1.15, -1, 2.05], flip: true, rz: 0 });
    k.geo(half(), c, 0, 1.45, 0, { s: [1.15, 1.0, 2.05], rx: Math.PI });
    k.cyl(1, 1, 0.12, 14, 0xeafbd0, 0, 1.46, 0, { s: [1.13, 1, 2.02] });
    k.cyl(1, 1, 0.12, 14, 0xff5f6d, 0, 1.52, 0, { s: [1.02, 1, 1.88] });
    for (let i = 0; i < 9; i++) k.ico([0.07, 0.05, 0.12], 0x33264a, Math.sin(i * 2.4) * 0.62, 1.6, Math.cos(i * 2.4) * 1.25);
    k.taper(1.2, 0.5, 1.2, 0.8, 0.7, GLASS, 0, 1.82, -0.1);
    lights(k, 0.5, 1.08, 1.86, 0.2);
    pipes(k, 0.55, -1.95);
  },
  caracolo(k, c) {
    k.loft([{ z: -2.2, y0: 0.4, y1: 0.55, w0: 0.4, w1: 0.3 }, { z: -1.3, y0: 0.36, y1: 0.9, w0: 0.95, w1: 0.8 }, { z: 1.2, y0: 0.36, y1: 0.95, w0: 0.95, w1: 0.8 }, { z: 1.8, y0: 0.4, y1: 1.5, w0: 0.7, w1: 0.55 }, { z: 2.2, y0: 0.55, y1: 1.35, w0: 0.5, w1: 0.4 }], 0xffe0ad);
    k.cyl(1.25, 1.25, 1.05, 12, c, 0, 1.75, -0.45, { rz: Math.PI / 2 });
    k.cyl(0.9, 0.9, 1.25, 11, mix(c, 0.35), 0, 1.8, -0.4, { rz: Math.PI / 2 });
    k.cyl(0.52, 0.52, 1.42, 9, c, 0, 1.85, -0.35, { rz: Math.PI / 2 });
    k.cyl(0.22, 0.22, 1.56, 7, mix(c, 0.5), 0, 1.88, -0.32, { rz: Math.PI / 2 });
    for (const s of [-1, 1]) k.beam([s * 0.3, 1.4, 1.75], [s * 0.42, 2.15, 1.9], 0.14, 0.14, 0xffe0ad);
    eyes(k, 0.43, 2.3, 1.92, 0.24);
    lights(k, 0.42, 0.8, 2.12, 0.13);
  },
  tetera(k, c) {
    base(k, DARK, 0.95, 0.4, 0.62);
    k.cyl(0.95, 1.1, 0.55, 11, c, 0, 0.9, -0.1);
    k.cyl(1.2, 0.95, 0.0001, 11, c, 0, 1.17, -0.1);
    k.cyl(0.8, 1.22, 0.75, 11, c, 0, 1.5, -0.1);
    k.torus(1.16, 0.07, 0xfff3dc, 0, 1.18, -0.1, { rx: Math.PI / 2, a: 4, b: 11 });
    k.cyl(0.62, 0.8, 0.16, 11, 0xfff3dc, 0, 1.94, -0.1);
    k.ico(0.2, 0xffd45e, 0, 2.15, -0.1, { d: 1 });
    k.beam([0, 0.95, 0.9], [0, 1.6, 1.75], 0.42, 0.34, c);
    k.cyl(0.24, 0.2, 0.22, 7, 0xfff3dc, 0, 1.75, 1.85, { rx: 0.5 });
    k.torus(0.55, 0.13, c, 0, 1.4, -1.45, { ry: Math.PI / 2, a: 5, b: 10 });
    for (const s of [-1, 1]) k.box(0.12, 0.42, 0.6, GLASS, s * 1.02, 1.5, 0.05, { rz: s * 0.5 });
    lights(k, 0.6, 0.72, 1.85, 0.2);
    k.taper(1.7, 0.3, 0.9, 1.3, 0.6, mix(c, -0.25), 0, 0.72, 1.45);
  },
  pinchos(k, c) {
    k.loft([{ z: -2, y0: 0.45, y1: 1.05, w0: 0.85, w1: 0.8 }, { z: -1.3, y0: 0.38, y1: 1.2, w0: 1.05, w1: 0.9, wm: 1.15 }, { z: 0.9, y0: 0.38, y1: 1.02, w0: 1.0, w1: 0.85, wm: 1.06 }, { z: 1.7, y0: 0.42, y1: 0.85, w0: 0.7, w1: 0.55 }, { z: 2.25, y0: 0.55, y1: 0.75, w0: 0.22, w1: 0.18 }], 0xf7d9b0);
    k.ico(0.17, 0x2e2850, 0, 0.78, 2.28);
    for (let r = 0; r < 5; r++) for (let q = -2; q <= 2; q++) {
      const a = q * 0.5 + (r % 2) * 0.22, z = -1.7 + r * 0.55;
      k.cone(0.24, 1.0, 4, r % 2 ? c : mix(c, 0.25), Math.sin(a) * 1.02, 1.1 + Math.cos(a) * 0.48, z, { rz: -a, rx: -0.75 });
    }
    k.taper(1.3, 0.42, 0.8, 1.05, 0.4, GLASS, 0, 1.22, 0.9, { shift: -0.2 });
    eyes(k, 0.38, 1.0, 1.75, 0.16);
    lights(k, 0.62, 0.68, 1.72, 0.15);
    pipes(k);
  },
  sub(k, c) {
    base(k, DARK, 0.85, 0.38, 0.6);
    k.cyl(0.92, 0.92, 2.6, 10, c, 0, 1.25, 0, { rx: Math.PI / 2 });
    k.ico([0.92, 0.92, 0.75], c, 0, 1.25, 1.3, { d: 1 });
    k.ico([0.92, 0.92, 0.9], c, 0, 1.25, -1.3, { d: 1 });
    k.taper(0.85, 0.7, 1.2, 0.7, 0.9, mix(c, 0.35), 0, 2.3, -0.1);
    k.cyl(0.08, 0.08, 0.8, 6, CHROME, 0.1, 3, 0.1);
    k.box(0.16, 0.16, 0.4, CHROME, 0.1, 3.38, 0.22);
    k.cyl(0.62, 0.62, 0.12, 10, GLASS, 0, 1.35, 1.98, { rx: Math.PI / 2 });
    k.torus(0.62, 0.1, 0xff7a5c, 0, 1.35, 1.96, { a: 4, b: 10 });
    for (const s of [-1, 1]) for (const z of [-0.7, 0.3]) {
      k.cyl(0.26, 0.26, 0.1, 8, GLASS, s * 0.92, 1.4, z, { rz: Math.PI / 2 });
      k.torus(0.27, 0.06, 0xff7a5c, s * 0.93, 1.4, z, { ry: Math.PI / 2, a: 4, b: 8 });
    }
    for (let i = 0; i < 4; i++) k.box(0.26, 0.75, 0.08, 0xff7a5c, Math.sin(i * 1.57) * 0.42, 1.25 + Math.cos(i * 1.57) * 0.42, -2.2, { rz: -i * 1.57 });
    lights(k, 0.5, 0.72, 1.9, 0.17);
  },
  vagoneta(k, c) {
    base(k, DARK, 0.9, 0.42, 0.62);
    k.loft([{ z: -1.95, y0: 0.62, y1: 1.5, w0: 0.75, w1: 1.02 }, { z: -1.6, y0: 0.62, y1: 1.5, w0: 0.85, w1: 1.12 }, { z: 1.6, y0: 0.62, y1: 1.5, w0: 0.85, w1: 1.12 }, { z: 1.95, y0: 0.62, y1: 1.5, w0: 0.75, w1: 1.02 }], c);
    for (const z of [-1, 0, 1]) k.box(2.3, 0.16, 0.2, CHROME, 0, 1.42, z);
    const g = [0x7df0e0, 0xff8fd8, 0xb58cff, 0x8fd0ff];
    for (const [i, [x, z, h, a, b]] of [[-0.5, -1, 1.3, 0.3, -0.2], [0.4, -1.1, 1.6, -0.2, -0.1], [0, -0.3, 1.9, 0.05, 0], [-0.6, 0.3, 1.2, 0.4, 0.1], [0.6, 0.2, 1.4, -0.4, 0.1], [0.1, 0.9, 1.3, 0, 0.3], [-0.4, 1.1, 0.9, 0.3, 0.4]].entries()) k.cone(0.36, h, 5, g[i % 4], x, 1.4 + h * 0.35, z, { rz: a, rx: b, glow: i % 2 === 0, jit: 0.16 });
    lights(k, 0.6, 1.0, 1.98, 0.22);
    k.box(1.7, 0.2, 0.2, CHROME, 0, 0.55, 2);
  },
  nube(k) {
    base(k, 0xbfe0ff, 0.85, 0.45, 0.7);
    for (const [x, y, z, r] of [[0, 1.15, 0, 1.05], [0.6, 1, 1, 0.75], [-0.6, 1, 0.95, 0.72], [0.65, 1, -0.9, 0.8], [-0.6, 1.05, -1, 0.82], [0, 1.05, -1.7, 0.62], [0, 0.95, 1.6, 0.66], [0, 1.75, -0.3, 0.75]]) k.ico([r, r * 0.82, r], 0xffffff, x, y, z, { d: 1 });
    for (const s of [-1, 1]) {
      k.ico([0.11, 0.17, 0.08], 0x3b3766, s * 0.28, 1.12, 2.2);
      k.ico([0.16, 0.09, 0.06], 0xffa9c9, s * 0.52, 0.94, 2.12);
    }
    k.torus(0.13, 0.04, 0x3b3766, 0, 0.98, 2.22, { rx: 0, rz: Math.PI, arc: Math.PI, a: 3, b: 6 });
  },
  cohete(k, c) {
    base(k, DARK, 0.85, 0.4, 0.62);
    k.cyl(0.85, 0.75, 2.6, 9, 0xfff6ea, 0, 1.2, -0.2, { rx: Math.PI / 2 });
    k.cone(0.85, 1.2, 9, c, 0, 1.2, 1.7, { rx: Math.PI / 2 });
    k.cyl(0.88, 0.88, 0.3, 9, c, 0, 1.2, 0.7, { rx: Math.PI / 2 });
    k.cyl(0.75, 0.5, 0.45, 9, DARK, 0, 1.2, -1.7, { rx: -Math.PI / 2 });
    k.cyl(0.55, 0.55, 0.1, 9, 0xffc23d, 0, 1.2, -1.94, { rx: Math.PI / 2, glow: true });
    k.box(0.14, 1.1, 1.1, c, 0, 2.15, -1.35, { rx: -0.45 });
    for (const s of [-1, 1]) k.box(1.0, 0.14, 1.1, c, s * 1.05, 1.1, -1.35, { ry: s * 0.45 });
    k.ico([0.5, 0.45, 0.7], GLASS, 0, 1.85, 0.2, { d: 1 });
    lights(k, 0.5, 0.72, 1.85, 0.17);
  },
  neon(k, c) {
    k.loft([{ z: -2.1, y0: 0.42, y1: 1.05, w0: 0.95, w1: 0.8 }, { z: -0.8, y0: 0.34, y1: 1.4, w0: 1.1, w1: 0.55 }, { z: 0.2, y0: 0.34, y1: 1.3, w0: 1.08, w1: 0.55 }, { z: 2.2, y0: 0.34, y1: 0.5, w0: 0.95, w1: 0.8 }], c);
    k.taper(1.0, 0.03, 1.5, 0.9, 1.4, GLASS, 0, 1.02, 0.95, { rx: 0.39 });
    const e = (a, b, q) => k.beam(a, b, 0.1, 0.1, q, true);
    for (const s of [-1, 1]) {
      e([s * 0.8, 0.52, 2.2], [s * 0.56, 1.32, 0.2], 0x2de2e6);
      e([s * 0.56, 1.32, 0.2], [s * 0.56, 1.42, -0.8], 0x2de2e6);
      e([s * 0.56, 1.42, -0.8], [s * 0.8, 1.07, -2.1], 0x2de2e6);
      e([s * 1.1, 0.42, -1.0], [s * 1.08, 0.42, 1.0], 0xff4fa3);
    }
    e([-0.84, 0.48, 2.22], [0.84, 0.48, 2.22], 0x2de2e6);
    e([-0.82, 1.04, -2.12], [0.82, 1.04, -2.12], 0xff4fa3);
  },
  dragon(k, c) {
    k.loft([{ z: -2.0, y0: 0.6, y1: 1.05, w0: 0.45, w1: 0.35 }, { z: -1.2, y0: 0.4, y1: 1.4, w0: 0.95, w1: 0.7, wm: 1.05 }, { z: 0.6, y0: 0.4, y1: 1.35, w0: 0.95, w1: 0.7, wm: 1.05 }, { z: 1.2, y0: 0.5, y1: 1.1, w0: 0.7, w1: 0.5 }], c);
    k.taper(1.3, 0.8, 1.1, 1.1, 0.9, c, 0, 1.6, 1.4);
    k.taper(0.95, 0.5, 0.8, 0.8, 0.7, mix(c, 0.3), 0, 1.42, 2.1);
    for (const s of [-1, 1]) {
      k.ico(0.08, 0x2e2850, s * 0.24, 1.6, 2.5);
      k.cone(0.14, 0.55, 5, 0xfff3dc, s * 0.42, 2.2, 1.05, { rx: -0.5 });
      const w = [[s * 0.75, 1.3, -0.1], [s * 1.9, 2.3, -0.5], [s * 1.75, 1.35, -1.3], [s * 0.75, 1.2, -1.2]];
      for (const o of [0, 1]) {
        const v = o ? w : [...w].reverse();
        k.quad(v[0], v[1], v[2], v[3], 0xffb84f);
      }
    }
    eyes(k, 0.42, 1.92, 1.78, 0.2);
    for (let i = 0; i < 5; i++) k.cone(0.2, 0.5, 4, 0xffb84f, 0, 1.6 - Math.abs(i - 2) * 0.08, 0.6 - i * 0.55);
    k.beam([0, 0.8, -1.9], [0, 1.5, -2.7], 0.32, 0.32, c);
    k.cone(0.34, 0.6, 4, 0xffb84f, 0, 1.85, -2.85, { rx: -0.5 });
    k.box(1.15, 0.5, 1.4, 0xffe9a8, 0, 0.55, 0.2);
  },
  magma(k, c) {
    for (const [x, y, z, a, b, d, r] of [[0, 0.95, -1.1, 1.05, 0.65, 1.0, 0.3], [0, 0.85, 0.3, 1.05, 0.55, 1.0, 1.2], [0, 0.72, 1.45, 0.85, 0.42, 0.75, 2.2], [0, 1.55, -0.5, 0.75, 0.5, 0.9, 0.8], [0.6, 1.2, -1.5, 0.5, 0.5, 0.5, 1], [-0.6, 1.15, -1.4, 0.5, 0.55, 0.5, 2]]) k.ico([a, b, d], c, x, y, z, { ry: r, d: 1, jit: 0.2 });
    k.ico([1.02, 0.5, 1.95], 0xff6a1f, 0, 0.88, 0.05, { d: 1, glow: true, jit: 0.25 });
    k.cyl(0.35, 0.6, 0.6, 7, c, 0, 2.1, -0.6);
    k.cyl(0.3, 0.3, 0.1, 7, 0xffc23d, 0, 2.4, -0.6, { glow: true });
    k.taper(1.1, 0.4, 0.5, 0.9, 0.2, GLASS, 0, 1.45, 0.45, { rx: -0.3 });
    lights(k, 0.5, 0.82, 2.05, 0.18);
  },
  escarcha(k, c) {
    k.loft([{ z: -2, y0: 0.5, y1: 1.0, w0: 0.8, w1: 0.6 }, { z: -1.1, y0: 0.36, y1: 1.25, w0: 1.1, w1: 0.5, wm: 1.16 }, { z: 0.3, y0: 0.36, y1: 1.1, w0: 1.02, w1: 0.45, wm: 1.08 }, { z: 2.3, y0: 0.42, y1: 0.55, w0: 0.3, w1: 0.15 }], c);
    k.loft([{ z: -1.3, y0: 1.1, y1: 1.2, w0: 0.6, w1: 0.3 }, { z: -0.5, y0: 1.05, y1: 1.72, w0: 0.66, w1: 0.2 }, { z: 0.8, y0: 0.9, y1: 0.98, w0: 0.45, w1: 0.2 }], 0x5f8fd8);
    for (const s of [-1, 1]) {
      k.cone(0.26, 1.5, 4, 0xffffff, s * 0.75, 1.5, -1.6, { rx: -0.75, rz: -s * 0.25 });
      k.cone(0.2, 1.0, 4, 0xe2f8ff, s * 1.08, 1.0, -0.9, { rx: -1.0, rz: -s * 0.5 });
      k.box(0.36, 0.1, 0.3, 0xffffff, s * 0.45, 0.72, 1.5, { ry: s * 0.4, glow: true });
    }
    k.cone(0.24, 1.3, 4, 0xffffff, 0, 1.6, -1.5, { rx: -0.8 });
  },
  galaxia(k, c) {
    k.loft([{ z: -2, y0: 0.5, y1: 1.0, w0: 0.8, w1: 0.7 }, { z: -1.2, y0: 0.36, y1: 1.18, w0: 1.05, w1: 0.86, wm: 1.16 }, { z: 0.9, y0: 0.36, y1: 1.02, w0: 1.0, w1: 0.82, wm: 1.1 }, { z: 2.1, y0: 0.42, y1: 0.7, w0: 0.7, w1: 0.55 }], c);
    k.ico([0.8, 0.72, 1.05], 0x6a4fd8, 0, 1.25, -0.25, { d: 1 });
    for (let i = 0; i < 22; i++) {
      const a = i * 2.399, z = -1.8 + (i / 22) * 3.4;
      k.ico(0.035 + (i % 3) * 0.018, 0xffffff, Math.sin(a) * 1.0, 0.95 + Math.abs(Math.cos(a)) * 0.24, z, { glow: true });
    }
    k.torus(1.32, 0.07, 0xffc7f5, 0, 1.35, -0.25, { rx: Math.PI / 2 + 0.22, a: 4, b: 20, glow: true });
    lights(k, 0.52, 0.72, 1.95, 0.17);
    pipes(k);
  },
  corona(k, c) {
    k.loft([{ z: -2.1, y0: 0.5, y1: 1.05, w0: 0.85, w1: 0.8 }, { z: -1.3, y0: 0.38, y1: 1.2, w0: 1.05, w1: 0.92, wm: 1.16 }, { z: 0.6, y0: 0.38, y1: 1.12, w0: 1.02, w1: 0.88, wm: 1.1 }, { z: 2.1, y0: 0.42, y1: 0.95, w0: 0.78, w1: 0.66 }], c);
    k.loft([{ z: -1.4, y0: 1.15, y1: 1.7, w0: 0.84, w1: 0.68 }, { z: 0.1, y0: 1.12, y1: 1.72, w0: 0.84, w1: 0.68 }, { z: 0.65, y0: 1.08, y1: 1.16, w0: 0.8, w1: 0.7 }], 0x8d2f6b);
    k.cyl(0.62, 0.55, 0.3, 8, c, 0, 1.9, -0.6);
    for (let i = 0; i < 8; i++) {
      const a = i * 0.785;
      k.cone(0.17, 0.5, 4, c, Math.cos(a) * 0.56, 2.26, -0.6 + Math.sin(a) * 0.56);
      k.ico(0.09, i % 2 ? 0xff5f8a : 0x5fd0ff, Math.cos(a) * 0.56, 2.54, -0.6 + Math.sin(a) * 0.56, { glow: true });
    }
    k.box(0.9, 0.5, 0.12, 0xffffff, 0, 0.78, 2.1);
    for (let i = -2; i <= 2; i++) k.box(0.07, 0.44, 0.16, c, i * 0.17, 0.78, 2.12);
    lights(k, 0.64, 0.8, 2.02, 0.2);
    pipes(k);
  },
};

let _half;
function half() {
  if (_half) return _half;
  const k = new Kit(0), N = 12, H = 3;
  const v = (i, j) => {
    const a = (i / N) * 6.2832, b = (j / H) * 1.5708;
    return [Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b)];
  };
  for (let i = 0; i < N; i++) for (let j = 0; j < H; j++) k.quad(v(i, j), v(i, j + 1), v(i + 1, j + 1), v(i + 1, j), 0xffffff);
  _half = k.solid();
  return _half;
}

const WHEELS = {
  zumbi: { rf: 0.55, rr: 0.72, x: 1.12, zf: 1.4, zr: -1.35, w: 0.5, hub: 0xffffff },
  flecha: { rf: 0.42, rr: 0.5, x: 1.02, zf: 1.3, zr: -1.35, w: 0.42, hub: 0xd9b8ff },
  neon: { rf: 0.46, rr: 0.5, x: 1.02, zf: 1.35, zr: -1.35, w: 0.4, hub: 0x2de2e6, glow: true },
  tacha: { rf: 0.52, rr: 0.52, x: 1.0, zf: 1.32, zr: -1.3, w: 0.42, hub: 0xffd45e },
  magma: { rf: 0.52, rr: 0.56, x: 1.05, zf: 1.3, zr: -1.3, w: 0.44, hub: 0xffa13d, glow: true },
  corona: { rf: 0.5, rr: 0.52, x: 1.02, zf: 1.35, zr: -1.35, w: 0.42, hub: 0xffe58a },
};

export const CAR_MAT = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.38, metalness: 0.08, envMapIntensity: 0.55 });

/** Devuelve un grupo con .body, .wheels y .brake (material de las luces). */
export function buildCar(id, paint = null, shadow = true) {
  const def = CAR[id] || CAR.pipo;
  const color = paint ?? def.color;
  const g = new THREE.Group();
  const k = new Kit(0.02);
  BODY[def.id](k, color);
  const body = k.mesh(shadow, CAR_MAT);
  const brake = new THREE.MeshBasicMaterial({ color: 0xa82a3a });
  const lg = new THREE.BoxGeometry(0.42, 0.18, 0.1);
  for (const s of [-1, 1]) {
    const m = new THREE.Mesh(lg, brake);
    m.position.set(s * 0.62, 0.78, -2.03);
    body.add(m);
  }
  g.add(body);
  const W = WHEELS[def.id] || { rf: 0.48, rr: 0.5, x: 1.0, zf: 1.28, zr: -1.28, w: 0.42, hub: 0xfff6ea };
  const wheels = [];
  for (const [x, z, r, front] of [[-W.x, W.zf, W.rf, 1], [W.x, W.zf, W.rf, 1], [-W.x, W.zr, W.rr, 0], [W.x, W.zr, W.rr, 0]]) {
    const q = new Kit(0.02);
    q.cyl(r, r, W.w, 10, 0x2f2b48, 0, 0, 0, { rz: Math.PI / 2 });
    const side = Math.sign(x);
    q.cyl(r * 0.58, r * 0.58, 0.06, 8, W.hub, side * W.w * 0.5, 0, 0, { rz: Math.PI / 2, glow: W.glow });
    for (let i = 0; i < 3; i++) q.box(0.08, r * 1.0, 0.07, 0x8a84ad, side * (W.w * 0.5 + 0.02), 0, 0, { rx: (i * Math.PI) / 3 });
    const pivot = new THREE.Group();
    pivot.position.set(x, r, z);
    const spin = q.mesh(shadow, CAR_MAT);
    pivot.add(spin);
    g.add(pivot);
    wheels.push({ pivot, spin, r, front });
  }
  if (def.fx?.orbit) {
    g.orbit = new THREE.Group();
    const o = new Kit(0.1);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * 6.283;
      if (def.fx.orbit === 'star') o.ico([0.17, 0.17, 0.17], i % 2 ? 0xfff3a8 : 0xffc7f5, Math.cos(a) * 2.1, 1.5 + (i % 2) * 0.4, Math.sin(a) * 2.1, { glow: true });
      else o.ico([0.16, 0.24, 0.16], [0xff5f8a, 0x5fd0ff, 0x7dffa8, 0xffe58a, 0xc08cff][i], Math.cos(a) * 2.1, 1.6 + (i % 2) * 0.3, Math.sin(a) * 2.1, { glow: true });
    }
    g.orbit.add(o.mesh(false));
    g.add(g.orbit);
  }
  Object.assign(g, { body, wheels, brakeMat: brake, def });
  return g;
}

export function disposeCar(g) {
  g.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
  });
  g.brakeMat.dispose();
}
export { MAT, RED };
