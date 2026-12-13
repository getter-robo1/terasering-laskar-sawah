// main.ts — TERASERING: Laskar Sawah (Node 22, standard library only).
// A turn-based tactics game: 6 hero classes defend rice terraces and
// irrigation channels from 5 pest types across 3 maps, with height,
// cover, flanking, weather, attack forecasts and counterattacks.
// 4 modes share the same maps/units/AI (game/src/modes.js): Kampanye
// (3-map campaign + upgrades + boss), Skirmish (chosen map + weather,
// random seed), Gelombang Tanpa Akhir / Endless (escalating waves,
// harvest score), Tantangan Harian / Daily Seed (map + weather from
// the YYYYMMDD date seed).
// The game is plain static files under game/ (index.html + ES modules,
// no library, no network request). This program hands it in: it copies
// game/ and screenshots/ beside this file to /output and writes
// /output/dossier.json with the vendored make.fun library.
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Play locally with: node serve.ts  (then open the printed address)

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's own caps: dossier text budget, at most 4 screenshots of
// 256 KiB, game tree size and path limits.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log('TERASERING: game/, screenshots/ and dossier.json written to ' + out);
} catch (err) {
  if (err instanceof DossierError) {
    console.error('main.ts: buildDossier refused this entry: ' + err.message);
    process.exitCode = 1;
  } else {
    throw err;
  }
}
