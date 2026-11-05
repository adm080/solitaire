// Synthesised sound effects (Web Audio) — no audio files to download.
let ctx = null;
let master = null;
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

let noiseBuf = null;
function noiseBuffer(c) {
  if (noiseBuf) return noiseBuf;
  const len = c.sampleRate * 0.5;
  noiseBuf = c.createBuffer(1, len, c.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  return noiseBuf;
}

function noise({ dur = 0.06, freq = 2500, q = 0.9, gain = 0.3, type = 'bandpass', delay = 0, sweep = 0 } = {}) {
  const c = ac(); if (!c) return;
  const t = c.currentTime + delay;
  const src = c.createBufferSource();
  src.buffer = noiseBuffer(c);
  const f = c.createBiquadFilter();
  f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
  if (sweep) f.frequency.exponentialRampToValueAtTime(Math.max(80, freq + sweep), t + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f); f.connect(g); g.connect(master);
  src.start(t, Math.random() * 0.3, dur + 0.02);
}

function tone(freq, { dur = 0.15, type = 'sine', gain = 0.18, delay = 0, slide = 0, attack = 0.005 } = {}) {
  const c = ac(); if (!c) return;
  const t = c.currentTime + delay;
  const o = c.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(master);
  o.start(t); o.stop(t + dur + 0.05);
}

export const sfx = {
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
