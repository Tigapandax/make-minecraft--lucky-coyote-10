// Upfall's hand-in program: Node 22, standard library only. It copies the game and its screenshots
// into /output and writes the dossier the judge reads. Nothing here runs the game; the game is
// plain static files under game/ and a browser plays it offline.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// The caps below are the bounty's own (reference/gate.json): passing them makes this program fail
// exactly where the scorer would, instead of writing a dossier the gate then refuses.

import { cpSync, existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const root = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(outDir, { recursive: true });

// game/ is copied whole: index.html, the modules under src/, the stylesheet and the vendored Three.js
// build. screenshots/ is copied only when this repository has one, so an empty /output/screenshots
// is still a directory the dossier can look at.
cpSync(join(root, 'game'), join(outDir, 'game'), { recursive: true });
mkdirSync(join(outDir, 'screenshots'), { recursive: true });
const shots = join(root, 'screenshots');
if (existsSync(shots) && statSync(shots).isDirectory()) cpSync(shots, join(outDir, 'screenshots'), { recursive: true });

const dossier = buildDossier(outDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
});
writeFileSync(join(outDir, 'dossier.json'), dossier);
console.log(`Upfall handed in: ${dossier.length} bytes of dossier in ${join(outDir, 'dossier.json')}`);
