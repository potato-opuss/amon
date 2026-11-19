import { readdir, readFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

async function collect(directory, files = []) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) await collect(path, files);
    else if (extname(entry.name) === '.js' || extname(entry.name) === '.mjs') files.push(path);
  }
  return files;
}

const files = [
  ...(await collect(join(ROOT, 'public', 'js'))),
  join(ROOT, 'public', 'sw.js'),
  ...(await collect(join(ROOT, 'src'))),
  ...(await collect(join(ROOT, 'scripts'))),
  ...(await collect(join(ROOT, 'tests'))),
];

let failures = 0;
for (const file of files) {
  const result = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
  if (result.status !== 0) {
    failures += 1;
    console.error(`\n${file}\n${result.stderr.trim()}`);
  }
}

// Parse static JSON files as a lightweight schema sanity check.
for (const file of [join(ROOT, 'public', 'manifest.webmanifest'), join(ROOT, 'package.json')]) {
  try {
    JSON.parse(await readFile(file, 'utf8'));
  } catch (error) {
    failures += 1;
    console.error(`\n${file}\n${error.message}`);
  }
}

if (failures) {
  console.error(`\n${failures} check(s) failed.`);
  process.exit(1);
}
console.log(`Syntax checked ${files.length} JavaScript files; JSON manifests parsed.`);
