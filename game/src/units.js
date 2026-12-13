// units.js — creating heroes and pests, status effects, XP and levels.
// A unit is a plain object; all rules that mutate it live here or in
// combat-forecast.js / abilities.js.

import { CLASSES, PESTS, HERO_NAMES } from './config.js';

let nextId = 1;
export function resetUnitIds() { nextId = 1; }

export function makeHero(kind, x, y, carry) {
  const c = CLASSES[kind];
  const u = baseUnit(kind, 'hero', c, x, y);
  u.name = HERO_NAMES[kind];
  u.className = c.name;
  u.abilities = c.abilities.slice();
  u.cooldowns = {};
  for (const a of u.abilities) u.cooldowns[a] = 0;
  if (carry) { // stats earned in earlier maps ride along
    u.level = carry.level; u.xp = carry.xp;
    u.maxHp += carry.bonusHp + (carry.level - 1) * 4; u.hp = u.maxHp;
    u.atk += carry.bonusAtk + (carry.level - 1); u.move += carry.bonusMove;
    u.crit += carry.bonusCrit; u.acc += carry.bonusAcc;
    u.kills = carry.kills;
  }
  return u;
}

export function makePest(kind, x, y, mapIndex) {
  const c = PESTS[kind];
  const u = baseUnit(kind, 'pest', c, x, y);
  u.name = c.name;
  u.className = c.name;
  u.boss = !!c.boss;
  u.abilities = [];
  u.cooldowns = {};
  // Later maps field tougher pests so upgrades never trivialise the fight.
  if (mapIndex > 0 && !u.boss) {
    u.maxHp += mapIndex * 4; u.hp = u.maxHp; u.atk += mapIndex;
  }
  return u;
}

function baseUnit(kind, side, c, x, y) {
  return {
    id: nextId++, kind, side, x, y, px: x, py: y, // px/py = drawn position
    hp: c.hp, maxHp: c.hp, atk: c.atk, def: c.def, move: c.move,
    speed: c.speed, range: c.range.slice(), acc: c.acc, crit: c.crit,
    weapon: c.weapon, color: c.color, dark: c.dark, blurb: c.blurb,
    level: 1, xp: 0, kills: 0, alive: true,
    moved: false, acted: false, statuses: {}, facing: side === 'hero' ? 1 : -1,
    flash: 0, lunge: 0, lungeDir: { x: 0, y: 0 },
  };
}

export function unitAt(units, x, y) {
  return units.find((u) => u.alive && u.x === x && u.y === y) || null;
}
export function livingHeroes(units) { return units.filter((u) => u.alive && u.side === 'hero'); }
export function livingPests(units) { return units.filter((u) => u.alive && u.side === 'pest'); }

export function addStatus(unit, id, turns) {
  unit.statuses[id] = Math.max(unit.statuses[id] || 0, turns);
}
export function hasStatus(unit, id) { return (unit.statuses[id] || 0) > 0; }
export function statusList(unit) {
  return Object.keys(unit.statuses).filter((k) => unit.statuses[k] > 0);
}

// Effective movement after mud. Everything else is read at forecast time.
export function effectiveMove(unit) {
  return Math.max(1, unit.move - (hasStatus(unit, 'lumpur') ? 2 : 0));
}
export function effectiveAtk(unit) {
  return unit.atk + (hasStatus(unit, 'bara') ? 3 : 0);
}

// Start-of-turn ticks: burn damage, status countdown, cooldown countdown.
// Returns log lines; the caller checks for death afterwards.
export function tickUnitTurnStart(unit, weather) {
  const lines = [];
  if (hasStatus(unit, 'terbakar')) {
    const dmg = weather === 'panas' ? 6 : 4;
    unit.hp -= dmg;
    lines.push({ text: `🔥 ${unit.name} Terbakar: -${dmg} HP`, fx: { unit, amount: -dmg, kind: 'burn' } });
  }
  for (const k of Object.keys(unit.statuses)) {
    unit.statuses[k] -= 1;
    if (unit.statuses[k] <= 0) delete unit.statuses[k];
  }
  for (const k of Object.keys(unit.cooldowns || {})) {
    if (unit.cooldowns[k] > 0) unit.cooldowns[k] -= 1;
  }
  unit.moved = false;
  unit.acted = false;
  return lines;
}

// XP: kills and assists level heroes between maps (+HP, +atk on level).
export function gainXp(unit, amount) {
  if (unit.side !== 'hero' || !unit.alive) return null;
  unit.xp += amount;
  const need = unit.level * 30;
  if (unit.xp >= need) {
    unit.xp -= need;
    unit.level += 1;
    unit.maxHp += 4; unit.hp = Math.min(unit.maxHp, unit.hp + 10);
    unit.atk += 1;
    return `⭐ ${unit.name} naik level ${unit.level}! +4 HP maks, +1 serangan`;
  }
  return null;
}

export function snapshotCarry(unit) {
  const c = CLASSES[unit.kind];
  return {
    level: unit.level, xp: unit.xp, kills: unit.kills,
    bonusHp: unit.maxHp - c.hp - (unit.level - 1) * 4,
    bonusAtk: unit.atk - c.atk - (unit.level - 1),
    bonusMove: unit.move - c.move,
    bonusCrit: unit.crit - c.crit,
    bonusAcc: unit.acc - c.acc,
  };
}
