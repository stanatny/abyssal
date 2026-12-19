import { QuestAudioBank } from "./quest_audio_assets.js";
import { RecordedMusic } from "./recorded_music.js";
import { HAWAII_SCORE, hawaiiPhrase, hawaiiMix } from "./music_hawaii.js";
import { OdysseyMusic, ODYSSEY_SCORE } from "./music_odyssey.js";
import { PenglaiMusic, PENGLAI_SCORE } from "./music_penglai.js";
import { AmazonMusic, AMAZON_SCORE } from "./music_amazon.js";
import { EuropaMusic, EUROPA_SCORE } from "./music_europa.js";
import { MarianaMusic, MARIANA_SCORE } from "./music_mariana.js";
import { BermudaMusic, BERMUDA_SCORE } from "./music_bermuda.js";
import { CombatAudioBank } from "./combat_audio_assets.js";
import { MapinguariSoundBank } from "./mapinguari_audio.js";
import { LordAttackAudio } from "./lord_attack_audio.js";
import { ZombieAudioBank } from "./zombie_audio_assets.js";
import { PlayerActionAudioBank } from "./player_action_audio_assets.js";
import { HumanVoiceBank } from "./human_voice_assets.js";
import { createFeedingSound } from "./feeding_audio.js";
import { createWaterAmbience } from "./water_ambience.js";
import { AtlantisMusic, ATLANTIS_SCORE } from "./music_atlantis.js";
import { BermudaPassAudio } from "./bermuda_pass_audio.js";
import { BermudaTitanSnoreAudio } from "./bermuda_titan_snore_audio.js";
import { BermudaTitanAwakenAudio } from "./bermuda_titan_awaken_audio.js";

/**
 * OceanAudio 提供原创海洋配乐、分层水下音效与随应用打包的真人呼喊。
 * 参数：options.context 可传入 OfflineAudioContext，便于真实离线验音。
 * 音频图仅在用户手势后创建，start 可重复调用，所有节拍由 update 推进。
 */
export class OceanAudio {
  constructor({
    context = null,
    questAudioBank = new QuestAudioBank(),
    humanVoiceBank = new HumanVoiceBank(),
    combatAudioBank = new CombatAudioBank(),
    zombieAudioBank = new ZombieAudioBank(),
    playerActionAudioBank = new PlayerActionAudioBank(),
    lordAttackAudio = new LordAttackAudio(),
    titanAwakenAudio = new BermudaTitanAwakenAudio(),
  } = {}) {
    this.context = context;
    this.questAudioBank = questAudioBank;
    this.questBuffers = new Map();
    this.questVoices = new Set();
    this.questPreparation = null;
    this.humanVoiceBank = humanVoiceBank;
    this.combatAudioBank = combatAudioBank;
    this.zombieAudioBank = zombieAudioBank;
    this.playerActionAudioBank = playerActionAudioBank;
    this.lordAttackAudio = lordAttackAudio;
    this.mapinguariSounds = new MapinguariSoundBank();
    this.titanAwakenAudio = titanAwakenAudio;
    this.titanSnoreAudio = new BermudaTitanSnoreAudio();
    this.passAudio = new BermudaPassAudio();
    this.zombieSoundState = "idle";
    this.zombieSoundPreparation = null;
    this.zombieBuffers = new Map();
    this.zombieVoices = new Map();
    this.playerActionSoundState = "idle";
    this.playerActionSoundPreparation = null;
    this.playerActionBuffers = new Map();
    this.playerActionVoices = new Map();
    this.sprintLoop = null;
    this.duckUntil = 0;
    this.duckLevel = 1;
    this.combatSoundState = "idle";
    this.combatSoundPreparation = null;
    this.combatVoices = new Map();
    this.combatFeedingGains = new WeakMap();
    this.humanVoiceState = "idle";
    this.humanVoicePreparation = null;
    this.enabled = true;
    this.paused = false;
    this.ready = false;
    this.step = 0;
    this.nextStep = 0;
    this.nextHeartbeat = 0;
    this.lastDanger = 0;
    this.pursuing = false;
    this.musicCombat = false;
    this.musicBoss = false;
    this.hawaiiPursuitUntil = -Infinity;
    this.boss = false;
    this.bossKind = null;
    this.depth = 0;
    this.cave = false;
    this.escaping = false;
    this.aboveWater = false;
    this.ink = 0;
    this.voices = new Set();
    this.musicVoices = new Map();
    this.musicDestinations = new Set();
    this.regionId = "hawaii";
    this.atlantisMusic = null;
    this.bermudaMusic = null;
    this.marianaMusic = null;
    this.europaMusic = null;
    this.amazonMusic = null;
    this.penglaiMusic = null;
    this.odysseyMusic = null;
    this.retiredMusicRooms = [];
    this.pauseTimer = null;
    this.feedingVoices = new Map();
    this.feedingBuffers = new Map();
    this.cooldowns = new Map();
    this.beat = HAWAII_SCORE.beat;
    this.randomState = 82197;
  }

  /** start 激活或恢复音频，复用已有音频图；无参数，无返回值。 */
  start() {
    if (!this.context) {
      const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!Audio) return;
      this.context = new Audio();
    }
    if (this.context.state === "closed") return;
    if (!this.ready) this.createGraph();
    void this.prepareHumanVoices();
    void this.prepareCombatSounds();
    void this.prepareQuestSounds();
    void this.prepareZombieSounds();
    void this.preparePlayerActionSounds();
    void this.prepareTitanAwakenSound();
    if (this.regionId === "bermuda") this.passAudio.prepare(this.context);
    if (this.regionId === "amazon")
      void this.mapinguariSounds.prepare(this.context);
    void this.recordedMusic.setRegion(this.regionId);
    this.setPaused(false);
    this.update(0, this.lastDanger, {
      boss: this.boss,
      bossKind: this.bossKind,
      pursuing: this.pursuing,
      depth: this.depth,
      aboveWater: this.aboveWater,
      ink: this.ink,
      cave: this.cave,
      escaping: this.escaping,
    });
  }

  /**
   * setRegion 切换地图配乐并淡出旧乐句；regionId 为地图 ID，返回实际配乐 ID。
   * 可在用户手势前调用，不创建上下文；未知地图沿用夏威夷主题。
   */
  setRegion(regionId) {
    const next = [
      "hawaii",
      "atlantis",
      "bermuda",
      "mariana",
      "europa",
      "amazon",
      "penglai",
      "odyssey",
    ].includes(regionId)
      ? regionId
      : "hawaii";
    if (next === this.regionId) return next;
    this.stopQuestSounds();
    this.titanAwakenAudio.reset();
    this.regionId = next;
    this.cave = false;
    this.escaping = false;
    if (this.recordedMusic) void this.recordedMusic.setRegion(next);
    this.beat =
      next === "odyssey"
        ? ODYSSEY_SCORE.beat
        : next === "penglai"
          ? PENGLAI_SCORE.beat
          : next === "amazon"
            ? AMAZON_SCORE.beat
            : next === "europa"
              ? EUROPA_SCORE.beat
              : next === "mariana"
                ? MARIANA_SCORE.beat
                : next === "atlantis"
                  ? ATLANTIS_SCORE.beat
                  : next === "bermuda"
                    ? BERMUDA_SCORE.beat
                    : HAWAII_SCORE.beat;
    this.step = 0;
    this.musicCombat = false;
    this.musicBoss = false;
    this.hawaiiPursuitUntil = -Infinity;
    if (!this.ready) return next;
    const now = this.context.currentTime;
    this.stopMusic(now);
    this.lordAttackAudio.stop();
    this.replaceMusicRoom(now);
    this.nextStep = now + 0.14;
    if (next === "atlantis") this.ensureAtlantisMusic().reset(now);
    if (next === "bermuda") {
      this.ensureBermudaMusic().reset(now);
      this.passAudio.prepare(this.context);
    }
    if (next === "mariana") this.ensureMarianaMusic().reset(now);
    if (next === "europa") this.ensureEuropaMusic().reset(now);
    if (next === "penglai") this.ensurePenglaiMusic().reset(now);
    if (next === "amazon") {
      this.ensureAmazonMusic().reset(now);
      void this.mapinguariSounds.prepare(this.context);
    }
    if (next === "odyssey") this.ensureOdysseyMusic().reset(now);
    return next;
  }

  /** 与既有领主短样本共享准备；完成时只缓存，不补播已经发生的拿宝事件。 */
  prepareTitanAwakenSound() {
    const context = this.context;
    if (!context || context.state === "closed") return Promise.resolve(false);
    try {
      this.titanAwakenAudio.prepare(context);
    } catch {
      return Promise.resolve(false);
    }
    return this.lordAttackAudio
      .prepare(context)
      .then((ready) => {
        if (this.context !== context || context.state === "closed")
          return false;
        if (ready)
          this.titanAwakenAudio.prepare(context, this.lordAttackAudio.buffers);
        return ready;
      })
      .catch(() => false);
  }

  /** 真实拿宝边沿触发一次；苏醒不是第五个领主，也不改变战斗配乐资格。 */
  titanAwaken() {
    if (this.regionId !== "bermuda") return false;
    this.stopBermudaPass();
    this.titanSnoreAudio.stop();
    return this.titanAwakenAudio.play(this);
  }

  /** 远景巨兽只在现身时呼唤一次，不触发追击或领主配乐。 */
  bermudaPass(owner) {
    return this.regionId === "bermuda" && this.passAudio.play(this, owner);
  }

  stopBermudaPass(owner) {
    this.passAudio.stop(owner);
  }

  titanSnore(strength = 1) {
    if (this.regionId !== "bermuda") return false;
    return this.titanSnoreAudio.play(this, strength);
  }

  /** 菜单预取四段任务音；异步完成不补播过去事件。 */
  preloadQuestSounds() {
    return this.questAudioBank
      .preload()
      .then(() => true)
      .catch(() => false);
  }
  prepareQuestSounds() {
    if (this.questPreparation) return this.questPreparation;
    if (!this.context?.decodeAudioData || this.context.state === "closed")
      return Promise.resolve(false);
    this.questPreparation = this.questAudioBank
      .load(this.context)
      .then((buffers) => {
        this.questBuffers = buffers;
        return true;
      })
      .catch(() => {
        this.questPreparation = null;
        return false;
      });
    return this.questPreparation;
  }
  stopQuestSounds() {
    this.stopBermudaPass();
    this.titanSnoreAudio.stop();
    for (const voice of this.questVoices) {
      try {
        voice.stop();
      } catch {
        /* 已结束。 */
      }
    }
    this.questVoices.clear();
  }
  /** 主线状态边沿调用一次；最大四声部，失败立即采用各自的短音型，永不延后重播。 */
  quest(kind) {
    const pitches = {
      key: [81, 88],
      mechanism: [67, 74, 79],
      guardian: [43, 55, 62],
      chest: [72, 76, 79, 84],
    };
    if (
      !pitches[kind] ||
      !(
        this.regionId === "atlantis" ||
        (this.regionId === "amazon" &&
          ["key", "mechanism", "chest"].includes(kind)) ||
        (this.regionId === "bermuda" && ["mechanism", "chest"].includes(kind))
      ) ||
      !this.effectReady(`quest_${kind}`, 1)
    )
      return false;
    const at = this.context.currentTime + 0.005,
      buffer = this.questBuffers.get(kind);
    if (!buffer) {
      pitches[kind].forEach((p, i) =>
        this.note(midi(p), at + i * 0.13, 0.7, 0.09, this.effects, {
          attack: 0.01,
        }),
      );
      return true;
    }
    if (this.questVoices.size >= 4) {
      const first = this.questVoices.values().next().value;
      first.stop();
      this.questVoices.delete(first);
    }
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    source.loop = false;
    const gain = this.makeBus(0.72);
    source.connect(gain);
    const nodes = [source, gain];
    this.connectVoice(gain, this.effects, 0, nodes);
    this.questVoices.add(source);
    this.releaseWhenEnded(source, nodes, () => this.questVoices.delete(source));
    source.start(at);
    source.stop(at + buffer.duration + 0.01);
    return true;
  }

  /** preloadHumanVoices 在菜单预取录音，不激活AudioContext；返回是否成功。 */
  preloadHumanVoices() {
    return this.humanVoiceBank
      .preload()
      .then(() => true)
      .catch(() => false);
  }

  /** prepareHumanVoices 解码并缓存男女声线；异步完成不会补播此前的捕食。 */
  prepareHumanVoices() {
    if (this.humanVoicePreparation) return this.humanVoicePreparation;
    if (!this.context?.decodeAudioData || this.context.state === "closed")
      return Promise.resolve(false);
    this.humanVoiceState = "loading";
    this.humanVoicePreparation = this.humanVoiceBank
      .load(this.context)
      .then((buffers) => {
        for (const [sex, buffer] of buffers)
          this.feedingBuffers.set(`human_${sex}`, buffer);
        this.humanVoiceState = "ready";
        return true;
      })
      .catch(() => {
        this.humanVoiceState = "unavailable";
        this.humanVoicePreparation = null;
        return false;
      });
    return this.humanVoicePreparation;
  }

  /** preloadCombatSounds 在菜单预取四类拟音，独立于人声，不开启音频上下文。 */
  preloadCombatSounds() {
    return this.combatAudioBank
      .preload()
      .then(() => true)
      .catch(() => false);
  }

  /** prepareCombatSounds 缓存四类选定拟音；失败或完成都不重放旧捕食事件。 */
  prepareCombatSounds() {
    if (this.combatSoundPreparation) return this.combatSoundPreparation;
    if (!this.context?.decodeAudioData || this.context.state === "closed")
      return Promise.resolve(false);
    this.combatSoundState = "loading";
    this.combatSoundPreparation = this.combatAudioBank
      .load(this.context)
      .then((buffers) => {
        for (const [kind, buffer] of buffers)
          this.feedingBuffers.set(`combat_${kind}`, buffer);
        this.combatSoundState = "ready";
        return true;
      })
      .catch(() => {
        this.combatSoundState = "unavailable";
        this.combatSoundPreparation = null;
        return false;
      });
    return this.combatSoundPreparation;
  }

  /** 菜单预取两段技能拟音，不提前创建上下文或触发播放。 */
  preloadZombieSounds() {
    return this.zombieAudioBank
      .preload()
      .then(() => true)
      .catch(() => false);
  }

  /** 每个上下文只解码一次；失败立即回退，完成后不会补播过去的技能。 */
  prepareZombieSounds() {
    if (this.zombieSoundPreparation) return this.zombieSoundPreparation;
    if (!this.context?.decodeAudioData || this.context.state === "closed")
      return Promise.resolve(false);
    this.zombieSoundState = "loading";
    this.zombieSoundPreparation = this.zombieAudioBank
      .load(this.context)
      .then((buffers) => {
        this.zombieBuffers = buffers;
        this.zombieSoundState = "ready";
        return true;
      })
      .catch(() => {
        this.zombieSoundState = "unavailable";
        this.zombieSoundPreparation = null;
        // 解码失败时丢弃可能损坏的原字节，下次start可重新下载，避免永久坏缓存。
        this.zombieAudioBank.bytes?.clear();
        if (this.zombieAudioBank.pending) this.zombieAudioBank.pending = null;
        return false;
      });
    return this.zombieSoundPreparation;
  }

  /** 菜单预取可选角色冲刺与技能短拟音，不提前创建上下文或触发播放。 */
  preloadPlayerActionSounds() {
    return this.playerActionAudioBank
      .preload()
      .then(() => true)
      .catch(() => false);
  }

  /** 按上下文缓存玩家动作短样本；失败立即回退程序合成，晚到样本不补播旧动作。 */
  preparePlayerActionSounds() {
    if (this.playerActionSoundPreparation)
      return this.playerActionSoundPreparation;
    if (!this.context?.decodeAudioData || this.context.state === "closed")
      return Promise.resolve(false);
    this.playerActionSoundState = "loading";
    this.playerActionSoundPreparation = this.playerActionAudioBank
      .load(this.context)
      .then((buffers) => {
        this.playerActionBuffers = buffers;
        this.playerActionSoundState = "ready";
        return true;
      })
      .catch(() => {
        this.playerActionSoundState = "unavailable";
        this.playerActionSoundPreparation = null;
        this.playerActionAudioBank.bytes?.clear();
        if (this.playerActionAudioBank.pending)
          this.playerActionAudioBank.pending = null;
        return false;
      });
    return this.playerActionSoundPreparation;
  }

  /** 暂停、静音或重开时平滑停止玩家动作样本声源与持续冲刺循环，保留已解码缓存。 */
  stopPlayerActionVoices() {
    this.stopSprintLoop(true);
    const now = this.context?.currentTime ?? 0;
    for (const [source, { gain }] of this.playerActionVoices) {
      try {
        gain?.gain?.setTargetAtTime?.(0, now, 0.004);
        source.stop(now + 0.02);
      } catch {
        /* 已结束的声源直接清理。 */
      }
    }
    this.playerActionVoices.clear();
  }

  /** stopSprintLoop 平滑淡出并回收当前水下持续冲刺循环声源；immediate=true 用于暂停/静音/重开。 */
  stopSprintLoop(immediate = false) {
    const loop = this.sprintLoop;
    if (!loop) return;
    this.sprintLoop = null;
    const now = this.context?.currentTime ?? 0;
    const tau = immediate ? 0.006 : 0.055;
    const stopDelay = immediate ? 0.025 : 0.22;
    try {
      const param = loop.gain?.gain;
      if (param) {
        if (typeof param.cancelAndHoldAtTime === "function")
          param.cancelAndHoldAtTime(now);
        else if (typeof param.cancelScheduledValues === "function") {
          param.cancelScheduledValues(now);
          param.setValueAtTime?.(param.value ?? 0, now);
        }
        param.setTargetAtTime?.(0, now, tau);
      }
      loop.source.stop(now + stopDelay);
    } catch {
      /* 已结束的循环声源直接忽略。 */
    }
  }

  /**
   * setSprintLoop 控制水下持续冲刺背景音（低音量、不遮盖配乐与战斗音效）。
   * 机械鲨使用温和持续水下火焰喷射循环，乌贼使用喷流循环，虎鲸/丧尸鲨使用水流推进循环。
   */
  setSprintLoop(active, characterId = "orca") {
    if (!active || !this.canPlay() || this.aboveWater) {
      this.stopSprintLoop(false);
      return false;
    }
    const kind =
      characterId === "mechanical_shark"
        ? "sprint_mech_loop"
        : characterId === "squid"
          ? "sprint_jet_loop"
          : "sprint_swim_loop";
    const decoded =
      this.playerActionSoundState === "ready"
        ? this.playerActionBuffers.get(kind)
        : null;
    if (
      this.sprintLoop?.kind === kind &&
      this.sprintLoop.decoded === Boolean(decoded)
    )
      return true;
    if (this.sprintLoop) this.stopSprintLoop(true);
    const buffer = decoded || this.waterBuffer;
    if (!buffer) return false;
    const now = this.context.currentTime;
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.playbackRate.value = 1;
    const targetGain = decoded
      ? kind === "sprint_mech_loop"
        ? 0.28
        : kind === "sprint_jet_loop"
          ? 0.21
          : 0.24
      : 0.1;
    const gain = this.makeBus(0);
    gain.gain?.setValueAtTime?.(0, now);
    gain.gain?.setTargetAtTime?.(targetGain, now, 0.08);
    const bus = this.combatEffects || this.effects;
    const nodes = [source, gain];
    if (decoded) {
      source.connect(gain);
      this.connectVoice(gain, bus, 0, nodes);
    } else if (typeof this.context.createBiquadFilter === "function") {
      const filter = this.context.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = kind === "sprint_mech_loop" ? 560 : 380;
      filter.Q.value = 0.55;
      source.connect(filter);
      filter.connect(gain);
      nodes.push(filter);
      this.connectVoice(gain, bus, 0, nodes);
    } else {
      source.connect(gain);
      this.connectVoice(gain, bus, 0, nodes);
    }
    const entry = { source, gain, kind, decoded: Boolean(decoded) };
    this.sprintLoop = entry;
    this.releaseWhenEnded(source, nodes, () => {
      if (this.sprintLoop === entry) this.sprintLoop = null;
    });
    source.start(now);
    return true;
  }

  /** toggle 切换声音，首次使用时直接激活；返回当前是否启用声音。 */
  toggle() {
    if (!this.ready) {
      this.enabled = true;
      this.start();
      return this.enabled;
    }
    this.enabled = !this.enabled;
    if (!this.enabled) {
      this.titanAwakenAudio.stop();
      this.stopQuestSounds();
      this.stopCombatVoices();
      this.stopPlayerActionVoices();
      this.stopMusic(this.context.currentTime);
      this.recordedMusic?.stop();
      this.musicCombat = false;
      this.musicBoss = false;
      this.hawaiiPursuitUntil = -Infinity;
      if (this.atlantisMusic) this.atlantisMusic.combatActive = false;
      if (this.bermudaMusic) this.bermudaMusic.combatActive = false;
      if (this.marianaMusic) this.marianaMusic.combatActive = false;
      if (this.europaMusic) this.europaMusic.combatActive = false;
      if (this.amazonMusic) this.amazonMusic.combatActive = false;
      if (this.odysseyMusic) this.odysseyMusic.combatActive = false;
      if (this.penglaiMusic) this.penglaiMusic.combatActive = false;
    }
    this.master.gain.setTargetAtTime(
      this.enabled ? 0.76 : 0,
      this.context.currentTime,
      0.035,
    );
    if (this.enabled && !this.paused) {
      this.nextStep = this.context.currentTime + 0.035;
      const phrase = this.regionId !== "hawaii" ? 32 : 16;
      this.step -= this.step % phrase;
      this.resumeContext();
    }
    return this.enabled;
  }

  /** setPaused 暂停或继续声音时钟，参数为暂停状态，无返回值。 */
  setPaused(paused) {
    this.paused = Boolean(paused);
    if (this.paused) this.titanAwakenAudio.stop();
    if (!this.context || !this.ready) return;
    const now = this.context.currentTime;
    if (this.paused) {
      this.stopCombatVoices();
      this.stopPlayerActionVoices();
      this.stopQuestSounds();
    }
    const gain = this.pauseGate.gain;
    if (typeof gain.cancelAndHoldAtTime === "function")
      gain.cancelAndHoldAtTime(now);
    else {
      gain.cancelScheduledValues(now);
      gain.setValueAtTime(gain.value, now);
    }
    gain.linearRampToValueAtTime(this.paused ? 0 : 1, now + 0.025);
    clearTimeout(this.pauseTimer);
    this.pauseTimer = null;
    if (this.isOffline()) return;
    if (this.paused) {
      // 先渲染短淡出，再停时钟；快速继续必须撤销待执行的暂停。
      this.pauseTimer = setTimeout(() => {
        this.pauseTimer = null;
        if (this.paused && this.context.state === "running")
          this.context
            .suspend()
            .then(() => {
              if (!this.paused) this.resumeContext();
            })
            .catch(() => {});
      }, 35);
    } else this.resumeContext();
  }

  /** reset 清除上一局尾音和节拍，复用声音开关与主图；无参数，无返回值。 */
  reset() {
    this.titanAwakenAudio.reset();
    this.stopQuestSounds();
    this.lastDanger = 0;
    this.pursuing = false;
    this.musicCombat = false;
    this.musicBoss = false;
    this.hawaiiPursuitUntil = -Infinity;
    this.boss = false;
    this.bossKind = null;
    this.depth = 0;
    this.cave = false;
    this.escaping = false;
    this.aboveWater = false;
    this.ink = 0;
    this.step = 0;
    this.cooldowns.clear();
    this.feedingVoices.clear();
    this.zombieVoices.clear();
    this.combatVoices.clear();
    this.stopPlayerActionVoices();
    this.duckUntil = 0;
    this.duckLevel = 1;
    if (!this.ready) return;
    const now = this.context.currentTime;
    this.lordAttackAudio.stop();
    this.recordedMusic?.stop();
    this.stopMusic(now);
    for (const source of this.voices) {
      try {
        source.stop(now);
      } catch {
        /* 已结束的声部可以直接回收。 */
      }
    }
    this.voices.clear();
    this.nextStep = now + 0.035;
    this.nextHeartbeat = now + 0.5;
    for (const [node, value] of [
      [this.calm, 1],
      [this.chase, 0],
      [this.bossLayer, 0],
      [this.musicDuck, 1],
    ]) {
      node.gain.cancelScheduledValues(now);
      node.gain.setValueAtTime(value, now);
    }
    // 替换卷积节点清掉上一局的混响缓存，输入与输出总线继续复用。
    this.reverbInput.disconnect(this.convolver);
    this.convolver.disconnect();
    this.connectReverb();
    this.replaceMusicRoom(now);
    this.atlantisMusic?.reset(now);
    this.bermudaMusic?.reset(now);
    this.marianaMusic?.reset(now);
    this.europaMusic?.reset(now);
    this.amazonMusic?.reset(now);
    this.odysseyMusic?.reset(now);
    this.penglaiMusic?.reset(now);
  }

  /**
   * update 更新分层配乐与水下混音；time 为游戏时间，danger 为 0–1 危险值。
   * options 接收 pursuing、boss、世界单位 depth、aboveWater 和 0–1 的 ink；无返回值。
   * pursuing 明确表示实际追击；未传入时兼容已有 danger>0 的调用。
   */
  update(
    time,
    danger,
    {
      boss = false,
      bossKind = null,
      pursuing = null,
      depth = 0,
      aboveWater = false,
      ink = 0,
      cave = false,
      escaping = false,
      stalker = false,
    } = {},
  ) {
    void time;
    this.lastDanger = clamp(danger, 0, 1);
    this.pursuing = pursuing === null ? this.lastDanger > 0 : Boolean(pursuing);
    this.boss = Boolean(boss);
    this.bossKind = bossKind;
    this.depth = Math.max(0, Number.isFinite(depth) ? depth : 0);
    this.aboveWater = Boolean(aboveWater);
    if (this.aboveWater && this.sprintLoop) this.stopSprintLoop(false);
    this.ink = clamp(ink, 0, 1);
    this.cave = this.regionId === "bermuda" && Boolean(cave);
    this.escaping = this.regionId === "bermuda" && Boolean(escaping);
    this.stalker = this.regionId === "amazon" && Boolean(stalker);
    if (!this.ready || this.paused) return;
    const now = this.context.currentTime;
    const recorded = this.recordedMusic?.ready && this.enabled;
    if (recorded) {
      if (!this.usingRecordings) this.stopMusic(now);
      this.recordedMusic.update({
        boss: this.boss,
        bossKind: this.bossKind,
        pursuing: this.pursuing,
        cave: this.cave,
        escaping: this.escaping,
        stalker: this.stalker,
      });
    }
    this.usingRecordings = recorded;
    this.cleanMusicRooms(now);
    if (!recorded) {
      if (this.regionId === "atlantis") this.ensureAtlantisMusic().update(now);
      if (this.regionId === "bermuda") this.ensureBermudaMusic().update(now);
      if (this.regionId === "mariana") this.ensureMarianaMusic().update(now);
      if (this.regionId === "europa") this.ensureEuropaMusic().update(now);
      if (this.regionId === "amazon") this.ensureAmazonMusic().update(now);
      if (this.regionId === "odyssey") this.ensureOdysseyMusic().update(now);
      if (this.regionId === "penglai") this.ensurePenglaiMusic().update(now);
    }
    const intensity = Math.sqrt(this.lastDanger);
    const depthRatio = clamp(this.depth / 740, 0, 1);
    const muffling = 1 - this.ink * 0.67;
    const penglai = this.regionId === "penglai";
    const europa = this.regionId === "europa";
    const amazon = this.regionId === "amazon";
    const odyssey = this.regionId === "odyssey";
    const combat = this.pursuing || this.boss;
    if (this.regionId === "hawaii") {
      if (this.boss || !this.enabled) this.hawaiiPursuitUntil = -Infinity;
      else if (this.pursuing)
        this.hawaiiPursuitUntil = now + HAWAII_SCORE.pursuitReleaseHold;
      const mix = hawaiiMix(
        this.lastDanger,
        this.enabled && now < this.hawaiiPursuitUntil,
        this.boss,
      );
      const response =
        !this.boss && this.hawaiiPursuitUntil === -Infinity
          ? 0.8
          : mix.response;
      for (const [bus, value] of [
        [this.calm, mix.calm],
        [this.chase, mix.chase],
        [this.chaseFast, mix.fast],
        [this.bossLayer, mix.guardian],
      ])
        bus.gain.setTargetAtTime(value, now, response);
      this.chaseFilter.frequency.setTargetAtTime(mix.cutoff, now, response);
    } else {
      this.calm.gain.setTargetAtTime(
        this.boss ? 0.22 : combat ? 0.34 : 0.86,
        now,
        combat ? 0.18 : 0.8,
      );
      this.chase.gain.setTargetAtTime(
        this.boss ? 1.05 : combat ? 1.12 + intensity * 0.28 : 0,
        now,
        combat ? 0.08 : 0.85,
      );
      this.chaseFast.gain.setTargetAtTime(
        combat ? (this.boss ? 0.9 : Math.max(0.58, this.lastDanger ** 2)) : 0,
        now,
        combat ? 0.1 : 0.85,
      );
      this.bossLayer.gain.setTargetAtTime(
        this.boss ? Math.max(0.85, intensity) : 0,
        now,
        this.boss ? 0.15 : 0.9,
      );
      this.chaseFilter.frequency.setTargetAtTime(
        combat ? 1550 + this.lastDanger * 500 : 520,
        now,
        combat ? 0.12 : 0.6,
      );
    }
    this.musicFilter.frequency.setTargetAtTime(
      (recorded
        ? this.aboveWater
          ? 16000
          : 12000 - depthRatio * 3500
        : this.aboveWater
          ? 7800
          : 3500 - depthRatio * 1600) * muffling,
      now,
      0.4,
    );
    this.effectsFilter.frequency.setTargetAtTime(
      (this.aboveWater ? 8500 : 4300 - depthRatio * 1500) * muffling,
      now,
      0.18,
    );
    this.combatFilter.frequency.setTargetAtTime(
      (this.aboveWater ? 8500 : 4300 - depthRatio * 1500) * muffling,
      now,
      0.18,
    );
    this.waterFilter.frequency.setTargetAtTime(
      this.aboveWater ? 1700 : 240 - depthRatio * 90,
      now,
      0.55,
    );
    // 低幅慢起伏只服务环境底声，深水更安静，危险强度不再抬高持续沙沙声。
    const waterDrift =
      0.96 + Math.sin(now * 0.29) * 0.025 + Math.sin(now * 0.51 + 1.1) * 0.015;
    this.waterGain.gain.setTargetAtTime(
      (this.aboveWater
        ? 0.035
        : 0.038 - depthRatio * 0.006 + this.ink * 0.002) *
        waterDrift *
        (odyssey
          ? ODYSSEY_SCORE.ambientWater
          : penglai
            ? PENGLAI_SCORE.ambientWater
            : europa
              ? EUROPA_SCORE.ambientWater
              : amazon
                ? AMAZON_SCORE.ambientWater
                : 1),
      now,
      0.6,
    );
    this.currentFilter.frequency.setTargetAtTime(
      this.aboveWater ? 720 : 310 - depthRatio * 80,
      now,
      0.7,
    );
    this.currentGain.gain.setTargetAtTime(
      (this.aboveWater ? 0.012 : 0.006 + intensity * 0.002) *
        waterDrift *
        (odyssey
          ? ODYSSEY_SCORE.ambientCurrent
          : penglai
            ? PENGLAI_SCORE.ambientCurrent
            : europa
              ? EUROPA_SCORE.ambientCurrent
              : amazon
                ? AMAZON_SCORE.ambientCurrent
                : 1),
      now,
      0.7,
    );
    // 木卫二的短尾混音避免玻璃音型被长混响涂抹，其余地图保持既有湿度。
    this.musicWet.gain.setTargetAtTime(
      recorded ? 0 : europa ? 0.11 : penglai ? 0.17 : 0.26,
      now,
      0.4,
    );
    if (!this.enabled) return;
    if (this.regionId === "hawaii" && this.boss && !this.musicBoss) {
      // 仅领主进入时给出重拍；普通追击不插入突兀的开场音。
      this.drum(now + 0.012, 0.2, this.chase, 0.9);
      this.note(midi(62), now + 0.012, 0.34, 0.13, this.chase, {
        type: "felt",
        attack: 0.025,
        cutoff: 1850,
      });
    }
    this.musicCombat = combat;
    this.musicBoss = this.boss;

    // 跳过掉帧期间错过的拍点，避免恢复画面时堆叠大量音符。
    const subdivision = this.beat / 2;
    if (this.nextStep < now - subdivision) {
      const skipped = Math.ceil((now - this.nextStep) / subdivision);
      this.step += skipped;
      this.nextStep += skipped * subdivision;
    }
    while (!recorded && this.nextStep < now + 0.23) {
      if (this.regionId === "atlantis")
        this.ensureAtlantisMusic().schedule(this.nextStep, this.step);
      else if (this.regionId === "bermuda")
        this.ensureBermudaMusic().schedule(this.nextStep, this.step);
      else if (this.regionId === "mariana")
        this.ensureMarianaMusic().schedule(this.nextStep, this.step);
      else if (this.regionId === "europa")
        this.ensureEuropaMusic().schedule(this.nextStep, this.step);
      else if (this.regionId === "penglai")
        this.ensurePenglaiMusic().schedule(this.nextStep, this.step);
      else if (this.regionId === "odyssey")
        this.ensureOdysseyMusic().schedule(this.nextStep, this.step);
      else if (this.regionId === "amazon")
        this.ensureAmazonMusic().schedule(this.nextStep, this.step);
      else this.scheduleMusicStep(this.nextStep, this.step);
      this.nextStep += subdivision;
      this.step += 1;
    }
    if (this.lastDanger > 0.23 && now >= this.nextHeartbeat) {
      const level = 0.065 + this.lastDanger * 0.055;
      this.note(61, now + 0.01, 0.16, level, this.effects, {
        end: 38,
        type: "bass",
      });
      this.note(53, now + 0.19, 0.15, level * 0.58, this.effects, { end: 33 });
      this.nextHeartbeat = now + 1.15 - this.lastDanger * 0.44;
    }
  }

  /** eat 播放咬合、水压与水泡；size 为可选的 0.5–2 捕食强度，无返回值。 */
  eat(size = 1) {
    if (!this.effectReady("eat", 0.075)) return;
    const at = this.context.currentTime + 0.004;
    const strength = clamp(size, 0.5, 2);
    this.note(126, at, 0.18, 0.22 * strength, this.effects, {
      end: 47,
      type: "bass",
      cutoff: 850,
    });
    this.noise(
      at,
      0.075,
      0.18 * strength,
      this.effects,
      690,
      "bandpass",
      0.003,
      { end: 380, q: 0.7 },
    );
    this.noise(
      at + 0.035,
      0.38,
      0.14 * strength,
      this.effects,
      460,
      "lowpass",
      0.024,
      { end: 180 },
    );
    this.bubbles(at + 0.045, 4, 0.045 * strength, 330, 0.045);
    this.duckMusic(0.82, 0.14);
  }

  /** eatFish 播放短湿咬合、水流与气泡；size 为 0.5–2 强度，无返回值。 */
  eatFish(size = 1, kind = "ordinary") {
    this.playFeeding("fish", size, "male", kind);
  }

  /** eatHuman 按sex播放成年男女惨叫；size为0.5–2强度，sex默认male，无返回值。 */
  eatHuman(size = 1, sex = "male") {
    this.playFeeding("human", size, sex === "female" ? "female" : "male");
  }

  /** 只由真实生物伤害结算调用；普通环境冲击继续使用 hit。 */
  bitten(strength = 1) {
    if (!this.canPlay()) return;
    if (this.combatSoundState !== "ready") return this.hit(strength);
    this.playCombatImpact("hurt", strength);
  }

  /** 领主咬击已扣除有效命中次数后调用，空咬或无敌阶段不播放。 */
  biteLord() {
    if (!this.canPlay()) return;
    if (this.combatSoundState !== "ready") return this.eat();
    this.playCombatImpact("lord", 1);
  }

  /** 受伤/领主命中各限一条并独立于密集吞食；保留选定样本原速。 */
  playCombatImpact(kind, strength) {
    const buffer = this.feedingBuffers.get(`combat_${kind}`);
    if (
      !buffer ||
      !this.effectReady(`combat_${kind}`, kind === "hurt" ? 0.16 : 0.12)
    )
      return;
    for (const [voice, entry] of this.combatVoices)
      if (entry.kind === kind) {
        voice.stop(this.context.currentTime);
        this.combatVoices.delete(voice);
      }
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    source.loop = false;
    source.playbackRate.value = 1;
    const gain = this.makeBus(
      (kind === "hurt" ? 1.05 : 0.95) * Math.sqrt(clamp(strength, 0.5, 1.6)),
    );
    source.connect(gain).connect(this.combatEffects);
    this.combatVoices.set(source, { kind, gain });
    this.releaseWhenEnded(source, [source, gain], () =>
      this.combatVoices.delete(source),
    );
    const at = this.context.currentTime + 0.004;
    source.start(at);
    source.stop(at + buffer.duration + 0.01);
    this.duckMusic(
      kind === "hurt" ? 0.54 : 0.72,
      kind === "hurt" ? 0.42 : 0.24,
    );
  }

  /** 暂停/静音后不恢复已发生的短命中；图与解码缓存继续复用。 */
  stopCombatVoices() {
    const now = this.context.currentTime;
    this.lordAttackAudio.stop();
    for (const [source, { gain }] of this.combatVoices) {
      gain.gain.setTargetAtTime(0, now, 0.004);
      source.stop(now + 0.02);
    }
    this.combatVoices.clear();
    for (const source of this.feedingVoices.keys()) {
      const gain = this.combatFeedingGains.get(source);
      if (!gain) continue;
      gain.gain.setTargetAtTime(0, now, 0.004);
      source.stop(now + 0.02);
      this.feedingVoices.delete(source);
    }
  }

  /** hit 播放身体冲击、低频水压与震荡尾声；strength 为可选受击强度，无返回值。 */
  hit(strength = 1) {
    if (!this.effectReady("hit", 0.16)) return;
    const at = this.context.currentTime + 0.004;
    const level = clamp(strength, 0.5, 1.6);
    this.note(148, at, 0.47, 0.35 * level, this.effects, {
      end: 32,
      type: "bass",
      cutoff: 720,
    });
    this.note(48, at + 0.03, 0.84, 0.18 * level, this.effects, {
      end: 35,
      attack: 0.022,
    });
    this.noise(at, 0.16, 0.3 * level, this.effects, 780, "lowpass", 0.003, {
      end: 320,
    });
    this.noise(
      at + 0.055,
      0.68,
      0.2 * level,
      this.effects,
      220,
      "bandpass",
      0.045,
      { end: 110, q: 0.8 },
    );
    this.duckMusic(0.54, 0.42);
  }

  /** sonar 播放虎鲸生物声呐样本；未就绪时保留原有柔和回声合成回退。 */
  sonar() {
    if (!this.effectReady("sonar", 0.4)) return;
    const at = this.context.currentTime + 0.006;
    if (this.playPlayerActionSample("orca_sonar", at, { gain: 0.74 })) return;
    for (const [delay, volume] of [
      [0, 0.2],
      [0.43, 0.055],
      [0.86, 0.025],
    ]) {
      this.note(660, at + delay, 1.14, volume, this.effects, {
        end: 636,
        attack: 0.025,
        cutoff: 1400,
        pan: delay ? -0.18 : 0.18,
      });
      this.note(990, at + delay + 0.012, 0.56, volume * 0.11, this.effects, {
        end: 971,
        attack: 0.024,
      });
    }
  }

  /** sprint 播放水下冲刺起步音效，按可选角色区分生物甩尾、乌贼喷流与机械推进器。 */
  sprint(characterId = "orca") {
    if (!this.effectReady("player_sprint", 0.78)) return false;
    const at = this.context.currentTime + 0.005;
    const kind =
      characterId === "mechanical_shark"
        ? "sprint_mech"
        : characterId === "squid"
          ? "sprint_jet"
          : "sprint_swim";
    if (
      this.playPlayerActionSample(kind, at, {
        gain:
          kind === "sprint_jet" ? 0.36 : kind === "sprint_mech" ? 0.44 : 0.48,
      })
    )
      return true;
    const bus = this.combatEffects || this.effects;
    if (kind === "sprint_mech") {
      this.note(135, at, 0.22, 0.07, bus, {
        end: 290,
        attack: 0.012,
        cutoff: 1200,
      });
      this.noise(at + 0.02, 0.34, 0.11, bus, 920, "bandpass", 0.015, {
        end: 340,
        q: 0.65,
      });
    } else if (kind === "sprint_jet") {
      this.noise(at, 0.3, 0.12, bus, 760, "bandpass", 0.012, {
        end: 260,
        q: 0.6,
      });
      this.note(118, at, 0.2, 0.08, bus, { end: 56, cutoff: 480 });
    } else {
      this.note(92, at, 0.28, 0.11, bus, { end: 42, cutoff: 420 });
      this.noise(at + 0.015, 0.36, 0.11, bus, 520, "lowpass", 0.018, {
        end: 190,
      });
    }
    return true;
  }

  /** squidInk 播放大王乌贼喷墨脱离技能音效；未就绪时立即走紧凑喷射合成回退。 */
  squidInk() {
    if (!this.effectReady("squid_ink", 0.5)) return false;
    const at = this.context.currentTime + 0.005;
    if (this.playPlayerActionSample("squid_ink", at, { gain: 0.78 })) {
      this.duckMusic(0.76, 0.35);
      return true;
    }
    const bus = this.combatEffects || this.effects;
    this.noise(at, 0.36, 0.16, bus, 920, "bandpass", 0.01, {
      end: 220,
      q: 0.75,
    });
    this.note(104, at, 0.28, 0.12, bus, { end: 46, cutoff: 440 });
    this.bubbles(at + 0.04, 5, 0.024, 340, 0.045);
    this.duckMusic(0.76, 0.35);
    return true;
  }

  /** 科技发射优先播放已解码鱼雷发射短样本，未就绪时沿用程序合成舱门与水压。 */
  mechanicalLaunch() {
    if (!this.effectReady("mechanical-launch", 0.3)) return;
    const at = this.context.currentTime + 0.006;
    if (
      this.playPlayerActionSample("torpedo_launch", at, {
        gain: 0.54,
        cutoff: 1350,
      })
    )
      return;
    this.note(180, at, 0.16, 0.065, this.effects, {
      end: 510,
      attack: 0.012,
      cutoff: 1600,
    });
    this.note(88, at + 0.06, 0.3, 0.13, this.effects, {
      end: 45,
      attack: 0.008,
      cutoff: 600,
    });
    this.noise(at + 0.035, 0.22, 0.07, this.effects, 820, "bandpass", 0.012, {
      end: 290,
    });
  }

  /** 有界的水下爆炸按爆点与听者距离缩放音量和低通闷感，未就绪时回退程序冲击波。 */
  mechanicalExplosion(options = {}) {
    if (!this.effectReady("mechanical-explosion", 0.15)) return;
    const at = this.context.currentTime + 0.006;
    const distance = Number.isFinite(options?.distance)
      ? Math.max(0, options.distance)
      : 0;
    const maxRange =
      Number.isFinite(options?.maxRange) && options.maxRange > 0
        ? options.maxRange
        : 140;
    const near = 14;
    const farRatio = clamp(
      (distance - near) / Math.max(1, maxRange - near),
      0,
      1,
    );
    const volumeScale = 0.2 + 0.8 * (1 - farRatio) ** 1.45;
    const cutoff = Math.round(1550 - farRatio * 1100);
    const duckLevel = 0.62 + (1 - volumeScale) * 0.32;
    const duckHold = 0.12 + volumeScale * 0.13;
    if (
      this.playPlayerActionSample("torpedo_explosion", at, {
        gain: 0.66 * volumeScale,
        cutoff,
      })
    ) {
      this.duckMusic(duckLevel, duckHold);
      return;
    }
    this.note(112, at, 0.62, 0.19 * volumeScale, this.effects, {
      end: 32,
      attack: 0.006,
      cutoff: Math.min(620, cutoff),
    });
    this.noise(
      at,
      0.32,
      0.13 * volumeScale,
      this.effects,
      Math.min(700, cutoff),
      "lowpass",
      0.009,
      {
        end: 150,
      },
    );
    this.note(48, at + 0.08, 0.7, 0.085 * volumeScale, this.effects, {
      end: 26,
      attack: 0.04,
      cutoff: 230,
    });
    this.bubbles(at + 0.1, 5, 0.018 * volumeScale, 330, 0.09);
    this.duckMusic(duckLevel, duckHold);
  }

  /** 真实分裂起点播放渐进湿润撕裂拟音，低频水压作衬底，静音/暂停沿用共用音图。 */
  summonUndead() {
    if (!this.effectReady("summon-undead", 0.5)) return;
    const at = this.context.currentTime + 0.006;
    if (this.playZombieSample("fission", at)) {
      this.note(110, at, 0.62, 0.085, this.effects, {
        end: 38,
        attack: 0.035,
        cutoff: 520,
      });
      this.duckMusic(0.6, 1.05);
      return;
    }
    this.note(126, at, 0.72, 0.18, this.effects, {
      end: 46,
      attack: 0.025,
      cutoff: 650,
    });
    this.note(132, at + 0.04, 0.58, 0.085, this.effects, {
      end: 49,
      attack: 0.04,
      cutoff: 540,
    });
    this.noise(at, 0.32, 0.075, this.effects, 380, "bandpass", 0.025, {
      end: 180,
    });
    this.duckMusic(0.7, 0.35);
  }

  /** 真实尸爆播放爆破冲击、低沉轰鸣和轻微散落声；未就绪时立即使用原有水压回退。 */
  corpseBurst() {
    if (!this.effectReady("corpse-burst", 0.5)) return;
    const at = this.context.currentTime + 0.006;
    if (this.playZombieSample("burst", at)) {
      this.duckMusic(0.48, 0.38);
      return;
    }
    this.note(98, at, 0.55, 0.16, this.effects, {
      end: 30,
      attack: 0.008,
      cutoff: 720,
    });
    this.noise(at + 0.02, 0.21, 0.1, this.effects, 640, "lowpass", 0.01, {
      end: 190,
    });
    this.note(236, at + 0.07, 0.25, 0.035, this.effects, {
      end: 110,
      attack: 0.02,
    });
  }

  /** 两个有界技能声源复用解码样本，结束/重开回收，不新增音频循环。 */
  playZombieSample(kind, at) {
    const buffer = this.zombieBuffers.get(kind);
    if (this.zombieSoundState !== "ready" || !buffer) return false;
    if (this.zombieVoices.size >= 2) {
      const oldest = this.zombieVoices.keys().next().value;
      oldest.stop(this.context.currentTime);
      this.zombieVoices.delete(oldest);
    }
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    source.loop = false;
    source.playbackRate.value = 1;
    const gain = this.makeBus(kind === "fission" ? 0.63 : 0.78);
    source.connect(gain);
    const nodes = [source, gain];
    this.connectVoice(gain, this.effects, 0, nodes);
    this.zombieVoices.set(source, kind);
    this.releaseWhenEnded(source, nodes, () =>
      this.zombieVoices.delete(source),
    );
    source.start(at);
    source.stop(at + buffer.duration + 0.01);
    return true;
  }

  /** 有界玩家动作短样本播放（最多4声部），走 combatEffects 避免叠入2.6秒卷积混响。 */
  playPlayerActionSample(
    kind,
    at,
    {
      gain = 0.72,
      maxVoices = 4,
      bus = this.combatEffects || this.effects,
      cutoff = null,
    } = {},
  ) {
    const buffer = this.playerActionBuffers.get(kind);
    if (this.playerActionSoundState !== "ready" || !buffer) return false;
    if (this.playerActionVoices.size >= maxVoices) {
      const oldest = this.playerActionVoices.keys().next().value;
      const entry = this.playerActionVoices.get(oldest);
      try {
        entry?.gain?.gain?.setTargetAtTime?.(
          0,
          this.context.currentTime,
          0.004,
        );
        oldest.stop(this.context.currentTime + 0.015);
      } catch {
        /* 已结束的旧声部直接移除。 */
      }
      this.playerActionVoices.delete(oldest);
    }
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    source.loop = false;
    source.playbackRate.value = 1;
    const gainNode = this.makeBus(gain);
    const nodes = [source, gainNode];
    let filterNode = null;
    if (
      Number.isFinite(cutoff) &&
      cutoff > 0 &&
      typeof this.context.createBiquadFilter === "function"
    ) {
      filterNode = this.context.createBiquadFilter();
      filterNode.type = "lowpass";
      filterNode.frequency.value = clamp(cutoff, 180, 12000);
      filterNode.Q.value = 0.55;
      source.connect(filterNode).connect(gainNode);
      nodes.push(filterNode);
    } else source.connect(gainNode);
    this.connectVoice(gainNode, bus, 0, nodes);
    this.playerActionVoices.set(source, {
      kind,
      gain: gainNode,
      filter: filterNode,
    });
    this.releaseWhenEnded(source, nodes, () =>
      this.playerActionVoices.delete(source),
    );
    source.start(at);
    source.stop(at + buffer.duration + 0.01);
    return true;
  }

  /** breach 优先播放破水跃出短样本，未就绪时保留原有程序合成回退。 */
  breach() {
    if (!this.effectReady("breach", 0.3)) return;
    const at = this.context.currentTime + 0.005;
    if (this.playPlayerActionSample("breach", at, { gain: 0.76 })) return;
    this.noise(at, 0.68, 0.32, this.effects, 390, "lowpass", 0.065, {
      end: 4900,
      hold: 0.12,
      pan: -0.16,
    });
    this.noise(at + 0.12, 0.55, 0.17, this.effects, 1900, "bandpass", 0.075, {
      end: 3300,
      q: 0.48,
      pan: 0.18,
    });
    this.note(95, at, 0.25, 0.14, this.effects, { end: 44 });
    this.bubbles(at + 0.08, 5, 0.037, 380, 0.06);
  }

  /** splash 优先播放巨兽落水短样本，未就绪时保留原有程序合成回退。 */
  splash() {
    if (!this.effectReady("splash", 0.3)) return;
    const at = this.context.currentTime + 0.005;
    if (this.playPlayerActionSample("splash", at, { gain: 0.82 })) {
      this.duckMusic(0.7, 0.38);
      return;
    }
    this.note(138, at, 0.49, 0.29, this.effects, { end: 35, type: "bass" });
    this.noise(at, 0.22, 0.37, this.effects, 3600, "lowpass", 0.007, {
      end: 780,
      pan: -0.12,
    });
    this.noise(at + 0.035, 1.14, 0.3, this.effects, 1850, "lowpass", 0.055, {
      end: 180,
      hold: 0.11,
      pan: 0.14,
    });
    this.bubbles(at + 0.18, 8, 0.038, 420, 0.075);
    this.duckMusic(0.7, 0.38);
  }

  /** pickup 播放奖励和声；kind 为 stamina、flow 或 frenzy，无返回值。 */
  pickup(kind) {
    if (!this.effectReady("pickup", 0.16)) return;
    const at = this.context.currentTime + 0.006;
    const chord =
      kind === "frenzy"
        ? [50, 57, 62, 65]
        : kind === "flow"
          ? [57, 64, 69, 74]
          : [62, 69, 74];
    chord.forEach((pitch, index) => {
      this.note(midi(pitch), at + index * 0.11, 1.05, 0.12, this.effects, {
        type: "felt",
        attack: 0.055,
        cutoff: 2100,
        pan: (index - 1.5) * 0.16,
      });
    });
    this.bubbles(at, 4, 0.03, 290, 0.06);
    if (kind === "frenzy")
      this.note(73.42, at, 1.2, 0.2, this.effects, {
        type: "warm",
        attack: 0.1,
        cutoff: 470,
        end: 55,
      });
  }

  /** hunter 播放捕食者逼近声；kind 决定共鸣频段，同类自动限频，无返回值。 */
  hunter(kind = "shark") {
    if (!this.effectReady(`hunter_${kind}`, 2.6)) return;
    const at = this.context.currentTime + 0.006;
    const root =
      {
        shark: 83,
        dunkleosteus: 69,
        angler: 112,
        squid: 61,
        octopus: 67,
        kraken: 44,
        leviathan: 36.71,
        mayan: 52,
        hydra: 48,
      }[kind] || 76;
    this.note(root * 1.5, at, 1.32, 0.15, this.effects, {
      type: "reed",
      end: root * 0.83,
      cutoff: 520,
      attack: 0.13,
      hold: 0.12,
      pan: -0.14,
    });
    this.note(root * 1.015, at + 0.1, 1.46, 0.14, this.effects, {
      type: "warm",
      end: root * 0.72,
      attack: 0.16,
      pan: 0.14,
    });
    this.noise(
      at + 0.025,
      1.08,
      0.19,
      this.effects,
      root * 4.1,
      "bandpass",
      0.15,
      { end: root * 2, q: 1.2, hold: 0.18 },
    );
    this.duckMusic(0.69, 0.7);
  }

  /** bossAttack 播放领主攻击前兆，kind 决定共鸣基音；无返回值。 */
  bossAttack(kind, ability) {
    if (!this.effectReady("boss_attack", 0.7)) return;
    const at = this.context.currentTime + 0.006;
    // 西方海路守卫用短促水息、深水吞潮与甲壳合钳音色，避免复用克拉肯咆哮。
    if (["scylla", "charybdis", "karkinos"].includes(kind)) {
      if (kind === "scylla") {
        for (let i = 0; i < 6; i++)
          this.note(
            146.8 * (1 + (i % 3) * 0.25),
            at + i * 0.13,
            0.6,
            0.065,
            this.effects,
            {
              type: "reed",
              end: 98,
              attack: 0.055,
              cutoff: 1050,
              pan: (i / 5 - 0.5) * 0.65,
            },
          );
      } else if (kind === "charybdis") {
        this.note(55, at, 1.6, 0.115, this.effects, {
          type: "warm",
          end: ability === "surge" ? 82.4 : 36.7,
          attack: 0.2,
          cutoff: 340,
        });
        this.noise(at + 0.12, 1.35, 0.065, this.effects, 420, "bandpass", 0.1, {
          end: 180,
          q: 0.6,
        });
      } else {
        for (let i = 0; i < (ability === "fault" ? 3 : 2); i++) {
          this.note(196, at + i * 0.18, 0.5, 0.075, this.effects, {
            type: "glass",
            end: 130.8,
            attack: 0.025,
            cutoff: 1400,
            pan: i % 2 ? 0.25 : -0.25,
          });
          this.drum(at + i * 0.18, 0.11, this.effects, 0.35);
        }
      }
      this.duckMusic(0.68, 0.75);
      return;
    }
    if (["lumen_stalker", "brine_regent"].includes(kind)) {
      for (let i = 0; i < 3; i++)
        this.note(98 * (1 + i * 0.5), at + i * 0.11, 1.1, 0.09, this.effects, {
          type: "glass",
          end: 73.4 * (1 + i * 0.5),
          attack: 0.11,
          cutoff: 1250,
          pan: (i - 1) * 0.24,
        });
      this.note(55, at + 0.16, 0.8, 0.1, this.effects, {
        type: "warm",
        attack: 0.13,
        end: 41.2,
        cutoff: 350,
      });
      this.duckMusic(0.6, 0.9);
      return;
    }
    if (kind === "abyss_weaver") {
      for (let i = 0; i < 3; i++)
        this.note(
          65.4 * (1 + i * 0.49),
          at + i * 0.15,
          1.8,
          0.12,
          this.effects,
          {
            type: "warm",
            attack: 0.12,
            end: 49 * (1 + i * 0.45),
            cutoff: 850,
            pan: (i - 1) * 0.3,
          },
        );
      this.noise(at + 0.12, 0.65, 0.02, this.effects, 250, "bandpass", 0.16, {
        end: 190,
        q: 1.2,
      });
      this.duckMusic(0.58, 1.1);
      return;
    }
    const root =
      kind === "kraken"
        ? 43.65
        : kind === "leviathan"
          ? 36.71
          : kind === "hydra"
            ? 48.99
            : 51.91;
    this.note(root * 2.8, at, 1.65, 0.19, this.effects, {
      type: "reed",
      end: root * 1.13,
      attack: 0.22,
      cutoff: 610,
      hold: 0.28,
      pan: -0.21,
    });
    this.note(root * 1.035, at + 0.12, 1.85, 0.19, this.effects, {
      type: "warm",
      end: root * 0.78,
      attack: 0.26,
      hold: 0.19,
      pan: 0.19,
    });
    this.noise(at + 0.06, 1.5, 0.25, this.effects, 490, "bandpass", 0.2, {
      end: 180,
      q: 0.95,
      hold: 0.24,
    });
    this.drum(at + 0.48, 0.27, this.effects, 0.67);
    this.duckMusic(0.48, 1.1);
  }

  /** 雨林首领移动及吸气的一次性发声，晚到的样本不补播。 */
  mapinguariCue(event, options) {
    return this.mapinguariSounds.play(this, event, options);
  }

  /** 真实出招与蓄力分离；样本迟到只供下一次使用，不补播过期攻击。 */
  bossAbility(kind, ability, options = {}) {
    if (!this.ready || !this.enabled || this.paused) return;
    if (this.lordAttackAudio.play(this, kind, ability, options)) return;
    if (
      (options.distance ?? 0) >= 300 ||
      !this.effectReady("lord_release_fallback", 0.16)
    )
      return;
    // 下载失败仍保留短促动作反馈；不把回退合成声当成已验收的生成音色。
    this.noise(
      this.context.currentTime + 0.004,
      0.16,
      0.07,
      this.combatEffects,
      ability === "swords" ? 1800 : ability === "roar" ? 240 : 620,
      "bandpass",
      0.008,
      { end: 180, q: 0.7 },
    );
  }

  /** 中断、击败或销毁单个领主时，仅停止它的有限攻击音效。 */
  stopBossAbility(owner) {
    this.lordAttackAudio.stop(owner);
  }

  /** victory 播放温暖而舒展的终局和声；无参数，无返回值。 */
  victory() {
    this.stopBermudaPass();
    if (!this.effectReady("victory", 2)) return;
    const at = this.context.currentTime + 0.025;
    [62, 66, 69, 74, 78, 81].forEach((pitch, index) => {
      this.note(midi(pitch), at + index * 0.22, 2.2, 0.12, this.effects, {
        type: "felt",
        attack: 0.07,
        cutoff: 2800,
        pan: (index - 2.5) * 0.12,
      });
    });
    [50, 57, 62, 66, 69].forEach((pitch, index) =>
      this.pad(
        midi(pitch),
        at + 0.35,
        4.4,
        0.045,
        this.effects,
        (index - 2) * 0.22,
      ),
    );
    this.duckMusic(0.65, 2.2);
  }

  /** tone 保留通用接口，参数依次为频率、时长、音量及结束频率；无返回值。 */
  tone(frequency, duration = 0.3, volume = 0.2, end = frequency) {
    if (!this.canPlay()) return;
    this.note(
      frequency,
      this.context.currentTime + 0.005,
      duration,
      volume,
      this.effects,
      { end, type: "felt", cutoff: 2200 },
    );
  }

  /*********************************************
   * 内部声部、空间与调度
   ********************************************/

  createGraph() {
    const context = this.context;
    this.mix = context.createGain();
    const rumbleCut = context.createBiquadFilter();
    rumbleCut.type = "highpass";
    rumbleCut.frequency.value = 24;
    rumbleCut.Q.value = 0.5;
    this.compressor = context.createDynamicsCompressor();
    this.compressor.threshold.value = -16;
    this.compressor.knee.value = 18;
    this.compressor.ratio.value = 5;
    this.compressor.attack.value = 0.005;
    this.compressor.release.value = 0.22;
    const safety = context.createWaveShaper();
    const curve = new Float32Array(4097);
    for (let index = 0; index < curve.length; index++) {
      const input = (index / (curve.length - 1)) * 2 - 1;
      curve[index] = Math.tanh(input * 1.14) * 0.94;
    }
    safety.curve = curve;
    safety.oversample = "2x";
    this.master = context.createGain();
    this.master.gain.value = this.enabled ? 0.76 : 0;
    this.pauseGate = context.createGain();
    this.mix
      .connect(rumbleCut)
      .connect(this.compressor)
      .connect(safety)
      .connect(this.master)
      .connect(this.pauseGate)
      .connect(context.destination);

    this.music = this.makeBus(0.69);
    this.musicDuck = this.makeBus(1);
    this.musicFilter = context.createBiquadFilter();
    this.musicFilter.type = "lowpass";
    this.musicFilter.frequency.value = 3500;
    this.musicFilter.Q.value = 0.45;
    this.music
      .connect(this.musicDuck)
      .connect(this.musicFilter)
      .connect(this.mix);
    // Recorded arrangements keep their accepted balance and share ducking/output safety.
    this.recordedBus = this.makeBus(1, this.musicDuck);
    this.recordedMusic = new RecordedMusic(context, this.recordedBus);
    this.effects = this.makeBus(0.86);
    this.effectsFilter = context.createBiquadFilter();
    this.effectsFilter.type = "lowpass";
    this.effectsFilter.frequency.value = 4300;
    this.effectsFilter.Q.value = 0.45;
    this.effects.connect(this.effectsFilter).connect(this.mix);
    // 选定短拟音已有水感，不叠两秒卷积尾音；独立滤波保留深度闷化和暂停清理。
    this.combatEffects = this.makeBus(0.86);
    this.combatFilter = context.createBiquadFilter();
    this.combatFilter.type = "lowpass";
    this.combatFilter.frequency.value = 4300;
    this.combatFilter.Q.value = 0.45;
    this.combatEffects.connect(this.combatFilter).connect(this.mix);
    this.calm = this.makeBus(0.86, this.music);
    this.chaseFilter = context.createBiquadFilter();
    this.chaseFilter.type = "lowpass";
    this.chaseFilter.frequency.value = 520;
    this.chaseFilter.Q.value = 0.55;
    this.chaseFilter.connect(this.music);
    this.chase = this.makeBus(0, this.chaseFilter);
    this.chaseFast = this.makeBus(0, this.chase);
    this.bossLayer = this.makeBus(0, this.music);
    for (const bus of [this.calm, this.chase, this.chaseFast, this.bossLayer])
      this.musicDestinations.add(bus);

    this.waves = {
      warm: this.harmonicWave([1, 0.2, 0.095, 0.028, 0.012]),
      bass: this.harmonicWave([1, 0.31, 0.075, 0.019]),
      felt: this.harmonicWave([1, 0.29, 0.12, 0.048, 0.012]),
      reed: this.harmonicWave([1, 0.13, 0.29, 0.047, 0.085]),
    };
    this.reverbInput = this.makeBus(1);
    this.musicReverbInput = this.makeBus(1);
    this.musicWet = this.makeBus(0.26, this.musicReverbInput);
    this.effectsWet = this.makeBus(0.14, this.reverbInput);
    this.musicFilter.connect(this.musicWet);
    this.effectsFilter.connect(this.effectsWet);
    this.reverbFilter = context.createBiquadFilter();
    this.reverbFilter.type = "lowpass";
    this.reverbFilter.frequency.value = 1700;
    this.reverbFilter.Q.value = 0.4;
    this.reverbFilter.connect(this.mix);
    this.reverbImpulse = this.createImpulse(2.6);
    this.connectReverb();
    this.connectMusicRoom();

    this.noiseBuffer = context.createBuffer(
      1,
      context.sampleRate * 3,
      context.sampleRate,
    );
    const samples = this.noiseBuffer.getChannelData(0);
    for (let index = 0; index < samples.length; index++)
      samples[index] = this.random() * 2 - 1;
    // 环境循环与一次性效果分开，旧噪声PCM和随机序列保持，避免重写已验收音效。
    const ambience = createWaterAmbience(context.sampleRate);
    this.waterBuffer = context.createBuffer(
      1,
      ambience.length,
      context.sampleRate,
    );
    this.waterBuffer.getChannelData(0).set(ambience);
    this.waterSource = context.createBufferSource();
    this.waterSource.buffer = this.waterBuffer;
    this.waterSource.loop = true;
    this.waterFilter = context.createBiquadFilter();
    this.waterFilter.type = "lowpass";
    this.waterFilter.frequency.value = 240;
    this.waterFilter.Q.value = 0.6;
    this.waterGain = this.makeBus(0.038, this.mix);
    this.waterSource.connect(this.waterFilter).connect(this.waterGain);
    this.currentFilter = context.createBiquadFilter();
    this.currentFilter.type = "bandpass";
    this.currentFilter.frequency.value = 310;
    this.currentFilter.Q.value = 0.4;
    this.currentGain = this.makeBus(0.006, this.mix);
    this.waterSource.connect(this.currentFilter).connect(this.currentGain);
    this.waterSource.start();
    this.nextStep = context.currentTime + 0.035;
    this.ready = true;
  }

  playFeeding(kind, size, sex = "male", preyKind = "ordinary") {
    if (!this.canPlay()) return;
    const human = kind === "human";
    let bufferKey = human ? `human_${sex}` : kind;
    // 首次加载或网络失败时只给短水声，不回退电子人声，也不在下载完成后补叫。
    if (human && !this.feedingBuffers.has(bufferKey)) {
      this.playFeeding("fish", size);
      return;
    }
    // 密集鱼群最多叠三口，人声最多一条；优先让新发生的人类捕食获得清晰反馈。
    if (human && [...this.feedingVoices.values()].includes("human")) return;
    if (this.feedingVoices.size >= 3 && !human) return;
    const cooldown = human
      ? this.feedingBuffers.get(bufferKey).duration + 0.12
      : 0.09;
    if (!this.effectReady(`eat_${kind}`, cooldown)) return;
    if (this.feedingVoices.size >= 3) {
      const oldest = this.feedingVoices.keys().next().value;
      oldest.stop(this.context.currentTime);
      this.feedingVoices.delete(oldest);
    }
    // 固定使用用户选定音色；普通与黄标共用冷却，拒绝的事件不会改变样本。
    if (!human && this.combatSoundState === "ready")
      bufferKey = `combat_${preyKind === "yellow" ? "yellow" : "ordinary"}`;
    // 录音优先，鱼声未就绪时用短柔水流立即反馈，不沿用旧爆音和音高气泡。
    let buffer = this.feedingBuffers.get(bufferKey);
    if (!buffer) {
      const samples = createFeedingSound(kind, this.context.sampleRate);
      buffer = this.context.createBuffer(
        1,
        samples.length,
        this.context.sampleRate,
      );
      buffer.getChannelData(0).set(samples);
      this.feedingBuffers.set(bufferKey, buffer);
    }
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    source.loop = false;
    source.playbackRate.value = 1;
    const level = clamp(size, 0.5, 2);
    const selected = !human && bufferKey.startsWith("combat_");
    const gain = this.makeBus(
      (human ? 0.38 : selected ? 0.85 : 0.32) * Math.sqrt(level),
    );
    const nodes = [source, gain];
    const at = this.context.currentTime + 0.004;
    if (human) {
      // 保留真人起音和自然声线，仅在后半段模拟入水闷化，不拉伸或移调。
      const water = this.context.createBiquadFilter();
      water.type = "lowpass";
      water.Q.value = 0.5;
      water.frequency.setValueAtTime(7800, at);
      water.frequency.setValueAtTime(7800, at + buffer.duration * 0.5);
      water.frequency.exponentialRampToValueAtTime(
        950,
        at + buffer.duration * 0.94,
      );
      source.connect(water).connect(gain);
      nodes.push(water);
    } else source.connect(gain);
    this.connectVoice(
      gain,
      selected ? this.combatEffects : this.effects,
      (this.random() - 0.5) * 0.24,
      nodes,
    );
    this.feedingVoices.set(source, kind);
    if (selected) this.combatFeedingGains.set(source, gain);
    this.releaseWhenEnded(source, nodes, () =>
      this.feedingVoices.delete(source),
    );
    source.start(at);
    source.stop(at + buffer.duration / source.playbackRate.value + 0.01);
    // 人声的主要呼喊段留出配乐空间；期间的小鱼音效不能提前解除该让位。
    if (human) this.duckMusic(0.68, buffer.duration * 0.84);
    else if (![...this.feedingVoices.values()].includes("human"))
      this.duckMusic(0.96, 0.08);
  }

  scheduleMusicStep(at, step) {
    const subdivision = this.beat / 2;
    const inPhrase = step % HAWAII_SCORE.stepsPerPhrase;
    const { harmony, melody } = hawaiiPhrase(step);
    const bass = harmony[0] - 12;

    // 舒缓层以长起音的双振荡和声铺底，旋律只在留白处出现。
    if (inPhrase === 0) {
      harmony.forEach((pitch, index) =>
        this.pad(
          midi(pitch),
          at + index * 0.04,
          this.beat * 8.9,
          0.044,
          this.calm,
          (index - 1.5) * 0.31,
        ),
      );
      this.note(midi(bass), at, this.beat * 7.4, 0.1, this.calm, {
        type: "warm",
        attack: 0.5,
        hold: this.beat * 3.4,
        cutoff: 680,
      });
    }
    const pitch =
      inPhrase === 5 ? melody[0] : inPhrase === 13 ? melody[1] : null;
    if (pitch !== null) {
      this.note(midi(pitch), at, 2.6, 0.1, this.calm, {
        type: "felt",
        attack: 0.17,
        hold: 0.17,
        cutoff: 1500,
        pan: inPhrase === 5 ? -0.32 : 0.3,
      });
      this.noise(at + 0.035, 1.4, 0.016, this.calm, 1150, "bandpass", 0.21, {
        q: 0.7,
        pan: inPhrase === 5 ? 0.23 : -0.23,
      });
    }

    // 轻追击与探索共用节拍及和声，不重置乐句、不引入半音警报型。
    // 释放阶段继续排低成本拨弦，让已淡出的总线自然归零。
    if (!this.boss && at < this.hawaiiPursuitUntil + 7.2) {
      const chord = harmony[[1, 2, 3, 2, 1, 3, 2, 1][step % 8]];
      if (step % 4 === 0)
        this.note(midi(bass), at, 0.65, 0.13, this.chase, {
          type: "warm",
          attack: 0.07,
          hold: 0.08,
          cutoff: 800,
        });
      this.note(
        midi(chord + 12),
        at,
        0.35,
        step % 2 ? 0.045 : 0.085,
        this.chase,
        {
          type: "felt",
          attack: 0.05,
          hold: 0.025,
          cutoff: 1450,
          pan: step % 2 ? -0.15 : 0.15,
        },
      );
      if (step % 4 === 2)
        this.noise(at, 0.14, 0.018, this.chase, 1100, "bandpass", 0.035, {
          q: 0.5,
        });
    }

    if (this.boss) {
      const pitch = bass + [0, 0, 7, 0, 3, 0, 7, -1][step % 8];
      this.note(midi(pitch), at, 0.29, 0.19, this.chase, {
        type: "bass",
        attack: 0.019,
        hold: 0.052,
        cutoff: 1050,
      });
      if (step % 2 === 0)
        this.note(midi(pitch + 24), at + 0.008, 0.24, 0.105, this.chase, {
          type: "felt",
          attack: 0.018,
          hold: 0.045,
          cutoff: 2100,
          pan: step % 4 ? -0.18 : 0.18,
        });
      this.note(
        midi(pitch + (step % 2 ? 0 : 7)),
        at + subdivision * 0.5,
        0.17,
        0.105,
        this.chaseFast,
        {
          type: "felt",
          attack: 0.015,
          hold: 0.026,
          cutoff: 1300,
          pan: step % 2 ? -0.16 : 0.16,
        },
      );
      if (step % 4 === 0 || step % 8 === 7)
        this.drum(at, 0.27, this.chase, 0.9);
      if (step % 4 === 2) {
        this.noise(at, 0.17, 0.09, this.chase, 730, "bandpass", 0.006, {
          end: 410,
          q: 0.6,
        });
        this.note(138, at + 0.01, 0.22, 0.065, this.chase, {
          end: 82,
          type: "felt",
        });
      }
      this.noise(
        at + subdivision * 0.5,
        0.09,
        0.025,
        this.chaseFast,
        1400,
        "bandpass",
        0.01,
        { q: 0.5, pan: step % 2 ? 0.3 : -0.3 },
      );
      if (inPhrase === 0)
        this.pad(midi(bass + 19), at, this.beat * 7.5, 0.044, this.chase, 0.13);
    }

    // 领主使用独立的六拍战鼓型与低共鸣，而非把追逐旋律简单加响。
    if (this.boss) {
      const bossStep = step % 12;
      if ([0, 3, 4, 8, 10].includes(bossStep)) {
        this.drum(
          at,
          bossStep === 0 ? 0.37 : 0.24,
          this.bossLayer,
          bossStep % 2 ? 0.79 : 0.61,
        );
        this.noise(
          at + 0.035,
          0.45,
          0.13,
          this.bossLayer,
          340,
          "lowpass",
          0.035,
          { end: 170 },
        );
      }
      if (step % 4 === 1)
        this.note(midi(bass + 7), at, 0.65, 0.12, this.bossLayer, {
          type: "reed",
          cutoff: 620,
          attack: 0.05,
          pan: step % 8 ? -0.2 : 0.2,
        });
      if (inPhrase === 0) {
        this.pad(midi(bass), at, this.beat * 8.5, 0.09, this.bossLayer, -0.1);
        this.note(
          midi(bass + 13),
          at + 0.14,
          this.beat * 7.5,
          0.075,
          this.bossLayer,
          { type: "reed", attack: 0.8, hold: 1.3, cutoff: 490, pan: 0.16 },
        );
      }
    }
  }

  pad(frequency, at, duration, volume, destination, pan = 0) {
    for (const sign of [-1, 1])
      this.note(frequency, at, duration, volume, destination, {
        type: "warm",
        attack: Math.min(1.15, duration * 0.25),
        hold: duration * 0.43,
        cutoff: 1250,
        detune: sign * 4.1,
        pan: clamp(pan + sign * 0.15, -0.8, 0.8),
      });
  }

  note(
    frequency,
    at,
    duration,
    volume,
    destination,
    {
      type = "sine",
      end = frequency,
      attack = 0.012,
      hold = 0,
      cutoff = 0,
      pan = 0,
      detune = 0,
    } = {},
  ) {
    const context = this.context;
    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    const onset = Math.max(context.currentTime, at);
    const length = Math.max(0.04, duration);
    if (this.waves[type]) oscillator.setPeriodicWave(this.waves[type]);
    else
      oscillator.type = ["sine", "triangle", "sawtooth", "square"].includes(
        type,
      )
        ? type
        : "sine";
    oscillator.detune.value = detune;
    oscillator.frequency.setValueAtTime(clamp(frequency, 18, 12000), onset);
    if (end !== frequency)
      oscillator.frequency.exponentialRampToValueAtTime(
        clamp(end, 18, 12000),
        onset + length,
      );
    this.envelope(envelope.gain, onset, length, volume, attack, hold);
    const nodes = [oscillator, envelope];
    if (cutoff > 0) {
      const filter = context.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = cutoff;
      filter.Q.value = 0.45;
      oscillator.connect(filter).connect(envelope);
      nodes.push(filter);
    } else oscillator.connect(envelope);
    this.connectVoice(envelope, destination, pan, nodes);
    this.releaseWhenEnded(oscillator, nodes);
    if (this.musicDestinations.has(destination))
      this.musicVoices.set(oscillator, { gain: envelope.gain, onset });
    oscillator.start(onset);
    oscillator.stop(onset + length + 0.02);
  }

  noise(
    at,
    duration,
    volume,
    destination,
    frequency = 1200,
    filterType = "bandpass",
    attack = 0.01,
    { end = frequency, q = 0.55, pan = 0, hold = 0 } = {},
  ) {
    const context = this.context;
    const source = context.createBufferSource();
    source.buffer = this.noiseBuffer;
    source.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = filterType;
    filter.Q.value = q;
    const envelope = context.createGain();
    const onset = Math.max(context.currentTime, at);
    const length = Math.max(0.04, duration);
    filter.frequency.setValueAtTime(clamp(frequency, 25, 10000), onset);
    if (end !== frequency)
      filter.frequency.exponentialRampToValueAtTime(
        clamp(end, 25, 10000),
        onset + length,
      );
    this.envelope(envelope.gain, onset, length, volume, attack, hold);
    source.connect(filter).connect(envelope);
    const nodes = [source, filter, envelope];
    this.connectVoice(envelope, destination, pan, nodes);
    this.releaseWhenEnded(source, nodes);
    if (this.musicDestinations.has(destination))
      this.musicVoices.set(source, { gain: envelope.gain, onset });
    source.start(onset, this.random() * 1.8);
    source.stop(onset + length + 0.02);
  }

  bubbles(at, count, volume, frequency, gap) {
    for (let index = 0; index < count; index++) {
      const pitch = frequency * (0.74 + this.random() * 0.82);
      this.note(
        pitch,
        at + index * gap + this.random() * 0.012,
        0.075 + this.random() * 0.07,
        volume * (1 - index / (count + 2)),
        this.effects,
        {
          end: pitch * 0.43,
          attack: 0.006,
          cutoff: 1100,
          pan: (this.random() - 0.5) * 0.8,
        },
      );
    }
  }

  drum(at, volume, destination, pitch = 1) {
    this.note(123 * pitch, at, 0.59, volume, destination, {
      end: 42 * pitch,
      type: "bass",
      cutoff: 720,
      attack: 0.007,
    });
    this.note(171 * pitch, at + 0.008, 0.27, volume * 0.24, destination, {
      end: 86 * pitch,
      type: "felt",
      attack: 0.009,
    });
    this.noise(
      at + 0.003,
      0.09,
      volume * 0.31,
      destination,
      660,
      "lowpass",
      0.004,
      { end: 310 },
    );
  }

  envelope(parameter, onset, duration, volume, attack, hold) {
    const rise = Math.max(0.002, Math.min(attack, duration * 0.35));
    const sustain = Math.min(Math.max(0, hold), duration - rise - 0.018);
    parameter.setValueAtTime(0.00001, onset);
    parameter.linearRampToValueAtTime(
      clamp(volume, 0.00002, 1.2),
      onset + rise,
    );
    if (sustain > 0)
      parameter.linearRampToValueAtTime(
        clamp(volume * 0.87, 0.00002, 1.2),
        onset + rise + sustain,
      );
    parameter.exponentialRampToValueAtTime(0.00001, onset + duration);
  }

  connectVoice(envelope, destination, pan, nodes) {
    if (
      Math.abs(pan) > 0.01 &&
      typeof this.context.createStereoPanner === "function"
    ) {
      const panner = this.context.createStereoPanner();
      panner.pan.value = clamp(pan, -1, 1);
      envelope.connect(panner).connect(destination);
      nodes.push(panner);
    } else envelope.connect(destination);
  }

  duckMusic(level, hold) {
    const at = this.context.currentTime;
    // 小鱼等较轻事件不能提前解除正在播放的技能/警告声所需的配乐让位。
    this.duckLevel = Math.min(level, at < this.duckUntil ? this.duckLevel : 1);
    this.duckUntil = Math.max(
      at + hold,
      at < this.duckUntil ? this.duckUntil : at,
    );
    const gain = this.musicDuck.gain;
    if (typeof gain.cancelAndHoldAtTime === "function")
      gain.cancelAndHoldAtTime(at);
    else {
      gain.cancelScheduledValues(at);
      gain.setValueAtTime(gain.value, at);
    }
    gain.setTargetAtTime(this.duckLevel, at, 0.018);
    gain.setTargetAtTime(1, this.duckUntil, 0.27);
  }

  harmonicWave(partials) {
    const real = new Float32Array(partials.length + 1);
    const imaginary = new Float32Array(partials.length + 1);
    partials.forEach((value, index) => {
      imaginary[index + 1] = value;
    });
    return this.context.createPeriodicWave(real, imaginary);
  }

  createImpulse(duration) {
    const length = Math.floor(this.context.sampleRate * duration);
    const buffer = this.context.createBuffer(
      2,
      length,
      this.context.sampleRate,
    );
    for (let channel = 0; channel < 2; channel++) {
      const samples = buffer.getChannelData(channel);
      let smooth = 0;
      for (let index = 0; index < length; index++) {
        smooth = smooth * 0.62 + (this.random() * 2 - 1) * 0.38;
        const progress = index / length;
        samples[index] =
          smooth *
          (1 - progress) ** 2.8 *
          Math.min(1, index / (this.context.sampleRate * 0.014));
      }
      for (const [delay, amplitude] of [
        [0.039 + channel * 0.007, 0.2],
        [0.091 - channel * 0.009, 0.12],
        [0.163 + channel * 0.014, 0.055],
      ])
        samples[Math.floor(delay * this.context.sampleRate)] += amplitude;
    }
    return buffer;
  }

  connectReverb() {
    this.convolver = this.context.createConvolver();
    this.convolver.buffer = this.reverbImpulse;
    this.reverbInput.connect(this.convolver).connect(this.reverbFilter);
  }

  /** 各海域音型复用现有音乐图，不另建音频上下文。 */
  ensurePenglaiMusic() {
    this.penglaiMusic ??= new PenglaiMusic(this);
    return this.penglaiMusic;
  }
  ensureOdysseyMusic() {
    this.odysseyMusic ??= new OdysseyMusic(this);
    return this.odysseyMusic;
  }
  ensureAmazonMusic() {
    this.amazonMusic ??= new AmazonMusic(this);
    return this.amazonMusic;
  }
  ensureEuropaMusic() {
    if (!this.europaMusic) this.europaMusic = new EuropaMusic(this);
    return this.europaMusic;
  }
  ensureMarianaMusic() {
    this.marianaMusic ??= new MarianaMusic(this);
    return this.marianaMusic;
  }
  ensureBermudaMusic() {
    this.bermudaMusic ??= new BermudaMusic(this);
    return this.bermudaMusic;
  }
  /** 暴雷与幽灵炮击为原创合成音效，使用已有并发与暂停保护。 */
  thunder(strength = 1) {
    if (!this.effectReady("thunder", 8)) return;
    const at = this.context.currentTime + 0.01;
    this.noise(at, 2.8, 0.12 * strength, this.effects, 120, "lowpass", 0.18, {
      end: 650,
      hold: 0.45,
    });
    this.note(47, at, 0.9, 0.12 * strength, this.effects, {
      end: 24,
      type: "bass",
      cutoff: 170,
    });
  }
  ghostWarning() {
    if (!this.effectReady("ghost_warning", 3)) return;
    this.note(310, this.context.currentTime + 0.01, 1.2, 0.08, this.effects, {
      end: 260,
      type: "reed",
      attack: 0.1,
      cutoff: 1800,
    });
  }
  ghostShot() {
    if (!this.effectReady("ghost_shot", 1)) return;
    const at = this.context.currentTime + 0.01;
    this.noise(at, 0.8, 0.22, this.effects, 850, "lowpass", 0.02, { end: 220 });
    this.note(75, at, 0.48, 0.16, this.effects, {
      end: 30,
      type: "bass",
      cutoff: 450,
    });
  }
  ensureAtlantisMusic() {
    this.atlantisMusic ??= new AtlantisMusic(this);
    return this.atlantisMusic;
  }

  stopMusic(now) {
    const fade = this.paused ? 0.02 : 0.075;
    for (const [source, { gain, onset }] of this.musicVoices) {
      // 预排音符直接取消；已暂停的原生时钟也必须立即清源，避免重入复活旧尾音。
      if (
        onset > now ||
        (this.paused && !this.isOffline() && this.context.state === "suspended")
      ) {
        try {
          source.stop(now);
        } catch {
          /* 已取消的预排音符无需再次处理。 */
        }
        this.voices.delete(source);
        continue;
      }
      if (typeof gain.cancelAndHoldAtTime === "function")
        gain.cancelAndHoldAtTime(now);
      else {
        gain.cancelScheduledValues(now);
        gain.setValueAtTime(gain.value, now);
      }
      gain.linearRampToValueAtTime(0, now + fade);
      try {
        source.stop(now + fade + 0.005);
      } catch {
        /* 已结束的声部由 onended 回收。 */
      }
      this.voices.delete(source);
    }
    this.musicVoices.clear();
  }

  connectMusicRoom() {
    const convolver = this.context.createConvolver();
    convolver.buffer = this.reverbImpulse;
    const output = this.makeBus(1, this.reverbFilter);
    this.musicReverbInput.connect(convolver).connect(output);
    this.musicRoom = { convolver, output };
  }

  replaceMusicRoom(now) {
    this.cleanMusicRooms(now);
    const room = this.musicRoom;
    this.musicReverbInput.disconnect(room.convolver);
    if (this.paused || !this.enabled) {
      room.convolver.disconnect();
      room.output.disconnect();
    } else {
      room.output.gain.setValueAtTime(1, now);
      room.output.gain.linearRampToValueAtTime(0, now + 0.1);
      this.retiredMusicRooms.push({ ...room, expires: now + 0.12 });
    }
    this.connectMusicRoom();
  }

  cleanMusicRooms(now) {
    this.retiredMusicRooms = this.retiredMusicRooms.filter((room) => {
      if (room.expires > now && !this.paused) return true;
      room.convolver.disconnect();
      room.output.disconnect();
      return false;
    });
  }

  makeBus(gain, destination = null) {
    const node = this.context.createGain();
    node.gain.value = gain;
    if (destination) node.connect(destination);
    return node;
  }

  releaseWhenEnded(source, nodes, onEnded = null) {
    this.voices.add(source);
    source.onended = () => {
      for (const node of nodes) node.disconnect();
      this.voices.delete(source);
      this.musicVoices.delete(source);
      onEnded?.();
    };
  }

  effectReady(name, interval) {
    if (!this.canPlay()) return false;
    const now = this.context.currentTime;
    if (now < (this.cooldowns.get(name) ?? -Infinity)) return false;
    this.cooldowns.set(name, now + interval);
    return true;
  }

  random() {
    this.randomState = (this.randomState * 1664525 + 1013904223) >>> 0;
    return this.randomState / 4294967296;
  }

  canPlay() {
    return (
      this.ready &&
      this.enabled &&
      !this.paused &&
      this.context.state !== "closed"
    );
  }

  isOffline() {
    return this.context && typeof this.context.startRendering === "function";
  }

  resumeContext() {
    if (!this.isOffline() && this.context.state === "suspended")
      this.context.resume().catch(() => {});
  }
}

/** midi 将原创乐句的音高换算为赫兹。 */
function midi(pitch) {
  return 440 * 2 ** ((pitch - 69) / 12);
}

/** clamp 限制有限数值，避免无效游戏状态进入音频参数。 */
function clamp(value, minimum, maximum) {
  return Math.max(
    minimum,
    Math.min(maximum, Number.isFinite(value) ? value : minimum),
  );
}
