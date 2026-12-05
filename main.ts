// main.ts — the entrypoint of Word Alchemy.
// It hands the game in: it copies game/ and screenshots/ from this
// repository into the output directory and writes /output/dossier.json
// with buildDossier from vendor/makefun-game.ts. Standard library only,
// no network, no install. Outside the grader, MAKEFUN_OUTPUT_DIR stands
// in for /output.
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const DOSSIER_MAX_BYTES = 1572864; // the gate refuses a dossier past 1.5 MiB

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

function handIn() {
  mkdirSync(outDir, { recursive: true });
  for (const name of ['game', 'screenshots']) {
    const from = join(repoRoot, name);
    const to = join(outDir, name);
    if (!existsSync(from)) throw new Error(`missing ${name}/ in the repository`);
    rmSync(to, { recursive: true, force: true });
    cpSync(from, to, { recursive: true });
  }
  const dossier = buildDossier(outDir, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
  });
  if (dossier.length > DOSSIER_MAX_BYTES) {
    throw new Error(`dossier.json is ${dossier.length} bytes, past the ${DOSSIER_MAX_BYTES} the gate allows`);
  }
  writeFileSync(join(outDir, 'dossier.json'), dossier);
  const shots = readdirSync(join(outDir, 'screenshots')).filter((n) => !n.startsWith('.'));
  console.log(`handed in: game/ + ${shots.length} screenshot(s) + dossier.json (${dossier.length} bytes) -> ${outDir}`);
}

handIn();
