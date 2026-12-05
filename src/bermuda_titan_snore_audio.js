// A closed-mouth, two-part rasp. Harmonics in the 100–350 Hz band keep the low
// breath audible on small speakers without raising the gain of the awakening roar.
export function createTitanSnoreSamples(sampleRate = 12000) {
  const sampleCount = Math.ceil(1.65 * sampleRate);
  const samples = new Float32Array(sampleCount);
  let seed = 0x77aca,
    haze = 0,
    phase = 0;
  for (let i = 0; i < sampleCount; i++) {
    const t = i / sampleRate,
      u = t / 1.65;
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    haze += 0.18 * (seed / 2147483648 - 1 - haze);
    phase +=
      (2 * Math.PI * (46 - 12 * u + 3 * Math.sin(Math.PI * u))) / sampleRate;
    const fold = 0.62 + 0.38 * Math.tanh(1.6 * Math.sin(t * (43 - 8 * u)));
    const throat =
      0.26 * Math.sin(phase) +
      0.22 * Math.sin(phase * 2) +
      0.14 * Math.sin(phase * 3) +
      0.09 * Math.sin(phase * 5) +
      0.045 * Math.sin(phase * 7);
    const inhale = Math.exp(-(((t - 0.56) / 0.31) ** 2));
    const exhale = Math.exp(-(((t - 1.12) / 0.24) ** 2));
    const taper = Math.min(1, t / 0.06, (1.65 - t) / 0.14);
    samples[i] =
      (inhale * (fold * throat + 0.15 * haze) +
        exhale * (0.55 * throat + 0.35 * haze)) *
      taper;
  }
  return samples;
}

export class BermudaTitanSnoreAudio {
  play(audio, strength) {
    const context = audio.context;
    if (
      !audio.canPlay() ||
      !Number.isFinite(strength) ||
      strength <= 0 ||
      this.source ||
      (context.state !== "running" && !audio.isOffline())
    )
      return false;
    if (this.context !== context || !this.buffer) {
      const pcm = createTitanSnoreSamples();
      this.context = context;
      this.buffer = context.createBuffer(1, pcm.length, 12000);
      this.buffer.getChannelData(0).set(pcm);
    }
    const at = context.currentTime,
      source = context.createBufferSource(),
      gain = context.createGain();
    this.source = source;
    this.gain = gain;
    source.buffer = this.buffer;
    gain.gain.setValueAtTime(0.44 * Math.min(1, strength), at);
    source.connect(gain).connect(audio.combatEffects);
    audio.releaseWhenEnded(source, [source, gain], () => {
      if (this.source === source) {
        this.source = null;
        this.gain = null;
      }
    });
    source.start(at);
    return true;
  }
  stop() {
    if (!this.source) return;
    const now = this.context.currentTime;
    this.gain.gain.setTargetAtTime(0, now, 0.01);
    try {
      this.source.stop(now + 0.035);
    } catch {
      /* Already ended. */
    }
    this.source = null;
    this.gain = null;
  }
}
