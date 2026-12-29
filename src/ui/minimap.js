// Minimapa que se va descubriendo al circular. Los atajos solo aparecen si los encuentras.
export class MiniMap {
  constructor(canvas, L, known) {
    this.c = canvas;
    this.L = L;
    const m = L.main;
    this.seen = new Uint8Array(m.n).fill(known ? 1 : 0);
    this.cuts = L.shortcuts.map(() => new Uint8Array(200));
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (let i = 0; i < m.n; i++) {
      x0 = Math.min(x0, m.x[i]);
      x1 = Math.max(x1, m.x[i]);
      z0 = Math.min(z0, m.z[i]);
      z1 = Math.max(z1, m.z[i]);
    }
    const d = Math.min(2, devicePixelRatio || 1), s = (canvas.clientWidth || 130) * d;
    canvas.width = canvas.height = s;
    this.d = d;
    this.k = (s * 0.84) / Math.max(x1 - x0, z1 - z0);
    this.ox = s / 2 - ((x0 + x1) / 2) * this.k;
    this.oz = s / 2 - ((z0 + z1) / 2) * this.k;
  }
  reveal(car) {
    const m = this.L.main;
    if (car.onCut >= 0) {
      const a = this.cuts[car.onCut];
      for (let q = -3; q <= 5; q++) if (car.cutMi + q >= 0) a[car.cutMi + q] = 1;
      return;
    }
    for (let q = -10; q <= 14; q++) this.seen[m.idx(car.mi + q)] = 1;
  }
  path(r, seen) {
    const x = this.c.getContext('2d');
    x.beginPath();
    let pen = false;
    for (let i = 0; i <= (r.closed ? r.n : r.n - 1); i++) {
      const j = r.idx(i);
      if (!seen[j]) {
        pen = false;
        continue;
      }
      const X = r.x[j] * this.k + this.ox, Z = r.z[j] * this.k + this.oz;
      pen ? x.lineTo(X, Z) : x.moveTo(X, Z);
      pen = true;
    }
    return x;
  }
  draw(cars, me, colors) {
    const x = this.c.getContext('2d'), d = this.d;
    x.clearRect(0, 0, this.c.width, this.c.height);
    x.lineJoin = x.lineCap = 'round';
    for (const [w, c, c2] of [[10, '#141b34', '#141b34'], [5.5, '#ffffff', '#ffcc00']]) {
      this.L.shortcuts.forEach((sc, k) => {
        this.path(sc.ribbon, this.cuts[k]);
        x.lineWidth = (w - 1.5) * d;
        x.strokeStyle = c2;
        x.stroke();
      });
      this.path(this.L.main, this.seen);
      x.lineWidth = w * d;
      x.strokeStyle = c;
      x.stroke();
    }
    const m = this.L.main, sx = m.x[0] * this.k + this.ox, sz = m.z[0] * this.k + this.oz;
    x.lineWidth = 3 * d;
    x.strokeStyle = '#ff4a2e';
    x.beginPath();
    x.moveTo(sx + m.tz[0] * 5 * d, sz - m.tx[0] * 5 * d);
    x.lineTo(sx - m.tz[0] * 5 * d, sz + m.tx[0] * 5 * d);
    x.stroke();
    for (const c of [...cars].sort((a) => (a === me ? 1 : -1))) {
      const mine = c === me;
      x.beginPath();
      x.arc(c.x * this.k + this.ox, c.z * this.k + this.oz, (mine ? 5.5 : 3.4) * d, 0, 7);
      x.fillStyle = colors(c);
      x.fill();
      x.lineWidth = (mine ? 2.5 : 1.4) * d;
      x.strokeStyle = mine ? '#fff' : '#141b34';
      x.stroke();
    }
  }
}

/** Dibujo del circuito para las tarjetas. Admite la forma compacta guardada. */
export function shapeOf(L) {
  const m = L.main, out = [];
  for (let i = 0; i < m.n; i += 6) out.push(Math.round(m.x[i]), Math.round(m.z[i]));
  return out;
}
/** Alturas del circuito en los mismos puntos, para la maqueta. */
export function riseOf(L) {
  const m = L.main, out = [];
  let low = Infinity;
  for (let i = 0; i < m.n; i++) low = Math.min(low, m.y[i]);
  for (let i = 0; i < m.n; i += 6) out.push(Math.round(m.y[i] - low));
  return out;
}
