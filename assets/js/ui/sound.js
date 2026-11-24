// Synthesised sound effects (Web Audio): no audio files to download.
// Several sound packs share the same events; the player picks one in Settings.
let ctx = null;
let master = null;
let verbIn = null;
let enabled = true;
let unlocked = false;

export function setSoundEnabled(v) { enabled = !!v; }

// browsers only allow audio after a user gesture; don't create the context before that
if (typeof window !== 'undefined') {
  const unlock = () => { unlocked = true; window.removeEventListener('pointerdown', unlock, true); window.removeEventListener('keydown', unlock, true); };
  window.addEventListener('pointerdown', unlock, true);
  window.addEventListener('keydown', unlock, true);
}

function ac() {
  if (!enabled || !unlocked) return null;
  try {
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain();
      master.gain.value = 0.55;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  } catch { return null; }
}

// A small room reverb (generated impulse), built the first time a sound asks for it.
function reverb(c) {
  if (verbIn) return verbIn;
  const len = Math.floor(c.sampleRate * 1.8);
  const ir = c.createBuffer(2, len, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = ir.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2);
  }
  const conv = c.createConvolver();
  conv.buffer = ir;
  verbIn = c.createGain();
  verbIn.gain.value = 1;
  verbIn.connect(conv);
  conv.connect(master);
  return verbIn;
}

function out(c, g, wet) {
  g.connect(master);
  if (wet) { const s = c.createGain(); s.gain.value = wet; g.connect(s); s.connect(reverb(c)); }
}

let noiseBuf = null;
function noiseBuffer(c) {
  if (noiseBuf) return noiseBuf;
  const len = c.sampleRate * 0.5;
  noiseBuf = c.createBuffer(1, len, c.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  return noiseBuf;
}

function noise({ dur = 0.06, freq = 2500, q = 0.9, gain = 0.3, type = 'bandpass', delay = 0, sweep = 0, attack = 0.004, wet = 0 } = {}) {
  const c = ac(); if (!c) return;
  const t = c.currentTime + delay;
  const src = c.createBufferSource();
  src.buffer = noiseBuffer(c);
  const f = c.createBiquadFilter();
  // start every parameter at its real value: a delayed burst otherwise runs from the defaults
  // (350 Hz filter, gain 1) until its start time, which gave random loud clicks
  f.type = type; f.frequency.value = freq; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
  if (sweep) f.frequency.exponentialRampToValueAtTime(Math.max(80, freq + sweep), t + dur);
  const g = c.createGain();
  g.gain.value = 0.0001;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f); f.connect(g); out(c, g, wet);
  src.start(t, Math.random() * 0.3, dur + 0.02);
}

function tone(freq, { dur = 0.15, type = 'sine', gain = 0.18, delay = 0, slide = 0, attack = 0.005, wet = 0 } = {}) {
  const c = ac(); if (!c) return;
  const t = c.currentTime + delay;
  const o = c.createOscillator();
  o.type = type;
  o.frequency.value = freq;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  const g = c.createGain();
  g.gain.value = 0.0001;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); out(c, g, wet);
  o.start(t); o.stop(t + dur + 0.05);
}

// ---------------------------------------------------------------- instruments
/** Tuned bar (marimba): a round fundamental plus the bright 4th partial that dies away fast. */
function marimba(f, { gain = 0.12, delay = 0, dur = 0.55, wet = 0.12 } = {}) {
  tone(f, { dur, gain, delay, attack: 0.003, wet });
  tone(f * 4, { dur: 0.09, gain: gain * 0.28, delay, attack: 0.002, wet });
  tone(f * 9.2, { dur: 0.03, gain: gain * 0.08, delay, attack: 0.001 });
}
/** Bell: inharmonic partials with different decays. */
function bell(f, { gain = 0.08, delay = 0, dur = 1.4, wet = 0.3 } = {}) {
  tone(f, { dur, gain, delay, attack: 0.002, wet });
  tone(f * 2.76, { dur: dur * 0.45, gain: gain * 0.4, delay, attack: 0.002, wet });
  tone(f * 5.4, { dur: dur * 0.22, gain: gain * 0.18, delay, attack: 0.001, wet });
  tone(f * 8.93, { dur: dur * 0.1, gain: gain * 0.08, delay, attack: 0.001 });
}
/** A small piece of wood knocked on the table. */
function knock(f = 900, { gain = 0.16, delay = 0, wet = 0 } = {}) {
  noise({ dur: 0.03, freq: f, q: 6, gain, delay, wet });
  tone(f * 0.5, { dur: 0.05, gain: gain * 0.35, delay, type: 'triangle', attack: 0.002 });
}

// Card ranks (A=1 … K=13) walk up a scale, so building a foundation plays a rising tune.
const PENTA = [0, 2, 4, 7, 9];
const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const step = (base, scale, rank) => {
  const k = Math.max(0, Math.min(12, (rank || 1) - 1));
  return base * Math.pow(2, (Math.floor(k / scale.length) * 12 + scale[k % scale.length]) / 12);
};

// ---------------------------------------------------------------- packs
const classic = {
  pick() { noise({ dur: 0.035, freq: 5200, q: 1.2, gain: 0.08 }); },
  place() { noise({ dur: 0.05, freq: 1900, q: 0.8, gain: 0.22 }); tone(150, { dur: 0.06, gain: 0.06, type: 'triangle' }); },
  flip() { noise({ dur: 0.07, freq: 3600, q: 0.7, gain: 0.16, sweep: -1800 }); },
  deal() { for (let i = 0; i < 6; i++) noise({ dur: 0.035, freq: 3000 + Math.random() * 1500, q: 1, gain: 0.1, delay: i * 0.045 }); },
  shuffle() { for (let i = 0; i < 14; i++) noise({ dur: 0.03, freq: 2500 + Math.random() * 2500, q: 1, gain: 0.08, delay: i * 0.028 }); },
  found() { noise({ dur: 0.05, freq: 2200, gain: 0.18 }); tone(880, { dur: 0.18, gain: 0.05, delay: 0.02 }); tone(1320, { dur: 0.22, gain: 0.035, delay: 0.05 }); },
  invalid() { tone(180, { dur: 0.12, type: 'square', gain: 0.035, slide: -60 }); },
  undo() { noise({ dur: 0.08, freq: 1500, q: 0.6, gain: 0.12, sweep: 1800 }); },
  hint() { tone(988, { dur: 0.16, gain: 0.07 }); tone(1319, { dur: 0.24, gain: 0.06, delay: 0.09 }); },
  coin() { tone(1568, { dur: 0.09, gain: 0.07, type: 'triangle' }); tone(2093, { dur: 0.18, gain: 0.06, type: 'triangle', delay: 0.07 }); },
  win() {
    const notes = [523, 659, 784, 1047, 784, 1047, 1319];
    notes.forEach((f, i) => tone(f, { dur: 0.32, gain: 0.08, type: 'triangle', delay: i * 0.11 }));
    tone(262, { dur: 1.1, gain: 0.05, type: 'sine', delay: 0.3 });
  },
  levelUp() { [784, 988, 1175, 1568].forEach((f, i) => tone(f, { dur: 0.25, gain: 0.07, type: 'triangle', delay: i * 0.08 })); },
  stuck() { tone(392, { dur: 0.25, gain: 0.06, type: 'triangle' }); tone(330, { dur: 0.35, gain: 0.06, type: 'triangle', delay: 0.16 }); },
};

// Cards on a thick cloth: muffled thuds, and warm marimba notes that climb with each card sent home.
const felt = {
  pick() { noise({ dur: 0.04, freq: 1400, q: 0.7, gain: 0.07, type: 'lowpass' }); },
  place() { noise({ dur: 0.08, freq: 650, q: 0.7, gain: 0.32, type: 'lowpass' }); tone(95, { dur: 0.07, gain: 0.07, attack: 0.003 }); },
  flip() { noise({ dur: 0.09, freq: 1600, q: 0.8, gain: 0.12, sweep: -900, type: 'lowpass' }); },
  deal() { for (let i = 0; i < 6; i++) noise({ dur: 0.05, freq: 700 + Math.random() * 300, q: 0.7, gain: 0.2, delay: i * 0.06, type: 'lowpass' }); },
  shuffle() { for (let i = 0; i < 16; i++) noise({ dur: 0.035, freq: 1200 + Math.random() * 600, q: 0.8, gain: 0.07, delay: i * 0.03, type: 'lowpass' }); },
  found(rank) {
    noise({ dur: 0.07, freq: 650, q: 0.7, gain: 0.2, type: 'lowpass' });
    marimba(rank ? step(262, PENTA, rank) : 392, { gain: 0.07, delay: 0.015 });
  },
  invalid() { tone(130, { dur: 0.09, gain: 0.07, attack: 0.004 }); tone(110, { dur: 0.12, gain: 0.06, delay: 0.1, attack: 0.004 }); },
  undo() { noise({ dur: 0.12, freq: 500, q: 0.6, gain: 0.12, sweep: 900, type: 'lowpass', attack: 0.05 }); },
  hint() { marimba(392, { gain: 0.05 }); marimba(523, { gain: 0.05, delay: 0.12 }); },
  coin() { marimba(1047, { gain: 0.045, dur: 0.3 }); marimba(1319, { gain: 0.045, dur: 0.4, delay: 0.08 }); },
  win() {
    [262, 330, 392, 523, 659, 784, 1047].forEach((f, i) => marimba(f, { gain: 0.07, delay: i * 0.1, dur: 0.8 }));
    [262, 392, 659].forEach((f) => tone(f, { dur: 2.2, gain: 0.03, delay: 0.75, attack: 0.25, wet: 0.3 }));
  },
  levelUp() { [392, 523, 659, 784].forEach((f, i) => marimba(f, { gain: 0.06, delay: i * 0.09 })); },
  stuck() { marimba(330, { gain: 0.055, dur: 0.7 }); marimba(262, { gain: 0.055, dur: 0.9, delay: 0.2 }); },
};

// A real deck on a hard table: snaps, flicks and a proper riffle.
const crisp = {
  pick() { noise({ dur: 0.018, freq: 7000, q: 1.5, gain: 0.07, type: 'highpass', attack: 0.001 }); },
  place() {
    noise({ dur: 0.014, freq: 5200, q: 0.8, gain: 0.15, type: 'highpass', attack: 0.001 });
    noise({ dur: 0.05, freq: 2400, q: 1.3, gain: 0.16, delay: 0.004 });
  },
  flip() {
    noise({ dur: 0.012, freq: 6000, q: 1, gain: 0.14, type: 'highpass', attack: 0.001 });
    noise({ dur: 0.06, freq: 4200, q: 0.9, gain: 0.1, sweep: -2600, delay: 0.012 });
    noise({ dur: 0.012, freq: 4800, q: 1, gain: 0.12, type: 'highpass', delay: 0.07, attack: 0.001 });
  },
  deal() { for (let i = 0; i < 6; i++) { noise({ dur: 0.04, freq: 3500, q: 0.8, gain: 0.08, delay: i * 0.05, sweep: -1500 }); noise({ dur: 0.012, freq: 5000, gain: 0.14, type: 'highpass', delay: i * 0.05 + 0.035, attack: 0.001 }); } },
  shuffle() {
    // riffle: quick clicks that speed up, then the bridge
    let t = 0;
    for (let i = 0; i < 34; i++) { noise({ dur: 0.012, freq: 3800 + Math.random() * 2400, q: 2, gain: 0.07 + Math.random() * 0.04, delay: t, attack: 0.001 }); t += 0.024 - i * 0.0004; }
    noise({ dur: 0.22, freq: 2600, q: 0.6, gain: 0.08, delay: t + 0.03, sweep: -1600, attack: 0.04 });
  },
  found() { crisp.place(); knock(1750, { gain: 0.12, delay: 0.03 }); },
  invalid() { knock(380, { gain: 0.2 }); knock(340, { gain: 0.16, delay: 0.09 }); },
  undo() { noise({ dur: 0.1, freq: 2200, q: 0.7, gain: 0.1, sweep: 2600, attack: 0.06 }); },
  hint() { tone(1760, { dur: 0.4, gain: 0.05, wet: 0.2 }); tone(2637, { dur: 0.5, gain: 0.035, delay: 0.07, wet: 0.2 }); },
  coin() {
    [[2637, 0], [3136, 0.07]].forEach(([f, d]) => { tone(f, { dur: 0.25, gain: 0.05, delay: d }); tone(f * 1.47, { dur: 0.12, gain: 0.03, delay: d }); tone(f * 2.03, { dur: 0.06, gain: 0.02, delay: d }); });
  },
  win() {
    crisp.shuffle();
    [1047, 1319, 1568, 2093].forEach((f, i) => bell(f, { gain: 0.05, delay: 0.9 + i * 0.12 }));
  },
  levelUp() { [1319, 1568, 2093].forEach((f, i) => bell(f, { gain: 0.05, delay: i * 0.1, dur: 0.9 })); },
  stuck() { knock(330, { gain: 0.18 }); knock(250, { gain: 0.18, delay: 0.2 }); },
};

// Calm and musical: soft wooden clicks, and a bell for each card home that rises with its rank.
const chimes = {
  pick() { knock(1500, { gain: 0.05 }); },
  place() { knock(950, { gain: 0.12, wet: 0.05 }); },
  flip() { noise({ dur: 0.06, freq: 2400, q: 1, gain: 0.07, sweep: -1200, wet: 0.05 }); },
  deal() { for (let i = 0; i < 6; i++) knock(800 + i * 60, { gain: 0.08, delay: i * 0.055 }); },
  shuffle() { for (let i = 0; i < 12; i++) noise({ dur: 0.03, freq: 2000 + Math.random() * 1500, q: 1, gain: 0.05, delay: i * 0.03 }); },
  found(rank) { knock(950, { gain: 0.08 }); bell(rank ? step(392, PENTA, rank) : 784, { gain: 0.05, delay: 0.01, dur: 1.2 }); },
  invalid() { tone(220, { dur: 0.18, gain: 0.07, attack: 0.01 }); tone(207, { dur: 0.22, gain: 0.05, delay: 0.02, attack: 0.01 }); },
  undo() { noise({ dur: 0.14, freq: 1400, q: 0.8, gain: 0.07, sweep: 1400, attack: 0.08, wet: 0.15 }); },
  hint() { bell(1175, { gain: 0.05, dur: 1 }); },
  coin() { bell(1568, { gain: 0.05, dur: 0.7 }); bell(2093, { gain: 0.045, dur: 0.8, delay: 0.08 }); },
  win() {
    [392, 440, 523, 587, 659, 784, 880, 1047, 1175, 1319].forEach((f, i) => bell(f, { gain: 0.05, delay: i * 0.09, dur: 1.8 }));
    tone(196, { dur: 2.6, gain: 0.04, delay: 0.2, attack: 0.4, wet: 0.4 });
  },
  levelUp() { [784, 988, 1175, 1568].forEach((f, i) => bell(f, { gain: 0.05, delay: i * 0.08, dur: 1 })); },
  stuck() { bell(523, { gain: 0.045, dur: 1.2 }); bell(392, { gain: 0.045, dur: 1.5, delay: 0.25 }); },
};

// 8-bit console: square-wave blips, and foundations that climb a major scale.
const arcade = {
  pick() { tone(880, { dur: 0.03, type: 'square', gain: 0.025, attack: 0.001 }); },
  place() { tone(330, { dur: 0.05, type: 'square', gain: 0.035, slide: -120, attack: 0.001 }); noise({ dur: 0.025, freq: 1200, gain: 0.08, type: 'lowpass', attack: 0.001 }); },
  flip() { tone(520, { dur: 0.06, type: 'square', gain: 0.025, slide: 500, attack: 0.001 }); },
  deal() { for (let i = 0; i < 6; i++) tone(440 + i * 70, { dur: 0.035, type: 'square', gain: 0.025, delay: i * 0.05, attack: 0.001 }); },
  shuffle() { for (let i = 0; i < 12; i++) noise({ dur: 0.02, freq: 3000, gain: 0.06, type: 'lowpass', delay: i * 0.03, attack: 0.001 }); },
  found(rank) {
    const f = rank ? step(523, MAJOR, rank) : 1047;
    tone(f, { dur: 0.07, type: 'square', gain: 0.05, attack: 0.001 });
    tone(f * 2, { dur: 0.12, type: 'square', gain: 0.035, delay: 0.06, attack: 0.001 });
  },
  invalid() { tone(140, { dur: 0.14, type: 'square', gain: 0.04, slide: -50, attack: 0.001 }); },
  undo() { tone(700, { dur: 0.09, type: 'square', gain: 0.03, slide: -450, attack: 0.001 }); },
  hint() { [988, 1319].forEach((f, i) => tone(f, { dur: 0.08, type: 'square', gain: 0.045, delay: i * 0.08, attack: 0.001 })); },
  coin() { tone(988, { dur: 0.06, type: 'square', gain: 0.035, attack: 0.001 }); tone(1319, { dur: 0.22, type: 'square', gain: 0.035, delay: 0.06, attack: 0.001 }); },
  win() {
    [523, 659, 784, 1047, 0, 784, 1047, 1319].forEach((f, i) => { if (f) tone(f, { dur: 0.14, type: 'square', gain: 0.035, delay: i * 0.11, attack: 0.001 }); });
    tone(262, { dur: 0.9, type: 'triangle', gain: 0.06, delay: 0.88, attack: 0.001 });
  },
  levelUp() { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, { dur: 0.07, type: 'square', gain: 0.045, delay: i * 0.06, attack: 0.001 })); },
  stuck() { [392, 330, 262].forEach((f, i) => tone(f, { dur: 0.16, type: 'square', gain: 0.035, delay: i * 0.15, attack: 0.001 })); },
};

// Barely there: soft taps for every card, no tunes, one gentle chime for a win.
const quiet = {
  pick() {},
  place() { noise({ dur: 0.04, freq: 900, q: 0.7, gain: 0.12, type: 'lowpass' }); },
  flip() { noise({ dur: 0.05, freq: 1300, q: 0.7, gain: 0.06, type: 'lowpass' }); },
  deal() { for (let i = 0; i < 4; i++) noise({ dur: 0.04, freq: 900, q: 0.7, gain: 0.08, delay: i * 0.07, type: 'lowpass' }); },
  shuffle() { for (let i = 0; i < 8; i++) noise({ dur: 0.03, freq: 1100, q: 0.7, gain: 0.05, delay: i * 0.035, type: 'lowpass' }); },
  found() { noise({ dur: 0.04, freq: 900, q: 0.7, gain: 0.12, type: 'lowpass' }); tone(660, { dur: 0.12, gain: 0.025, delay: 0.01 }); },
  invalid() { tone(150, { dur: 0.08, gain: 0.06 }); },
  undo() { noise({ dur: 0.06, freq: 800, q: 0.7, gain: 0.07, type: 'lowpass' }); },
  hint() { tone(880, { dur: 0.2, gain: 0.03 }); },
  coin() { tone(1319, { dur: 0.15, gain: 0.03 }); },
  win() { bell(784, { gain: 0.05, dur: 1.6 }); bell(1175, { gain: 0.04, dur: 1.8, delay: 0.15 }); },
  levelUp() { tone(1047, { dur: 0.3, gain: 0.04 }); },
  stuck() { tone(330, { dur: 0.3, gain: 0.04 }); },
};

const PACKS = { classic, felt, crisp, chimes, arcade, quiet };

/** Sound packs shown in Settings, in display order. */
export const SOUND_PACKS = [
  { id: 'crisp', name: 'Real deck', desc: 'Sharp snaps, flicks and a proper riffle shuffle on a hard table.' },
  { id: 'felt', name: 'Soft felt', desc: 'Muffled cards on cloth; marimba notes climb as you build each foundation.' },
  { id: 'chimes', name: 'Chimes', desc: 'Calm wooden clicks; a bell for every card home, rising with its rank.' },
  { id: 'arcade', name: 'Arcade', desc: '8-bit blips; foundations climb a major scale.' },
  { id: 'quiet', name: 'Quiet', desc: 'Soft taps only, no tunes. One gentle chime when you win.' },
  { id: 'classic', name: 'Classic', desc: 'The original Solitaire Lounge sounds.' },
];
export const DEFAULT_SOUND_PACK = 'crisp'; // chosen by the owner in v1.2.2

let pack = PACKS[DEFAULT_SOUND_PACK];
export function setSoundPack(id) { pack = PACKS[id] || PACKS[DEFAULT_SOUND_PACK]; }

const EVENTS = Object.keys(classic);
const play = (p, name, args) => { if (!ac()) return; (p[name] || classic[name])(...args); };

/** Play one event from a given pack, whatever pack is selected (for previews). */
export function playFrom(id, name, ...args) { play(PACKS[id] || pack, name, args); }

/** A two-second taste of a pack: pick up, put down, turn a card, then A-2-3 sent home. */
export function previewPack(id) {
  const seq = [['pick', 0], ['place', 180], ['flip', 450], ['found', 800, 1], ['found', 1050, 2], ['found', 1300, 3]];
  for (const [name, ms, rank] of seq) setTimeout(() => playFrom(id, name, rank), ms);
}

/** sfx.place(), sfx.found(rank), … always play from the selected pack. */
export const sfx = Object.fromEntries(EVENTS.map((name) => [name, (...args) => play(pack, name, args)]));
