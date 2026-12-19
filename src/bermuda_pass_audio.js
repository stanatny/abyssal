// 同一只守护兽在洞外隔着水层的长鸣。固定低采样率，进图时仅合成一次。
export const PASS_CALL_RATE = 12000;
export const PASS_CALL_SECONDS = 9.8;

function swell(t, center, width) {
  const u = (t - center) / width;
  return Math.exp(-u * u);
}

export function createPassCall() {
  const rate = PASS_CALL_RATE,
    length = Math.round(PASS_CALL_SECONDS * rate),
    dry = new Float32Array(length);
  let seed = 0x1bca,
    swellNoise = 0,
    breath = 0,
    pressure = 0,
    phase = 0,
    cry = 0;
  const tau = 2 * Math.PI;
  for (let i = 0; i < length; i++) {
    const t = i / rate;
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const white = seed / 2147483648 - 1;
    breath += 0.23 * (white - breath);
    pressure += 0.044 * (breath - pressure);
    swellNoise += 0.0014 * (pressure - swellNoise);

    // 先听见远处的水压，再让喉音向上攀升、破音滑落，最后留下变低的余鸣。
    const inhale = swell(t, 1.04, 0.68),
      rise = swell(t, 2.61, 1.26),
      fall = swell(t, 5.56, 1.46),
      tremor = Math.sin(23 * t + 1.4 * Math.sin(4.3 * t)),
      hz = 48 + 22 * rise - 6 * fall + 2.2 * Math.sin(2.4 * t) + 0.58 * tremor;
    phase += (tau / rate) * (hz + 13 * swellNoise);
    cry +=
      (tau / rate) *
      (3.83 * hz + 53 * swell(t, 1.92, 0.91) + 3 * tremor + 50 * swellNoise);
    const rasp =
      (0.87 + 0.12 * tremor + 0.95 * swellNoise) *
      (0.36 * Math.sin(phase) +
        0.25 * Math.sin(2 * phase) +
        0.17 * Math.sin(3 * phase) +
        0.09 * Math.sin(5 * phase + 1.35 * breath));
    const moan = 0.19 * Math.sin(cry) + 0.038 * Math.sin(2 * cry + breath);
    dry[i] =
      (0.31 * inhale + rise + 0.69 * fall) * rasp +
      (swell(t, 2.1, 1.08) + 0.36 * fall) * moan +
      (0.78 * inhale + 0.29 * rise + 0.58 * fall) * pressure +
      0.09 * (rise + fall) * (breath - pressure);
    dry[i] *= 0.76;
  }
  // 低频保持居中，两侧的远近反射错开。回声写入有限样本，随声源一起停止。
  return [0, 1].map((side) => {
    const out = new Float32Array(length),
      near = side ? 2033 : 1373,
      far = side ? 6619 : 7523;
    let echo = 0;
    for (let i = 0; i < length; i++) {
      echo +=
        0.17 *
        ((i >= near ? dry[i - near] * 0.24 : 0) +
          (i >= far ? out[i - far] * 0.31 : 0) -
          echo);
      const fade = Math.min(
        1,
        i / (rate * 0.4),
        (length - 1 - i) / (rate * 1.2),
      );
      out[i] = (dry[i] + echo) * fade * fade * (3 - 2 * fade);
    }
    return out;
  });
}

export class BermudaPassAudio {
  prepare(context) {
    if (!context?.createBuffer || context.state === "closed") return false;
    if (context === this.context && this.buffer) return true;
    this.stop();
    const channels = createPassCall();
    this.context = context;
    this.buffer = context.createBuffer(2, channels[0].length, PASS_CALL_RATE);
    channels.forEach((data, i) => this.buffer.getChannelData(i).set(data));
    return true;
  }

  play(audio, owner) {
    const context = audio.context;
    if (
      this.voice ||
      !audio.canPlay() ||
      (context.state !== "running" && !audio.isOffline()) ||
      !this.prepare(context)
    )
      return false;
    const source = context.createBufferSource(),
      gain = context.createGain();
    source.buffer = this.buffer;
    gain.gain.value = 0.35;
    source.connect(gain).connect(audio.combatEffects);
    this.voice = { source, gain, owner };
    audio.releaseWhenEnded(source, [source, gain], () => {
      if (this.voice?.source === source) this.voice = null;
    });
    source.start(context.currentTime);
    return true;
  }

  stop(owner) {
    if (!this.voice || (owner && this.voice.owner !== owner)) return;
    const { source, gain } = this.voice,
      now = this.context.currentTime;
    gain.gain.setTargetAtTime(0, now, 0.004);
    source.stop(now + 0.024);
    this.voice = null;
  }
}
