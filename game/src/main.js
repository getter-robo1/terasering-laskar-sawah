// main.js — TERASERING: Laskar Sawah. Boot, turn flow (initiative order,
// one unit at a time), movement/attack animation, enemy turns, campaign
// progression and all button wiring for the 4 modes (Kampanye, Skirmish,
// Gelombang Tanpa Akhir/Endless, Tantangan Harian/Daily Seed). Rules live
// in the sibling modules: config, terrain, units, pathfinding,
// combat-forecast, abilities, enemy-ai, campaign, modes, render-board,
// render-hud, input, audio, shots.

import { ABILITIES } from './config.js';
import { terrainAt, lumbungTile, manhattan } from './terrain.js';
import { unitAt, livingHeroes, livingPests, effectiveMove, tickUnitTurnStart, addStatus, makePest } from './units.js';
import { reachableTiles, rangeDiamond } from './pathfinding.js';
import { forecastAttack, resolveAttack } from './combat-forecast.js';
import { abilityShapeTiles, abilityCanTarget, executeAbility, abilityReady } from './abilities.js';
import { chooseEnemyAction, bossBlastTiles, onPestHit } from './enemy-ai.js';
import {
  createCampaign, startMap, activeUnit, advanceTurn, pushLog, pushEvents,
  finishMapVictory, applyUpgrade,
} from './campaign.js';
import { startMode, checkModeEnd, spawnWave, bankWaveClear } from './modes.js';
import { drawBoard } from './render-board.js';
import { renderHeader, renderSidebar, renderBottomBar, renderOverlay, renderLogStrip } from './render-hud.js';
import { attachInput } from './input.js';
import { initAudio, playSound, toggleMute, isMuted } from './audio.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(location.search);
const seedParam = Number(params.get('seed')) || 20261214;
let state = createCampaign(seedParam);
startMap(state, 0);
state.phase = 'title'; // board sits behind the title overlay

const ui = {
  selectedId: state.activeId, hover: null, cursor: { x: 2, y: 4 },
  abilityId: null, forecast: null, abilityInfo: null, forecastTargetId: null,
  moveTiles: [], attackTiles: [], shapeTiles: [], hoverPath: null,
  presetShape: null, presetAttack: null,
  floaters: [], shake: 0, speed: 1, muted: false,
  paused: false, showHelp: false, busy: false, frozen: false, time: 0,
  // Title-screen mode picker: 4 modes + skirmish map/weather choice.
  selectedMode: 'kampanye', skirmishMap: 0, skirmishWeather: 'cerah',
};

const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');
const headerEl = document.getElementById('header');
const sidebarEl = document.getElementById('sidebar');
const bottomEl = document.getElementById('bottom');
const overlayEl = document.getElementById('overlay-root');
const logEl = document.getElementById('log-strip');

function fitApp() {
  const scale = Math.min(innerWidth / 1280, innerHeight / 800);
  document.getElementById('app').style.transform = `scale(${scale})`;
}
addEventListener('resize', fitApp);
fitApp();

function refreshHud() {
  headerEl.innerHTML = renderHeader(state, ui);
  sidebarEl.innerHTML = renderSidebar(state, ui);
  bottomEl.innerHTML = renderBottomBar(state, ui);
  overlayEl.innerHTML = renderOverlay(state, ui);
  logEl.innerHTML = renderLogStrip(state);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms / ui.speed));

// ---- overlays / forecast ------------------------------------------------
function computeOverlays() {
  const active = activeUnit(state);
  ui.moveTiles = []; ui.attackTiles = []; ui.shapeTiles = [];
  ui.hoverPath = null; ui.forecast = null; ui.forecastTargetId = null;
  ui.abilityInfo = ui.abilityId ? ABILITIES[ui.abilityId] : ui.abilityInfo;
  if (ui.presetShape) ui.shapeTiles = ui.presetShape;
  if (ui.presetAttack) ui.attackTiles = ui.presetAttack;
  if (state.phase !== 'battle' || !active || active.side !== 'hero' || ui.busy) return;
  if (!active.moved && !ui.abilityId) {
    active.moveBudget = effectiveMove(active);
    ui.moveTiles = reachableTiles(state.map, state.units, active, state.weather);
  }
  if (!active.acted && !ui.abilityId) {
    ui.attackTiles = rangeDiamond(active.x, active.y, active.range[0], active.range[1]);
  }
  if (ui.abilityId && ui.hover) {
    ui.shapeTiles = abilityShapeTiles(state, active, ui.abilityId, ui.hover.x, ui.hover.y);
  }
  if (ui.hover && !ui.abilityId) {
    const pathTile = ui.moveTiles.find((t) => t.x === ui.hover.x && t.y === ui.hover.y);
    if (pathTile) ui.hoverPath = pathTile.path;
    const occ = unitAt(state.units, ui.hover.x, ui.hover.y);
    if (occ && occ.side === 'pest' && !active.acted &&
        manhattan(active, occ) >= active.range[0] && manhattan(active, occ) <= active.range[1]) {
      ui.forecast = forecastAttack(state, active, occ);
      ui.forecastTargetId = occ.id;
    }
  }
}

function refresh() { computeOverlays(); refreshHud(); }

// ---- events / animation ---------------------------------------------------
function applyEvents(events) {
  pushEvents(state, events);
  for (const e of events) {
    if (e.sound) playSound(e.sound);
    if (e.fx) {
      const u = e.fx.unit;
      ui.floaters.push({
        x: u.x, y: u.y, t: 0, kind: e.fx.kind || 'hit',
        text: e.fx.text || (e.fx.amount > 0 ? '+' + e.fx.amount : String(e.fx.amount)),
      });
      if (e.fx.kind === 'crit' || e.fx.kind === 'kill') ui.shake = 7;
    }
  }
}

async function animateMove(unit, path) {
  for (const step of path) {
    unit.facing = step.x > unit.x ? 1 : step.x < unit.x ? -1 : unit.facing;
    const fromX = unit.px, fromY = unit.py;
    const frames = 7;
    for (let i = 1; i <= frames; i++) {
      unit.px = fromX + (step.x - fromX) * (i / frames);
      unit.py = fromY + (step.y - fromY) * (i / frames);
      await sleep(18);
    }
    unit.x = step.x; unit.y = step.y; unit.px = step.x; unit.py = step.y;
    playSound('move');
  }
}

async function animateLunge(unit, target) {
  unit.lungeDir = {
    x: Math.sign(target.x - unit.x), y: Math.sign(target.y - unit.y),
  };
  unit.facing = unit.lungeDir.x || unit.facing;
  for (let i = 0; i <= 5; i++) { unit.lunge = i / 5; await sleep(22); }
  for (let i = 5; i >= 0; i--) { unit.lunge = i / 5; await sleep(22); }
  unit.lunge = 0;
}

function applyTerrainStatus(unit) {
  const t = terrainAt(state.map, unit.x, unit.y);
  if (!t) return;
  if (t.id === 'irigasi') { addStatus(unit, 'basah', 2); pushLog(state, `💧 ${unit.name} Basah di saluran irigasi`); }
  if (t.id === 'lumpur' && state.weather !== 'panas') {
    addStatus(unit, 'lumpur', 1);
    pushLog(state, `🟤 ${unit.name} Berlumpur: gerak -2 giliran berikut`);
  }
}

// ---- turn flow --------------------------------------------------------------
async function beginTurn(unit, first = false) {
  if (!unit) return;
  ui.abilityId = null; ui.abilityInfo = null;
  ui.presetShape = null; ui.presetAttack = null;
  ui.selectedId = unit.id;
  ui.cursor = { x: unit.x, y: unit.y };
  ui.hover = null;
  if (!first) {
    const events = tickUnitTurnStart(unit, state.weather);
    if (unit.taunting > 0) unit.taunting -= 1;
    applyEvents(events);
    if (state.weather === 'hujan') addStatus(unit, 'basah', 2);
    applyTerrainStatus(unit);
    if (!unit.alive || unit.hp <= 0) {
      unit.alive = false;
      pushLog(state, `☠ ${unit.name} tumbang oleh status!`);
      refresh();
      await sleep(650);
      if (!checkEnd()) await endTurn();
      return;
    }
  }
  pushLog(state, unit.side === 'hero'
    ? `🟢 Giliran ${unit.name} (${unit.className}) — gerak ${effectiveMove(unit)}, jarak ${unit.range[0]}–${unit.range[1]}`
    : `🔴 Giliran musuh: ${unit.name}`);
  playSound(unit.side === 'hero' ? 'turn' : 'enemyTurn');
  refresh();
  if (unit.side === 'pest' && state.phase === 'battle') {
    ui.busy = true; refresh();
    await sleep(620);
    await runEnemyTurn(unit);
    ui.busy = false;
    if (state.phase === 'battle') await endTurn();
    refresh();
  }
}

async function endTurn() {
  if (state.phase !== 'battle') return;
  const next = advanceTurn(state);
  await beginTurn(next);
}

function checkEnd() {
  const end = checkModeEnd(state);
  if (!end) return false;
  ui.busy = false;
  if (end === 'defeat') {
    state.phase = 'defeat';
    playSound('defeat');
    pushLog(state, state.mode === 'endless'
      ? `💀 Gelombang ${state.wave} menghabisi laskar. Bertahan ${state.wavesSurvived} gelombang, skor panen ${state.harvest}.`
      : '💀 Panen gagal…');
  } else if (end === 'wave-clear') {
    bankWaveClear(state); // endless: bonus + heal, then breather overlay
    state.phase = 'wave-clear';
    playSound('victory');
  } else if (end === 'victory-mode') {
    finishMapVictory(state); // skirmish/daily: bank score breakdown
    state.phase = 'victory';
    playSound('victory');
    pushLog(state, state.mode === 'daily'
      ? `📅 Tantangan Harian seed ${state.dailySeed} selesai! Skor panen ${state.harvest}.`
      : `⚔ Skirmish menang! Skor panen akhir ${state.harvest}.`);
  } else {
    finishMapVictory(state);
    state.phase = end === 'victory-campaign' ? 'victory' : 'intermission';
    playSound('victory');
    pushLog(state, end === 'victory-campaign' ? '🏆 PANEN RAYA! Raja Hama tumbang!' : '🌾 Peta bersih! Panen selamat.');
  }
  refresh();
  return true;
}

async function afterHeroAction() {
  refresh();
  if (checkEnd()) return;
  const active = activeUnit(state);
  if (active && active.moved && active.acted) {
    ui.busy = true; refresh();
    await sleep(520);
    ui.busy = false;
    await endTurn();
  }
}

// ---- hero actions -------------------------------------------------------------
async function heroMoveTo(tile) {
  const active = activeUnit(state);
  ui.busy = true; refresh();
  await animateMove(active, tile.path);
  active.moved = true;
  applyTerrainStatus(active);
  ui.busy = false;
  ui.hover = null;
  refresh();
  await afterHeroAction();
}

async function heroAttack() {
  const f = ui.forecast;
  if (!f) return;
  const active = activeUnit(state);
  ui.busy = true; ui.forecast = null; ui.forecastTargetId = null; refresh();
  await animateLunge(active, f.defender);
  applyEvents(resolveAttack(state, f, state.rng));
  active.acted = true;
  ui.busy = false;
  ui.selectedId = active.id;
  await afterHeroAction();
}

async function heroAbility(x, y) {
  const active = activeUnit(state);
  const abilityId = ui.abilityId;
  ui.busy = true; refresh();
  const target = unitAt(state.units, x, y) || { x, y };
  await animateLunge(active, target);
  const events = executeAbility(state, active, abilityId, x, y, state.rng);
  applyEvents(events);
  // Charge may have moved the buffalo: snap the drawn position along.
  active.px = active.x; active.py = active.y;
  for (const u of state.units) { u.px = u.x; u.py = u.y; }
  ui.abilityId = null; ui.abilityInfo = null;
  ui.busy = false;
  ui.selectedId = active.id;
  await afterHeroAction();
}

// ---- enemy turn -----------------------------------------------------------------
async function runEnemyTurn(pest) {
  if (!pest.alive) return;
  // Boss summons a fresh rat once, early in the fight.
  if (pest.boss && state.round === 4 && !state.bossSummoned) {
    state.bossSummoned = true;
    const spot = [[pest.x - 1, pest.y + 1], [pest.x, pest.y + 1], [pest.x + 1, pest.y]]
      .find(([x, y]) => x >= 0 && y >= 0 && x < 12 && y < 9 && !unitAt(state.units, x, y));
    if (spot) {
      const rat = makePest('tikus', spot[0], spot[1], state.mapIndex);
      state.units.push(rat);
      const i = state.queue.indexOf(pest.id);
      state.queue.splice(i + 1, 0, rat.id);
      pushLog(state, '👑 RAJA HAMA memanggil Tikus Raksasa baru!');
      playSound('ability');
      refresh();
      await sleep(600);
    }
  }
  const blast = bossBlastTiles(state, pest);
  if (blast) {
    ui.presetShape = blast.tiles;
    ui.abilityInfo = { icon: '👑', name: 'Semburan Hama (BOS)', desc: 'Area 3×3 menimpa laskar!' };
    pushLog(state, '👑 RAJA HAMA: Semburan Hama ke area laskar!');
    playSound('ability');
    refresh();
    await sleep(800);
    for (const victim of blast.victims) {
      if (!victim.alive) continue;
      const f = forecastAttack(state, pest, victim, { power: 1.05, noCounter: true });
      applyEvents(resolveAttack(state, f, state.rng, 'Semburan Hama'));
    }
    ui.shake = 8;
    ui.presetShape = null; ui.abilityInfo = null;
    refresh();
    await sleep(650);
    checkEnd();
    return;
  }
  const action = chooseEnemyAction(state, pest);
  if (action.path && action.path.length) {
    await animateMove(pest, action.path);
    applyTerrainStatus(pest);
    refresh();
    await sleep(260);
  }
  if (action.attackLumbung) {
    const lumbung = lumbungTile(state.map);
    await animateLunge(pest, lumbung);
    const dmg = Math.max(1, pest.atk - 2);
    state.lumbungHp -= dmg;
    ui.shake = 6;
    playSound('hit');
    ui.floaters.push({ x: lumbung.x, y: lumbung.y, text: '-' + dmg + ' 🏠', kind: 'hit', t: 0 });
    pushLog(state, `🏠 ${pest.name} menggerogoti Lumbung Padi: -${dmg} HP (${Math.max(0, state.lumbungHp)}/${state.lumbungMax})`);
    refresh();
    await sleep(600);
    checkEnd();
    return;
  }
  if (action.target && action.target.alive) {
    await animateLunge(pest, action.target);
    const hpBefore = action.target.hp;
    const f = forecastAttack(state, pest, action.target);
    applyEvents(resolveAttack(state, f, state.rng));
    if (action.target.hp < hpBefore) applyEvents(onPestHit(state, pest, action.target));
    refresh();
    await sleep(650);
    checkEnd();
  }
}

// ---- input handlers ---------------------------------------------------------------
function heroTurnReady() {
  const active = activeUnit(state);
  return state.phase === 'battle' && !ui.busy && !ui.paused && !ui.showHelp &&
    active && active.side === 'hero' && active.alive;
}

function onHover(x, y) {
  if (ui.hover && ui.hover.x === x && ui.hover.y === y) return;
  ui.hover = { x, y };
  if (state.phase === 'battle') refresh();
}

async function onClickTile(x, y) {
  initAudio();
  if (!heroTurnReady()) {
    const occ = unitAt(state.units, x, y);
    if (occ) { ui.selectedId = occ.id; refresh(); }
    return;
  }
  const active = activeUnit(state);
  ui.cursor = { x, y };
  ui.hover = { x, y };
  if (ui.abilityId) {
    if (abilityCanTarget(state, active, ui.abilityId, x, y)) {
      await heroAbility(x, y);
    } else {
      pushLog(state, `Sasaran tidak sah untuk ${ABILITIES[ui.abilityId].name}.`);
      refresh();
    }
    return;
  }
  computeOverlays();
  const occ = unitAt(state.units, x, y);
  if (occ && occ.side === 'pest' && ui.forecast && ui.forecast.defender.id === occ.id) {
    await heroAttack(); // second click on the forecast target confirms
    return;
  }
  if (occ) {
    ui.selectedId = occ.id;
    playSound('select');
    refresh();
    return;
  }
  const tile = ui.moveTiles.find((t) => t.x === x && t.y === y);
  if (tile) await heroMoveTo(tile);
  else refresh();
}

function chooseAbility(abilityId) {
  const active = activeUnit(state);
  if (!heroTurnReady() || !active.abilities.includes(abilityId)) return;
  if (!abilityReady(active, abilityId)) return;
  initAudio();
  const a = ABILITIES[abilityId];
  if (a.kind === 'self' || a.kind === 'selfArea') {
    ui.abilityId = abilityId;
    heroAbility(active.x, active.y);
    return;
  }
  ui.abilityId = ui.abilityId === abilityId ? null : abilityId;
  ui.abilityInfo = ui.abilityId ? a : null;
  playSound('select');
  refresh();
}

function cancelAction() {
  if (ui.showHelp) { ui.showHelp = false; refresh(); return; }
  if (ui.paused) { ui.paused = false; refresh(); return; }
  ui.abilityId = null; ui.abilityInfo = null;
  ui.forecast = null; ui.forecastTargetId = null;
  const active = activeUnit(state);
  if (active) ui.selectedId = active.id;
  refresh();
}

async function defend() {
  if (!heroTurnReady()) return;
  const active = activeUnit(state);
  if (active.acted) return;
  addStatus(active, 'terlindung', 1);
  active.acted = true;
  active.moved = true;
  pushLog(state, `🛡 ${active.name} Bertahan di pematang: Terlindung (-50% damage)`);
  playSound('buff');
  ui.floaters.push({ x: active.x, y: active.y, text: 'BERTAHAN', kind: 'buff', t: 0 });
  refresh();
  await sleep(450);
  await endTurn();
}

attachInput(canvas, {
  onHover,
  onHoverLeave() { ui.hover = null; if (state.phase === 'battle') refresh(); },
  onClickTile,
  onCancel: cancelAction,
  onCursorMove(dx, dy) {
    ui.cursor = {
      x: Math.max(0, Math.min(11, ui.cursor.x + dx)),
      y: Math.max(0, Math.min(8, ui.cursor.y + dy)),
    };
    ui.hover = { ...ui.cursor };
    refresh();
  },
  onConfirm() {
    initAudio();
    if (ui.forecast) heroAttack();
    else onClickTile(ui.cursor.x, ui.cursor.y);
  },
  onCycleUnit(dir) {
    const heroes = livingHeroes(state.units);
    if (!heroes.length) return;
    let i = heroes.findIndex((u) => u.id === ui.selectedId);
    i = (i + dir + heroes.length) % heroes.length;
    ui.selectedId = heroes[i].id;
    ui.cursor = { x: heroes[i].x, y: heroes[i].y };
    ui.hover = { ...ui.cursor };
    playSound('select');
    refresh();
  },
  onEndTurn() { if (heroTurnReady()) { initAudio(); endTurn(); } },
  onPause() { ui.paused = !ui.paused; refresh(); },
  onAbilityKey(i) {
    const active = activeUnit(state);
    if (active && active.abilities[i]) chooseAbility(active.abilities[i]);
  },
  onDefend: defend,
});

// ---- buttons (event delegation) -----------------------------------------------------
document.getElementById('app').addEventListener('click', async (e) => {
  const btn = e.target.closest('[data-action]');
  if (!btn || btn.disabled) return;
  const action = btn.dataset.action;
  initAudio();
  if (action === 'select-mode') {
    ui.selectedMode = btn.dataset.id;
    playSound('select');
    refresh();
  } else if (action === 'skirmish-map') {
    ui.skirmishMap = Number(btn.dataset.id);
    playSound('select');
    refresh();
  } else if (action === 'skirmish-weather') {
    ui.skirmishWeather = btn.dataset.id;
    playSound('select');
    refresh();
  } else if (action === 'start') {
    // From victory/defeat "Main Lagi" replays the same mode; from the
    // title it starts the mode picked in the 4-mode selector.
    const modeId = state.phase === 'title' ? ui.selectedMode : state.mode;
    state = startMode(modeId, {
      seed: params.has('seed') && modeId !== 'daily' ? seedParam : undefined,
      mapIndex: ui.skirmishMap,
      weather: ui.skirmishWeather,
    });
    ui.selectedMode = modeId;
    ui.paused = false; ui.showHelp = false; ui.busy = false;
    await beginTurn(activeUnit(state), true);
  } else if (action === 'next-wave') {
    spawnWave(state); // endless: stronger wave, fresh initiative
    state.phase = 'battle';
    ui.paused = false; ui.busy = false;
    await beginTurn(activeUnit(state), true);
  } else if (action === 'retry-map' || action === 'restart') {
    if (state.mode !== 'kampanye') {
      // Restart the same mode frame (daily keeps its date seed, skirmish
      // its map/weather/seed, endless returns to wave 1).
      state = startMode(state.mode, { ...(state.modeOpts || {}) });
      ui.paused = false; ui.busy = false;
      await beginTurn(activeUnit(state), true);
      return;
    }
    const idx = state.mapIndex;
    const carry = state.carry, harvest = state.harvest;
    const taken = state.upgradesTaken, penalty = state.cooldownPenalty;
    const lumbungBonus = state.lumbungBonus;
    startMap(state, idx);
    state.carry = carry; state.harvest = harvest;
    state.upgradesTaken = taken; state.cooldownPenalty = penalty;
    state.lumbungBonus = lumbungBonus;
    // Rebuild heroes with the campaign carry applied.
    startMap(state, idx);
    ui.paused = false; ui.busy = false;
    await beginTurn(activeUnit(state), true);
  } else if (action === 'to-title') {
    ui.selectedMode = state.mode || 'kampanye';
    state.phase = 'title'; ui.paused = false; ui.showHelp = false;
    refresh();
  } else if (action === 'help') {
    ui.showHelp = !ui.showHelp; refresh();
  } else if (action === 'pause') {
    ui.paused = !ui.paused; refresh();
  } else if (action === 'upgrade') {
    applyUpgrade(state, btn.dataset.id);
    pushLog(state, `🎁 Peningkatan dipilih untuk peta berikut.`);
    startMap(state, state.mapIndex + 1);
    await beginTurn(activeUnit(state), true);
  } else if (action === 'ability') {
    chooseAbility(btn.dataset.id);
  } else if (action === 'defend') {
    defend();
  } else if (action === 'cancel') {
    cancelAction();
  } else if (action === 'end-turn') {
    if (heroTurnReady()) await endTurn();
  } else if (action === 'confirm-attack') {
    if (ui.forecast && heroTurnReady()) await heroAttack();
  } else if (action === 'speed') {
    ui.speed = ui.speed === 1 ? 2 : ui.speed === 2 ? 4 : 1;
    refresh();
  } else if (action === 'sound') {
    ui.muted = toggleMute();
    refresh();
  } else if (action === 'inspect') {
    const u = state.units.find((x) => x.id === Number(btn.dataset.id));
    if (u) {
      ui.selectedId = u.id;
      ui.cursor = { x: u.x, y: u.y };
      refresh();
    }
  }
});

// ---- render loop ---------------------------------------------------------------------
let lastTime = performance.now();
function frame(now) {
  const dt = Math.min(50, now - lastTime);
  lastTime = now;
  if (!ui.frozen && !ui.paused) {
    ui.time += dt;
    for (const f of ui.floaters) f.t += dt;
    ui.floaters = ui.floaters.filter((f) => f.t < 1400);
    ui.shake = Math.max(0, ui.shake - dt * 0.03);
    for (const u of state.units) u.flash = Math.max(0, u.flash - dt / 500);
  }
  drawBoard(ctx, state, ui);
  requestAnimationFrame(frame);
}

// ---- boot: title, or a staged screenshot state -----------------------------------------
const shot = Number(params.get('shot'));
if (shot >= 1 && shot <= 4) {
  stageShot(state, ui, shot);
  refresh();
} else {
  ui.selectedId = state.activeId;
  refresh();
}
requestAnimationFrame(frame);
window.__terasering = { get state() { return state; }, ui };
