// config.js — TERASERING: Laskar Sawah. All balance data in one place:
// 6 hero classes, 5 pest types, 12 abilities, 4 weathers, campaign upgrades.
// A turn-based tactics game about defending rice terraces and irrigation
// channels from a harvest-wrecking pest horde.

export const BOARD_W = 12;
export const BOARD_H = 9;
export const TILE = 64;

// Six hero classes: distinct silhouette, colour, range band and job.
export const CLASSES = {
  penggarap: {
    name: 'Penggarap', title: 'Tombak Pematang', color: '#f2b134', dark: '#8a5a12',
    hp: 34, atk: 11, def: 4, move: 5, speed: 7, range: [1, 1], acc: 90, crit: 10,
    weapon: 'Tombak Bambu', blurb: 'Garis depan. Serangan balas kuat, menjaga pematang.',
    abilities: ['tusukBeruntun', 'pagarBambu'],
  },
  pemanah: {
    name: 'Pemanah Bambu', title: 'Busur Jarak Jauh', color: '#7bc950', dark: '#3d6b22',
    hp: 24, atk: 10, def: 2, move: 5, speed: 8, range: [2, 4], acc: 88, crit: 16,
    weapon: 'Busur Bambu', blurb: 'Menembak dari teras tinggi. Rapuh bila didekati.',
    abilities: ['hujanPanah', 'bidikLemah'],
  },
  dukun: {
    name: 'Dukun Hujan', title: 'Air & Penyembuh', color: '#38b6c9', dark: '#1c5f6e',
    hp: 25, atk: 9, def: 2, move: 4, speed: 6, range: [1, 3], acc: 86, crit: 8,
    weapon: 'Tongkat Hujan', blurb: 'Menyembuhkan kawan, membanjiri musuh jadi Basah.',
    abilities: ['hujanSembuh', 'banjirKecil'],
  },
  kerbau: {
    name: 'Penjaga Kerbau', title: 'Tank Seruduk', color: '#c97b4a', dark: '#6e3d1e',
    hp: 44, atk: 12, def: 6, move: 4, speed: 5, range: [1, 1], acc: 84, crit: 8,
    weapon: 'Serudukan Kerbau', blurb: 'Badan raksasa. Menerjang garis lurus, memukul mundur.',
    abilities: ['seruduk', 'bentengKerbau'],
  },
  penari: {
    name: 'Penari Api', title: 'Kipas Bara AoE', color: '#e84e3c', dark: '#7c2318',
    hp: 26, atk: 11, def: 2, move: 5, speed: 9, range: [1, 2], acc: 87, crit: 12,
    weapon: 'Kipas Api', blurb: 'Api kerucut membakar gerombolan. Lemah saat hujan.',
    abilities: ['kipasApi', 'tariBara'],
  },
  layangan: {
    name: 'Pengintai Layangan', title: 'Penanda Sasaran', color: '#b388e8', dark: '#5b3a8a',
    hp: 23, atk: 8, def: 2, move: 6, speed: 10, range: [2, 5], acc: 92, crit: 14,
    weapon: 'Layangan Pisau', blurb: 'Paling cepat & jauh. Menandai musuh untuk kawan.',
    abilities: ['tandaiSasaran', 'layanganBadai'],
  },
};

// Five pest types that wreck the harvest, each with its own silhouette.
export const PESTS = {
  tikus: {
    name: 'Tikus Raksasa', color: '#9a8f85', dark: '#4c443c',
    hp: 20, atk: 8, def: 1, move: 6, speed: 9, range: [1, 1], acc: 86, crit: 10,
    weapon: 'Gigi Penggerogot', blurb: 'Cepat, menggerogoti lumbung bila dibiarkan.',
  },
  belalang: {
    name: 'Belalang Serbu', color: '#a8c93a', dark: '#556b16',
    hp: 16, atk: 9, def: 0, move: 5, speed: 11, range: [1, 1], acc: 88, crit: 14,
    weapon: 'Lompatan Kaki', blurb: 'Melompat melewati pematang, menyerang duluan.',
  },
  babi: {
    name: 'Babi Hutan', color: '#8a5a44', dark: '#4a2c1c',
    hp: 36, atk: 13, def: 4, move: 4, speed: 6, range: [1, 1], acc: 82, crit: 10,
    weapon: 'Taring Seruduk', blurb: 'Menerjang dan memukul mundur penjaga sawah.',
  },
  gagak: {
    name: 'Gagak Pencuri', color: '#3c4a63', dark: '#161e2e',
    hp: 18, atk: 8, def: 1, move: 7, speed: 10, range: [1, 2], acc: 90, crit: 16,
    weapon: 'Paruh Pencuri', blurb: 'Terbang jauh, mencuri skor panen tiap serangan.',
  },
  rajaHama: {
    name: 'RAJA HAMA', color: '#d63c6e', dark: '#6e1230',
    hp: 78, atk: 15, def: 5, move: 4, speed: 7, range: [1, 2], acc: 88, crit: 14,
    weapon: 'Semburan Hama', blurb: 'BOS. Semburan area tiap 3 giliran, memanggil tikus.',
    boss: true,
  },
};

// Twelve hero abilities: two per class, each with cooldown and a clear job.
export const ABILITIES = {
  tusukBeruntun: { name: 'Tusuk Beruntun', icon: '⚔', cd: 2, kind: 'enemy', range: [1, 1],
    desc: 'Dua tusukan 70% damage ke satu musuh.' },
  pagarBambu: { name: 'Pagar Bambu', icon: '🛡', cd: 3, kind: 'ally', range: [0, 2],
    desc: 'Kawan Terlindung: -50% damage 2 giliran.' },
  hujanPanah: { name: 'Hujan Anak Panah', icon: '🏹', cd: 3, kind: 'area', range: [2, 4], radius: 1,
    desc: 'Area 3×3, 80% damage ke semua musuh di dalamnya.' },
  bidikLemah: { name: 'Bidik Titik Lemah', icon: '◎', cd: 2, kind: 'enemy', range: [2, 4],
    desc: 'Tembakan pasti kena +30% krit, memberi Tanda.' },
  hujanSembuh: { name: 'Hujan Penyembuh', icon: '💧', cd: 3, kind: 'areaAlly', range: [0, 3], radius: 1,
    desc: 'Sembuhkan kawan di area 3×3 sebesar 12 HP.' },
  banjirKecil: { name: 'Banjir Kecil', icon: '🌊', cd: 3, kind: 'area', range: [1, 3], radius: 1,
    desc: 'Area air: damage + Basah + dorong 1 petak.' },
  seruduk: { name: 'Seruduk Kerbau', icon: '🐃', cd: 3, kind: 'line', range: [1, 3],
    desc: 'Terjang garis lurus: damage besar + pukul mundur.' },
  bentengKerbau: { name: 'Benteng Kerbau', icon: '🧱', cd: 3, kind: 'self', range: [0, 0],
    desc: 'Terlindung + memancing musuh dekat menyerangmu.' },
  kipasApi: { name: 'Kipas Api', icon: '🔥', cd: 2, kind: 'cone', range: [1, 1], depth: 3,
    desc: 'Kerucut api 3 petak: damage + Terbakar.' },
  tariBara: { name: 'Tari Bara', icon: '💃', cd: 4, kind: 'selfArea', range: [0, 0], radius: 2,
    desc: 'Kawan dekat +3 serangan selama 2 giliran.' },
  tandaiSasaran: { name: 'Tandai Sasaran', icon: '🪁', cd: 2, kind: 'enemy', range: [1, 6],
    desc: 'Musuh kena Tanda: +25% damage dari semua kawan.' },
  layanganBadai: { name: 'Layangan Badai', icon: '🌪', cd: 3, kind: 'area', range: [2, 5], radius: 1,
    desc: 'Area 3×3 dari jauh, lebih kuat saat berangin.' },
};

// Weather rotates every 3 rounds and genuinely changes the maths.
export const WEATHERS = {
  cerah: { name: 'Cerah', icon: '☀', desc: 'Tanpa pengubah cuaca.' },
  hujan: { name: 'Hujan Deras', icon: '🌧', desc: 'Api -35% · air +35% · tembakan -10% · semua Basah' },
  angin: { name: 'Angin Kencang', icon: '💨', desc: 'Tembakan -15% · api & layangan +25%' },
  panas: { name: 'Panas Terik', icon: '🥵', desc: 'Api +25% · lumpur kering · Terbakar +2' },
};
export const WEATHER_ORDER = ['cerah', 'hujan', 'angin', 'panas'];

// Status effects shown as labelled chips on every unit.
export const STATUSES = {
  basah: { name: 'Basah', icon: '💧', color: '#38b6c9', desc: 'Api -30% padanya, air +30%.' },
  lumpur: { name: 'Berlumpur', icon: '🟤', color: '#a9743f', desc: 'Gerak -2 giliran berikutnya.' },
  terbakar: { name: 'Terbakar', icon: '🔥', color: '#e84e3c', desc: 'Kena 4 damage tiap awal giliran.' },
  terlindung: { name: 'Terlindung', icon: '🛡', color: '#7bc950', desc: 'Damage masuk -50%.' },
  tanda: { name: 'Kena Tanda', icon: '◎', color: '#b388e8', desc: 'Damage masuk +25%.' },
  bara: { name: 'Semangat Bara', icon: '✦', color: '#f2b134', desc: 'Serangan +3.' },
};

// Between-map upgrades: pick one of three, they stack across the campaign.
export const UPGRADES = [
  { id: 'panenSehat', name: 'Beras Cadangan', icon: '🍚', desc: 'Semua laskar pulih penuh +6 HP maks.' },
  { id: 'sabitTajam', name: 'Sabit Diasah', icon: '🌾', desc: 'Semua laskar +2 serangan permanen.' },
  { id: 'sandalRingan', name: 'Sandal Anyaman', icon: '🩴', desc: 'Semua laskar +1 gerak permanen.' },
  { id: 'mataElang', name: 'Mata Elang', icon: '🦅', desc: 'Semua laskar +8% krit & +5% kena.' },
  { id: 'lumbungKuat', name: 'Lumbung Diperkuat', icon: '🏠', desc: 'Lumbung +25 HP maks & pulih penuh.' },
  { id: 'gamelan', name: 'Gamelan Perang', icon: '🎵', desc: 'Cooldown kemampuan -1 (min 1), +150 skor panen.' },
];

export const HERO_NAMES = {
  penggarap: 'Sari', pemanah: 'Bima', dukun: 'Nyi Laras',
  kerbau: 'Joko', penari: 'Rara', layangan: 'Tio',
};
