// Neon Strikers — every sound is synthesised with WebAudio. No audio
// files, no network. In Node (no window) every call is a silent no-op.

export function createAudio() {
  let ctx = null;
  const ensure = () => {
    if (typeof window === 'undefined') return null;
    try {
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        ctx = new AC();
      }
      if (ctx.state === 'suspended') void ctx.resume();
      return ctx;
    } catch {
      return null;
    }
  };

  const tone = (freq, dur, type, gain, slideTo = null, delay = 0) => {
    const ac = ensure();
    if (!ac) return;
    try {
      const t0 = ac.currentTime + delay;
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t0);
      if (slideTo !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g);
      g.connect(ac.destination);
      osc.start(t0);
      osc.stop(t0 + dur + 0.05);
    } catch {
      // Sound is garnish; a failure must never stop the match.
    }
  };

  return {
    // A low thump for a kick: sine dropping from 130 Hz to 45 Hz.
    kick(power = 1) {
      tone(130, 0.14, 'sine', 0.5 * power, 45);
    },
    // The referee's whistle: two short blasts of a bright square wave.
    whistle(long = false) {
      tone(2350, 0.16, 'square', 0.12);
      tone(2350, long ? 0.5 : 0.16, 'square', 0.12, null, 0.22);
    },
    // A goal chime: a rising four-note arpeggio.
    goal() {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((f, i) => tone(f, 0.34, 'triangle', 0.22, null, i * 0.09));
    },
  };
}
