// pathfinding.js — Dijkstra movement range over terrain costs, attack-range
// diamonds, lines and cones for abilities. Pure functions of (map, units).

import { BOARD_W, BOARD_H } from './config.js';
import { moveCostAt, inBoard, manhattan } from './terrain.js';
import { unitAt } from './units.js';

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
export const key = (x, y) => x + ',' + y;

// Every tile a unit can end its move on, with the cheapest path to each.
// Enemies block passage; allies can be passed through but not stopped on.
// Belalang (grasshopper) and Gagak (crow) ignore terrain cost: they leap/fly.
export function reachableTiles(map, units, unit, weather) {
  const flying = unit.kind === 'belalang' || unit.kind === 'gagak';
  const budget = unit.moveBudget;
  const dist = new Map();
  const prev = new Map();
  const startK = key(unit.x, unit.y);
  dist.set(startK, 0);
  const open = [{ x: unit.x, y: unit.y, d: 0 }];
  while (open.length) {
    open.sort((a, b) => a.d - b.d);
    const cur = open.shift();
    if (cur.d > dist.get(key(cur.x, cur.y))) continue;
    for (const [dx, dy] of DIRS) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!inBoard(nx, ny)) continue;
      const occ = unitAt(units, nx, ny);
      if (occ && occ.side !== unit.side) continue; // cannot pass enemies
      const step = flying ? 1 : moveCostAt(map, nx, ny, weather);
      if (step >= 99) continue; // lumbung tile is never enterable
      const nd = cur.d + step;
      if (nd > budget) continue;
      const k = key(nx, ny);
      if (nd < (dist.get(k) ?? Infinity)) {
        dist.set(k, nd);
        prev.set(k, key(cur.x, cur.y));
        open.push({ x: nx, y: ny, d: nd });
      }
    }
  }
  const tiles = [];
  for (const [k, d] of dist) {
    const [x, y] = k.split(',').map(Number);
    if (x === unit.x && y === unit.y) continue;
    if (unitAt(units, x, y)) continue; // cannot stop on anyone
    tiles.push({ x, y, cost: d, path: buildPath(prev, startK, k) });
  }
  return tiles;
}

function buildPath(prev, startK, endK) {
  const path = [];
  let k = endK;
  while (k && k !== startK) {
    const [x, y] = k.split(',').map(Number);
    path.unshift({ x, y });
    k = prev.get(k);
  }
  return path;
}

// Tiles whose Manhattan distance from (x,y) falls inside [min,max].
export function rangeDiamond(x, y, min, max) {
  const tiles = [];
  for (let ty = 0; ty < BOARD_H; ty++)
    for (let tx = 0; tx < BOARD_W; tx++) {
      const d = Math.abs(tx - x) + Math.abs(ty - y);
      if (d >= min && d <= max) tiles.push({ x: tx, y: ty });
    }
  return tiles;
}

export function inRangeBand(from, to, band) {
  const d = manhattan(from, to);
  return d >= band[0] && d <= band[1];
}

// Square area (radius 1 = 3x3) clipped to the board.
export function areaTiles(cx, cy, radius) {
  const tiles = [];
  for (let y = cy - radius; y <= cy + radius; y++)
    for (let x = cx - radius; x <= cx + radius; x++)
      if (inBoard(x, y)) tiles.push({ x, y });
  return tiles;
}

// Straight line of tiles from a unit in one of 4 directions (charge).
export function lineTiles(unit, dir, length) {
  const tiles = [];
  for (let i = 1; i <= length; i++) {
    const x = unit.x + dir.x * i, y = unit.y + dir.y * i;
    if (!inBoard(x, y)) break;
    tiles.push({ x, y });
  }
  return tiles;
}

// Cone: depth rows ahead, widening by one tile each row (fire fan).
export function coneTiles(unit, dir, depth) {
  const tiles = [];
  const perp = { x: dir.y, y: dir.x };
  for (let i = 1; i <= depth; i++) {
    for (let j = -(i - 1); j <= i - 1; j++) {
      const x = unit.x + dir.x * i + perp.x * j;
      const y = unit.y + dir.y * i + perp.y * j;
      if (inBoard(x, y)) tiles.push({ x, y });
    }
  }
  return tiles;
}

export function directionToward(from, to) {
  const dx = to.x - from.x, dy = to.y - from.y;
  if (Math.abs(dx) >= Math.abs(dy)) return { x: Math.sign(dx) || 1, y: 0 };
  return { x: 0, y: Math.sign(dy) || 1 };
}
