// 区域录音清单；可选追猎曲仍单独验收，构建时生成带内容哈希的资源地址。
export const REGIONAL_RECORDINGS = Object.freeze({
  atlantis: {
    explore: {
      url: new URL("./assets/music/atlantis_explore.m4a", import.meta.url).href,
      entry: 0,
      loopStart: 0,
      loopEnd: 59.6,
    },
    chase: {
      url: new URL("./assets/music/atlantis_chase.m4a", import.meta.url).href,
      entry: 0,
      loopStart: 0,
      loopEnd: 59.6,
    },
    lord: {
      url: new URL("./assets/music/atlantis_lord.m4a", import.meta.url).href,
      entry: 25.705,
      loopStart: 25.705,
      loopEnd: 59.6,
    },
  },
  bermuda: {
    cave: {
      url: new URL("./assets/music/bermuda_cave.m4a", import.meta.url).href,
      entry: 0,
      loopStart: 0,
      loopEnd: 59.6,
    },
    explore: {
      url: new URL("./assets/music/bermuda_explore.m4a", import.meta.url).href,
      entry: 0,
      loopStart: 0,
      loopEnd: 59.6,
    },
    chase: {
      url: new URL("./assets/music/bermuda_chase.m4a", import.meta.url).href,
      entry: 0,
      loopStart: 0,
      loopEnd: 59.6,
    },
    lord: {
      url: new URL("./assets/music/bermuda_lord.m4a", import.meta.url).href,
      entry: 0,
      loopStart: 0,
      loopEnd: 59.6,
    },
  },
  mariana: {
    explore: {
      url: new URL("./assets/music/mariana_explore.m4a", import.meta.url).href,
      entry: 0,
      loopStart: 0,
      loopEnd: 29.6,
    },
    chase: {
      url: new URL("./assets/music/mariana_chase.m4a", import.meta.url).href,
      entry: 0,
      loopStart: 0,
      loopEnd: 46.6,
    },
    lord: {
      url: new URL("./assets/music/mariana_lord.m4a", import.meta.url).href,
      entry: 0,
      loopStart: 0,
      loopEnd: 53.6,
    },
  },
  amazon: {
    stalker: {
      url: new URL("./assets/music/amazon_ipupiara_stalk.m4a", import.meta.url)
        .href,
      entry: 0,
      loopStart: 0,
      loopEnd: 57.6,
      optional: true,
    },
    explore: {
      url: new URL("./assets/music/amazon_explore.m4a", import.meta.url).href,
      entry: 0,
      loopStart: 0,
      loopEnd: 59.6,
    },
    chase: {
      url: new URL("./assets/music/amazon_chase.m4a", import.meta.url).href,
      entry: 0,
      loopStart: 0,
      loopEnd: 59.6,
    },
    lord: {
      url: new URL("./assets/music/amazon_lord.m4a", import.meta.url).href,
      entry: 0,
      loopStart: 0,
      loopEnd: 59.6,
    },
  },
  europa: {
    explore: {
      url: new URL("./assets/music/europa_explore.m4a", import.meta.url).href,
      entry: 0,
      loopStart: 0,
      loopEnd: 59.6,
    },
    chase: {
      url: new URL("./assets/music/europa_chase.m4a", import.meta.url).href,
      entry: 0,
      loopStart: 0,
      loopEnd: 59.6,
    },
    lord: {
      url: new URL("./assets/music/europa_lord.m4a", import.meta.url).href,
      entry: 0,
      loopStart: 0,
      loopEnd: 59.6,
    },
  },
  penglai: {
    explore: {
      url: new URL("./assets/music/penglai_explore.m4a", import.meta.url).href,
      entry: 0,
      loopStart: 0,
      loopEnd: 59.6,
    },
    chase: {
      url: new URL("./assets/music/penglai_chase.m4a", import.meta.url).href,
      entry: 0,
      loopStart: 0,
      loopEnd: 59.6,
    },
    lord: {
      url: new URL("./assets/music/penglai_lord.m4a", import.meta.url).href,
      entry: 0,
      loopStart: 0,
      loopEnd: 59.6,
    },
    sage: {
      url: new URL("./assets/music/penglai_sage.m4a", import.meta.url).href,
      entry: 0,
      loopStart: 0,
      loopEnd: 59.6,
    },
  },
  odyssey: {
    explore: {
      url: new URL("./assets/music/odyssey_explore.m4a", import.meta.url).href,
      entry: 0,
      loopStart: 0,
      loopEnd: 59.6,
    },
    chase: {
      url: new URL("./assets/music/odyssey_chase.m4a", import.meta.url).href,
      entry: 0,
      loopStart: 0,
      loopEnd: 59.6,
    },
    lord: {
      url: new URL("./assets/music/odyssey_lord.m4a", import.meta.url).href,
      entry: 0,
      loopStart: 0,
      loopEnd: 59.6,
    },
  },
});
