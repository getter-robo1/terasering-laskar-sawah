// combat-forecast.js — the attack preview the player confirms before any
// blow lands: damage, hit %, crit %, counterattack, and every modifier
// named (flanking, height, cover, weather, status). Resolution then rolls
// exactly those numbers and explains a miss in words.

import { heightAt, coverAt, manhattan } from './terrain.js';
import { hasStatus, effectiveAtk, gainXp } from './units.js';

// Deterministic seeded RNG so battles (and screenshots) are reproducible.
export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return function rng() {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// Is an ally of the attacker standing on the far side of the defender?
export function isFlanking(units, attacker, defender) {
  const dx = Math.sign(defender.x - attacker.x);
  const dy = Math.sign(defender.y - attacker.y);
  return units.some((u) => u.alive && u.side === attacker.side && u.id !== attacker.id &&
    Math.abs(u.x - defender.x) + Math.abs(u.y - defender.y) === 1 &&
    (Math.sign(u.x - defender.x) === dx || Math.sign(u.y - defender.y) === dy) &&
    !(u.x === attacker.x && u.y === attacker.y));
}

export function elementOf(unit) {
  if (unit.kind === 'penari') return 'api';
  if (unit.kind === 'dukun') return 'air';
  if (unit.kind === 'layangan') return 'angin';
  return 'fisik';
}

// Full forecast for attacker -> defender. opts: {power (damage multiplier),
// sureHit, critBonus, noCounter, element}.
export function forecastAttack(state, attacker, defender, opts = {}) {
  const map = state.map, weather = state.weather;
  const mods = [];
  let dmg = effectiveAtk(attacker) * (opts.power ?? 1);
  let hit = attacker.acc + (opts.hitBonus ?? 0);
  let crit = attacker.crit + (opts.critBonus ?? 0);
  const element = opts.element || elementOf(attacker);
  const dist = manhattan(attacker, defender);

  const hDiff = heightAt(map, attacker.x, attacker.y) - heightAt(map, defender.x, defender.y);
  if (hDiff > 0) { dmg *= 1.15; hit += 10; mods.push(`Ketinggian +${hDiff}: damage +15%, kena +10%`); }
  if (hDiff < 0) { dmg *= 0.9; hit -= 10; mods.push('Menyerang ke atas: damage -10%, kena -10%'); }

  if (isFlanking(state.units, attacker, defender)) {
    dmg *= 1.2; hit += 10; mods.push('Mengapit (flanking): damage +20%, kena +10%');
  }
  const cover = coverAt(map, defender.x, defender.y);
  if (cover > 0 && dist > 1) { hit -= cover; mods.push(`Cover terrain: kena -${cover}%`); }
  if (cover > 0 && dist === 1) { hit -= Math.floor(cover / 2); mods.push(`Cover jarak dekat: kena -${Math.floor(cover / 2)}%`); }

  if (weather === 'hujan') {
    if (element === 'api') { dmg *= 0.65; mods.push('Hujan: api -35%'); }
    if (element === 'air') { dmg *= 1.35; mods.push('Hujan: air +35%'); }
    if (dist > 1) { hit -= 10; mods.push('Hujan: tembakan -10% kena'); }
  }
  if (weather === 'angin') {
    if (element === 'angin' || element === 'api') { dmg *= 1.25; mods.push('Angin: serangan ini +25%'); }
    else if (dist > 1) { hit -= 15; mods.push('Angin kencang: tembakan -15% kena'); }
  }
  if (weather === 'panas' && element === 'api') { dmg *= 1.25; mods.push('Panas terik: api +25%'); }

  if (hasStatus(defender, 'basah')) {
    if (element === 'api') { dmg *= 0.7; mods.push('Sasaran Basah: api -30%'); }
    if (element === 'air') { dmg *= 1.3; mods.push('Sasaran Basah: air +30%'); }
  }
  if (hasStatus(defender, 'tanda')) { dmg *= 1.25; mods.push('Kena Tanda layangan: damage +25%'); }
  if (hasStatus(defender, 'terlindung')) { dmg *= 0.5; mods.push('Terlindung: damage -50%'); }
  if (hasStatus(attacker, 'bara')) mods.push('Semangat Bara: serangan +3');

  dmg = Math.max(1, Math.round(dmg - defender.def * 0.6));
  hit = opts.sureHit ? 100 : Math.max(5, Math.min(100, Math.round(hit)));
  crit = Math.max(0, Math.min(90, Math.round(crit)));

  // Counterattack: defender strikes back if attacker stands in its band.
  let counter = null;
  const dDist = manhattan(defender, attacker);
  if (!opts.noCounter && dDist >= defender.range[0] && dDist <= defender.range[1]) {
    const cDmg = Math.max(1, Math.round(effectiveAtk(defender) * 0.75 - attacker.def * 0.6));
    counter = { damage: cDmg, hit: Math.max(5, Math.min(100, defender.acc - 5)) };
  }
  return {
    attacker, defender, damage: dmg, critDamage: Math.round(dmg * 1.6),
    hit, crit, counter, mods, element, dist,
    kills: dmg >= defender.hp, expected: dmg * hit / 100,
  };
}

// Why did that miss? Name the biggest reason so the player learns.
export function missReason(state, forecast) {
  const cover = coverAt(state.map, forecast.defender.x, forecast.defender.y);
  if (cover >= 25) return 'pematang/bambu melindungi sasaran';
  if (state.weather === 'angin' && forecast.dist > 1) return 'angin kencang membelokkan serangan';
  if (state.weather === 'hujan' && forecast.dist > 1) return 'hujan mengaburkan bidikan';
  if (heightAt(state.map, forecast.defender.x, forecast.defender.y) >
      heightAt(state.map, forecast.attacker.x, forecast.attacker.y))
    return 'sasaran lebih tinggi di teras';
  return 'sasaran menghindar di lumpur sawah';
}

// Roll one forecast. Mutates HP, returns events for log + floating numbers.
export function resolveAttack(state, forecast, rng, label) {
  const events = [];
  const { attacker, defender } = forecast;
  const name = label || attacker.weapon;
  if (rng() * 100 >= forecast.hit) {
    events.push({ text: `💨 ${attacker.name} ${name}: MELESET — ${missReason(state, forecast)} (${forecast.hit}% kena)`,
      fx: { unit: defender, text: 'MELESET!', kind: 'miss' }, sound: 'miss' });
  } else {
    const isCrit = rng() * 100 < forecast.crit;
    const dmg = isCrit ? forecast.critDamage : forecast.damage;
    defender.hp -= dmg;
    defender.flash = 1;
    events.push({ text: `${isCrit ? '💥 KRIT! ' : '⚔ '}${attacker.name} ${name} → ${defender.name}: -${dmg} HP (${Math.max(0, defender.hp)}/${defender.maxHp})`,
      fx: { unit: defender, amount: -dmg, kind: isCrit ? 'crit' : 'hit' }, sound: isCrit ? 'crit' : 'hit' });
    if (defender.hp <= 0 && defender.alive) {
      defender.alive = false;
      attacker.kills += 1;
      events.push({ text: `☠ ${defender.name} tumbang!`, fx: { unit: defender, text: 'TUMBANG', kind: 'kill' }, sound: 'kill' });
      const lvl = gainXp(attacker, defender.boss ? 60 : 22);
      if (lvl) events.push({ text: lvl });
      if (attacker.side === 'hero') state.harvest += defender.boss ? 300 : 40;
    } else {
      const lvl = gainXp(attacker, 6);
      if (lvl) events.push({ text: lvl });
    }
  }
  // Counterattack only if the defender survived.
  if (forecast.counter && defender.alive && attacker.alive) {
    if (rng() * 100 < forecast.counter.hit) {
      attacker.hp -= forecast.counter.damage;
      attacker.flash = 1;
      events.push({ text: `↩ Serangan balas ${defender.name} → ${attacker.name}: -${forecast.counter.damage} HP`,
        fx: { unit: attacker, amount: -forecast.counter.damage, kind: 'counter' }, sound: 'hit' });
      if (attacker.hp <= 0 && attacker.alive) {
        attacker.alive = false;
        events.push({ text: `☠ ${attacker.name} tumbang oleh serangan balas!`, sound: 'kill' });
      }
    } else {
      events.push({ text: `↩ Serangan balas ${defender.name} meleset.`,
        fx: { unit: attacker, text: 'MELESET!', kind: 'miss' }, sound: 'miss' });
    }
  }
  return events;
}
