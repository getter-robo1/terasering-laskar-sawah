// campaign.js — game state and the 3-map campaign: initiative queue,
// weather rotation, harvest score, between-map upgrades, win/lose checks.

import { WEATHER_ORDER, UPGRADES } from './config.js';
import { MAPS } from './terrain.js';
import { makeHero, makePest, resetUnitIds, snapshotCarry, livingHeroes, livingPests, addStatus } from './units.js';
import { makeRng } from './combat-forecast.js';

export function createCampaign(seed = 20261214) {
  return {
    seed, rng: makeRng(seed),
    phase: 'title', // title | battle | intermission | victory | defeat
    mapIndex: 0, map: MAPS[0], units: [], queue: [], activeId: null,
    round: 1, weather: 'cerah', weatherRoundsLeft: 3,
    harvest: 500, lumbungHp: 40, lumbungMax: 40,
    log: [], carry: {}, upgradesTaken: [], cooldownPenalty: 0,
    stats: { kills: 0, rounds: 0, heroesDown: 0 },
    message: '',
    // Mode frame (see modes.js): campaign is the default battle shape.
    mode: 'kampanye', modeSeed: seed, modeOpts: null, modeObjective: null,
    dailySeed: null, wave: 0, wavesSurvived: 0, lastWaveBonus: 0,
  };
}

export function startMap(state, mapIndex) {
  state.mapIndex = mapIndex;
  state.map = MAPS[mapIndex];
  state.phase = 'battle';
  state.round = 1;
  state.bossSummoned = false;
  state.weather = state.map.weather;
  state.weatherRoundsLeft = 3;
  state.lumbungMax = state.map.lumbungHp + (state.lumbungBonus || 0);
  state.lumbungHp = state.lumbungMax;
  resetUnitIds();
  state.units = [
    ...state.map.heroes.map(([kind, x, y]) => makeHero(kind, x, y, state.carry[kind])),
    ...state.map.pests.map(([kind, x, y]) => makePest(kind, x, y, mapIndex)),
  ];
  buildInitiativeQueue(state);
  state.activeId = state.queue[0];
  pushLog(state, `🗺 ${state.map.name} — ${state.map.objective}`);
  pushLog(state, `Cuaca: ${state.weather}. Urutan giliran menurut kecepatan di pita atas.`);
  return state;
}

// Initiative: fastest first; heroes win ties so the player opens the map.
export function buildInitiativeQueue(state) {
  state.queue = state.units.filter((u) => u.alive)
    .sort((a, b) => b.speed - a.speed || (a.side === b.side ? a.id - b.id : a.side === 'hero' ? -1 : 1))
    .map((u) => u.id);
}

export function activeUnit(state) {
  return state.units.find((u) => u.id === state.activeId) || null;
}
export function unitById(state, id) {
  return state.units.find((u) => u.id === id) || null;
}

// Advance to the next living unit; wraps into a new round + weather shift.
export function advanceTurn(state) {
  const order = state.queue;
  let idx = order.indexOf(state.activeId);
  for (let step = 0; step < order.length + 1; step++) {
    idx += 1;
    if (idx >= order.length) {
      startNewRound(state); // rebuilds the queue for the new round
      const first = unitById(state, state.queue[0]);
      if (first && first.alive) { state.activeId = first.id; return first; }
      idx = 0;
    }
    const next = unitById(state, state.queue[idx] ?? order[idx]);
    if (next && next.alive) {
      state.activeId = next.id;
      return next;
    }
  }
  return null;
}

export function startNewRound(state) {
  state.round += 1;
  state.stats.rounds += 1;
  buildInitiativeQueue(state);
  state.weatherRoundsLeft -= 1;
  if (state.weatherRoundsLeft <= 0) {
    const i = WEATHER_ORDER.indexOf(state.weather);
    state.weather = WEATHER_ORDER[(i + 1) % WEATHER_ORDER.length];
    state.weatherRoundsLeft = 3;
    pushLog(state, `🌦 Cuaca berubah: ${state.weather}! Periksa pengubahnya di panel atas.`);
    if (state.weather === 'hujan') {
      for (const u of state.units) if (u.alive) addStatus(u, 'basah', 2);
      pushLog(state, '💧 Hujan membasahi semua unit: api lemah, air kuat.');
    }
  }
  pushLog(state, `— Ronde ${state.round} —`);
}

export function pushLog(state, text) {
  state.log.push(text);
  if (state.log.length > 60) state.log.shift();
}
export function pushEvents(state, events) {
  for (const e of events) if (e.text) pushLog(state, e.text);
}

// Returns 'victory-map' | 'victory-campaign' | 'defeat' | null.
export function checkBattleEnd(state) {
  if (livingHeroes(state.units).length === 0) return 'defeat';
  if (state.lumbungHp <= 0) return 'defeat';
  if (livingPests(state.units).length === 0) {
    return state.mapIndex >= MAPS.length - 1 ? 'victory-campaign' : 'victory-map';
  }
  return null;
}

// Bank hero growth and harvest bonus, then offer 3 upgrades.
export function finishMapVictory(state) {
  const roundBonus = Math.max(0, 200 - state.round * 15);
  const lumbungBonus = state.lumbungHp * 4;
  const heroBonus = livingHeroes(state.units).reduce((s, u) => s + u.hp, 0) * 2;
  state.harvest += roundBonus + lumbungBonus + heroBonus;
  state.lastScore = { roundBonus, lumbungBonus, heroBonus, total: state.harvest };
  for (const hero of state.units.filter((u) => u.side === 'hero')) {
    state.carry[hero.kind] = snapshotCarry(hero);
    if (!hero.alive) { // downed heroes return next map, battered but alive
      state.carry[hero.kind].bonusHp -= 2;
    }
  }
  state.upgradeChoices = pickUpgradeChoices(state);
  return state.lastScore;
}

function pickUpgradeChoices(state) {
  const pool = UPGRADES.filter((u) => !state.upgradesTaken.includes(u.id));
  const choices = [];
  const rng = makeRng(state.seed + state.mapIndex * 977 + state.harvest);
  while (choices.length < 3 && pool.length) {
    choices.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
  }
  return choices;
}

export function applyUpgrade(state, upgradeId) {
  state.upgradesTaken.push(upgradeId);
  for (const kind of Object.keys(state.carry)) {
    const c = state.carry[kind];
    if (upgradeId === 'panenSehat') c.bonusHp += 6;
    if (upgradeId === 'sabitTajam') c.bonusAtk += 2;
    if (upgradeId === 'sandalRingan') c.bonusMove += 1;
    if (upgradeId === 'mataElang') { c.bonusCrit += 8; c.bonusAcc += 5; }
  }
  if (upgradeId === 'lumbungKuat') state.lumbungBonus = (state.lumbungBonus || 0) + 25;
  if (upgradeId === 'gamelan') { state.cooldownPenalty = -1; state.harvest += 150; }
}
