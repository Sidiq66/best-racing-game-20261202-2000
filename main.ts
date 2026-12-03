// Kestrel Ridge Grand Prix — the hand-in program (Node 22, standard library
// only). It copies this repository's game/ and screenshots/ into /output (or
// MAKEFUN_OUTPUT_DIR outside the grader's container) and writes
// /output/dossier.json with the vendored make.fun library, the summary the
// judge reads. Run it locally first, then hand the same files in:
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// The program runs twice in the grader and both runs must write the same
// bytes, so it wipes the output directory first and writes nothing that
// depends on the clock, the machine or the order files happen to list in.

import { chmodSync, cpSync, existsSync, lstatSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's own caps: only text_max_bytes shapes the dossier's bytes;
// the rest refuse an entry the scorer would refuse (more than 4 screenshots
// or one over 256 KiB; more than 993 files in game/ or 48 MiB of game files
// in all, or a path under game/ over 1000 bytes).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

/** Copy the entry's files into a clean output directory. */
function copyEntryFiles(): void {
  const target = resolve(out);
  if (target === '/' || target === process.env.HOME) {
    throw new Error(`refusing to use ${target} as the output directory`);
  }
  mkdirSync(target, { recursive: true });
  // Clear only the entries inside the output directory, never the directory
  // itself: in the grader /output is a mount point that this program's user
  // cannot remove, so rmSync on it fails EACCES and the run exits 1.
  for (const entry of readdirSync(target)) {
    rmSync(join(target, entry), { recursive: true, force: true });
  }
  cpSync(join(here, 'game'), join(target, 'game'), { recursive: true });
  mkdirSync(join(target, 'screenshots'), { recursive: true });
  // The grader reads /output as another user: a directory made here must be
  // enterable by anyone, whatever the container's umask is.
  chmodSync(join(target, 'screenshots'), 0o755);
  if (existsSync(join(here, 'screenshots'))) {
    cpSync(join(here, 'screenshots'), join(target, 'screenshots'), { recursive: true });
  }
}

/** Count the files under a directory, recursively, for the summary line. */
function countFiles(dir: string): number {
  let count = 0;
  const stack = [dir];
  while (stack.length > 0) {
    const current = stack.pop()!;
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const path = join(current, entry.name);
      if (entry.isDirectory()) stack.push(path);
      else if (entry.isFile()) count++;
    }
  }
  return count;
}

/** What buildDossier refused, in one short report of our own. */
function refusalSummary(dir: string, err: Error): string {
  const lines = [`main.ts: no dossier.json written: ${err.message}`];
  const gameDir = join(dir, 'game');
  const shotsDir = join(dir, 'screenshots');
  try {
    lines.push(`game/: ${countFiles(gameDir)} files`);
  } catch {
    lines.push('game/: cannot be read');
  }
  try {
    const shots = readdirSync(shotsDir, { withFileTypes: true })
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
    for (const name of shots) {
      const bytes = lstatSync(join(shotsDir, name)).size;
      lines.push(`screenshots/${name}: ${bytes.toLocaleString('en-US')} bytes`);
    }
    if (shots.length === 0) lines.push('screenshots/: no images');
  } catch {
    lines.push('screenshots/: cannot be read');
  }
  return lines.join('\n');
}

function main(): number {
  copyEntryFiles();
  try {
    writeFileSync(join(resolve(out), 'dossier.json'), buildDossier(resolve(out), caps));
    // The grader reads /output as another user: the dossier must be readable
    // by anyone, whatever the container's umask is.
    chmodSync(join(resolve(out), 'dossier.json'), 0o644);
  } catch (err) {
    if (err instanceof DossierError) {
      console.error(refusalSummary(resolve(out), err));
      return 1;
    }
    throw err;
  }
  const dossierBytes = lstatSync(join(resolve(out), 'dossier.json')).size;
  const gameFiles = countFiles(join(resolve(out), 'game'));
  const shots = readdirSync(join(resolve(out), 'screenshots'), { withFileTypes: true })
    .filter((e) => e.isFile() && !e.name.startsWith('.'))
    .map((e) => e.name)
    .sort();
  console.log(
    `Kestrel Ridge Grand Prix handed in: ${gameFiles} game files, ${shots.length} screenshots (${shots.join(', ')}), dossier.json ${dossierBytes.toLocaleString('en-US')} bytes -> ${resolve(out)}`,
  );
  return 0;
}

process.exitCode = main();
