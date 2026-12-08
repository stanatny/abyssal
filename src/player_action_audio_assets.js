import { RecordedAudioBank } from "./recorded_audio_bank.js";

/** 可选角色冲刺、技能与出入水短拟音，来源、授权与处理参数见 docs/audio_sources.md。 */
export const PLAYER_ACTION_AUDIO_URLS = Object.freeze({
  sprint_swim: new URL("./assets/audio/player_sprint_swim.wav", import.meta.url)
    .href,
  sprint_jet: new URL("./assets/audio/player_sprint_jet.wav", import.meta.url)
    .href,
  sprint_mech: new URL("./assets/audio/player_sprint_mech.wav", import.meta.url)
    .href,
  sprint_swim_loop: new URL(
    "./assets/audio/player_sprint_swim_loop.wav",
    import.meta.url,
  ).href,
  sprint_jet_loop: new URL(
    "./assets/audio/player_sprint_jet_loop.wav",
    import.meta.url,
  ).href,
  sprint_mech_loop: new URL(
    "./assets/audio/player_sprint_mech_loop.wav",
    import.meta.url,
  ).href,
  torpedo_launch: new URL(
    "./assets/audio/player_torpedo_launch.wav",
    import.meta.url,
  ).href,
  torpedo_explosion: new URL(
    "./assets/audio/player_torpedo_explosion.wav",
    import.meta.url,
  ).href,
  orca_sonar: new URL("./assets/audio/player_orca_sonar.wav", import.meta.url)
    .href,
  squid_ink: new URL("./assets/audio/player_squid_ink.wav", import.meta.url)
    .href,
  breach: new URL("./assets/audio/player_breach.wav", import.meta.url).href,
  splash: new URL("./assets/audio/player_splash.wav", import.meta.url).href,
});

/** 玩家动作短样本缓存；异步下载与解码只写入缓存，不创建声源或补播旧事件。 */
export class PlayerActionAudioBank extends RecordedAudioBank {
  constructor(options) {
    super(PLAYER_ACTION_AUDIO_URLS, options);
  }
}
