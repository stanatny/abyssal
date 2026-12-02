import { RecordedAudioBank } from "./recorded_audio_bank.js";

const cues = {
  shoreLeap: { fallback: "fault", gain: 0.89 },
  branchDive: { fallback: "claw", gain: 0.9 },
  splashdown: { fallback: "water", gain: 0.99 },
  inhale: { fallback: "breath", gain: 0.81 },
};

export const MAPINGUARI_CUE_URLS = Object.freeze({
  shoreLeap: new URL(
    "./assets/audio/mapinguari_shore_leap.wav",
    import.meta.url,
  ).href,
  branchDive: new URL(
    "./assets/audio/mapinguari_branch_dive.wav",
    import.meta.url,
  ).href,
  splashdown: new URL(
    "./assets/audio/mapinguari_splashdown.wav",
    import.meta.url,
  ).href,
  inhale: new URL("./assets/audio/mapinguari_inhale.wav", import.meta.url).href,
});

/** 只在进入亚马逊后准备；解码完成前发起的动作没有待播队列。 */
export class MapinguariSoundBank {
  constructor(bank = new RecordedAudioBank(MAPINGUARI_CUE_URLS)) {
    this.bank = bank;
    this.buffers = new Map();
    this.encounterRetryAt = null;
  }

  async prepare(context, { allowEncounterRetry = true } = {}) {
    this.encounterRetryAt = null;
    try {
      this.buffers = await this.bank.load(context);
      return true;
    } catch {
      if (allowEncounterRetry) this.encounterRetryAt = context.currentTime + 5;
      return false;
    }
  }

  play(audio, event, { owner, distance } = {}) {
    if (
      audio.regionId !== "amazon" ||
      !Object.hasOwn(cues, event) ||
      !Number.isFinite(distance) ||
      distance < 0 ||
      distance >= 300 ||
      !audio.effectReady("mapinguari_" + event, 0.55)
    )
      return false;
    // 首次网络超时后，只有下一次可听的真实动作允许再试一次。当前动作仍使用回退。
    if (
      this.encounterRetryAt !== null &&
      audio.context.currentTime >= this.encounterRetryAt
    )
      void this.prepare(audio.context, { allowEncounterRetry: false });
    const spec = cues[event],
      pool = audio.lordAttackAudio;
    const recorded = this.buffers.get(event);
    const fallback = pool.buffers.get(spec.fallback);
    const buffer = recorded ?? fallback ?? audio.noiseBuffer;
    return pool.playSample(audio, event, buffer, {
      owner,
      distance,
      duration: recorded ? buffer.duration : fallback ? 0.45 : 0.12,
      level: recorded ? spec.gain : fallback ? 0.48 : 0.035,
    });
  }
}
