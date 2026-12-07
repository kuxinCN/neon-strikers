// Tiny WebAudio bleeps, synthesised in code (no audio files): a kick thump, the referee's
// whistle and a rising goal cheer. Everything is guarded: with no AudioContext, or before the
// first user gesture unlocks one, the game is simply silent.
let ctx = null;

function ac() {
  if (ctx) return ctx;
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
  } catch {
    ctx = null;
  }
  return ctx;
}

function tone(freq, t0, dur, type, gain) {
  const a = ac();
  if (!a) return;
  const osc = a.createOscillator();
  const g = a.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  g.gain.setValueAtTime(gain, a.currentTime + t0);
  g.gain.exponentialRampToValueAtTime(0.001, a.currentTime + t0 + dur);
  osc.connect(g).connect(a.destination);
  osc.start(a.currentTime + t0);
  osc.stop(a.currentTime + t0 + dur + 0.02);
}

export function sfxKick() {
  tone(120, 0, 0.09, 'sine', 0.16);
}

export function sfxWhistle(times = 1) {
  for (let i = 0; i < times; i += 1) tone(2350, i * 0.22, 0.16, 'square', 0.05);
}

export function sfxGoal() {
  tone(523, 0, 0.14, 'triangle', 0.14);
  tone(659, 0.12, 0.14, 'triangle', 0.14);
  tone(784, 0.24, 0.22, 'triangle', 0.16);
  tone(1046, 0.38, 0.34, 'triangle', 0.16);
}
