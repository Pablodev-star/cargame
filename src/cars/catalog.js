// Catálogo: modelos inventados. Las diferencias son solo estéticas.
// bg = color del expositor · fx.trail = estela · fx.puff = partículas del escape · fx.orbit = adornos que giran
export const CARS = [
  { id: 'pipo', name: 'Pipo', price: 0, color: 0xff7f6b, bg: 0x2fb7a6, desc: 'Redondo, simpático y siempre listo.' },
  { id: 'tacha', name: 'Tacha', price: 0, color: 0x4fb6e8, bg: 0xffc21f, desc: 'Camioneta de reparto con mucho carácter.' },
  { id: 'zumbi', name: 'Zumbi', price: 0, color: 0xffc23d, bg: 0x3a86ff, desc: 'Un buggy que bota con cada bache.' },
  { id: 'gajo', name: 'Gajo', price: 220, color: 0xff9f2e, bg: 0x1f9d76, desc: 'Media naranja con ruedas. Vitamina pura.' },
  { id: 'tostadin', name: 'Tostadín', price: 300, color: 0xcfd6e6, bg: 0xff6b4a, desc: 'Las tostadas saltan contigo.' },
  { id: 'flecha', name: 'Lilaflecha', price: 420, color: 0x9a6bf0, bg: 0xffd23d, desc: 'Bajo, afilado y con una estela lila.', fx: { trail: [0xd9b8ff, 0x9a6bf0], width: 0.45 } },
  { id: 'banerola', name: 'Bañerola', price: 520, color: 0xffffff, bg: 0xff7fb0, desc: 'Deja un rastro de burbujas.', fx: { puff: 'bubble' } },
  { id: 'sandia', name: 'Sandión', price: 600, color: 0x3fae62, bg: 0xff5468, desc: 'Fresco por dentro y por fuera.', fx: { puff: 'seed' } },
  { id: 'caracolo', name: 'Caracolo', price: 680, color: 0xf2a65e, bg: 0x3f8f6b, desc: 'Nadie dijo que un caracol fuera lento.', fx: { trail: [0xb8ff9e, 0x6fe08a], width: 0.9, low: true } },
  { id: 'tetera', name: 'Teterín', price: 760, color: 0x3bbfae, bg: 0xffb03a, desc: 'Siempre a punto de hervir.', fx: { puff: 'steam' } },
  { id: 'pinchos', name: 'Púas', price: 860, color: 0x5a5a8c, bg: 0xff7a3d, desc: 'Un erizo con motor y mal genio.', fx: { puff: 'flame' } },
  { id: 'sub', name: 'Submaseco', price: 980, color: 0xffd23d, bg: 0x1c7fd6, desc: 'Se perdió buscando el mar.', fx: { puff: 'bubble' } },
  { id: 'vagoneta', name: 'Gemoneta', price: 1100, color: 0x8a6a5a, bg: 0x2a4b7c, desc: 'Cargada de cristales que brillan.', fx: { puff: 'spark', glow: 0x7df0e0 } },
  { id: 'nube', name: 'Nimbo', price: 1300, color: 0xffffff, bg: 0x54b4ff, desc: 'Una nube con arcoíris incluido.', fx: { trail: [0xff8fb8, 0xffd45e, 0x7de0a5, 0x7fb8ff, 0xb48cff], width: 0.95 } },
  { id: 'cohete', name: 'Petardín', price: 1500, color: 0xff5f5f, bg: 0x1f3a78, desc: 'Cohete casero. No vuela, pero lo intenta.', fx: { puff: 'fire', trail: [0xffd45e, 0xff7a2e], width: 0.4 } },
  { id: 'neon', name: 'Neón Cero', price: 1700, color: 0x2c2850, bg: 0x171a3d, desc: 'Dos líneas de luz en la oscuridad.', fx: { twin: [0x2de2e6, 0x2de2e6, 0xff4fa3], glow: 0x2de2e6 } },
  { id: 'dragon', name: 'Chispagón', price: 1950, color: 0x46c48a, bg: 0xf4583c, desc: 'Dragón pequeño, fuego grande.', fx: { puff: 'fire' } },
  { id: 'magma', name: 'Magmático', price: 2200, color: 0x3a2b3d, bg: 0xf2a02c, desc: 'Roca con lava en las grietas.', fx: { puff: 'ember', trail: [0xffb52e, 0xff5a1f], width: 0.6, glow: 0xff7a2e } },
  { id: 'escarcha', name: 'Escarchel', price: 2400, color: 0xa8e6ff, bg: 0x2a63c9, desc: 'Tallado en hielo que nunca se derrite.', fx: { puff: 'frost', trail: [0xffffff, 0xa8e6ff], width: 0.7 } },
  { id: 'galaxia', name: 'Medianoche', price: 2900, color: 0x3a2a86, bg: 0x101a4a, desc: 'Lleva sus propias estrellas en órbita.', fx: { orbit: 'star', trail: [0xffc7f5, 0x9a7bff, 0x4a6bff], width: 0.8, glow: 0x9a7bff } },
  { id: 'corona', name: 'Majestuoso', price: 3800, color: 0xffcf3d, bg: 0xc4213f, desc: 'Para quien ya lo ha ganado todo.', fx: { puff: 'gold', trail: [0xfff3b0, 0xffcf3d], width: 0.7, orbit: 'gem' } },
];
export const CAR = Object.fromEntries(CARS.map((c) => [c.id, c]));
export const PAINTS = [null, 0xff6b6b, 0xffb03d, 0x57cf7d, 0x3fb8e8, 0x8d6bf0, 0xff7fc0, 0xf6f2ff, 0x3b3766];
