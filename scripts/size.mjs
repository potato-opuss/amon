import { readdir, readFile } from 'node:fs/promises';
import { brotliCompressSync, gzipSync } from 'node:zlib';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = join(ROOT, 'public');

const INITIAL = [
  'index.html',
  'manifest.webmanifest',
  'css/style.css',
  'css/products.css',
  'css/dashboard.css',
  'css/screens.css',
];

async function collect(directory, prefix, files = []) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
    const path = join(directory, entry.name);
    if (entry.isDirectory()) await collect(path, relative, files);
    else if (entry.name.endsWith('.js')) files.push(relative);
  }
  return files;
}

const files = [...INITIAL, ...(await collect(join(PUBLIC, 'js'), 'js'))];
let raw = 0;
let gzip = 0;
let brotli = 0;
const rows = [];
for (const relative of files) {
  const buffer = await readFile(join(PUBLIC, relative));
  const gz = gzipSync(buffer, { level: 9 }).length;
  const br = brotliCompressSync(buffer).length;
  raw += buffer.length;
  gzip += gz;
  brotli += br;
  rows.push([relative, buffer.length, gz, br]);
}

for (const [relative, size, gz, br] of rows.sort((a, b) => b[1] - a[1])) {
  console.log(`${relative.padEnd(42)} ${String(size).padStart(7)} B  gzip ${String(gz).padStart(6)} B  br ${String(br).padStart(6)} B`);
}
console.log('');
console.log(`Initial load surface: ${files.length} files`);
console.log(`Raw: ${(raw / 1024).toFixed(1)} KB`);
console.log(`Gzip: ${(gzip / 1024).toFixed(1)} KB`);
console.log(`Brotli: ${(brotli / 1024).toFixed(1)} KB`);
