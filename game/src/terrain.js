// terrain.js — the terraced board: 7 terrain kinds with height, cover and
// movement cost, plus the 3 campaign maps. Height and cover feed the
// combat forecast, so where a unit stands changes every number.

import { BOARD_W, BOARD_H } from './config.js';

// char -> terrain. height: terrace level. cover: hit-chance penalty for
// attackers shooting in. cost: movement points to enter.
export const TERRAIN = {
  '.': { id: 'sawah', name: 'Sawah Berair', short: 'SWH', height: 0, cover: 0, cost: 1,
    color: '#57a773', color2: '#4b9464', desc: 'Petak sawah biasa.' },
  '=': { id: 'pematang', name: 'Pematang', short: 'PMT', height: 1, cover: 25, cost: 1,
    color: '#c9a35c', color2: '#b8913f', desc: 'Tanggul tanah: cover -25% kena, tinggi 1.' },
  '^': { id: 'teras', name: 'Teras Tinggi', short: 'TRS', height: 2, cover: 10, cost: 2,
    color: '#7fbf4d', color2: '#6cab3d', desc: 'Teras atas: +15% damage & kena ke bawah.' },
  '~': { id: 'irigasi', name: 'Saluran Irigasi', short: 'IRG', height: 0, cover: 0, cost: 2,
    color: '#2e9db8', color2: '#2587a0', desc: 'Air mengalir: lambat, membuat Basah.' },
  'B': { id: 'bambu', name: 'Hutan Bambu', short: 'BMB', height: 0, cover: 35, cost: 2,
    color: '#2f7a4d', color2: '#276841', desc: 'Bambu rapat: cover besar -35% kena.' },
  'M': { id: 'lumpur', name: 'Lumpur Dalam', short: 'LMP', height: 0, cover: 0, cost: 3,
    color: '#8a6238', color2: '#77522c', desc: 'Sangat lambat, memberi Berlumpur.' },
  'R': { id: 'jalan', name: 'Jalan Batu', short: 'JLN', height: 0, cover: 0, cost: 1,
    color: '#b8ab90', color2: '#a6987a', desc: 'Jalan desa: cepat, tanpa cover.' },
  'L': { id: 'lumbung', name: 'Lumbung Padi', short: 'LMB', height: 1, cover: 20, cost: 99,
    color: '#d98e4a', color2: '#c27a38', desc: 'Objektif: jangan sampai hancur!' },
};

export const LEGEND = ['.', '=', '^', '~', 'B', 'M', 'R', 'L'];

// Three campaign maps, 12x9 each. Rows are terrain chars; spawns listed as
// [kind, x, y]. Heroes enter from the west, pests from the east terraces.
export const MAPS = [
  {
    name: 'Peta 1 — Teras Pertama',
    objective: 'Kalahkan 6 hama. Jaga Lumbung Padi!',
    weather: 'cerah',
    rows: [
      '^^..=..~~..B',
      '^...=..~~.BB',
      '..==...~~...',
      '.B..==.~~=..',
      'L.RR...~~..^',
      '.B..==.~~=..',
      '..==.MM~~...',
      '^...=MM~~.BB',
      '^^..=..~~..B',
    ],
    heroes: [['penggarap', 2, 4], ['pemanah', 1, 2], ['dukun', 1, 6],
      ['kerbau', 3, 5], ['penari', 2, 3], ['layangan', 1, 4]],
    pests: [['tikus', 9, 3], ['tikus', 9, 5], ['belalang', 10, 2],
      ['belalang', 10, 6], ['babi', 10, 4], ['gagak', 11, 4]],
    lumbungHp: 40,
  },
  {
    name: 'Peta 2 — Saluran Irigasi',
    objective: 'Kalahkan 7 hama seberang saluran irigasi!',
    weather: 'hujan',
    rows: [
      '.B..~~^^..B.',
      '...=~~^...=.',
      '==..~~..MM..',
      '.R..~~.BMM=.',
      'L.RR~~..B..^',
      '.R..~~.BMM=.',
      '==..~~..MM..',
      '...=~~^...=.',
      '.B..~~^^..B.',
    ],
    heroes: [['penggarap', 3, 4], ['pemanah', 1, 1], ['dukun', 2, 6],
      ['kerbau', 3, 3], ['penari', 2, 2], ['layangan', 1, 7]],
    pests: [['tikus', 8, 2], ['belalang', 9, 4], ['belalang', 8, 6],
      ['babi', 9, 3], ['babi', 9, 5], ['gagak', 10, 1], ['gagak', 10, 7]],
    lumbungHp: 40,
  },
  {
    name: 'Peta 3 — Lumbung Terakhir',
    objective: 'BOS: kalahkan RAJA HAMA, selamatkan panen!',
    weather: 'angin',
    rows: [
      '^^B.==..BB^^',
      '^...==~~...^',
      '..B..=~~.B..',
      '.==..=~~..=.',
      'L.RRRR~~RR.^',
      '.==..=~~..=.',
      '..B..=~~.B..',
      '^...==~~...^',
      '^^B.==..BB^^',
    ],
    heroes: [['penggarap', 3, 4], ['pemanah', 1, 2], ['dukun', 1, 6],
      ['kerbau', 4, 5], ['penari', 2, 3], ['layangan', 1, 4]],
    pests: [['tikus', 8, 3], ['tikus', 8, 5], ['belalang', 9, 2],
      ['belalang', 9, 6], ['babi', 9, 4], ['gagak', 10, 3], ['rajaHama', 10, 4]],
    lumbungHp: 50,
  },
];

export function terrainAt(map, x, y) {
  if (x < 0 || y < 0 || x >= BOARD_W || y >= BOARD_H) return null;
  return TERRAIN[map.rows[y][x]];
}
export function terrainCharAt(map, x, y) {
  if (x < 0 || y < 0 || x >= BOARD_W || y >= BOARD_H) return null;
  return map.rows[y][x];
}
export function heightAt(map, x, y) {
  const t = terrainAt(map, x, y);
  return t ? t.height : 0;
}
export function coverAt(map, x, y) {
  const t = terrainAt(map, x, y);
  return t ? t.cover : 0;
}
// Mud dries out in scorching heat; everything else keeps its cost.
export function moveCostAt(map, x, y, weather) {
  const t = terrainAt(map, x, y);
  if (!t) return 99;
  if (t.id === 'lumpur' && weather === 'panas') return 1;
  return t.cost;
}
export function lumbungTile(map) {
  for (let y = 0; y < BOARD_H; y++)
    for (let x = 0; x < BOARD_W; x++)
      if (map.rows[y][x] === 'L') return { x, y };
  return { x: 0, y: 4 };
}
export function manhattan(a, b) {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}
export function inBoard(x, y) {
  return x >= 0 && y >= 0 && x < BOARD_W && y < BOARD_H;
}
