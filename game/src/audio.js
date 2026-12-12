// Tiny WebAudio synth: every sound is generated, no audio files ship.
// The context is created on the first user gesture (browser autoplay rules)
// and stays silent in screenshot mode.

let ctx = null;
let muted = false;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function ensure() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return ctx; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  return ctx;
}

function tone(freq, when, length, type = 'sine', gain = 0.12) {
  if (muted) return;
  const ac = ensure();
  if (!ac) return;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  const t0 = ac.currentTime + when;
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  amp.gain.setValueAtTime(gain, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + length);
  osc.connect(amp).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + length + 0.02);
}

export const sfx = {
  step() { tone(180 + Math.random() * 40, 0, 0.06, 'triangle', 0.03); },
  bump() { tone(90, 0, 0.09, 'square', 0.05); },
  shard() { tone(880, 0, 0.16); tone(1318, 0.09, 0.22); },
  unlock() { [523, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.09, 0.24)); },
  win() { [392, 523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, i * 0.11, 0.3)); },
  click() { tone(660, 0, 0.07, 'triangle', 0.06); },
};
