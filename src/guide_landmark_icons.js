// 图鉴地标使用可复用的静态矢量轮廓；不改变场景、奖励或地图上的任务标记。
export const GUIDE_LANDMARK_ICONS = Object.freeze({
  amazon_seed_run:
    '<path d="M12 17c6 3 13 2 19-2m1-8c1 7-1 12-6 15M31 9c4-7 12-6 15-5-2 7-6 11-14 11"/><ellipse cx="23" cy="23" rx="6" ry="7"/><path d="M13 35c6-3 11-3 16 0s11 3 17-1M8 54c10-4 21 4 31 0s14-3 19-1M42 51V39c-5 0-9-3-10-9 6 0 10 3 10 9 2-7 7-10 13-10-1 7-5 11-13 13"/>',
  aetherwind_corridor:
    '<path d="M7 20h34c9 0 13-9 5-11M5 31h45l8-7M9 42h26c9 0 14 9 6 13M44 15l8 5-8 5M50 26l8-2-2 8"/>',
  atlantis_key_chest:
    '<path d="M10 35h44v20H10zM10 35l6-10h32l6 10M10 44h44M29 40h6v9h-6zM37 15h17m-5 0v6m-7-6v4"/><circle cx="28" cy="15" r="9"/><path d="M25 12c-5 1-3 8 1 7 5-1 1-6-1-3"/>',
  atlantis_mural_path:
    '<path d="M7 11h12v27H7zM26 11h12v27H26zM45 11h12v27H45zM10 25l3-6 3 6-3 6zM29 19h6v12h-6zM48 29l3-10 3 10M11 48h9m8 0h9m8 0h9M50 44l5 4-5 4"/>',
  bermuda_ghost:
    '<path d="M8 44l8 12h33l8-12-14 2-9-2-10 3zM21 40V10m12 31V6m12 35V13M17 16l-9 20 13-3m12-21L24 35l10-3m11-14 12 18-12-2M9 59c7-3 13 3 20 0s13 3 20 0"/><circle cx="26" cy="51" r="1"/><circle cx="35" cy="51" r="1"/>',
  bermuda_rig:
    '<path d="M8 39h48v7H8zM13 46v12m12-12v12m15-12v12m11-12v12M23 39 35 7l13 32M28 24h14m-19 15 19-15-12-9m-2 11 20 13M9 58h10m15 0h13"/>',
  bermuda_spout:
    '<path d="M10 20c-5-9 7-15 13-10 4-9 18-8 21 2 10-4 17 4 12 10H10M12 25c8 4 33 4 40 0M17 33c7 4 24 3 31-1M22 41c5 3 15 3 20 0M27 49c3 2 7 2 10 0M26 55c-15 1-18 6 7 6 23 0 18-5 7-6"/>',
  bermuda_wreck:
    '<g transform="rotate(-9 32 34)"><path d="M7 38h22l4 8 4-8h20l-9 16H15zM15 38V26h31v12M18 26V14h6v12m4 0V12h6v14m4 0V16h6v10M20 32h5m5 0h5m5 0h4M33 46l-3 9 6-2"/></g><path d="M7 59h13m8 0h11m8 0h10"/>',
  brine_fracture:
    '<path d="m7 54 3-26 9-14 7 15-2 25m15 0-2-29 8-18 8 17 4 30M12 28l7 6 6-5m13-4 8 7 7-8M23 43h28m-17-6h22m-15 12h15M48 39l7 4-7 4"/>',
  cavern_blowhole:
    '<path d="m7 50 7-18 11 4 9-6 14 4 10 16M21 28c-6-7-3-13 1-18m11 15V5m9 24c9-9 6-15 4-20M29 9l4-4 4 4M6 56c9-5 17 5 26 0s17 5 26 0"/><ellipse cx="32" cy="45" rx="12" ry="6"/>',
  celestial_thundercloud:
    '<path d="M10 34c-10-10 0-22 12-18C26 2 45 6 47 20c13-1 17 14 5 18H39M26 32l-7 15h13l-6 14 20-24H32l6-12M10 44l-3 7m43-4-3 7"/>',
  deep_thermal_vents:
    '<path d="M5 56h54M11 56V36h16v20m-20-20h24m6 20V28h14v28m-18-28h22M17 30c-8-9 7-10 0-20m25 11c-8-8 7-9 0-18m-11 29c-6-9 6-12 0-19"/>',
  europa_chemical_habitat:
    '<path d="M6 55h52M10 48h44v7M15 40h12v8m-8-8V25h10v23m8 0V34h10v14M15 25h18m0 9h18M17 14h13m-7-5v10M40 23c-4-4 2-8 4-11"/><circle cx="45" cy="6" r="2"/><circle cx="35" cy="13" r="1.5"/>',
  europa_crew_rescue:
    '<path d="M17 17h23c16 0 16 30 0 30H17C2 47 2 17 17 17zM21 17v30M31 25h7v7h7v7h-7v7h-7v-7h-7v-7h7zM8 55h8m6 0h8m6 0h17m-5-4 5 4-5 4"/>',
  europa_mineral_crystals:
    '<path d="m5 54 8-27 10 5 10-25 13 8 3 20 9-4-4 23H5M23 32l7 22m3-47 6 47M13 27l5 27m28-39-7 9-10-2m-16 5 6 8-9 4m30-15 10 11-9 19M5 58h52"/>',
  europa_research_wreck:
    '<path d="m7 41 10-17h27l13 17-7 8H14zM17 24l7-10h15l5 10M24 14V7l9 5M19 30h11v11H19zM35 30h10l6 10H35zM19 49l-6 8m30-8 6 8-9-3M5 57h15m25 0h13"/>',
  fossil_passage:
    '<path d="M8 54V34c0-17 10-26 24-26s24 9 24 26v20M15 53V34c0-12 7-19 17-19s17 7 17 19v19M23 49V34c0-6 3-10 9-10s9 4 9 10v15M8 35l7 3m-6-17 9 7M20 11l6 10m30 14-7 3m6-17-9 7M44 11l-6 10M32 35v7m0 6v5m-7 4h14"/>',
  kaiju_lair:
    '<path d="m5 54 3-27 9-14 10 4 8-9 15 8 8 18v20H5M17 52l2-20 8-9 14 3 7 14v12M23 31l-2 12m12-17-3 15m13-10-4 13M28 49l5-6 5 6-5 7z"/>',
  luminous_grotto:
    '<path d="m5 53 1-20 8-17 12-5 16 3 14 18 3 21M13 53V35l8-12 12-3M25 54V41m-6 0c-3-12 15-12 12 0zM41 54V37m-6 0c-2-10 14-10 12 0zM49 16h10m-5-5v10M34 8h6m-3-3v6"/><circle cx="23" cy="35" r="1"/><circle cx="40" cy="31" r="1"/>',
  mariana_realms:
    '<path d="M6 12h43l7 8H20M6 25h39l7 8H16M6 38h35l7 8H12M6 51h31l7 8H7M12 16v5m15 8 3 3-3 3-3-3zM19 42h9m-5-4v8M11 55h10"/>',
  mariana_refuge:
    '<path d="M31 43 28 7m1 3c8-7 15 8 27 1l-4 8 5 6c-11 6-18-6-27-1M7 52l8-8 7 2 8-8 7 3 7-3 12 13M6 55h51M36 14l8 6m-1-6-6 7M14 49l5 1m4-5 4 1m5-2 5 2m4 4 5-1"/>',
  mariana_survey:
    '<path d="m5 42 7 10h20l7-10H5M13 42V31h16v11M20 31V15m-7 8 7-8 7 8M42 7h14v50H39l5-10-4-8 6-9-4-8zM48 15h8m-7 12h7m-8 12h8M7 58h23"/>',
  mariana_survival:
    '<path d="M12 7v50m0-43h8m-8 11h5m-5 11h8m-8 11h5M29 17c7-7 18-7 25 0-7 7-18 7-25 0zm25 0 7-7v14zM31 40a11 11 0 1 1 0 1m10-1v-8m0 8 5 5"/><circle cx="32" cy="17" r="1"/>',
  mariana_thresholds:
    '<path d="M5 9h13v13h12v13h12v13h16M8 57l7 5 7-5M15 27v33M36 8h21v22H36zM40 12v14m5-14v14m5-14v14M34 49h24"/>',
  ruin_waterlock:
    '<path d="M8 55V13h44v42M14 55V20h32v35M9 33h44M32 22v6m0 11v6m-11-12h6m10 0h6m-18-8 4 4m6 6 4 4m0-14-4 4m-6 6-4 4M7 59c8-4 17 4 25 0s17 4 25 0"/><circle cx="32" cy="33" r="6"/>',
  silt_gas_pocket:
    '<path d="m5 50 8-8 11 5 9-7 13 5 13 5M5 57h54M10 53l5 1m9-2 5 2m13-3 7 2"/><ellipse cx="32" cy="48" rx="12" ry="4"/><circle cx="22" cy="30" r="7"/><circle cx="43" cy="22" r="9"/><circle cx="27" cy="10" r="3"/>',
  submerged_resonance:
    '<path d="m25 56-2-38 11-9 8 11-2 36H25M28 26l8-6m-9 20 10-6M15 24c-6 7-6 17 0 24m-7-32c-10 13-10 31 0 43M49 24c6 7 6 17 0 24m7-32c10 13 10 31 0 43M19 59h28"/>',
  surface_ocean_currents:
    '<path d="M6 20c12-12 25 12 38 0h13m-8-7 8 7-8 7M58 44c-12 12-25-12-38 0H7m8-7-8 7 8 7M12 29c8-5 15 1 22 1m18 5c-8 5-15-1-22-1"/>',
  trench_pressure_fault:
    '<path d="M5 8h17v18l-6 7 6 6v18H5M59 8H42v18l6 7-6 6v18h17M7 18h15M5 47h17m20-29h15M42 47h17M22 33h9m-5-5 5 5-5 5m16-5h-7m5-5-5 5 5 5"/>',
  volcanic_fissure:
    '<path d="m5 57 12-16 9 5 5-10 5 13 10-6 13 14H5M31 31c-17-8-6-18 0-25-1 9 14 11 10 21-2 6-6 7-10 4M14 30l-6-4m45 3 6-4M18 15l-3-5m31 4 3-5"/>',
  wreck_pressure_seam:
    '<path d="M6 10h33v44H6zM24 10l-8 13 10 8-9 12 5 11M32 28h25m-18-6h15m-15 12h18M47 23l10 5-10 5"/><circle cx="11" cy="16" r="1"/><circle cx="34" cy="16" r="1"/><circle cx="11" cy="48" r="1"/><circle cx="34" cy="48" r="1"/><circle cx="50" cy="44" r="3"/>',
});

/** 按档案ID区分同kind的不同机关；未知档案由调用方保留原有文字符号。 */
export function guideLandmarkIconMarkup(id) {
  const shape = Object.hasOwn(GUIDE_LANDMARK_ICONS, id)
    ? GUIDE_LANDMARK_ICONS[id]
    : null;
  if (!shape) return "";
  return (
    '<svg class="guide-landmark-icon" data-landmark-icon="' +
    id +
    '" viewBox="0 0 64 64" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
    shape +
    "</svg>"
  );
}
