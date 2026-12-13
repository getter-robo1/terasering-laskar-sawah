// modes.js — the 4 game modes of TERASERING: Laskar Sawah. All four reuse
// the same 3 terrace maps, 6 hero classes, 5 pest types, weather and enemy
// AI; only the battle frame changes:
//   1. Kampanye            — 3 maps in a row, levels + upgrades, boss finale.
//   2. Skirmish            — one chosen map (1-3) + chosen starting weather,
//                            random seed, single-battle win/lose + score.
//   3. Gelombang Tanpa Akhir (Endless) — pest waves arrive stronger and
//                            stronger on one map; survive, bank harvest
//                            score per wave, fall when the heroes or the
//                            lumbung fall.
//   4. Tantangan Harian (Daily Seed) — map + weather derived deterministically
//                            from today's date seed (YYYYMMDD), so every
//                            player faces the same battle that day.

import { WEATHER_ORDER, WEATHERS } from './config.js';
import { MAPS } from './terrain.js';
import { makePest, livingHeroes, livingPests, unitAt } from './units.js';
import {
  createCampaign, startMap, buildInitiativeQueue, pushLog, checkBattleEnd,
} from './campaign.js';
import { makeRng } from './combat-forecast.js';

export const MODES = [
  { id: 'kampanye', icon: '🌾', name: 'Kampanye', short: 'KAMPANYE',
    desc: '3 peta berurutan · naik level + peningkatan · bos RAJA HAMA' },
  { id: 'skirmish', icon: '⚔', name: 'Skirmish', short: 'SKIRMISH',
    desc: '1 peta pilihanmu (1–3) + cuaca awal pilihan · seed acak' },
  { id: 'endless', icon: '🌊', name: 'Gelombang Tanpa Akhir', short: 'ENDLESS',
    desc: 'Gelombang hama makin kuat · bertahan & kumpulkan skor panen' },
  { id: 'daily', icon: '📅', name: 'Tantangan Harian', short: 'DAILY SEED',
    desc: 'Peta + cuaca dari seed tanggal hari ini · sama untuk semua' },
];

export function modeById(id) {
  return MODES.find((m) => m.id === id) || MODES[0];
}

// Short HUD label for the active mode, shown in the battle header.
export function modeLabel(state) {
  const m = modeById(state.mode);
  if (state.mode === 'endless') return `${m.icon} ENDLESS · Gelombang ${state.wave}`;
  if (state.mode === 'daily') return `${m.icon} DAILY SEED ${state.dailySeed}`;
  if (state.mode === 'skirmish') {
    return `${m.icon} SKIRMISH · Peta ${state.mapIndex + 1} · seed ${state.modeSeed}`;
  }
  return `${m.icon} KAMPANYE · Peta ${state.mapIndex + 1}/3`;
}

// ---- Daily Seed -----------------------------------------------------------
// Seed is the local calendar date as YYYYMMDD (e.g. 20261214).
export function dailySeedFor(date = new Date()) {
  return date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate();
}

const MONTHS_ID = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
  'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
export function dailyLabel(seed) {
  const y = Math.floor(seed / 10000);
  const m = Math.floor(seed / 100) % 100;
  const d = seed % 100;
  return `${d} ${MONTHS_ID[m - 1] || '?'} ${y} · seed ${seed}`;
}

// Deterministic daily setup: same seed -> same map + starting weather.
export function dailySetup(seed) {
  const rng = makeRng(seed * 7919 + 13);
  return {
    mapIndex: Math.floor(rng() * MAPS.length),
    weather: WEATHER_ORDER[Math.floor(rng() * WEATHER_ORDER.length)],
  };
}

// ---- Endless waves ----------------------------------------------------------
// Composition grows with the wave: more pests, tougher kinds unlock, and a
// RAJA HAMA boss joins every 5th wave. Scaling adds HP/attack per wave.
export function waveComposition(wave) {
  const pattern = ['tikus', 'belalang', 'tikus', 'gagak', 'belalang',
    'babi', 'tikus', 'gagak', 'babi', 'belalang'];
  const unlocked = pattern.filter((kind) =>
    kind === 'tikus' || kind === 'belalang' ||
    (kind === 'gagak' && wave >= 2) || (kind === 'babi' && wave >= 3));
  const count = Math.min(4 + wave, 10); // wave 1 = 5 pests, cap 10
  const kinds = [];
  for (let i = 0; i < count; i++) kinds.push(unlocked[(i + wave) % unlocked.length]);
  if (wave % 5 === 0) kinds.push('rajaHama'); // boss wave
  return kinds;
}

export function waveScaling(wave) {
  return { hp: (wave - 1) * 3, atk: Math.floor((wave - 1) / 2) };
}

// East-terrace spawn tiles (heroes hold the west, lumbung at x=0).
const SPAWN_TILES = [
  [11, 4], [10, 2], [10, 6], [11, 1], [11, 7], [9, 3], [9, 5], [10, 4],
  [11, 3], [11, 5], [9, 1], [9, 7], [8, 4], [10, 0], [10, 8], [8, 2],
  [8, 6], [11, 0], [11, 8], [9, 4],
];

// Spawn the next endless wave onto the current map and rebuild initiative.
export function spawnWave(state) {
  state.wave += 1;
  const kinds = waveComposition(state.wave);
  const scale = waveScaling(state.wave);
  let spawned = 0;
  for (const kind of kinds) {
    const spot = SPAWN_TILES.find(([x, y]) => !unitAt(state.units, x, y));
    if (!spot) break;
    const pest = makePest(kind, spot[0], spot[1], 0);
    if (!pest.boss) { pest.maxHp += scale.hp; pest.hp = pest.maxHp; pest.atk += scale.atk; }
    state.units.push(pest);
    spawned += 1;
  }
  buildInitiativeQueue(state);
  state.activeId = state.queue[0];
  pushLog(state, `🌊 GELOMBANG ${state.wave}: ${spawned} hama datang dari teras timur` +
    (state.wave % 5 === 0 ? ' — dipimpin RAJA HAMA!' : '!'));
  return spawned;
}

// Bank a cleared wave: harvest bonus, small heal + lumbung repair so a
// long run is about tactics, not one early mistake.
export function bankWaveClear(state) {
  const bonus = 80 + state.wave * 40 + state.lumbungHp * 2;
  state.harvest += bonus;
  state.wavesSurvived = state.wave;
  for (const hero of livingHeroes(state.units)) {
    hero.hp = Math.min(hero.maxHp, hero.hp + 6);
  }
  state.lumbungHp = Math.min(state.lumbungMax, state.lumbungHp + 4);
  state.lastWaveBonus = bonus;
  pushLog(state, `🌾 Gelombang ${state.wave} bersih! Bonus panen +${bonus}, laskar +6 HP, lumbung diperbaiki.`);
  return bonus;
}

// ---- Starting a mode --------------------------------------------------------
// Returns a fresh battle state for the chosen mode. opts: {seed, mapIndex,
// weather, date}. Skirmish/endless default to a random seed; daily derives
// everything from the date seed; campaign is the original 3-map run.
export function startMode(modeId, opts = {}) {
  const randomSeed = () => Math.floor(Math.random() * 900000) + 100000;

  if (modeId === 'daily') {
    const seed = opts.seed ?? dailySeedFor(opts.date);
    const setup = dailySetup(seed);
    const state = createCampaign(seed);
    state.mode = 'daily';
    state.modeSeed = seed;
    state.dailySeed = seed;
    state.modeOpts = { seed };
    startMap(state, setup.mapIndex);
    state.weather = setup.weather;
    state.weatherRoundsLeft = 3;
    state.modeObjective =
      'Kalahkan semua hama, jaga lumbung!';
    pushLog(state, `📅 DAILY SEED ${seed}: ${state.map.name}, cuaca awal ${WEATHERS[state.weather].name}.`);
    return state;
  }

  if (modeId === 'skirmish') {
    const seed = opts.seed ?? randomSeed();
    const mapIndex = Math.max(0, Math.min(MAPS.length - 1, opts.mapIndex ?? 0));
    const state = createCampaign(seed);
    state.mode = 'skirmish';
    state.modeSeed = seed;
    state.modeOpts = { seed, mapIndex, weather: opts.weather };
    startMap(state, mapIndex);
    if (WEATHER_ORDER.includes(opts.weather)) {
      state.weather = opts.weather;
      state.weatherRoundsLeft = 3;
      state.modeOpts.weather = opts.weather;
    }
    state.modeObjective =
      'Kalahkan semua hama!';
    pushLog(state, `⚔ SKIRMISH seed ${seed}: ${state.map.name}, cuaca awal ${WEATHERS[state.weather].name}.`);
    return state;
  }

  if (modeId === 'endless') {
    const seed = opts.seed ?? randomSeed();
    const state = createCampaign(seed);
    state.mode = 'endless';
    state.modeSeed = seed;
    state.modeOpts = { seed };
    startMap(state, 0); // Teras Pertama: heroes + lumbung, waves replace pests
    state.units = state.units.filter((u) => u.side === 'hero');
    state.lumbungMax = 50;
    state.lumbungHp = 50;
    state.wave = 0;
    state.wavesSurvived = 0;
    state.modeObjective =
      'Bertahan selama mungkin!';
    pushLog(state, `🌊 ENDLESS seed ${seed}: jaga lumbung, gelombang hama tak ada habisnya!`);
    spawnWave(state);
    return state;
  }

  // Kampanye: the original 3-map campaign with levels and upgrades.
  const state = createCampaign(opts.seed ?? 20261214);
  state.mode = 'kampanye';
  state.modeSeed = state.seed;
  state.modeOpts = { seed: state.seed };
  startMap(state, 0);
  return state;
}

// Mode-aware battle end. Returns 'defeat' | 'victory-map' |
// 'victory-campaign' | 'victory-mode' | 'wave-clear' | null.
export function checkModeEnd(state) {
  if (livingHeroes(state.units).length === 0) return 'defeat';
  if (state.lumbungHp <= 0) return 'defeat';
  if (livingPests(state.units).length > 0) return null;
  if (state.mode === 'endless') return 'wave-clear'; // next wave is coming
  if (state.mode === 'skirmish' || state.mode === 'daily') return 'victory-mode';
  return checkBattleEnd(state); // campaign: intermission or final victory
}
