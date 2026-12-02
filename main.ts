// Apex Coast GP — make.fun hand-in program (Node 22, standard library only).
// Copies game/ and screenshots/ beside this file into the output directory and
// writes dossier.json with the kit's vendored buildDossier, so the scorer can
// rebuild the same dossier byte for byte. Locally, MAKEFUN_OUTPUT_DIR stands in
// for /output:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const repoDir = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function handInGame(): void {
  mkdirSync(outDir, { recursive: true });
  cpSync(join(repoDir, 'game'), join(outDir, 'game'), { recursive: true });
  mkdirSync(join(outDir, 'screenshots'), { recursive: true });
  if (existsSync(join(repoDir, 'screenshots'))) {
    cpSync(join(repoDir, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });
  }
}

function writeDossier(): void {
  try {
    writeFileSync(join(outDir, 'dossier.json'), buildDossier(outDir, caps));
    console.log('Apex Coast GP dossier.json written');
  } catch (err) {
    if (!(err instanceof DossierError)) throw err;
    console.error(`dossier refused: ${err.message}`);
    console.error('Fix the named cap, then run again locally to read the next refusal.');
    process.exitCode = 1;
  }
}

handInGame();
writeDossier();
