import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const PUBLIC = join(ROOT, 'public');
export const SW_PATH = join(PUBLIC, 'sw.js');

export function readCore(source = readFileSync(SW_PATH, 'utf8')) {
  const match = source.match(/const CORE = \[([\s\S]*?)\];/);
  if (!match) throw new Error('sw: could not find CORE precache array');
  return [...match[1].matchAll(/'([^']+)'/g)]
    .map((entry) => entry[1])
    .filter((entry) => entry !== './');
}

function sha256(value) {
  return createHash('sha256').update(value).digest('hex');
}

/**
 * Hash the exact bytes of every precached file. The order is normalised so a
 * harmless reorder of CORE does not change the build label.
 */
export function computeBuild(core = readCore()) {
  const lines = [...new Set(core)].sort().map((entry) => {
    const file = join(PUBLIC, entry);
    if (!existsSync(file)) throw new Error(`sw: precached path ${entry} is missing`);
    return `${entry}\0${sha256(readFileSync(file))}`;
  });
  return `sha256:${sha256(lines.join('\n'))}`;
}

export function allPublicFiles() {
  const stack = [PUBLIC];
  const files = [];
  while (stack.length) {
    const directory = stack.pop();
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      if (entry.name.startsWith('.')) continue;
      const path = join(directory, entry.name);
      if (entry.isDirectory()) stack.push(path);
      else files.push(path);
    }
  }
  return files;
}

export function relPublic(file) {
  return relative(PUBLIC, file).split('\\').join('/');
}
