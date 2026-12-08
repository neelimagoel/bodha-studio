/* ==========================================================================
   Bodha Studio · src/core/foley.js
   Synthesized Web Audio foley (zero external audio files).
   ========================================================================== */

export function createFoley() {
  let ctx = null;
  let out = null;
  let noiseBuf = null;
  let muted = false;

  const PENTATONIC = Array.of(0, 2, 4, 7, 9, 12);
  const hz = (midi) => 440 * Math.pow(2, (midi - 69) / 12);

  const snap = (midi) => {
    const octave = Math.floor(midi / 12);
    const pc = midi - octave * 12;
    let best = PENTATONIC[0];
    let dist = Infinity;
    PENTATONIC.forEach((p) => {
      if (Math.abs(p - pc) < dist) { dist = Math.abs(p - pc); best = p; }
    });
    return octave * 12 + best;
  };

  const pitchFor = (weight) => snap(Math.max(46, Math.min(88, 86 - Math.abs(weight) * 2.4)));

  const ready = () => {
    if (muted) return null;
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try {
        ctx = new AC();
      } catch (err) {
        return null;
      }
      const comp = ctx.createDynamicsCompressor();
      out = ctx.createGain();
      out.gain.value = 0.55;
      out.connect(comp);
      comp.connect(ctx.destination);

      noiseBuf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.03), ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
      }
    }
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  };

  const voice = (type, freq, t, peak, decay, attack = 0.004) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(peak, t + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    osc.connect(gain);
    gain.connect(out);
    osc.start(t);
    osc.stop(t + decay + 0.05);
  };

  return {
    isMuted: () => muted,
    setMuted(value) {
      muted = Boolean(value);
      if (muted && ctx) ctx.suspend();
    },
    unlock() { ready(); },

    tap(weight, delay = 0) {
      const c = ready();
      if (!c) return;
      const t = c.currentTime + delay;
      const f = hz(pitchFor(weight));
      voice("sine", f, t, 0.55, 0.6);
      voice("sine", f * 4, t, 0.14, 0.14);
      voice("triangle", f * 0.5, t, 0.16, 0.32);

      const click = c.createBufferSource();
      const band = c.createBiquadFilter();
      const g = c.createGain();
      click.buffer = noiseBuf;
      band.type = "bandpass";
      band.frequency.value = Math.min(5000, f * 3);
      band.Q.value = 1.2;
      g.gain.value = 0.22;
      click.connect(band);
      band.connect(g);
      g.connect(out);
      click.start(t);
    },

    pop(weight) {
      const c = ready();
      if (!c) return;
      const t = c.currentTime;
      const f = hz(pitchFor(weight));
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.exponentialRampToValueAtTime(f * 0.6, t + 0.09);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.22, t + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);
      osc.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.18);
    },

    chime(delay = 0.3) {
      const c = ready();
      if (!c) return;
      const t = c.currentTime + delay;
      [523.25, 783.99, 1046.5].forEach((f, i) => {
        voice("sine", f, t + i * 0.07, 0.26, 1.9, 0.02);
        voice("triangle", f * 2, t + i * 0.07, 0.04, 1.0, 0.02);
      });
    },

    close() {
      if (ctx) {
        ctx.close().catch(() => {});
        ctx = null;
      }
    }
  };
}
