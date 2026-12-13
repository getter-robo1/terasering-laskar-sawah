// shots.js — deterministic screenshot staging (?shot=1..4). Each shot is a
// real gameplay state reached through the game's own systems: campaign
// mid-battle forecast (cover), skirmish ability targeting, campaign
// intermission with the 4-mode strip + roster + upgrades, boss enemy turn.

import { startMap, finishMapVictory, pushLog } from './campaign.js';
import { startMode } from './modes.js';
import { addStatus } from './units.js';
import { areaTiles, rangeDiamond } from './pathfinding.js';

function place(state, kind, x, y, hp, statuses = []) {
  const u = state.units.find((unit) => unit.kind === kind && unit.alive &&
    !unit._placed);
  if (!u) return null;
  u._placed = true;
  u.x = x; u.y = y; u.px = x; u.py = y;
  if (hp) u.hp = hp;
  for (const s of statuses) addStatus(u, s, 2);
  return u;
}
function clearPlaced(state) {
  for (const u of state.units) delete u._placed;
}
function makeActive(state, unit) {
  state.activeId = unit.id;
  const i = state.queue.indexOf(unit.id);
  if (i > 0) state.queue = [...state.queue.slice(i), ...state.queue.slice(0, i)];
}

// Shot 1 (cover): rain, round 3, archer on a dike forecasting a flanked,
// marked boar — blue movement, red range, forecast card, ribbon, log.
function shotCover(state, ui) {
  Object.assign(state, startMode('kampanye', { seed: 20261214 }));
  state.round = 3; state.weather = 'hujan'; state.harvest = 640;
  state.lumbungHp = 34;
  const pemanah = place(state, 'pemanah', 5, 3, 19, ['basah']);
  place(state, 'penggarap', 9, 3, 24, ['basah']); // flanking the boar
  place(state, 'kerbau', 6, 5, 35, ['terlindung']);
  place(state, 'dukun', 4, 6, 21, ['basah']);
  place(state, 'penari', 5, 2, 22, ['bara']);
  place(state, 'layangan', 4, 4, 23);
  const babi = place(state, 'babi', 8, 3, 21, ['tanda', 'basah']);
  place(state, 'tikus', 8, 5, 14);
  place(state, 'tikus', 10, 6, 20);
  place(state, 'belalang', 9, 1, 12);
  place(state, 'belalang', 7, 6, 16, ['basah']);
  place(state, 'gagak', 10, 2, 18);
  clearPlaced(state);
  makeActive(state, pemanah);
  state.log = [
    '🪁 Tio menandai Babi Hutan: +25% damage dari semua kawan',
    '🐃 Joko jadi Benteng: Terlindung & memancing musuh dekat',
    '🌧 Hujan Deras: api -35%, air +35%, semua Basah',
    '⚔ Sari mengapit Babi Hutan dari timur (flanking +20%)',
    '🟢 Giliran Bima (Pemanah Bambu) di atas pematang ▲',
  ];
  ui.selectedId = babi.id;
  ui.hover = { x: babi.x, y: babi.y };
  ui.cursor = { x: pemanah.x, y: pemanah.y };
}

// Shot 2: SKIRMISH on map 2 in wind, fire-dancer aiming her cone at a
// pest cluster — mode label + seed visible in the battle header.
function shotAbility(state, ui) {
  Object.assign(state, startMode('skirmish', { seed: 481516, mapIndex: 1, weather: 'angin' }));
  state.round = 4; state.harvest = 815;
  state.lumbungHp = 31;
  const penari = place(state, 'penari', 7, 4, 20, ['bara']);
  place(state, 'penggarap', 6, 3, 27, ['basah']);
  place(state, 'pemanah', 3, 2, 17);
  place(state, 'dukun', 4, 6, 22, ['basah']);
  place(state, 'kerbau', 6, 5, 38, ['terlindung']);
  place(state, 'layangan', 5, 7, 23);
  place(state, 'babi', 9, 4, 18, ['terbakar']);
  place(state, 'tikus', 10, 3, 11);
  place(state, 'belalang', 9, 5, 9, ['terbakar']);
  place(state, 'babi', 10, 5, 26);
  place(state, 'belalang', 8, 7, 16);
  place(state, 'gagak', 11, 2, 18);
  place(state, 'gagak', 11, 7, 13);
  clearPlaced(state);
  makeActive(state, penari);
  penari.moved = true;
  state.log = [
    '💨 Angin Kencang: tembakan -15% kena, api & layangan +25%',
    '🔥 Babi Hutan Terbakar: -4 HP tiap awal giliran',
    '💧 Nyi Laras Basah di saluran irigasi',
    '✦ Rara Semangat Bara (+3 serangan)',
    '🟢 Giliran Rara (Penari Api): Kipas Api siap!',
  ];
  ui.selectedId = penari.id;
  ui.abilityId = 'kipasApi';
  ui.hover = { x: 8, y: 4 };
  ui.cursor = { x: 8, y: 4 };
  ui.floaters = [{ x: 9, y: 4, text: '-4 🔥', kind: 'crit', t: 250 }];
}

// Shot 3: campaign intermission — 4-mode strip (Kampanye/Skirmish/
// Gelombang Tanpa Akhir/Daily Seed), roster, levels, score, upgrades.
function shotIntermission(state, ui) {
  Object.assign(state, startMode('kampanye', { seed: 20261214 }));
  state.round = 6; state.harvest = 780; state.lumbungHp = 34;
  const growth = {
    penggarap: [2, 3], pemanah: [2, 2], dukun: [1, 0],
    kerbau: [2, 1], penari: [2, 2], layangan: [1, 1],
  };
  for (const u of state.units) {
    if (u.side === 'hero') {
      const [level, kills] = growth[u.kind];
      u.level = level; u.kills = kills;
      u.maxHp += (level - 1) * 4; u.atk += level - 1;
      u.hp = u.maxHp - (u.kind === 'kerbau' ? 9 : 4);
    } else u.alive = false;
  }
  finishMapVictory(state);
  state.phase = 'intermission';
  ui.selectedId = state.units[0].id;
}

// Shot 4: boss enemy turn on map 3 — RAJA HAMA blasting the hero cluster,
// dead pests greyed in the ribbon, log and harvest score visible.
function shotBoss(state, ui) {
  Object.assign(state, startMode('kampanye', { seed: 20261214 }));
  startMap(state, 2);
  state.round = 6; state.weather = 'angin'; state.harvest = 980;
  state.lumbungHp = 22;
  place(state, 'kerbau', 7, 4, 29, ['terlindung']);
  place(state, 'penggarap', 6, 3, 18, ['lumpur']);
  place(state, 'penari', 7, 5, 15, ['terbakar']);
  place(state, 'layangan', 6, 4, 12, ['tanda']);
  place(state, 'pemanah', 5, 2, 17);
  place(state, 'dukun', 5, 6, 20, ['basah']);
  const boss = place(state, 'rajaHama', 9, 4, 34);
  place(state, 'tikus', 8, 6, 14);
  place(state, 'belalang', 8, 2, 10);
  place(state, 'gagak', 10, 6, 13);
  // Two pests already defeated: greyed "tumbang" chips in the ribbon.
  for (const u of state.units) {
    if (u.side === 'pest' && !u._placed) { u.alive = false; u.hp = 0; }
  }
  clearPlaced(state);
  makeActive(state, boss);
  state.log = [
    '☠ Belalang Serbu tumbang oleh Hujan Anak Panah!',
    '🐦‍⬛ Gagak mencuri 25 skor panen! (sisa 980)',
    '👑 RAJA HAMA memanggil Tikus Raksasa baru!',
    '🔥 Rara Terbakar, Sari Berlumpur (gerak -2)',
    '🔴 Giliran musuh: RAJA HAMA menyiapkan Semburan Hama!',
  ];
  ui.selectedId = boss.id;
  ui.hover = { x: 7, y: 4 };
  ui.cursor = { x: boss.x, y: boss.y };
  ui.presetShape = areaTiles(7, 4, 1);
  ui.presetAttack = rangeDiamond(boss.x, boss.y, boss.range[0], boss.range[1]);
  ui.abilityInfo = {
    icon: '👑', name: 'Semburan Hama (BOS)', title: 'Semburan Hama (BOS) — giliran musuh',
    desc: 'Area 3×3 menimpa Joko, Sari, Rara & Tio. RAJA HAMA HP 34/78 — tandai lalu hujani panah!',
    hint: '🔴 Giliran musuh — area oranye akan kena Semburan Hama!',
  };
  ui.floaters = [{ x: boss.x, y: boss.y, text: 'BOS!', kind: 'crit', t: 250 }];
}

export function stageShot(state, ui, n) {
  ui.frozen = true;
  ui.time = 1400;
  if (n === 1) shotCover(state, ui);
  else if (n === 2) shotAbility(state, ui);
  else if (n === 3) shotIntermission(state, ui);
  else if (n === 4) shotBoss(state, ui);
  pushLog(state, '');
  state.log = state.log.filter(Boolean);
}
