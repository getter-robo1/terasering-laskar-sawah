// render-hud.js — DOM panels around the board: initiative ribbon, weather
// and objective banner, selected-unit card, attack forecast card, ability
// buttons, battle log, terrain legend and the full-screen overlays
// (title, campaign intermission with upgrades, victory, defeat, pause).
// Dense but labelled in words, so it stays readable when shrunk.

import { ABILITIES, WEATHERS, STATUSES, CLASSES, PESTS, WEATHER_ORDER } from './config.js';
import { TERRAIN, LEGEND, MAPS } from './terrain.js';
import { MODES, modeById, modeLabel, dailySeedFor, dailyLabel } from './modes.js';
import { statusList, livingHeroes, livingPests } from './units.js';
import { activeUnit } from './campaign.js';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');

export function renderHeader(state, ui) {
  const w = WEATHERS[state.weather];
  const active = activeUnit(state);
  const turnLabel = state.phase !== 'battle' ? ''
    : active && active.side === 'hero'
      ? `🟢 Giliranmu: ${active.name} (${active.className})`
      : `🔴 Giliran musuh: ${active ? active.name : ''}`;
  return `
  <div class="brand">
    <div class="brand-title">TERASERING</div>
    <div class="brand-sub">Laskar Sawah · ${esc(modeLabel(state))}</div>
  </div>
  <div class="head-mid">
    <div class="objective">🎯 <b>${esc(modeLabel(state))}</b> — ${esc(state.modeObjective || state.map.objective)}</div>
    <div class="ribbon" title="Urutan giliran (turn order)">${renderRibbon(state)}</div>
  </div>
  <div class="head-stats">
    <div class="stat weather" title="${esc(w.desc)}">${w.icon} <b>${w.name}</b><span>${esc(w.desc)}</span></div>
    <div class="stat-row">
      <div class="stat">Ronde <b>${state.round}</b></div>
      <div class="stat">🌾 Panen <b>${state.harvest}</b></div>
      <div class="stat">🏠 Lumbung <b>${Math.max(0, state.lumbungHp)}/${state.lumbungMax}</b></div>
      <div class="stat">${state.mode === 'endless' ? `🌊 Gelombang <b>${state.wave}</b> · ` : ''}Hama <b>${livingPests(state.units).length}</b></div>
    </div>
    <div class="turn-label ${active && active.side === 'pest' ? 'enemy' : ''}">${turnLabel}</div>
  </div>`;
}

function renderRibbon(state) {
  return state.queue.map((id) => {
    const u = state.units.find((x) => x.id === id);
    if (!u) return '';
    const cls = ['chip', u.side, u.id === state.activeId ? 'active' : '', u.alive ? '' : 'dead'].join(' ');
    const short = u.side === 'hero' ? u.name : u.className.split(' ')[0];
    return `<div class="${cls}" data-action="inspect" data-id="${u.id}" title="${esc(u.className)} HP ${u.hp}/${u.maxHp}">
      <span class="dot" style="background:${u.color}"></span>
      <span class="chip-name">${u.alive ? esc(short) : '✕ ' + esc(short)}</span>
    </div>`;
  }).join('<span class="ribbon-arrow">›</span>');
}

export function renderSidebar(state, ui) {
  const selected = state.units.find((u) => u.id === ui.selectedId) || activeUnit(state);
  return `
    ${renderUnitCard(state, selected)}
    ${renderForecastCard(state, ui)}
    ${renderAbilityBar(state, ui)}
    ${renderSystemsCard(state, !!ui.forecast)}`;
}

function renderUnitCard(state, u) {
  if (!u) return '<div class="card">Pilih unit.</div>';
  const statuses = statusList(u);
  const frac = Math.max(0, u.hp / u.maxHp) * 100;
  const range = u.range[0] === u.range[1] ? u.range[0] : `${u.range[0]}–${u.range[1]}`;
  return `<div class="card unit-card">
    <div class="unit-head">
      <span class="portrait" style="background:${u.color};border-color:${u.dark}"></span>
      <div>
        <div class="unit-name">${esc(u.name)} ${u.level > 1 ? `<span class="lvl">★${u.level}</span>` : ''}</div>
        <div class="unit-class">${esc(u.className)} · ${esc(u.weapon)}</div>
      </div>
      <div class="unit-side ${u.side}">${u.side === 'hero' ? 'LASKAR' : 'HAMA'}</div>
    </div>
    <div class="hpbar"><div class="hpfill ${u.side}" style="width:${frac}%"></div>
      <span>HP ${Math.max(0, u.hp)}/${u.maxHp}</span></div>
    <div class="statgrid">
      <span>⚔ Serang <b>${u.atk}</b></span><span>🛡 Tahan <b>${u.def}</b></span>
      <span>👣 Gerak <b>${u.move}</b></span><span>⚡ Cepat <b>${u.speed}</b></span>
      <span>🎯 Jarak <b>${range}</b></span><span>💥 Krit <b>${u.crit}%</b></span>
    </div>
    <div class="unit-blurb">${esc(u.blurb)}</div>
    ${statuses.length ? `<div class="statuses">${statuses.map((s) =>
      `<span class="status" style="background:${STATUSES[s].color}" title="${esc(STATUSES[s].desc)}">${STATUSES[s].icon} ${STATUSES[s].name} (${u.statuses[s]})</span>`).join('')}</div>` : ''}
    ${u.side === 'hero' && u.id === state.activeId ? `<div class="ap-row">
      <span class="${u.moved ? 'done' : 'ready'}">${u.moved ? '✓' : '●'} Gerak</span>
      <span class="${u.acted ? 'done' : 'ready'}">${u.acted ? '✓' : '●'} Aksi</span>
    </div>` : ''}
  </div>`;
}

function renderForecastCard(state, ui) {
  if (ui.abilityInfo) {
    const a = ui.abilityInfo;
    return `<div class="card forecast ability-info">
      <div class="card-title">${a.icon} ${esc(a.title || a.name + ' — pilih sasaran')}</div>
      <div class="forecast-body">${esc(a.desc)}</div>
      <div class="forecast-hint">${esc(a.hint || 'Klik petak oranye untuk memakai. Esc untuk batal.')}</div>
    </div>`;
  }
  const f = ui.forecast;
  if (!f) {
    return `<div class="card forecast empty">
      <div class="card-title">🔮 Ramalan Serangan (Forecast)</div>
      <div class="forecast-body">Arahkan kursor ke musuh dalam jarak merah untuk melihat
      damage, % kena, % krit dan serangan balas <b>sebelum</b> menyerang.</div>
    </div>`;
  }
  const d = f.defender;
  return `<div class="card forecast">
    <div class="card-title">🔮 Ramalan: ${esc(f.attacker.name)} → ${esc(d.name)}</div>
    <div class="forecast-nums">
      <div><span>Damage</span><b>${f.damage}${f.kills ? ' ☠' : ''}</b></div>
      <div><span>Kena</span><b>${f.hit}%</b></div>
      <div><span>Krit</span><b>${f.crit}% (${f.critDamage})</b></div>
      <div><span>HP sasaran</span><b>${Math.max(0, d.hp)} → ${Math.max(0, d.hp - f.damage)}</b></div>
    </div>
    ${f.counter ? `<div class="counter">↩ Serangan balas: <b>${f.counter.damage} damage</b>, ${f.counter.hit}% kena</div>`
      : '<div class="counter safe">↩ Tanpa serangan balas (di luar jaraknya)</div>'}
    ${f.mods.length ? `<ul class="mods">${f.mods.slice(0, 4).map((m) => `<li>${esc(m)}</li>`).join('')}</ul>` : ''}
    <button class="btn primary big" data-action="confirm-attack">⚔ Serang! (Enter)</button>
  </div>`;
}

function renderAbilityBar(state, ui) {
  const active = activeUnit(state);
  if (state.phase !== 'battle' || !active || active.side !== 'hero') {
    return `<div class="card actions"><div class="card-title">Kemampuan</div>
      <div class="forecast-body">${active && active.side === 'pest'
        ? `🔴 ${esc(active.name)} sedang bergerak…` : 'Menunggu giliran laskar.'}</div></div>`;
  }
  const buttons = active.abilities.map((id) => {
    const a = ABILITIES[id];
    const cd = active.cooldowns[id] || 0;
    const disabled = cd > 0 || active.acted;
    return `<button class="btn ability ${ui.abilityId === id ? 'chosen' : ''}" data-action="ability" data-id="${id}"
      ${disabled ? 'disabled' : ''} title="${esc(a.desc)}">
      <span class="ab-icon">${a.icon}</span>
      <span class="ab-text"><span class="ab-name">${esc(a.name)}</span>
      <span class="ab-cd">${cd > 0 ? '⏳ ' + cd + ' giliran' : 'siap dipakai'}</span></span>
    </button>`;
  }).join('');
  return `<div class="card actions">
    <div class="card-title">✦ Kemampuan ${esc(active.name)} (2 dari 12)</div>
    <div class="ability-row">${buttons}</div>
    <div class="action-row">
      <button class="btn" data-action="defend" ${active.acted ? 'disabled' : ''}>🛡 Bertahan</button>
      <button class="btn" data-action="cancel">↩ Batal (Esc)</button>
      <button class="btn primary" data-action="end-turn">Selesai Giliran ⏭ (Space)</button>
    </div>
  </div>`;
}

export function renderBottomBar(state, ui) {
  const legend = LEGEND.map((ch) => {
    const t = TERRAIN[ch];
    return `<span class="legend-item" title="${esc(t.desc)}"><i style="background:${t.color}"></i>${t.short} ${esc(t.name.split(' ')[0])}</span>`;
  }).join('');
  return `
  <div class="legend">${legend}</div>
  <div class="controls-hint"></div>
  <div class="sys-buttons">
    <button class="btn small" data-action="speed">⏩ ×${ui.speed}</button>
    <button class="btn small" data-action="sound">${ui.muted ? '🔇 Suara mati' : '🔊 Suara'}</button>
    <button class="btn small" data-action="help">❓ Cara main</button>
    <button class="btn small" data-action="pause">⏸ Jeda</button>
    <button class="btn small" data-action="restart">↻ Ulang</button>
  </div>`;
}

// ---- full-screen overlays ---------------------------------------------
export function renderOverlay(state, ui) {
  if (ui.paused) return overlayShell(`
    <h1>⏸ Jeda</h1>
    <p>Panen menunggu. Laskar Sawah beristirahat di pematang.</p>
    <button class="btn primary big" data-action="pause">▶ Lanjut bermain</button>
    <button class="btn big" data-action="restart">↻ Ulang peta ini</button>
    <button class="btn big" data-action="to-title">🏠 Ke layar judul</button>`);
  if (ui.showHelp) return overlayShell(helpHtml());
  switch (state.phase) {
    case 'title': return overlayShell(titleHtml(state, ui), 'title-card');
    case 'wave-clear': return overlayShell(waveClearHtml(state));
    case 'intermission': return overlayShell(intermissionHtml(state));
    case 'victory': return overlayShell(victoryHtml(state));
    case 'defeat': return overlayShell(defeatHtml(state));
    default: return '';
  }
}

function overlayShell(inner, cls = '') {
  return `<div class="overlay"><div class="overlay-card ${cls}">${inner}</div></div>`;
}

// Compact 4-mode strip (campaign intermission screenshot + victory):
// every mode named, the active one highlighted, today's daily seed shown.
function modeStripHtml(state) {
  const chips = MODES.map((m) => {
    const label = m.id === 'daily' ? `📅 Daily Seed ${dailySeedFor()}` : `${m.icon} ${m.name}`;
    return `<span class="mode-chip ${state.mode === m.id ? 'now' : ''}">${label}</span>`;
  }).join('');
  return `<div class="mode-strip"><span class="mode-strip-title">🎮 4 Mode:</span>${chips}</div>`;
}

function titleHtml(state, ui) {
  const selected = (ui && ui.selectedMode) || 'kampanye';
  const heroes = Object.values(CLASSES).map((c) =>
    `<div class="roster-mini"><span class="dot big" style="background:${c.color}"></span>
     <b>${esc(c.name)}</b><span>${esc(c.title)}</span></div>`).join('');
  const pests = Object.values(PESTS).map((c) =>
    `<div class="roster-mini"><span class="dot big" style="background:${c.color}"></span>
     <b>${esc(c.name)}</b><span>${esc(c.weapon)}</span></div>`).join('');
  // 4-mode selector: Kampanye / Skirmish / Gelombang Tanpa Akhir / Daily.
  const modeCards = MODES.map((m) => `
    <button class="mode-card ${selected === m.id ? 'selected' : ''}"
      data-action="select-mode" data-id="${m.id}">
      <span class="mode-icon">${m.icon}</span><b>${esc(m.name)}</b>
      <span>${m.id === 'daily' ? esc(dailyLabel(dailySeedFor())) : esc(m.desc)}</span>
    </button>`).join('');
  // Skirmish setup row: pick map 1-3 and starting weather.
  const skirmishRow = selected === 'skirmish' ? `
  <div class="opt-row"><span>🗺 Peta:</span>${MAPS.map((m, i) =>
    `<button class="btn small ${ui.skirmishMap === i ? 'primary' : ''}"
      data-action="skirmish-map" data-id="${i}">${i + 1}. ${esc(m.name.split('—')[1].trim())}</button>`).join('')}
    <span>🌦 Cuaca:</span>${WEATHER_ORDER.map((w) =>
    `<button class="btn small ${ui.skirmishWeather === w ? 'primary' : ''}"
      data-action="skirmish-weather" data-id="${w}" title="${esc(WEATHERS[w].name)}">${WEATHERS[w].icon} ${esc(WEATHERS[w].name.split(' ')[0])}</button>`).join('')}
  </div>` : '';
  const startLabel = {
    kampanye: '🌾 Mulai Kampanye (3 Peta)',
    skirmish: `⚔ Mulai Skirmish — Peta ${ui.skirmishMap + 1} · ${WEATHERS[ui.skirmishWeather].name}`,
    endless: '🌊 Mulai Gelombang Tanpa Akhir',
    daily: `📅 Mulai Tantangan Harian · seed ${dailySeedFor()}`,
  }[selected];
  return `
  <div class="game-title">TERASERING</div>
  <div class="game-subtitle">— Laskar Sawah —</div>
  <p class="tagline">Taktik giliran menjaga terasering &amp; saluran irigasi dari gerombolan perusak panen.
  <b>6 kelas × 5 hama · 3 peta · 12 kemampuan · 4 mode · ketinggian + irigasi + cuaca.</b></p>
  <h3>🎮 Pilih Mode (4 Mode)</h3>
  <div class="mode-row">${modeCards}</div>
  ${skirmishRow}
  <div class="title-cols">
    <div><h3>🟢 6 Kelas Laskar</h3>${heroes}</div>
    <div><h3>🔴 5 Hama Perusak</h3>${pests}</div>
  </div>
  <button class="btn primary huge" data-action="start">${esc(startLabel)}</button>
  <button class="btn big" data-action="help">❓ Cara main</button>
  <p class="title-foot">Posisi adalah segalanya: teras tinggi menambah damage, pematang &amp; bambu memberi cover,
  lumpur memperlambat, hujan memadamkan api. Selalu baca Ramalan Serangan sebelum menyerang!</p>`;
}

function helpHtml() {
  return `<h1>❓ Cara Main</h1>
  <div class="help-grid">
    <div><b>Urutan giliran</b><span>Pita di atas: unit tercepat bergerak duluan, satu per satu. Unit aktif berlingkar emas.</span></div>
    <div><b>Gerak + Aksi</b><span>Klik petak biru untuk bergerak (angka = biaya terrain), lalu serang musuh di jarak merah atau pakai kemampuan.</span></div>
    <div><b>Ramalan Serangan</b><span>Damage, % kena, % krit, serangan balas dan semua pengubah terlihat sebelum kamu konfirmasi.</span></div>
    <div><b>Terrain</b><span>▲ Teras tinggi +damage · Pematang/Bambu cover · Irigasi membuat Basah · Lumpur gerak -2 · Lumbung jangan hancur.</span></div>
    <div><b>Mengapit &amp; cuaca</b><span>Kawan di sisi seberang musuh = flanking +20%. Cuaca berganti tiap 3 ronde dan mengubah api/air/tembakan.</span></div>
    <div><b>Kombinasi</b><span>Tandai Sasaran → Hujan Panah. Tari Bara → Seruduk. Banjir membasahi, lalu Dukun memukul lebih keras.</span></div>
    <div><b>Kontrol</b><span>Mouse klik · Tab unit berikut · Panah/WASD kursor · Enter konfirmasi · Space selesai giliran · Esc batal · P jeda.</span></div>
    <div><b>🎮 4 Mode</b><span><b>Kampanye</b> 3 peta + peningkatan · <b>Skirmish</b> 1 peta &amp; cuaca pilihanmu, seed acak · <b>Gelombang Tanpa Akhir</b> gelombang hama makin kuat (bos tiap 5), skor panen + gelombang bertahan · <b>Tantangan Harian</b> peta + cuaca dari seed tanggal hari ini (Daily Seed), sama untuk semua pemain.</span></div>
    <div><b>Menang/Kalah</b><span>Kalahkan semua hama (Kampanye: di 3 peta). Kalah bila laskar habis atau Lumbung Padi hancur. Di Endless tidak ada menang — bertahan selama mungkin!</span></div>
  </div>
  <button class="btn primary big" data-action="help">Tutup</button>`;
}

function intermissionHtml(state) {
  const s = state.lastScore || { roundBonus: 0, lumbungBonus: 0, heroBonus: 0, total: state.harvest };
  const roster = state.units.filter((u) => u.side === 'hero').map((u) => `
    <div class="roster-card ${u.alive ? '' : 'down'}">
      <span class="portrait" style="background:${u.color};border-color:${u.dark}"></span>
      <b>${esc(u.name)}</b><span>${esc(u.className)}</span>
      <span>★ Level ${u.level} · ⚔ ${u.atk} · HP ${u.maxHp}</span>
      <span>${u.alive ? `☠ ${u.kills} hama ditumbangkan` : 'Tumbang — kembali peta berikut'}</span>
    </div>`).join('');
  const upgrades = (state.upgradeChoices || []).map((u) => `
    <button class="upgrade-card" data-action="upgrade" data-id="${u.id}">
      <span class="up-icon">${u.icon}</span><b>${esc(u.name)}</b><span>${esc(u.desc)}</span>
    </button>`).join('');
  return `
  <h1>🌾 Peta ${state.mapIndex + 1} Bersih! Panen Selamat</h1>
  <div class="score-line">Bonus ronde <b>+${s.roundBonus}</b> · Lumbung utuh <b>+${s.lumbungBonus}</b> ·
    Laskar sehat <b>+${s.heroBonus}</b> · Total skor panen <b class="gold">${s.total}</b></div>
  ${modeStripHtml(state)}
  <h3>Regu Laskar Sawah (naik level &amp; terbawa ke peta berikut)</h3>
  <div class="roster-row">${roster}</div>
  <h3>🎁 Pilih 1 peningkatan untuk Peta ${state.mapIndex + 2}</h3>
  <div class="upgrade-row">${upgrades}</div>`;
}

function victoryHtml(state) {
  const s = state.lastScore || { total: state.harvest };
  const roster = state.units.filter((u) => u.side === 'hero').map((u) =>
    `<div class="roster-mini"><span class="dot big" style="background:${u.color}"></span>
     <b>${esc(u.name)}</b><span>★${u.level} · ☠ ${u.kills} hama</span></div>`).join('');
  const headlines = {
    kampanye: ['🏆 PANEN RAYA!', 'RAJA HAMA tumbang, terasering hijau kembali, lumbung penuh padi. Laskar Sawah menang di 3 peta!'],
    skirmish: ['⚔ SKIRMISH MENANG!', `Peta bersih dalam ${state.round} ronde — seed ${state.modeSeed}, cuaca ${WEATHERS[state.weather].name}.`],
    daily: ['📅 TANTANGAN HARIAN SELESAI!', `${dailyLabel(state.dailySeed)} tuntas dalam ${state.round} ronde. Besok seed baru, peta baru!`],
    endless: ['🏆 PANEN RAYA!', 'Gelombang terakhir bersih!'],
  };
  const [title, sub] = headlines[state.mode] || headlines.kampanye;
  return `
  <div class="game-title small">${title}</div>
  <p class="tagline">${esc(sub)}</p>
  ${modeStripHtml(state)}
  <div class="score-line big-score">Skor panen akhir <b class="gold">${s.total}</b>
    · Ronde <b>${state.round}</b>${state.mode === 'kampanye' ? ` · Ronde total <b>${state.stats.rounds}</b>` : ''}</div>
  <div class="title-cols one">${roster}</div>
  <button class="btn primary huge" data-action="start">🌾 Main Lagi (${esc(modeById(state.mode).name)})</button>
  <button class="btn big" data-action="to-title">🏠 Layar judul · ganti mode</button>`;
}

// Endless breather between waves: banked bonus, score, next wave preview.
function waveClearHtml(state) {
  return `
  <div class="game-title small">🌊 GELOMBANG ${state.wave} BERSIH!</div>
  <p class="tagline">Hama gelombang ${state.wave} tumbang semua. Laskar +6 HP, lumbung diperbaiki +4 —
  tapi gelombang ${state.wave + 1} datang lebih kuat${(state.wave + 1) % 5 === 0 ? ' dan dipimpin RAJA HAMA 👑' : ''}!</p>
  ${modeStripHtml(state)}
  <div class="score-line big-score">Bonus gelombang <b class="gold">+${state.lastWaveBonus}</b>
    · Skor panen <b class="gold">${state.harvest}</b> · Gelombang bertahan <b>${state.wavesSurvived}</b>
    · Lumbung <b>${Math.max(0, state.lumbungHp)}/${state.lumbungMax}</b></div>
  <button class="btn primary huge" data-action="next-wave">🌊 Lanjut Gelombang ${state.wave + 1}</button>
  <button class="btn big" data-action="to-title">🏠 Berhenti · layar judul</button>`;
}

function defeatHtml(state) {
  const why = state.lumbungHp <= 0
    ? 'Lumbung Padi hancur digerogoti hama. Panen tahun ini hilang…'
    : 'Seluruh Laskar Sawah tumbang di pematang…';
  return `
  <div class="game-title small defeat">💀 PANEN GAGAL</div>
  <p class="tagline">${why}</p>
  ${modeStripHtml(state)}
  <div class="score-line">${state.mode === 'endless'
    ? `🌊 Bertahan <b>${state.wavesSurvived} gelombang</b> · Skor panen akhir <b class="gold">${state.harvest}</b>`
    : state.mode === 'daily'
      ? `📅 ${esc(dailyLabel(state.dailySeed))} · Skor panen <b class="gold">${state.harvest}</b> · sampai Ronde ${state.round}`
      : `Skor panen terkumpul <b class="gold">${state.harvest}</b> · sampai Ronde ${state.round}`}</div>
  <p class="title-foot">Tips: jaga pematang &amp; bambu untuk cover, tandai musuh kuat sebelum menyerang,
  dan jangan biarkan tikus menggerogoti lumbung.</p>
  <button class="btn primary huge" data-action="retry-map">↻ Coba Lagi (${esc(modeById(state.mode).name)})</button>
  <button class="btn big" data-action="to-title">🏠 Layar judul · ganti mode</button>`;
}

export function renderLogStrip(state) {
  const lines = state.log.slice(-3);
  return lines.map((l, i) =>
    `<div>${i === 0 ? '<span class="log-title">📜 Log:</span> ' : ''}${esc(l)}</div>`).join('');
}

function renderSystemsCard(state, compact = false) {
  const nodes = [0, 1, 2].map((i) => {
    const cls = i < state.mapIndex ? 'done' : i === state.mapIndex ? 'now' : '';
    const label = i === 2 ? 'Peta 3 · BOS' : 'Peta ' + (i + 1);
    return `<span class="node ${cls}">${i < state.mapIndex ? '✓ ' : ''}${label}</span>`;
  }).join('<span>›</span>');
  const modeLine = state.mode === 'kampanye'
    ? `<span>🌾 Kampanye:</span>${nodes}`
    : `<span>${esc(modeLabel(state))}</span>` +
      (state.mode === 'endless' ? `<span class="node now">Bertahan: ${state.wavesSurvived} gelombang</span>` : '') +
      (state.mode === 'daily' ? `<span class="node now">${esc(dailyLabel(state.dailySeed))}</span>` : '');
  if (compact) {
    return `<div class="card systems-card compact">
      <div class="campaign-track" style="margin:0">${modeLine}</div>
    </div>`;
  }
  return `<div class="card systems-card">
    <div class="card-title">🎮 4 Mode · 12 Kemampuan</div>
    <div class="campaign-track">${modeLine}</div>
    <ul>
      <li><b>🌾 Kampanye</b> 3 peta · <b>⚔ Skirmish</b> peta+cuaca pilihan</li>
      <li><b>🌊 Endless</b> gelombang makin kuat · <b>📅 Daily Seed</b> ${dailySeedFor()}</li>
      <li><b>▲ Ketinggian</b> +15% · <b>cover</b> pematang/bambu -25/35%</li>
      <li><b>Mengapit</b> +20% · <b>Basah:</b> api lemah, air kuat</li>
      <li><b>Kombinasi:</b> Tandai → Hujan Panah · Tari Bara → Seruduk</li>
      <li><b>Cuaca</b> tiap 3 ronde · gagak mencuri skor panen</li>
    </ul>
  </div>`;
}
