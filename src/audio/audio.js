// Todo el sonido se sintetiza en el momento: no hay ni un archivo de audio.
// La música es una base de baile propia (bombo a negras + bajo a contratiempo)
// sobre la que cada bioma pone sus instrumentos y su escala. La melodía se
// improvisa: un motivo corto que se repite, varía y cambia cada 8 compases.
import { Rng, clamp } from '../core/rng.js';

const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);
// Progresión común en re menor, un acorde por compás.
const CHORDS = [
  [[50, [62, 65, 69, 72]], [46, [62, 65, 70, 74]], [43, [62, 65, 67, 70]], [48, [60, 64, 67, 74]]],
  [[50, [62, 65, 69, 76]], [53, [60, 65, 69, 72]], [46, [62, 65, 70, 72]], [45, [60, 64, 67, 69]]],
];
const SCALES = {
  minor: [0, 3, 5, 7, 10], dorian: [0, 2, 3, 5, 7, 9, 10], spicy: [0, 1, 4, 5, 7, 8, 10], bright: [0, 2, 3, 7, 9, 10], dream: [0, 2, 5, 7, 9],
};
const STYLE = {
  menu: { bpm: 112, lead: 'marimba', stab: 'organ', scale: 'minor', perc: 'shaker', dens: 0.42 },
  meadow: { bpm: 120, lead: 'pluck', stab: 'organ', scale: 'bright', perc: 'shaker', dens: 0.55 },
  desert: { bpm: 118, lead: 'oud', stab: 'pluck', scale: 'spicy', perc: 'conga', dens: 0.62 },
  volcano: { bpm: 126, lead: 'growl', stab: 'saw', scale: 'spicy', perc: 'tom', dens: 0.5, dirt: true },
  snow: { bpm: 116, lead: 'bell', stab: 'pad', scale: 'dream', perc: 'shaker', dens: 0.5 },
  coast: { bpm: 116, lead: 'steel', stab: 'organ', scale: 'bright', perc: 'conga', dens: 0.58 },
  jungle: { bpm: 122, lead: 'marimba', stab: 'pluck', scale: 'minor', perc: 'conga', dens: 0.68 },
  city: { bpm: 126, lead: 'saw', stab: 'saw', scale: 'minor', perc: 'hat', dens: 0.55 },
  sky: { bpm: 118, lead: 'bell', stab: 'pad', scale: 'dream', perc: 'shaker', dens: 0.52 },
  moon: { bpm: 108, lead: 'theremin', stab: 'pad', scale: 'dorian', perc: 'tom', dens: 0.34 },
};

class AudioEngine {
  constructor() {
    this.ctx = null;
    this.musicVol = 0.7;
    this.sfxVol = 0.8;
    this.style = 'menu';
    this.night = false;
    this.heat = 0;
  }

  /** Los navegadores exigen un gesto del usuario antes de sonar. */
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended' && !document.hidden) this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const c = (this.ctx = new AC());
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.ratio.value = 5;
    comp.connect(c.destination);
    this.music = c.createGain();
    this.sfx = c.createGain();
    this.sfx.connect(comp);
    this.tone = c.createBiquadFilter();
    this.tone.type = 'lowpass';
    this.tone.frequency.value = 14000;
    this.music.connect(this.tone).connect(comp);
    this.pump = c.createGain();
    this.pump.connect(this.music);
    const len = c.sampleRate * 1.6;
    const ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    }
    this.verb = c.createConvolver();
    this.verb.buffer = ir;
    const vg = c.createGain();
    vg.gain.value = 0.32;
    this.verb.connect(vg).connect(this.music);
    const nb = (this.noiseBuf = c.createBuffer(1, c.sampleRate, c.sampleRate));
    const nd = nb.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    this.volumes(this.musicVol, this.sfxVol);
    this.makeCar();
    this.next = c.currentTime + 0.1;
    this.step = 0;
    this.rng = new Rng((Math.random() * 1e9) | 0);
    setInterval(() => this.tick(), 30);
    document.addEventListener('visibilitychange', () => (document.hidden ? c.suspend() : c.resume()));
  }

  volumes(m, s) {
    this.musicVol = m;
    this.sfxVol = s;
    if (!this.ctx) return;
    this.music.gain.setTargetAtTime(m * 0.62, this.ctx.currentTime, 0.05);
    this.sfx.gain.setTargetAtTime(s, this.ctx.currentTime, 0.05);
  }

  setMood(style, night = false) {
    if (this.style !== style || this.night !== night) this.fresh = true;
    this.style = STYLE[style] ? style : 'menu';
    this.night = night;
    this.heat = 0;
  }

  // ── Secuenciador ────────────────────────────────────────────────
  tick() {
    const c = this.ctx;
    if (c.state !== 'running') return;
    if (this.next < c.currentTime - 0.3) this.next = c.currentTime + 0.05;
    while (this.next < c.currentTime + 0.14) {
      if (this.fresh && this.step % 16 === 0) {
        this.step = 0;
        this.fresh = false;
      }
      this.play(this.step, this.next);
      const bpm = STYLE[this.style].bpm * (this.night ? 0.94 : 1) + this.heat * 5;
      const s16 = 60 / bpm / 4;
      // Un poco de swing para que no suene a máquina.
      this.next += s16 * (this.step % 2 ? 0.92 : 1.08);
      this.step++;
    }
  }

  play(step, t) {
    const st = STYLE[this.style], q = step % 16, bar = Math.floor(step / 16), phrase = Math.floor(bar / 8), night = this.night;
    const inPhrase = bar % 8;
    if (step % 128 === 0) this.compose();
    // Cada 4 frases hay un respiro sin bombo, para no cansar.
    const rest = phrase % 4 === 3 && inPhrase < 4 && !this.heat;
    const intro = phrase === 0 && inPhrase < 2;
    const [root, chord] = CHORDS[Math.floor(phrase / 2) % 2][bar % 4];

    if (q % 4 === 0 && !rest) {
      this.kick(t, night ? 0.62 : 0.85);
      const g = this.pump.gain;
      g.cancelScheduledValues(t);
      g.setValueAtTime(night ? 0.72 : 0.55, t);
      g.linearRampToValueAtTime(1, t + 0.2);
    }
    if (q % 4 === 2) this.hat(t, night ? 0.1 : 0.17, 0.05);
    if (!night && (q === 7 || q === 15) && !rest) this.hat(t, 0.08, 0.03);
    if ((q === 4 || q === 12) && !intro) night ? this.rim(t) : this.clap(t, 0.3);
    if (!intro) this.perc(st.perc, q, t, night ? 0.6 : 1);

    // Bajo a contratiempo con alguna nota de paso.
    if (!rest || q === 0) {
      if (q % 4 === 2) this.bass(root - 12, t, 0.16, st.dirt);
      else if (q === 11 || (q === 15 && inPhrase % 2)) this.bass(root - 12 + (q === 15 ? 7 : 12), t, 0.09, st.dirt);
    }
    if (!intro && (night ? q === 0 : q === 3 || q === 6 || (q === 14 && inPhrase % 2))) {
      const pad = night || st.stab === 'pad';
      if (pad ? q === (night ? 0 : 3) : true) for (const n of chord) this.voice(pad ? 'pad' : st.stab, n, t, pad ? 1.4 : 0.14, pad ? 0.045 : 0.05);
    }
    if (rest && q === 0) for (const n of chord) this.voice('pad', n, t, 1.7, 0.045);

    // Improvisación
    const m = this.motif;
    if (m && !intro) {
      const src = m.bars[[0, 1, 0, 2, 0, 1, 3, 4][inPhrase]];
      const n = src[q];
      if (n && (!night || n.v > 0.5)) {
        const sc = SCALES[st.scale];
        const deg = n.d;
        const pitch = 62 + 12 * Math.floor(deg / sc.length) + sc[((deg % sc.length) + sc.length) % sc.length] + (night ? 0 : 0);
        this.voice(st.lead, pitch, t, n.l, 0.1 * n.v * (night ? 0.8 : 1), true);
      }
    }
    if (this.heat > 0.5 && q % 2 === 0) this.voice('pluck', chord[(step / 2) % 4 | 0] + 12, t, 0.1, 0.035, true);
  }

  /** Inventa un motivo con pregunta, respuesta y variaciones. */
  compose() {
    const r = this.rng, st = STYLE[this.style];
    const make = (d0, dens) => {
      const bar = Array(16).fill(null);
      let d = d0;
      for (let q = 0; q < 16; q++) {
        const strong = q % 4 === 0 ? 0.25 : q % 2 === 0 ? 0.12 : -0.22;
        if (!r.chance(clamp(dens + strong, 0.04, 0.95) * 0.72)) continue;
        d = clamp(d + r.pick([-2, -1, -1, 0, 1, 1, 2]), 0, 11);
        bar[q] = { d, v: r.range(0.45, 1), l: r.chance(0.2) ? 0.5 : 0.2 };
      }
      return bar;
    };
    const vary = (b) => b.map((n, q) => (n && r.chance(0.3) ? { ...n, d: clamp(n.d + r.pick([-1, 1, 2]), 0, 12) } : !n && q % 2 === 0 && r.chance(0.1) ? { d: r.int(3, 8), v: 0.6, l: 0.18 } : n));
    const a = make(r.int(3, 7), st.dens), b = make(r.int(2, 6), st.dens * 0.8);
    this.motif = { bars: [a, b, vary(a), vary(a), make(r.int(5, 9), st.dens * 1.15)] };
  }

  // ── Instrumentos ────────────────────────────────────────────────
  env(t, a, peak, d, dest) {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
    g.connect(dest || this.pump);
    return g;
  }
  osc(type, f, t, d, dest) {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.value = f;
    o.connect(dest);
    o.start(t);
    o.stop(t + d + 0.05);
    return o;
  }
  noise(t, d, dest) {
    const s = this.ctx.createBufferSource();
    s.buffer = this.noiseBuf;
    s.connect(dest);
    s.start(t, Math.random() * 0.8, d + 0.05);
    return s;
  }
  filter(type, f, qv, dest) {
    const b = this.ctx.createBiquadFilter();
    b.type = type;
    b.frequency.value = f;
    b.Q.value = qv;
    b.connect(dest);
    return b;
  }
  kick(t, v) {
    const g = this.env(t, 0.002, v, 0.26, this.music);
    const o = this.osc('sine', 130, t, 0.3, g);
    o.frequency.setValueAtTime(130, t);
    o.frequency.exponentialRampToValueAtTime(46, t + 0.09);
  }
  hat(t, v, d) {
    this.noise(t, d, this.filter('highpass', 7800, 0.6, this.env(t, 0.001, v, d)));
  }
  clap(t, v) {
    for (const o of [0, 0.012, 0.024]) this.noise(t + o, 0.1, this.filter('bandpass', 1500, 1.1, this.env(t + o, 0.001, v * 0.8, 0.09)));
  }
  rim(t) {
    this.osc('triangle', 820, t, 0.04, this.env(t, 0.001, 0.14, 0.04));
  }
  perc(kind, q, t, v) {
    if (kind === 'shaker' && q % 2) this.noise(t, 0.04, this.filter('bandpass', 5200, 1.5, this.env(t, 0.008, 0.07 * v, 0.04)));
    if (kind === 'conga') {
      const p = { 3: 220, 6: 190, 7: 220, 10: 165, 14: 220 }[q];
      if (p) this.drum(p, t, 0.17 * v, 0.14);
    }
    if (kind === 'tom') {
      const p = { 6: 130, 13: 110, 14: 92 }[q];
      if (p) this.drum(p, t, 0.25 * v, 0.2);
    }
    if (kind === 'hat' && q % 2) this.hat(t, 0.07 * v, 0.025);
  }
  drum(f, t, v, d) {
    const o = this.osc('sine', f, t, d, this.env(t, 0.002, v, d));
    o.frequency.setValueAtTime(f * 1.35, t);
    o.frequency.exponentialRampToValueAtTime(f, t + 0.04);
  }
  bass(n, t, d, dirt) {
    const g = this.env(t, 0.006, dirt ? 0.26 : 0.3, d + 0.06);
    const f = this.filter('lowpass', this.night ? 380 : 620, 4, g);
    f.frequency.setValueAtTime(this.night ? 700 : 1400, t);
    f.frequency.exponentialRampToValueAtTime(220, t + d + 0.05);
    this.osc(dirt ? 'sawtooth' : 'square', midi(n), t, d + 0.1, f);
    this.osc('sine', midi(n), t, d + 0.1, g);
  }
  voice(kind, n, t, d, v, wet) {
    const f = midi(n);
    const bus = (g) => wet && g.connect(this.verb);
    const fm = (ratio, depth, dec) => {
      const g = this.env(t, 0.003, v, dec);
      bus(g);
      const c = this.osc('sine', f, t, dec, g);
      const mg = this.ctx.createGain();
      mg.gain.setValueAtTime(f * depth, t);
      mg.gain.exponentialRampToValueAtTime(1, t + dec * 0.7);
      this.osc('sine', f * ratio, t, dec, mg);
      mg.connect(c.frequency);
    };
    if (kind === 'bell') return fm(3.5, 1.6, 0.8);
    if (kind === 'steel') return fm(2.01, 1.3, 0.42);
    if (kind === 'marimba') {
      const g = this.env(t, 0.002, v * 1.4, 0.26);
      bus(g);
      this.osc('sine', f, t, 0.3, g);
      this.osc('sine', f * 3.93, t, 0.1, this.env(t, 0.001, v * 0.35, 0.07));
      return;
    }
    if (kind === 'oud' || kind === 'pluck') {
      const g = this.env(t, 0.003, v * 1.1, kind === 'oud' ? 0.34 : 0.2);
      bus(g);
      const lp = this.filter('lowpass', 1200, kind === 'oud' ? 5 : 2, g);
      lp.frequency.setValueAtTime(kind === 'oud' ? 4200 : 3000, t);
      lp.frequency.exponentialRampToValueAtTime(500, t + 0.18);
      const o = this.osc(kind === 'oud' ? 'sawtooth' : 'triangle', f, t, 0.4, lp);
      if (kind === 'oud') {
        // Pequeño adorno al atacar la nota
        o.frequency.setValueAtTime(f * 1.06, t);
        o.frequency.linearRampToValueAtTime(f, t + 0.045);
      }
      return;
    }
    if (kind === 'theremin') {
      const g = this.env(t, 0.09, v * 0.9, d + 0.6);
      bus(g);
      const o = this.osc('sine', f, t, d + 0.8, g);
      if (this.lastF) {
        o.frequency.setValueAtTime(this.lastF, t);
        o.frequency.exponentialRampToValueAtTime(f, t + 0.12);
      }
      this.lastF = f;
      const lfo = this.ctx.createGain();
      lfo.gain.value = f * 0.012;
      this.osc('sine', 5.6, t, d + 0.8, lfo);
      lfo.connect(o.frequency);
      return;
    }
    if (kind === 'organ') {
      const g = this.env(t, 0.005, v, d);
      this.osc('sine', f, t, d, g);
      this.osc('triangle', f * 2, t, d, this.env(t, 0.005, v * 0.4, d));
      return;
    }
    if (kind === 'pad') {
      const g = this.env(t, 0.22, v, d);
      g.connect(this.verb);
      const lp = this.filter('lowpass', this.night ? 900 : 1500, 0.7, g);
      this.osc('sawtooth', f * 0.997, t, d + 0.3, lp);
      this.osc('sawtooth', f * 1.004, t, d + 0.3, lp);
      return;
    }
    // saw / growl
    const g = this.env(t, 0.006, v * 0.75, d + 0.12);
    bus(g);
    const lp = this.filter('lowpass', kind === 'growl' ? 1100 : 2400, kind === 'growl' ? 9 : 3, g);
    lp.frequency.setValueAtTime(kind === 'growl' ? 400 : 3600, t);
    lp.frequency.linearRampToValueAtTime(kind === 'growl' ? 1900 : 900, t + d + 0.1);
    const o2 = kind === 'growl' ? 0.5 : 1;
    this.osc('sawtooth', f * o2 * 0.996, t, d + 0.15, lp);
    this.osc(kind === 'growl' ? 'square' : 'sawtooth', f * o2 * 1.005, t, d + 0.15, lp);
  }

  // ── Coche ───────────────────────────────────────────────────────
  makeCar() {
    const c = this.ctx;
    this.eng = c.createGain();
    this.eng.gain.value = 0;
    this.eng.connect(this.sfx);
    this.engF = this.filter('lowpass', 500, 2, this.eng);
    this.o1 = c.createOscillator();
    this.o1.type = 'sawtooth';
    this.o2 = c.createOscillator();
    this.o2.type = 'triangle';
    this.o1.connect(this.engF);
    this.o2.connect(this.engF);
    this.o1.start();
    this.o2.start();
    this.skid = c.createGain();
    this.skid.gain.value = 0;
    this.skid.connect(this.sfx);
    this.skF = this.filter('bandpass', 1500, 2.2, this.skid);
    const n = c.createBufferSource();
    n.buffer = this.noiseBuf;
    n.loop = true;
    n.connect(this.skF);
    n.start();
  }
  car(speed, gas, slip, on = true) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, k = clamp(speed / 41, 0, 1.1);
    const f = 48 + k * 92 + gas * 12;
    this.o1.frequency.setTargetAtTime(f, t, 0.05);
    this.o2.frequency.setTargetAtTime(f * 1.5, t, 0.05);
    this.engF.frequency.setTargetAtTime(260 + k * 620 + gas * 260, t, 0.06);
    this.eng.gain.setTargetAtTime(on ? 0.035 + gas * 0.035 + k * 0.02 : 0, t, 0.08);
    const s = clamp((Math.abs(slip) - 0.16) * 2.4, 0, 1);
    this.skid.gain.setTargetAtTime(on ? s * 0.13 : 0, t, 0.05);
    this.skF.frequency.setTargetAtTime(1150 + k * 600 + s * 350, t, 0.08);
  }

  /** Efectos sueltos. */
  fx(name, p = 1) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime + 0.005, S = this.sfx;
    const beep = (f, at, d, v, type = 'triangle') => this.osc(type, f, t + at, d, this.env(t + at, 0.004, v, d, S));
    const thud = (f, d, v) => {
      const o = this.osc('sine', f, t, d, this.env(t, 0.002, v, d, S));
      o.frequency.exponentialRampToValueAtTime(f * 0.4, t + d);
    };
    const hiss = (f, d, v, q = 0.8) => this.noise(t, Math.min(d, 0.9), this.filter('bandpass', f, q, this.env(t, 0.002, v, d, S)));
    switch (name) {
      case 'click': beep(620, 0, 0.05, 0.16); break;
      case 'back': beep(420, 0, 0.06, 0.14); break;
      case 'tick': beep(900 + p * 300, 0, 0.03, 0.12, 'square'); break;
      case 'smash': thud(190, 0.16, 0.34); hiss(1900, 0.14, 0.32 * (0.5 + p * 0.5)); beep(720 + Math.random() * 260, 0.02, 0.09, 0.12); break;
      case 'bump': thud(130, 0.22, 0.4 * (0.5 + p * 0.5)); hiss(700, 0.12, 0.25); break;
      case 'wall': thud(110, 0.14, 0.28 * p); hiss(2600, 0.1, 0.16 * p); break;
      case 'land': thud(100, 0.2, 0.36 * p); hiss(420, 0.12, 0.18); break;
      case 'jump': { const o = beep(280, 0, 0.18, 0.1, 'sine'); o.frequency.exponentialRampToValueAtTime(620, t + 0.17); break; }
      case 'fall': { const o = beep(620, 0, 0.7, 0.15, 'sine'); o.frequency.exponentialRampToValueAtTime(120, t + 0.7); break; }
      case 'respawn': [523, 784, 1046].forEach((f, i) => beep(f, i * 0.06, 0.12, 0.13)); break;
      case 'style': [784, 988, 1318].forEach((f, i) => beep(f, i * 0.05, 0.12, 0.12 * p)); break;
      case 'coin': beep(1318, 0, 0.07, 0.1, 'square'); beep(1760, 0.05, 0.12, 0.09, 'square'); break;
      case 'up': beep(587, 0, 0.08, 0.13); beep(880, 0.07, 0.12, 0.13); break;
      case 'down': beep(587, 0, 0.08, 0.1); beep(440, 0.07, 0.12, 0.1); break;
      case 'count': beep(523, 0, 0.2, 0.26, 'square'); break;
      case 'go': beep(1046, 0, 0.45, 0.26, 'square'); beep(1318, 0, 0.45, 0.16, 'square'); break;
      case 'lap': [659, 880, 1174].forEach((f, i) => beep(f, i * 0.08, 0.18, 0.17)); break;
      case 'win': [587, 740, 880, 1174, 880, 1174, 1480].forEach((f, i) => beep(f, i * 0.11, 0.26, 0.18)); break;
      case 'end': [587, 698, 880].forEach((f, i) => beep(f, i * 0.12, 0.26, 0.16)); break;
      case 'buy': [523, 659, 784, 1046, 1318].forEach((f, i) => beep(f, i * 0.06, 0.2, 0.16)); hiss(5200, 0.5, 0.07); break;
      case 'no': beep(196, 0, 0.12, 0.18, 'square'); beep(165, 0.1, 0.16, 0.18, 'square'); break;
      case 'whoosh': { const f = this.filter('bandpass', 400, 1.2, this.env(t, 0.12, 0.3, 0.4, S)); f.frequency.exponentialRampToValueAtTime(3200, t + 0.4); this.noise(t, 0.5, f); break; }
    }
  }
}

export const audio = new AudioEngine();
