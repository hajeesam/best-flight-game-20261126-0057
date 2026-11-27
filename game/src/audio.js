// Tiny procedural sound: no audio files, everything is an oscillator. The engine hums with
// the throttle, rings chime, missions fanfare, hits thud. All of it is guarded — a browser
// without audio, or one that refuses it, plays the game silent instead of breaking it.

export function createAudio() {
  let context = null;
  let engine = null;
  let engineGain = null;

  function ensure() {
    if (context !== null) return true;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return false;
      context = new AudioContext();
      engine = context.createOscillator();
      engine.type = 'sawtooth';
      engine.frequency.value = 70;
      engineGain = context.createGain();
      engineGain.gain.value = 0;
      const filter = context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 320;
      engine.connect(filter);
      filter.connect(engineGain);
      engineGain.connect(context.destination);
      engine.start();
      return true;
    } catch {
      return false;
    }
  }

  /** Call from a user gesture: browsers only allow sound after one. */
  function unlock() {
    if (!ensure()) return;
    if (context.state === 'suspended') context.resume().catch(() => {});
  }

  /** The engine's pitch and loudness follow the throttle, 0..1. */
  function setEngine(throttle, airborne) {
    if (context === null || engine === null) return;
    try {
      engine.frequency.value = 62 + throttle * 58;
      engineGain.gain.value = airborne ? 0.015 + throttle * 0.03 : 0.008;
    } catch {
      // Sound is garnish: never let it break the frame.
    }
  }

  function beep(freq, seconds, type, volume) {
    if (!ensure()) return;
    try {
      const osc = context.createOscillator();
      const gain = context.createGain();
      osc.type = type || 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(volume || 0.06, context.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + seconds);
      osc.connect(gain);
      gain.connect(context.destination);
      osc.start();
      osc.stop(context.currentTime + seconds);
    } catch {
      // Silent is fine.
    }
  }

  return {
    unlock,
    setEngine,
    ring() {
      beep(880, 0.18, 'sine', 0.07);
      setTimeout(() => beep(1318, 0.22, 'sine', 0.06), 90);
    },
    mission() {
      beep(523, 0.14, 'triangle', 0.07);
      setTimeout(() => beep(659, 0.14, 'triangle', 0.07), 110);
      setTimeout(() => beep(784, 0.22, 'triangle', 0.08), 220);
    },
    hit() {
      beep(140, 0.2, 'square', 0.08);
    },
    crash() {
      beep(90, 0.5, 'sawtooth', 0.09);
    },
    land() {
      beep(392, 0.16, 'sine', 0.06);
      setTimeout(() => beep(523, 0.2, 'sine', 0.06), 130);
    },
  };
}
