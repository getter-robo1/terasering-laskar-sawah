// enemy-ai.js — pest brains. Each pest scores every reachable tile against
// every hero it could hit from there (expected damage, kill bonus, cover,
// height, taunt), and some hunt the lumbung or steal harvest instead.
// The boss periodically floods an area and calls fresh rats.

import { reachableTiles, inRangeBand, areaTiles } from './pathfinding.js';
import { forecastAttack } from './combat-forecast.js';
import { livingHeroes, effectiveMove, addStatus } from './units.js';
import { coverAt, heightAt, manhattan, lumbungTile } from './terrain.js';

// Decide one pest's whole turn: {path, dest, target|null, attackLumbung,
// special} — main.js animates the move then resolves the attack.
export function chooseEnemyAction(state, pest) {
  pest.moveBudget = effectiveMove(pest);
  const reach = reachableTiles(state.map, state.units, pest, state.weather);
  const spots = [{ x: pest.x, y: pest.y, cost: 0, path: [] }, ...reach];
  const heroes = livingHeroes(state.units);
  const lumbung = lumbungTile(state.map);
  let best = null;

  const consider = (score, spot, target, attackLumbung) => {
    if (!best || score > best.score) best = { score, spot, target, attackLumbung };
  };

  for (const spot of spots) {
    const ghost = { ...pest, x: spot.x, y: spot.y };
    const groundBonus = coverAt(state.map, spot.x, spot.y) * 0.04 +
      heightAt(state.map, spot.x, spot.y) * 0.8;
    for (const hero of heroes) {
      if (!inRangeBand(ghost, hero, pest.range)) continue;
      const f = forecastAttack(state, ghost, hero);
      let score = f.expected + groundBonus;
      if (f.kills) score += 30;                       // finish the wounded
      if (hero.hp < hero.maxHp * 0.4) score += 4;     // focus fire
      if (hero.taunting > 0 && manhattan(pest, hero) <= 4) score += 18;
      if (pest.kind === 'gagak') score += 5;          // stealing pays
      if (f.counter) score -= f.counter.damage * f.counter.hit / 200;
      consider(score, spot, hero, false);
    }
    // Rats and boars gnaw the lumbung when no hero is in reach of it.
    if ((pest.kind === 'tikus' || pest.kind === 'babi') &&
        manhattan(spot, lumbung) === 1) {
      consider(pest.atk * 0.9 + groundBonus, spot, null, true);
    }
  }
  if (best) return { path: best.spot.path, dest: best.spot, target: best.target,
    attackLumbung: best.attackLumbung };

  // Nothing in range: advance toward the nearest hero (or the lumbung),
  // preferring cover and high ground on the way.
  let goal = null, goalDist = Infinity;
  for (const hero of heroes) {
    const d = manhattan(pest, hero);
    if (d < goalDist) { goalDist = d; goal = hero; }
  }
  if (pest.kind === 'tikus' && manhattan(pest, lumbung) < goalDist) goal = lumbung;
  let bestSpot = spots[0], bestScore = -Infinity;
  for (const spot of spots) {
    const score = -manhattan(spot, goal) * 3 +
      coverAt(state.map, spot.x, spot.y) * 0.05 + heightAt(state.map, spot.x, spot.y);
    if (score > bestScore) { bestScore = score; bestSpot = spot; }
  }
  return { path: bestSpot.path, dest: bestSpot, target: null, attackLumbung: false };
}

// Boss special: Semburan Hama — area blast on the densest hero cluster,
// every third boss turn. Returns tiles + victims, or null.
export function bossBlastTiles(state, boss) {
  if (!boss.boss || (state.round % 3) !== 0) return null;
  let best = null;
  for (const hero of livingHeroes(state.units)) {
    if (manhattan(boss, hero) > 4) continue;
    const tiles = areaTiles(hero.x, hero.y, 1);
    const victims = livingHeroes(state.units).filter((h) =>
      tiles.some((t) => t.x === h.x && t.y === h.y));
    if (!best || victims.length > best.victims.length) best = { tiles, victims };
  }
  return best && best.victims.length ? best : null;
}

// Crow theft and rat gnawing are applied by main.js after a landed hit;
// these helpers keep the numbers in one place.
export function onPestHit(state, pest, hero) {
  const events = [];
  if (pest.kind === 'gagak') {
    const stolen = Math.min(25, state.harvest);
    state.harvest -= stolen;
    events.push({ text: `🐦‍⬛ Gagak mencuri ${stolen} skor panen! (sisa ${state.harvest})` });
  }
  if (pest.kind === 'babi' && hero.alive) {
    addStatus(hero, 'lumpur', 1);
    events.push({ text: `🐗 Serudukan babi membuat ${hero.name} Berlumpur (gerak -2)` });
  }
  return events;
}
