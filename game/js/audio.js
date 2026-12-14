// Synthesized sound for Mothlight Cove: no audio files, everything is
// oscillators and filtered noise made in the browser. M toggles mute.

let ctx = null;
let muted = false;
let master = null;

export function ensureAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return ctx; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.5;
  master.connect(ctx.destination);
  startLakeBed();
  return ctx;
}

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}
export function isMuted() { return muted; }

function tone(freq, dur, { type = 'sine', gain = 0.2, slide = 0, delay = 0 } = {}) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator(), g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(master);
  osc.start(t0); osc.stop(t0 + dur + 0.05);
}

function noiseBurst(dur, { gain = 0.25, from = 1600, to = 300, delay = 0 } = {}) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource(); src.buffer = buf;
  const filter = ctx.createBiquadFilter(); filter.type = 'bandpass'; filter.Q.value = 0.8;
  filter.frequency.setValueAtTime(from, t0);
  filter.frequency.exponentialRampToValueAtTime(to, t0 + dur);
  const g = ctx.createGain(); g.gain.value = gain;
  src.connect(filter).connect(g).connect(master);
  src.start(t0);
}

// A quiet lake bed: slow filtered noise swells, like water against posts.
function startLakeBed() {
  const len = ctx.sampleRate * 3;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    const white = Math.random() * 2 - 1;
    last = (last + 0.02 * white) / 1.02;
    data[i] = last * 3.2;
  }
  const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
  const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 420;
  const g = ctx.createGain(); g.gain.value = 0.05;
  const lfo = ctx.createOscillator(); lfo.frequency.value = 0.09;
  const lfoGain = ctx.createGain(); lfoGain.gain.value = 0.025;
  lfo.connect(lfoGain).connect(g.gain);
  src.connect(filter).connect(g).connect(master);
  src.start(); lfo.start();
}

export const sfx = {
  castCharge() { tone(220, 0.5, { type: 'triangle', gain: 0.05, slide: 240 }); },
  castThrow() { noiseBurst(0.35, { gain: 0.12, from: 2400, to: 700 }); },
  splash(big = false) {
    noiseBurst(big ? 0.55 : 0.3, { gain: big ? 0.4 : 0.22, from: 1500, to: 240 });
    tone(big ? 180 : 260, 0.25, { gain: 0.1, slide: -120 });
  },
  nibble() { tone(880, 0.09, { type: 'triangle', gain: 0.12 }); },
  bite() {
    tone(1175, 0.16, { type: 'square', gain: 0.1 });
    tone(1568, 0.22, { type: 'square', gain: 0.1, delay: 0.09 });
    noiseBurst(0.3, { gain: 0.3, from: 1800, to: 300 });
  },
  hook() { tone(523, 0.18, { type: 'triangle', gain: 0.2, slide: 260 }); },
  reelClick() { noiseBurst(0.04, { gain: 0.07, from: 3200, to: 2400 }); },
  strain() { tone(98, 0.3, { type: 'sawtooth', gain: 0.05, slide: 40 }); },
  snap() {
    noiseBurst(0.18, { gain: 0.35, from: 3800, to: 900 });
    tone(1400, 0.3, { gain: 0.12, slide: -1100 });
  },
  escape() { tone(392, 0.5, { type: 'triangle', gain: 0.14, slide: -180 }); },
  catchFanfare(rarity = 1) {
    const base = [523, 659, 784, 1047, 1319];
    const notes = base.slice(0, 2 + rarity);
    notes.forEach((f, i) => tone(f, 0.42, { type: 'triangle', gain: 0.18, delay: i * 0.11 }));
    noiseBurst(0.6, { gain: 0.2, from: 1200, to: 260, delay: 0.05 });
  },
  coin() {
    tone(1568, 0.12, { type: 'square', gain: 0.07 });
    tone(2093, 0.2, { type: 'square', gain: 0.07, delay: 0.07 });
  },
  buy() { sfx.coin(); tone(784, 0.25, { type: 'triangle', gain: 0.14, delay: 0.12 }); },
  denied() { tone(196, 0.25, { type: 'square', gain: 0.08 }); },
  bird() {
    const f = 2400 + Math.random() * 900;
    tone(f, 0.14, { gain: 0.035, slide: 500 });
    tone(f * 1.12, 0.12, { gain: 0.03, slide: -350, delay: 0.16 });
  },
  page() { noiseBurst(0.16, { gain: 0.1, from: 2600, to: 1200 }); },
};
