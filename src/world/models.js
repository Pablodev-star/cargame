// Modelos low poly de obstáculos y decoración. Todos miran a +Z y apoyan en y = 0.
import { Kit } from './kit.js';

export const PROP = {
  cone(k) {
    k.box(1.1, 0.14, 1.1, 0xff7a3c, 0, 0.07);
    k.cyl(0.33, 0.44, 0.36, 7, 0xff8a3c, 0, 0.32);
    k.cyl(0.22, 0.33, 0.34, 7, 0xffffff, 0, 0.67);
    k.cyl(0.08, 0.22, 0.46, 7, 0xff8a3c, 0, 1.07);
  },
  tire(k) {
    const o = { rx: Math.PI / 2, b: 9, a: 5 };
    [[0, 0.34, 0], [0.12, 0.98, -0.06], [-0.05, 1.62, 0.05]].forEach(([x, y, z], i) =>
      k.torus(0.72, 0.36, i === 1 ? 0xf4f0ea : 0x4a4666, x, y, z, o));
  },
  barrel(k) {
    k.cyl(0.72, 0.62, 0.55, 9, 0x35b6c9, 0, 0.28);
    k.cyl(0.74, 0.74, 0.5, 9, 0xfff3dc, 0, 0.8);
    k.cyl(0.62, 0.72, 0.55, 9, 0x35b6c9, 0, 1.32);
    k.cyl(0.5, 0.5, 0.08, 9, 0x238a9c, 0, 1.62);
  },
  crate(k) {
    k.box(1.55, 1.55, 1.55, 0xd9a05f, 0, 0.8);
    for (const y of [0.12, 1.48]) for (const s of [-1, 1]) {
      k.box(1.72, 0.24, 0.2, 0xb97b42, 0, y, s * 0.74);
      k.box(0.2, 0.24, 1.72, 0xb97b42, s * 0.74, y, 0);
    }
    for (const a of [-1, 1]) for (const b of [-1, 1]) k.box(0.22, 1.5, 0.22, 0xb97b42, a * 0.74, 0.8, b * 0.74);
  },
  hay(k) {
    k.cyl(1, 1, 1.7, 10, 0xf4cf62, 0, 1, 0, { rz: Math.PI / 2 });
    k.cyl(0.62, 0.62, 1.76, 8, 0xe0b548, 0, 1, 0, { rz: Math.PI / 2 });
    for (const x of [-0.4, 0.4]) k.torus(1.01, 0.05, 0xc8763c, x, 1, 0, { ry: Math.PI / 2, a: 4, b: 10 });
  },
  pot(k) {
    k.cyl(0.72, 0.4, 0.6, 8, 0xe07b4c, 0, 0.3);
    k.cyl(0.45, 0.72, 0.5, 8, 0xf2a65e, 0, 0.85);
    k.cyl(0.55, 0.4, 0.24, 8, 0xe07b4c, 0, 1.22);
  },
  snowball(k) {
    k.ico(1.15, 0xffffff, 0, 1.0, 0, { d: 1 });
  },
  snowman(k) {
    k.ico(0.95, 0xffffff, 0, 0.8, 0, { d: 1 });
    k.ico(0.66, 0xf3f9ff, 0, 1.95, 0, { d: 1 });
    k.cone(0.13, 0.6, 5, 0xff8a3c, 0, 1.98, 0.8, { rx: Math.PI / 2 });
    for (const s of [-1, 1]) k.box(0.13, 0.17, 0.1, 0x3b3557, s * 0.24, 2.15, 0.6);
    k.torus(0.55, 0.15, 0x8d6bf0, 0, 1.45, 0, { rx: Math.PI / 2, b: 8 });
    // Orejeras en lugar de sombrero
    k.torus(0.66, 0.08, 0xff7fa5, 0, 2.02, 0, { b: 8, a: 4 });
    for (const s of [-1, 1]) k.ico(0.26, 0xff7fa5, s * 0.68, 1.98, 0);
  },
  buoy(k) {
    k.cyl(0.85, 0.7, 0.5, 9, 0xff6f6f, 0, 0.3);
    k.cyl(0.5, 0.82, 0.5, 9, 0xffffff, 0, 0.8);
    k.cyl(0.24, 0.45, 0.55, 9, 0xff6f6f, 0, 1.32);
    k.ico(0.24, 0xffe27a, 0, 1.75, 0, { glow: true });
  },
  log(k) {
    k.cyl(0.62, 0.68, 3, 8, 0x8a5d3a, 0, 0.62, 0, { rz: Math.PI / 2 });
    for (const s of [-1, 1]) k.cyl(0.5, 0.5, 0.06, 8, 0xe6bd86, s * 1.52, 0.62, 0, { rz: Math.PI / 2 });
    k.ico([0.5, 0.2, 0.45], 0x6cc45a, 0.4, 1.2, 0);
  },
  balloon(k) {
    k.ico([0.9, 1.1, 0.9], 0xff8fc0, 0, 2.1, 0, { d: 1 });
    k.cone(0.2, 0.28, 5, 0xe86ba0, 0, 0.95, 0);
    k.box(0.05, 0.8, 0.05, 0xffffff, 0, 0.5, 0);
    k.box(0.5, 0.24, 0.5, 0xffe08a, 0, 0.12, 0);
  },
  cheese(k) {
    const h = 1.2, a = [-1.1, 0, 1], b = [1.1, 0, 1], c = [0, 0, -1.3];
    const up = (v) => [v[0], h, v[2]];
    k.tri(up(a), up(b), up(c), 0xffe27a);
    k.quad(a, b, up(b), up(a), 0xffc53d);
    k.quad(b, c, up(c), up(b), 0xffcf57);
    k.quad(c, a, up(a), up(c), 0xffcf57);
    for (const [x, y, r] of [[-0.5, 0.45, 0.22], [0.35, 0.75, 0.28], [0.7, 0.3, 0.15]]) k.cyl(r, r, 0.06, 7, 0xe89c1f, x, y, 1.01, { rx: Math.PI / 2 });
  },
  barrier(k) {
    for (const s of [-1, 1]) k.box(0.16, 1.4, 0.7, 0x3a3766, s * 0.95, 0.7);
    for (let i = 0; i < 5; i++) k.box(0.5, 0.42, 0.16, i % 2 ? 0xffffff : 0xff4fa3, -1 + i * 0.5, 1.1, 0);
    k.box(2.4, 0.2, 0.12, 0xffffff, 0, 0.6);
    for (const s of [-1, 1]) k.ico(0.17, 0xfff06b, s * 0.95, 1.55, 0, { glow: true });
  },
  rock(k, pal) {
    k.ico([1.5, 1.4, 1.35], pal?.rock ?? 0x8c84a8, 0, 0.7, 0, { ry: 0.5 });
    k.ico([0.8, 0.7, 0.8], pal?.rock ?? 0x8c84a8, 1.0, 0.35, 0.5, { ry: 1.7 });
  },
};

export const MOVER = {
  sheep(k) {
    k.ico([1.0, 0.95, 1.35], 0xfffaf0, 0, 1.45, 0, { d: 1 });
    k.taper(0.75, 0.8, 0.75, 0.6, 0.6, 0x5a4a68, 0, 1.75, 1.45);
    k.ico([0.5, 0.3, 0.45], 0xfffaf0, 0, 2.25, 1.35);
    for (const s of [-1, 1]) {
      k.box(0.42, 0.16, 0.24, 0x5a4a68, s * 0.55, 1.95, 1.35, { rz: s * -0.4 });
      k.box(0.14, 0.2, 0.06, 0xffffff, s * 0.18, 1.85, 1.82);
      for (const z of [-0.7, 0.7]) k.box(0.24, 0.8, 0.24, 0x5a4a68, s * 0.5, 0.4, z);
    }
  },
  tumbleweed(k) {
    for (let i = 0; i < 4; i++) k.torus(1.1, 0.09, i % 2 ? 0xc99355 : 0xa9763f, 0, 1.3, 0, { rx: i * 0.8, ry: i * 1.1, a: 3, b: 8 });
    k.ico(0.7, 0xb98548, 0, 1.3, 0);
  },
  roller(k, pal) {
    k.ico(1.9, pal?.rock ?? 0x9a8f7a, 0, 1.75, 0, { d: 1 });
  },
  crab(k) {
    k.ico([1.3, 0.62, 0.9], 0xff6b4a, 0, 0.95, 0, { d: 1 });
    for (const s of [-1, 1]) {
      for (let i = 0; i < 3; i++) k.box(0.9, 0.16, 0.18, 0xe0523a, s * 1.35, 0.55, -0.5 + i * 0.45, { rz: s * -0.5 });
      k.box(0.1, 0.5, 0.1, 0xe0523a, s * 0.3, 1.6, 0.5);
      k.ico(0.2, 0xffffff, s * 0.3, 1.95, 0.5);
      k.box(0.1, 0.12, 0.05, 0x3b3557, s * 0.3, 1.95, 0.69);
      k.ico([0.5, 0.42, 0.3], 0xff7f5c, s * 1.3, 1.45, 0.9);
    }
  },
  gate(k) {
    k.box(3.4, 1.3, 0.5, 0xfff06b, 0, 1.05);
    for (let i = 0; i < 4; i++) k.box(0.45, 1.34, 0.54, 0x3a3766, -1.25 + i * 0.83, 1.05, 0, { rz: 0 });
    for (const s of [-1, 1]) {
      k.cyl(0.3, 0.3, 0.3, 8, 0x3a3766, s * 1.2, 0.3, 0, { rx: Math.PI / 2 });
      k.ico(0.24, 0xff4fa3, s * 1.5, 1.95, 0, { glow: true });
    }
  },
  geyser(k, pal) {
    k.cyl(1.2, 2.1, 0.45, 9, pal?.rock ?? 0x6d4a4f, 0, 0.16);
    k.cyl(0.95, 0.95, 0.1, 9, pal?.liquid ?? 0xff5a1f, 0, 0.36, 0, { glow: true });
  },
};

const blob = (k, r, col, x, y, z) => k.ico(r, col, x, y, z, { d: 1 });

export const DECOR = {
  tree(k) {
    k.cyl(0.3, 0.45, 2.4, 6, 0xa9744f, 0, 1.2);
    blob(k, [2, 1.7, 2], 0x5fbf57, 0, 3.6, 0);
    blob(k, [1.4, 1.2, 1.4], 0x7dd668, 0.6, 5, 0.3);
  },
  birch(k) {
    k.cyl(0.22, 0.3, 3.6, 6, 0xfff6ea, 0, 1.8);
    for (const y of [0.9, 1.9, 2.7]) k.box(0.5, 0.12, 0.5, 0x6b5b73, 0, y, 0);
    blob(k, [1.4, 2.1, 1.4], 0xf6c453, 0, 4.9, 0);
  },
  bush(k) {
    blob(k, [1.2, 0.9, 1.1], 0x67c65a, 0, 0.6, 0);
    blob(k, [0.8, 0.7, 0.8], 0x82d970, 0.9, 0.5, 0.3);
    for (const [x, y, z] of [[0.3, 1.3, 0.5], [-0.6, 1, 0.6], [1.1, 1, 0.7]]) k.ico(0.17, 0xff8fb8, x, y, z);
  },
  flowers(k) {
    const c = [0xff8fb8, 0xffd45e, 0xffffff, 0xa98bff];
    for (let i = 0; i < 7; i++) {
      const a = i * 2.4, r = 0.5 + (i % 3) * 0.55, x = Math.cos(a) * r, z = Math.sin(a) * r;
      k.box(0.07, 0.6, 0.07, 0x5bb350, x, 0.3, z);
      k.ico([0.26, 0.16, 0.26], c[i % 4], x, 0.66, z);
    }
  },
  barn(k) {
    k.box(6, 4, 7, 0xe8695a, 0, 2);
    k.taper(6.8, 2.6, 7.8, 0.6, 7.8, 0xfff3dc, 0, 5.3);
    k.box(2.4, 2.8, 0.2, 0xfff3dc, 0, 1.4, 3.55);
    k.box(1.9, 2.4, 0.24, 0xa94a42, 0, 1.2, 3.58);
    k.cyl(1.4, 1.4, 7, 8, 0xdfe6f0, 5, 3.5, -1);
    k.cone(1.7, 1.6, 8, 0x6d8bd6, 5, 7.8, -1);
  },
  windmill(k) {
    k.cyl(1.3, 2.1, 8, 7, 0xfff3dc, 0, 4);
    k.cone(1.8, 1.9, 7, 0xe8695a, 0, 8.9);
    k.box(1.1, 2, 0.2, 0xa9744f, 0, 1, 1.95);
    k.cyl(0.3, 0.3, 0.8, 6, 0xa9744f, 0, 7.6, 1.6, { rx: Math.PI / 2 });
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2 + 0.4;
      k.box(0.95, 4.4, 0.1, 0xffffff, -Math.sin(a) * 2.6, 7.6 + Math.cos(a) * 2.6, 2.05, { rz: a });
    }
  },
  cactus(k) {
    k.cyl(0.55, 0.65, 4, 7, 0x4fae72, 0, 2);
    k.ico(0.55, 0x4fae72, 0, 4, 0);
    for (const [s, y] of [[1, 1.7], [-1, 2.4]]) {
      k.cyl(0.32, 0.32, 1.2, 6, 0x5cc081, s * 0.95, y, 0, { rz: Math.PI / 2 });
      k.cyl(0.32, 0.32, 1.5, 6, 0x5cc081, s * 1.45, y + 0.7, 0);
    }
    k.ico(0.28, 0xff7fa5, 0, 4.6, 0);
  },
  mesa(k, p) {
    k.cyl(3.4, 4.6, 5, 8, p.rock, 0, 2.4);
    k.cyl(3.2, 3.4, 1.4, 8, p.high, 0, 5.6);
    k.cyl(2.7, 3.1, 1.6, 8, p.rock, 0, 7);
    k.cyl(2.6, 2.7, 0.5, 8, p.ground[2], 0, 8);
  },
  adobe(k) {
    k.taper(5, 3.6, 5, 4.6, 4.6, 0xf6d3a0, 0, 1.8);
    k.box(5, 0.5, 5, 0xe9b97e, 0, 3.7);
    k.taper(3, 2.2, 3, 2.7, 2.7, 0xffe3b8, -0.7, 5, -0.6);
    k.box(1.2, 2, 0.2, 0x2fb5a8, 0.5, 1, 2.45);
    k.box(0.9, 0.9, 0.2, 0xffd98a, -1.4, 2.1, 2.42, { glow: true });
    for (const x of [-1.8, -0.6, 0.6, 1.8]) k.cyl(0.13, 0.13, 0.8, 5, 0x8a5a3c, x, 3.2, 2.6, { rx: Math.PI / 2 });
    k.box(3.2, 0.1, 1.7, 0xe8633a, 0.4, 2.7, 3.2, { rx: 0.25 });
  },
  arch(k, p) {
    k.taper(2.6, 7, 2.6, 2, 2, p.rock, -4, 3.5);
    k.taper(3, 7, 3, 2, 2, p.rock, 4, 3.5);
    k.box(10.5, 2, 2.6, p.high, 0, 7.7);
  },
  rockpile(k, p) {
    k.ico([1.7, 1.4, 1.5], p.rock, 0, 0.7, 0, { ry: 0.4 });
    k.ico([1, 0.9, 1.1], p.rock, 1.6, 0.4, 0.6, { ry: 1.3 });
    k.ico([0.7, 0.6, 0.6], p.rock, -1.1, 0.3, 1.1, { ry: 2.1 });
  },
  spire(k, p) {
    k.cone(1.8, 8, 5, p.rock, 0, 4, 0, { rz: 0.08 });
    k.cone(1.1, 5, 5, p.high, 1.6, 2.5, 0.6, { rz: -0.2 });
    k.cone(0.45, 2, 5, p.liquid2, -0.4, 5.6, 0.6, { glow: true });
  },
  crystal(k) {
    for (const [x, h, r, a] of [[0, 4, 0.7, 0], [0.9, 2.8, 0.5, -0.4], [-0.8, 2.4, 0.45, 0.45]]) k.cone(r, h, 5, 0xffa14a, x, h / 2, 0, { rz: a, glow: true, jit: 0.2 });
  },
  charred(k) {
    k.cyl(0.2, 0.5, 4, 5, 0x3a2b3d, 0, 2);
    for (const [y, a, l] of [[2.6, 0.9, 1.8], [3.3, -0.8, 1.5], [2, -1.1, 1.3]]) k.cyl(0.08, 0.17, l, 4, 0x3a2b3d, Math.sin(-a) * l * 0.5, y + 0.4, 0, { rz: a });
  },
  fumarole(k, p) {
    k.cyl(1.4, 3.4, 3.4, 8, p.rock, 0, 1.6);
    k.cyl(1.15, 1.15, 0.2, 8, p.liquid2, 0, 3.32, 0, { glow: true });
  },
  pine(k) {
    k.cyl(0.32, 0.42, 1.6, 6, 0x8a5a44, 0, 0.8);
    [[2.1, 2.4, 2.2], [1.65, 2.2, 3.6], [1.1, 2, 4.9]].forEach(([r, h, y]) => {
      k.cone(r, h, 7, 0x4aa38f, 0, y);
      k.cone(r * 0.72, h * 0.72, 7, 0xffffff, 0, y + h * 0.17);
    });
  },
  igloo(k) {
    k.geo(domeGeo(), 0xf6fbff, 0, 0, 0, { s: 3 });
    k.cyl(1.2, 1.2, 1.8, 8, 0xe1eefb, 0, 0.5, 3, { rx: Math.PI / 2 });
    k.cyl(0.85, 0.85, 0.1, 8, 0xffd27a, 0, 0.6, 3.92, { rx: Math.PI / 2, glow: true });
  },
  cabin(k) {
    k.box(5, 3, 5.6, 0xb9764f, 0, 1.5);
    k.taper(6.4, 3.4, 6.6, 0.4, 6.6, 0xffffff, 0, 4.6);
    for (const s of [-1, 1]) k.box(0.95, 1, 0.12, 0xffd27a, s * 1.35, 1.7, 2.82, { glow: true });
    k.box(1.1, 2.1, 0.14, 0x4aa8ff, 0, 1.05, 2.82);
    k.box(0.9, 2.4, 0.9, 0x8c9cc0, 1.6, 5.2, -1);
  },
  icecrystal(k) {
    for (const [x, h, r, a] of [[0, 4.2, 0.8, 0.1], [1.1, 2.9, 0.55, -0.35], [-0.9, 2.3, 0.5, 0.5]]) k.cone(r, h, 5, 0x9fe4ff, x, h / 2, 0, { rz: a, jit: 0.12 });
  },
  palm(k) {
    let x = 0, y = 0;
    for (let i = 0; i < 5; i++) {
      k.cyl(0.24 - i * 0.02, 0.32 - i * 0.02, 1.4, 6, i % 2 ? 0xc99360 : 0xb57f4e, x, y + 0.65, 0, { rz: -0.07 * i });
      y += 1.28;
      x += 0.09 * i;
    }
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * 6.283, c = Math.cos(a), s = Math.sin(a), col = i % 2 ? 0x43b86a : 0x5fd07a;
      const p0 = [x, y + 0.1, 0], w = 0.62;
      const mid = [x + c * 1.7, y + 0.65, s * 1.7], end = [x + c * 3.3, y - 0.7, s * 3.3];
      const l = [mid[0] - s * w, mid[1] - 0.25, mid[2] + c * w], r = [mid[0] + s * w, mid[1] - 0.25, mid[2] - c * w];
      for (const [q, t] of [[l, 1], [r, -1]]) {
        t > 0 ? k.tri(p0, q, mid, col) : k.tri(p0, mid, q, col);
        t > 0 ? k.tri(mid, q, end, col) : k.tri(mid, end, q, col);
        t > 0 ? k.tri(p0, mid, q, 0x37995a) : k.tri(p0, q, mid, 0x37995a);
        t > 0 ? k.tri(mid, end, q, 0x37995a) : k.tri(mid, q, end, 0x37995a);
      }
    }
    for (const [a, b] of [[0.3, 0.2], [-0.25, 0.25], [0, -0.32]]) k.ico(0.28, 0x8a5a3c, x + a, y - 0.15, b);
  },
  umbrella(k) {
    k.cyl(0.09, 0.09, 3, 5, 0xffffff, 0, 1.5);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * 6.283, b = ((i + 1) / 8) * 6.283, R = 2;
      const A = [Math.cos(a) * R, 2.7, Math.sin(a) * R], B = [Math.cos(b) * R, 2.7, Math.sin(b) * R], T = [0, 3.5, 0];
      k.tri(A, T, B, i % 2 ? 0xff6f6f : 0xffffff);
      k.tri(A, B, T, i % 2 ? 0xd95a5a : 0xe8e8f0);
    }
    k.box(1.1, 0.24, 2.4, 0x35b6c9, 1.5, 0.3, 0.4);
    k.box(1.1, 0.2, 1, 0x35b6c9, 1.5, 0.62, -0.85, { rx: 0.75 });
  },
  beachhut(k) {
    for (const a of [-1, 1]) for (const b of [-1, 1]) k.cyl(0.16, 0.16, 1.6, 5, 0xb57f4e, a * 1.7, 0.8, b * 1.7);
    k.box(4.2, 2.4, 4.2, 0xffd45e, 0, 2.7);
    k.taper(5.6, 2, 5.6, 0.6, 0.6, 0xff8f6b, 0, 4.9);
    k.box(1, 1.8, 0.14, 0xffffff, 0, 2.5, 2.1);
    k.torus(0.42, 0.13, 0xff6f6f, 1.45, 2.8, 2.15, { b: 8 });
  },
  sailboat(k) {
    k.loft([{ z: -2.4, y0: 0, y1: 1, w0: 0.7, w1: 1.2 }, { z: 1, y0: 0, y1: 1.1, w0: 0.7, w1: 1.2 }, { z: 3, y0: 0.5, y1: 1.3, w0: 0.08, w1: 0.12 }], 0xffffff, { top: 0xc99360 });
    k.cyl(0.09, 0.09, 6, 5, 0xc99360, 0, 3.6, 0.3);
    k.tri([0, 1.7, 0.1], [0, 6.4, 0.2], [0, 1.7, -2.4], 0xff6f6f);
    k.tri([0, 1.7, 0.1], [0, 1.7, -2.4], [0, 6.4, 0.2], 0xff6f6f);
    k.tri([0, 1.9, 0.6], [0, 5.6, 0.5], [0, 1.9, 2.6], 0xffffff);
    k.tri([0, 1.9, 0.6], [0, 1.9, 2.6], [0, 5.6, 0.5], 0xffffff);
  },
  jungletree(k) {
    k.cyl(0.5, 0.95, 6, 7, 0x8a6240, 0, 3);
    blob(k, [3.2, 1.3, 3.2], 0x2f9a57, 0, 6.4, 0);
    blob(k, [2.3, 1.1, 2.3], 0x46b568, 0.6, 7.6, 0.4);
    for (const [x, z, l] of [[2, 1, 2.6], [-1.9, 0.6, 3.2], [0.4, -2.2, 2.2]]) k.box(0.09, l, 0.09, 0x4fbf6a, x, 6 - l / 2, z);
  },
  fern(k) {
    for (let i = 0; i < 7; i++) {
      const a = i * 0.9, c = Math.cos(a), s = Math.sin(a), col = i % 2 ? 0x4fc46d : 0x37a257;
      const m = [c * 0.9, 1.2, s * 0.9], e = [c * 1.9, 0.5, s * 1.9], l = [m[0] - s * 0.4, 1, m[2] + c * 0.4], r = [m[0] + s * 0.4, 1, m[2] - c * 0.4];
      for (const [q, w] of [[l, r], [r, l]]) {
        k.tri([0, 0, 0], q, w, col);
        k.tri(q, e, w, col);
      }
    }
  },
  mushroom(k) {
    k.cyl(0.3, 0.45, 1.6, 6, 0xfff3dc, 0, 0.8);
    k.geo(domeGeo(), 0x9a6bf0, 0, 1.4, 0, { s: [1.5, 1.1, 1.5] });
    for (const [x, z] of [[0.7, 0.6], [-0.7, 0.5], [0, -0.9]]) k.ico(0.2, 0x8dffcf, x, 2.1, z, { glow: true });
  },
  ruin(k) {
    for (const [x, h] of [[-2.2, 5], [2.2, 3.2]]) {
      k.box(1.7, 0.6, 1.7, 0x9aa58c, x, 0.3);
      for (let i = 0; i < h; i++) k.cyl(0.6, 0.62, 0.92, 7, i % 2 ? 0xaab59a : 0x97a288, x, 1.05 + i * 0.94, 0);
    }
    k.box(1.7, 0.6, 1.7, 0x9aa58c, -2.2, 5.9);
    k.ico([0.9, 0.4, 0.9], 0x4fbf6a, -2.2, 6.3, 0);
  },
  totem(k) {
    const c = [0xf2c14e, 0x2fae6a, 0xe8633a];
    for (let i = 0; i < 3; i++) {
      const y = 1 + i * 1.9;
      k.box(1.7, 1.8, 1.7, c[i], 0, y);
      for (const s of [-1, 1]) k.box(0.36, 0.36, 0.1, 0xfff3dc, s * 0.42, y + 0.3, 0.88);
      k.box(0.9, 0.22, 0.1, 0x3b2b3d, 0, y - 0.4, 0.88);
    }
    for (const s of [-1, 1]) k.box(1.5, 0.6, 0.3, 0xf2c14e, s * 1.4, 3.1, 0, { rz: s * 0.35 });
  },
  block(k) {
    tower(k, 7, 13, 7, 0x5f5a9a, 0x2de2e6);
  },
  tower(k) {
    tower(k, 6, 24, 6, 0x4e4a88, 0xffd76b);
    k.cyl(0.1, 0.2, 5, 5, 0x3a3766, 0, 27);
    k.ico(0.4, 0xff4fa3, 0, 29.6, 0, { glow: true });
  },
  shop(k) {
    k.box(6.4, 4, 5, 0x7b6fc0, 0, 2);
    k.box(6.8, 0.4, 5.4, 0x3a3766, 0, 4.1);
    k.box(4.6, 1.8, 0.1, 0xffe9a8, 0, 1.5, 2.54, { glow: true });
    for (let i = 0; i < 6; i++) k.box(1.1, 0.16, 1.4, i % 2 ? 0xff4fa3 : 0xffffff, -2.75 + i * 1.1, 2.8, 3.1, { rx: 0.35 });
    k.box(3.4, 1.1, 0.3, 0x2de2e6, 0, 5.1, 2.2, { glow: true });
    k.box(3.0, 0.7, 0.34, 0x3a3766, 0, 5.1, 2.22);
  },
  lamp(k) {
    k.cyl(0.13, 0.2, 5.6, 5, 0x3a3766, 0, 2.8);
    k.box(0.18, 0.18, 1.9, 0x3a3766, 0, 5.6, 0.8);
    k.box(0.5, 0.18, 0.9, 0xfff3c0, 0, 5.48, 1.5, { glow: true });
  },
  neontree(k) {
    k.box(1.6, 0.8, 1.6, 0x3a3766, 0, 0.4);
    k.cyl(0.16, 0.22, 2, 5, 0x6d5a8a, 0, 1.7);
    blob(k, [1.4, 1.5, 1.4], 0x4fd6b0, 0, 3.6, 0);
  },
  cloudtree(k) {
    k.cyl(0.24, 0.4, 2.6, 6, 0xd9a6c8, 0, 1.3);
    blob(k, [1.8, 1.2, 1.6], 0xffffff, 0, 3.4, 0);
    blob(k, [1.2, 1, 1.1], 0xffe6f3, 1.1, 4.1, 0.2);
    blob(k, [1, 0.8, 1], 0xf3ecff, -1.1, 3.9, 0.3);
  },
  skyarch(k) {
    const c = [0xff8fb8, 0xffd45e, 0x7de0a5, 0x7fb8ff];
    c.forEach((q, i) => k.torus(5 - i * 0.55, 0.3, q, 0, 0, 0, { arc: Math.PI, a: 4, b: 12 }));
    for (const s of [-1, 1]) blob(k, [1.7, 1, 1.3], 0xffffff, s * 4.2, 0.3, 0);
  },
  temple(k) {
    k.box(7, 0.6, 7, 0xfff6ff, 0, 0.3);
    k.box(6, 0.6, 6, 0xf0e4ff, 0, 0.9);
    for (const a of [-1, 1]) for (const b of [-1, 1]) k.cyl(0.36, 0.42, 3.6, 7, 0xffffff, a * 2.3, 3, b * 2.3);
    k.cone(4.7, 2.2, 4, 0xa07bf0, 0, 5.9, 0, { ry: Math.PI / 4 });
    k.ico(0.7, 0xffe08a, 0, 2.3, 0, { glow: true });
  },
  crater(k, p) {
    k.torus(3, 0.9, p.rock, 0, 0.1, 0, { rx: Math.PI / 2, a: 5, b: 11 });
    k.cyl(2.8, 2.8, 0.1, 11, p.dirt, 0, 0.2);
  },
  dome(k) {
    k.cyl(3.6, 3.8, 0.9, 10, 0xf4f0ff, 0, 0.4);
    k.geo(domeGeo(), 0xa7f3e0, 0, 0.8, 0, { s: 3.3, jit: 0.08 });
    k.box(1.5, 1.8, 1.4, 0xf4f0ff, 0, 0.9, 3.5);
    k.box(0.9, 1.2, 0.1, 0x8dffcf, 0, 0.9, 4.22, { glow: true });
    k.cyl(0.07, 0.07, 3, 4, 0x6d66a0, 0, 5.4, 0);
    k.ico(0.28, 0xff8fb8, 0, 6.9, 0, { glow: true });
  },
  antenna(k) {
    k.cyl(0.2, 0.6, 3.6, 6, 0x6d66a0, 0, 1.8);
    k.geo(domeGeo(), 0xf4f0ff, 0, 5.6, 0.4, { s: [2.2, -1.2, 2.2], rx: 0.7 });
    k.geo(domeGeo(), 0xd7cff5, 0, 5.62, 0.4, { s: [2.15, -1.15, 2.15], rx: 0.7 });
    k.cyl(0.07, 0.07, 1.7, 4, 0x6d66a0, 0, 5.5, 1.1, { rx: 0.7 });
  },
  cheeserock(k) {
    k.taper(3.4, 2.6, 3, 2.5, 2.2, 0xffd75e, 0, 1.2);
    for (const [x, y, r] of [[-0.8, 1.2, 0.42], [0.6, 1.7, 0.3], [0.9, 0.7, 0.36]]) k.cyl(r, r, 0.08, 7, 0xdf9f2d, x, y, 1.5 - y * 0.13, { rx: Math.PI / 2 - 0.15 });
  },
  stand(k, p) {
    // Grada junto a la salida
    const c = [0xff8fb8, 0xffd45e, 0x7fb8ff, 0x7de0a5, 0xffffff, 0xff9f43];
    for (let r = 0; r < 4; r++) {
      k.box(16, 0.9 + r * 0.9, 1.5, r % 2 ? 0xf4f0ea : 0xe2dbe8, 0, (0.9 + r * 0.9) / 2, -r * 1.5);
      for (let q = 0; q < 11; q++) if ((q * 7 + r * 5) % 6) {
        const x = -7 + q * 1.4, y = 0.9 + r * 0.9;
        k.box(0.62, 0.8, 0.45, c[(q * 3 + r) % 6], x, y + 0.4, -r * 1.5);
        k.ico(0.27, [0xf7c9a4, 0xb97b52, 0xe8b088][(q + r) % 3], x, y + 1.02, -r * 1.5);
      }
    }
    for (const x of [-7.6, 7.6]) k.box(0.3, 8, 0.3, p.post, x, 4, -5.6);
    k.box(17, 0.3, 7.4, p.curbA, 0, 7.8, -3, { rx: 0.14 });
  },
};

let _dome;
function domeGeo() {
  if (_dome) return _dome;
  const k = new Kit(0);
  const N = 10, M = 3;
  const v = (i, j) => {
    const a = (i / N) * 6.2832, b = (j / M) * 1.5708;
    return [Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b)];
  };
  for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) k.quad(v(i, j), v(i, j + 1), v(i + 1, j + 1), v(i + 1, j), 0xffffff);
  _dome = k.solid();
  return _dome;
}

function tower(k, w, h, d, col, win) {
  k.box(w, h, d, col, 0, h / 2);
  k.box(w + 0.5, 0.6, d + 0.5, 0x3a3766, 0, h + 0.2);
  for (let y = 2; y < h - 1; y += 2.4) for (let q = -1; q <= 1; q++) {
    if ((Math.round(y * 3) + q * 5) % 4 === 0) continue;
    for (const s of [-1, 1]) {
      k.box(1.1, 1.2, 0.08, win, q * w * 0.3, y, s * d * 0.503, { glow: true, jit: 0.15 });
      k.box(0.08, 1.2, 1.1, win, s * w * 0.503, y, q * d * 0.3, { glow: true, jit: 0.15 });
    }
  }
}

/** Qué se planta en cada bioma: [modelo, cantidad, separación mínima de la valla, escala mín, máx]. */
export const PLANTING = {
  meadow: [['tree', 210, 3, 0.8, 1.6], ['birch', 90, 3, 0.8, 1.5], ['bush', 110, 1.6, 0.7, 1.3], ['flowers', 190, 1, 0.8, 1.5], ['barn', 5, 12, 1, 1.3], ['windmill', 5, 9, 1, 1.5]],
  desert: [['cactus', 150, 2, 0.7, 1.5], ['mesa', 26, 12, 1, 2.8], ['adobe', 34, 6, 0.9, 1.3], ['arch', 7, 9, 1, 1.9], ['rockpile', 110, 2, 0.6, 1.6]],
  volcano: [['spire', 120, 4, 0.7, 2.1], ['crystal', 80, 2, 0.6, 1.4], ['charred', 110, 2, 0.8, 1.5], ['fumarole', 18, 9, 1, 2.2], ['rockpile', 110, 2, 0.6, 1.7]],
  snow: [['pine', 270, 3, 0.8, 1.8], ['cabin', 9, 9, 1, 1.4], ['igloo', 8, 7, 0.9, 1.2], ['icecrystal', 50, 3, 0.6, 1.6], ['rockpile', 45, 3, 0.7, 1.6]],
  coast: [['palm', 210, 2.4, 0.8, 1.4], ['umbrella', 44, 2.4, 0.9, 1.1], ['beachhut', 13, 7, 1, 1.3], ['bush', 80, 2, 0.7, 1.2], ['rockpile', 50, 2.5, 0.6, 1.5], ['sailboat', 16, 26, 1, 1.7]],
  jungle: [['jungletree', 230, 4, 0.8, 1.6], ['fern', 230, 1.2, 0.8, 1.6], ['mushroom', 70, 2, 0.7, 2], ['ruin', 14, 6, 0.9, 1.5], ['totem', 12, 4, 0.8, 1.3], ['palm', 60, 3, 0.8, 1.3]],
  city: [['block', 90, 7, 0.8, 1.4], ['tower', 48, 13, 0.9, 1.6], ['shop', 44, 5.5, 0.9, 1.15], ['neontree', 90, 1.8, 0.7, 1.2]],
  sky: [['cloudtree', 160, 2.6, 0.7, 1.5], ['skyarch', 9, 6, 0.8, 1.4], ['temple', 8, 7, 0.9, 1.2], ['flowers', 150, 1, 0.8, 1.6], ['bush', 60, 2, 0.7, 1.2]],
  moon: [['crater', 80, 5, 0.6, 2.2], ['cheeserock', 90, 3, 0.6, 1.9], ['dome', 12, 7, 0.9, 1.4], ['antenna', 14, 5, 0.9, 1.6], ['rockpile', 60, 2, 0.5, 1.4]],
};
