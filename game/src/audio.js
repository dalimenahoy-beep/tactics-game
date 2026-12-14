// Ashbanner Tactics — synthesized sound effects, no audio files.
// Everything is oscillators and filtered noise, created on first user input.

let ctx = null;
let muted = false;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { ctx = null; }
}

export function toggleMute() { muted = !muted; return muted; }
export function isMuted() { return muted; }

function tone(freq, dur, type = 'sine', gain = 0.12, slideTo = null, delay = 0) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  amp.gain.setValueAtTime(gain, t);
  amp.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(amp).connect(ctx.destination);
  osc.start(t); osc.stop(t + dur + 0.02);
}

function noise(dur, gain = 0.1, delay = 0, lowpass = 1200) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + delay;
  const buffer = ctx.createBuffer(1, ctx.sampleRate * dur, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const src = ctx.createBufferSource(); src.buffer = buffer;
  const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = lowpass;
  const amp = ctx.createGain(); amp.gain.value = gain;
  src.connect(filter).connect(amp).connect(ctx.destination);
  src.start(t);
}

export const sfx = {
  select: () => tone(660, 0.07, 'triangle', 0.06),
  move: () => { noise(0.12, 0.05, 0, 700); tone(220, 0.1, 'sine', 0.04, 180); },
  swing: () => noise(0.14, 0.12, 0, 2400),
  hit: () => { noise(0.16, 0.16, 0, 900); tone(140, 0.16, 'square', 0.07, 70); },
  crit: () => { noise(0.2, 0.2, 0, 1600); tone(880, 0.18, 'sawtooth', 0.08, 220); },
  miss: () => tone(500, 0.14, 'sine', 0.06, 900),
  fire: () => { noise(0.45, 0.18, 0, 600); tone(90, 0.4, 'sawtooth', 0.06, 45); },
  heal: () => { tone(523, 0.16, 'sine', 0.08); tone(784, 0.22, 'sine', 0.08, null, 0.1); },
  death: () => tone(320, 0.4, 'triangle', 0.1, 60),
  turn: () => { tone(392, 0.14, 'triangle', 0.08); tone(587, 0.2, 'triangle', 0.08, null, 0.12); },
  enemyTurn: () => { tone(196, 0.2, 'sawtooth', 0.05); tone(147, 0.3, 'sawtooth', 0.05, null, 0.14); },
  victory: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.3, 'triangle', 0.1, null, i * 0.14)),
  defeat: () => [392, 330, 262, 196].forEach((f, i) => tone(f, 0.34, 'triangle', 0.09, null, i * 0.17)),
};
