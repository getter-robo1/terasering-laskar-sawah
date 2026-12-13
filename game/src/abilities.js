// abilities.js — the 12 hero abilities: targeting shapes and execution.
// Each returns log/fx events; main.js animates them. Abilities combine:
// Tandai -> Hujan Panah, Banjir (Basah) -> Kipas Api is weak, so pair
// Banjir with Dukun water, Tari Bara before a charge, Pagar on the tank.

import { ABILITIES } from './config.js';
import { areaTiles, coneTiles, lineTiles, directionToward, inRangeBand } from './pathfinding.js';
import { unitAt, addStatus, hasStatus } from './units.js';
import { forecastAttack, resolveAttack } from './combat-forecast.js';
import { inBoard, terrainCharAt } from './terrain.js';

export function abilityReady(unit, abilityId) {
  return (unit.cooldowns[abilityId] || 0) <= 0 && !unit.acted;
}

// Tiles highlighted while aiming an ability at hover tile (hx,hy).
export function abilityShapeTiles(state, unit, abilityId, hx, hy) {
  const a = ABILITIES[abilityId];
  if (!a) return [];
  switch (a.kind) {
    case 'area': case 'areaAlly': return areaTiles(hx, hy, a.radius);
    case 'cone': return coneTiles(unit, directionToward(unit, { x: hx, y: hy }), a.depth);
    case 'line': return lineTiles(unit, directionToward(unit, { x: hx, y: hy }), a.range[1]);
    case 'selfArea': return areaTiles(unit.x, unit.y, a.radius);
    default: return inBoard(hx, hy) ? [{ x: hx, y: hy }] : [];
  }
}

// Can this ability legally target tile (x,y) right now?
export function abilityCanTarget(state, unit, abilityId, x, y) {
  const a = ABILITIES[abilityId];
  if (!a || !abilityReady(unit, abilityId)) return false;
  if (a.kind === 'self' || a.kind === 'selfArea') return x === unit.x && y === unit.y;
  if (!inRangeBand(unit, { x, y }, a.range)) return false;
  const occ = unitAt(state.units, x, y);
  if (a.kind === 'enemy') return !!occ && occ.side !== unit.side;
  if (a.kind === 'ally') return !!occ && occ.side === unit.side;
  if (a.kind === 'area') return true; // ground-targeted, may whiff
  if (a.kind === 'areaAlly') return true;
  if (a.kind === 'cone' || a.kind === 'line') return x !== unit.x || y !== unit.y;
  return false;
}

function pushUnit(state, target, dir) {
  const nx = target.x + dir.x, ny = target.y + dir.y;
  if (!inBoard(nx, ny) || unitAt(state.units, nx, ny)) return false;
  if (terrainCharAt(state.map, nx, ny) === 'L') return false;
  target.x = nx; target.y = ny;
  return true;
}

function areaHit(state, unit, tiles, power, rng, label, onHit) {
  const events = [];
  const targets = state.units.filter((u) => u.alive && u.side !== unit.side &&
    tiles.some((t) => t.x === u.x && t.y === u.y));
  if (!targets.length) events.push({ text: `${label}: tidak ada musuh di area!` });
  for (const t of targets) {
    const f = forecastAttack(state, unit, t, { power, noCounter: true });
    events.push(...resolveAttack(state, f, rng, label));
    if (t.alive && onHit) onHit(t, events);
  }
  return events;
}

// Execute an ability. Caller has validated the target and pays cooldown.
export function executeAbility(state, unit, abilityId, x, y, rng) {
  const a = ABILITIES[abilityId];
  const events = [{ text: `✦ ${unit.name}: ${a.name}!`, sound: 'ability' }];
  const target = unitAt(state.units, x, y);
  switch (abilityId) {
    case 'tusukBeruntun': {
      for (let i = 0; i < 2 && target.alive; i++) {
        const f = forecastAttack(state, unit, target, { power: 0.7, noCounter: i === 0 });
        events.push(...resolveAttack(state, f, rng, 'Tusuk Beruntun'));
      }
      break;
    }
    case 'pagarBambu':
      addStatus(target, 'terlindung', 2);
      events.push({ text: `🛡 ${target.name} Terlindung pagar bambu (-50% damage, 2 giliran)`,
        fx: { unit: target, text: 'TERLINDUNG', kind: 'buff' }, sound: 'buff' });
      break;
    case 'hujanPanah':
      events.push(...areaHit(state, unit, areaTiles(x, y, 1), 0.8, rng, 'Hujan Anak Panah'));
      break;
    case 'bidikLemah': {
      const f = forecastAttack(state, unit, target, { power: 0.9, sureHit: true, critBonus: 30, noCounter: true });
      events.push(...resolveAttack(state, f, rng, 'Bidik Titik Lemah'));
      if (target.alive) { addStatus(target, 'tanda', 2); events.push({ text: `◎ ${target.name} Kena Tanda (+25% damage masuk)` }); }
      break;
    }
    case 'hujanSembuh': {
      const tiles = areaTiles(x, y, 1);
      const allies = state.units.filter((u) => u.alive && u.side === unit.side &&
        tiles.some((t) => t.x === u.x && t.y === u.y));
      for (const ally of allies) {
        const healed = Math.min(12, ally.maxHp - ally.hp);
        ally.hp += healed;
        events.push({ text: `💧 Hujan Penyembuh: ${ally.name} +${healed} HP`,
          fx: { unit: ally, amount: healed, kind: 'heal' }, sound: 'heal' });
      }
      if (!allies.length) events.push({ text: '💧 Hujan turun di sawah kosong.' });
      break;
    }
    case 'banjirKecil': {
      const dir = directionToward(unit, { x, y });
      events.push(...areaHit(state, unit, areaTiles(x, y, 1), 0.75, rng, 'Banjir Kecil', (t, ev) => {
        addStatus(t, 'basah', 2);
        const pushed = pushUnit(state, t, dir);
        ev.push({ text: `🌊 ${t.name} Basah${pushed ? ' & terdorong mundur' : ''}` });
      }));
      break;
    }
    case 'seruduk': {
      const dir = directionToward(unit, { x, y });
      const tiles = lineTiles(unit, dir, 3);
      // The buffalo ends on the last free tile before its victim.
      let dest = { x: unit.x, y: unit.y };
      for (const t of tiles) {
        if (unitAt(state.units, t.x, t.y) || terrainCharAt(state.map, t.x, t.y) === 'L') break;
        dest = t;
      }
      unit.x = dest.x; unit.y = dest.y;
      const victimTile = tiles.find((t) => {
        const o = unitAt(state.units, t.x, t.y);
        return o && o.side !== unit.side;
      });
      if (victimTile) {
        const victim = unitAt(state.units, victimTile.x, victimTile.y);
        const f = forecastAttack(state, unit, victim, { power: 1.25 });
        events.push(...resolveAttack(state, f, rng, 'Seruduk Kerbau'));
        if (victim.alive && pushUnit(state, victim, dir))
          events.push({ text: `🐃 ${victim.name} terpental mundur 1 petak!` });
      } else {
        events.push({ text: '🐃 Kerbau menerjang petak kosong. Debu beterbangan.' });
      }
      break;
    }
    case 'bentengKerbau':
      addStatus(unit, 'terlindung', 2);
      unit.taunting = 2;
      events.push({ text: `🧱 ${unit.name} jadi Benteng: Terlindung & memancing musuh dekat`,
        fx: { unit, text: 'BENTENG!', kind: 'buff' }, sound: 'buff' });
      break;
    case 'kipasApi': {
      const dir = directionToward(unit, { x, y });
      events.push(...areaHit(state, unit, coneTiles(unit, dir, 3), 0.85, rng, 'Kipas Api', (t, ev) => {
        if (!hasStatus(t, 'basah') || state.weather === 'panas') {
          addStatus(t, 'terbakar', 2);
          ev.push({ text: `🔥 ${t.name} Terbakar!` });
        } else ev.push({ text: `💨 Api padam di badan ${t.name} yang Basah.` });
      }));
      break;
    }
    case 'tariBara': {
      const tiles = areaTiles(unit.x, unit.y, 2);
      for (const ally of state.units.filter((u) => u.alive && u.side === unit.side &&
        tiles.some((t) => t.x === u.x && t.y === u.y))) {
        addStatus(ally, 'bara', 2);
        events.push({ text: `✦ ${ally.name} Semangat Bara (+3 serangan)`,
          fx: { unit: ally, text: '+3 ATK', kind: 'buff' } });
      }
      events.push({ sound: 'buff' });
      break;
    }
    case 'tandaiSasaran':
      addStatus(target, 'tanda', 3);
      events.push({ text: `🪁 Layangan menandai ${target.name}: +25% damage dari semua kawan (3 giliran)`,
        fx: { unit: target, text: 'KENA TANDA', kind: 'buff' }, sound: 'buff' });
      break;
    case 'layanganBadai': {
      const power = state.weather === 'angin' ? 1.05 : 0.8;
      events.push(...areaHit(state, unit, areaTiles(x, y, 1), power, rng, 'Layangan Badai'));
      break;
    }
    default:
      events.push({ text: `${a.name} belum dikenal.` });
  }
  unit.acted = true;
  unit.cooldowns[abilityId] = a.cd + (state.cooldownPenalty || 0);
  return events;
}
