import { closeSync, cpSync, existsSync, lstatSync, mkdirSync, openSync, readdirSync, readSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier, DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES, DossierError, GAME_PATH_MAX_BYTES,
  INDEX_HTML_MAX_BYTES, type DossierCaps,
} from './vendor/makefun-game.ts';

const source = fileURLToPath(new URL('.', import.meta.url));
const output = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(output, { recursive: true });
cpSync(join(source, 'game'), join(output, 'game'), { recursive: true });
mkdirSync(join(output, 'screenshots'), { recursive: true });
if (existsSync(join(source, 'screenshots'))) {
  cpSync(join(source, 'screenshots'), join(output, 'screenshots'), { recursive: true });
}

try {
  writeFileSync(join(output, 'dossier.json'), buildDossier(output, caps));
} catch (error) {
  if (!(error instanceof DossierError)) throw error;
  console.error(refusalReport(output, caps, error));
  process.exitCode = 1;
}

function dossierRefusals(dir: string, caps: DossierCaps): string[] {
  const found: string[] = [];
  const format = (value: number) => value.toLocaleString('en-US');
  const isDirectory = (path: string) => {
    try { return lstatSync(path).isDirectory(); } catch { return false; }
  };
  const listing = (path: string, display: string) => {
    try {
      return readdirSync(path, { withFileTypes: true });
    } catch {
      found.push(`dossier: ${display} cannot be read`);
      return [];
    }
  };

  const tree = join(dir, 'game');
  const maxEntries = caps.game_max_files ?? Infinity;
  const maxTreeBytes = caps.game_max_bytes ?? Infinity;
  const maxPathBytes = caps.game_path_max_bytes ?? GAME_PATH_MAX_BYTES;
  if (!isDirectory(tree)) {
    found.push('dossier: game/ is missing or is not a directory');
  } else {
    const files: { path: string; bytes: number }[] = [];
    const directories = new Set<string>();
    const longPaths: string[] = [];
    const under = new Map<string, number>();
    const stack = [''];
    let entries = 0;
    while (stack.length) {
      const parent = stack.pop()!;
      const prefix = parent ? `${parent}/` : '';
      for (const entry of listing(join(tree, parent), `game/${prefix}`)) {
        const path = prefix + entry.name;
        const pathBytes = Buffer.byteLength(path);
        if (pathBytes > maxPathBytes) {
          longPaths.push(`dossier cap: game/${path} is a path of ${format(pathBytes)} bytes (max ${format(maxPathBytes)})`);
        }
        entries++;
        if (parent) {
          const top = path.split('/')[0];
          under.set(top, (under.get(top) ?? 0) + 1);
        }
        const stat = lstatSync(join(tree, path));
        if (stat.isDirectory()) {
          directories.add(path);
          stack.push(path);
        } else if (stat.isFile()) files.push({ path, bytes: stat.size });
        else found.push(`dossier: game/${path} is a symbolic link or special file`);
      }
    }
    found.push(...longPaths.slice(0, 5));
    if (longPaths.length > 5) {
      found.push(`dossier cap: ... and ${format(longPaths.length - 5)} more paths under game/ over ${format(maxPathBytes)} bytes`);
    }
    if (entries > maxEntries) {
      const largestDirs = [...under].sort((a, b) => b[1] - a[1]).slice(0, 3)
        .map(([path, count]) => `game/${path}/ (${format(count)})`);
      found.push(`dossier cap: game/ has ${format(entries)} files and directories (max ${format(maxEntries)})${largestDirs.length ? `; the most in ${largestDirs.join(', ')}` : ''}`);
    }
    const total = files.reduce((sum, file) => sum + file.bytes, 0);
    if (total > maxTreeBytes) {
      const largest = [...files].sort((a, b) => b.bytes - a.bytes).slice(0, 3)
        .map((file) => `game/${file.path} (${format(file.bytes)} bytes)`);
      found.push(`dossier cap: game/ holds ${format(total)} bytes (max ${format(maxTreeBytes)}); the largest: ${largest.join(', ')}`);
    }
    const index = files.find((file) => file.path === 'index.html');
    if (directories.has('index.html')) found.push('dossier: game/index.html is a directory');
    else if (!index) found.push('dossier: game/index.html is missing');
    else if (index.bytes > INDEX_HTML_MAX_BYTES) {
      found.push(`dossier cap: game/index.html is ${format(index.bytes)} bytes (max ${format(INDEX_HTML_MAX_BYTES)})`);
    }
  }

  const shotsDir = join(dir, 'screenshots');
  const maxShots = Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxShotBytes = Math.min(caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
  if (!isDirectory(shotsDir)) {
    found.push('dossier: screenshots/ is missing or is not a directory');
  } else {
    const shots = listing(shotsDir, 'screenshots/')
      .filter((entry) => entry.isFile() && !entry.name.startsWith('.')).map(({ name }) => name).sort();
    if (!shots.length) found.push('dossier: screenshots/ holds no image (the first by name is the cover)');
    if (shots.length > maxShots) {
      found.push(`dossier cap: screenshots/ has ${format(shots.length)} files (max ${format(maxShots)}): ${shots.join(', ')}`);
    }
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    for (const name of shots) {
      const path = join(shotsDir, name);
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
        found.push(`dossier: screenshots/${name}: use 1 to 128 letters, digits, periods, underscores or dashes, starting with a letter, digit or underscore`);
      }
      const size = lstatSync(path).size;
      if (size > maxShotBytes) {
        found.push(`dossier cap: screenshots/${name} is ${format(size)} bytes (max ${format(maxShotBytes)})`);
      }
      const header = Buffer.alloc(8);
      const fd = openSync(path, 'r');
      try { readSync(fd, header, 0, 8, 0); } finally { closeSync(fd); }
      if (!header.equals(png) && !(header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff)) {
        found.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG`);
      }
    }
  }
  return found;
}

function refusalReport(dir: string, caps: DossierCaps, error: DossierError): string {
  let reasons: string[] = [];
  try {
    reasons = dossierRefusals(dir, caps);
  } catch {
    // The original failure still names the path if a file vanishes during the report.
  }
  const count = reasons.length;
  if (!count) return `main.ts: no dossier.json written: ${error.message}`;
  return [
    `main.ts: no dossier.json written: buildDossier refuses this entry (${count} ${count === 1 ? 'reason' : 'reasons'}):`,
    ...reasons.map((line) => `  ${line}`),
    `(buildDossier stopped at the first it met: ${error.message})`,
  ].join('\n');
}
