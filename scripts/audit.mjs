import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, normalize, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tr } from '../public/js/locales/tr.js';
import { en } from '../public/js/locales/en.js';
import { helpTr, helpUiTr } from '../public/js/locales/help.tr.js';
import { helpEn, helpUiEn } from '../public/js/locales/help.en.js';
import { glossaryTr } from '../public/js/locales/glossary.tr.js';
import { glossaryEn } from '../public/js/locales/glossary.en.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = join(ROOT, 'public');
const problems = [];
const notes = [];
const fail = (message) => problems.push(message);
const read = (path) => readFileSync(path, 'utf8');
const rel = (path) => relative(PUBLIC, path).split('\\').join('/');

function walk(directory) {
  const stack = [directory];
  const files = [];
  while (stack.length) {
    const current = stack.pop();
    for (const entry of readdir(current)) {
      if (entry.name.startsWith('.')) continue;
      if (entry.isDirectory()) stack.push(join(current, entry.name));
      else files.push(join(current, entry.name));
    }
  }
  return files;
}

function readdir(directory) {
  return readdirSync(directory, { withFileTypes: true });
}

const publicFiles = walk(PUBLIC);
const jsFiles = publicFiles.filter((file) => file.endsWith('.js'));
const textFiles = publicFiles.filter((file) => /\.(js|css|html|webmanifest|svg)$/.test(file));

/* I18n parity ------------------------------------------------------------ */

function keys(object, prefix = '') {
  return Object.entries(object).flatMap(([key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    return value && typeof value === 'object' && !Array.isArray(value)
      ? [path, ...keys(value, path)]
      : [path];
  });
}

const trKeys = keys(tr).sort();
const enKeys = keys(en).sort();
if (trKeys.join('|') !== enKeys.join('|')) {
  const missingEn = trKeys.filter((key) => !enKeys.includes(key));
  const missingTr = enKeys.filter((key) => !trKeys.includes(key));
  if (missingEn.length) fail(`i18n: EN is missing ${missingEn.join(', ')}`);
  if (missingTr.length) fail(`i18n: TR is missing ${missingTr.join(', ')}`);
} else {
  notes.push(`i18n parity: ${trKeys.length} keys in TR and EN`);
}

/* Help and glossary parity ---------------------------------------------- */

const helpIds = Object.keys(helpTr).sort();
const helpEnIds = Object.keys(helpEn).sort();
if (helpIds.join('|') !== helpEnIds.join('|')) {
  fail(`help: TR and EN ids differ (${helpIds.filter((id) => !helpEnIds.includes(id)).join(', ') || 'none'})`);
}
for (const [id, entry] of Object.entries(helpTr)) {
  for (const field of ['title', 'what', 'where', 'example', 'mistake']) {
    if (!entry[field]?.trim()) fail(`help: tr:${id} is missing ${field}`);
  }
}
for (const [id, entry] of Object.entries(helpEn)) {
  for (const field of ['title', 'what', 'where', 'example', 'mistake']) {
    if (!entry[field]?.trim()) fail(`help: en:${id} is missing ${field}`);
  }
}
if (Object.keys(helpUiTr).sort().join('|') !== Object.keys(helpUiEn).sort().join('|')) {
  fail('help: UI label keys differ between TR and EN');
}

const glossaryIds = glossaryTr.map((entry) => entry.id);
const glossaryEnIds = glossaryEn.map((entry) => entry.id);
if (glossaryIds.join('|') !== glossaryEnIds.join('|')) {
  fail('glossary: TR and EN entries differ');
}
if (new Set(glossaryIds).size !== glossaryIds.length) fail('glossary: duplicate term ids');
for (const entry of [...glossaryTr, ...glossaryEn]) {
  for (const field of ['id', 'term', 'short', 'body', 'example']) {
    if (!entry[field]?.trim()) fail(`glossary: ${entry.id} is missing ${field}`);
  }
  if (!Array.isArray(entry.keywords) || !entry.keywords.length) {
    fail(`glossary: ${entry.id} has no search keywords`);
  }
}
for (const entry of [...Object.values(helpTr), ...Object.values(helpEn)]) {
  if (entry.glossary && !glossaryIds.includes(entry.glossary)) {
    fail(`help: glossary reference "${entry.glossary}" does not exist`);
  }
}

const helped = new Set();
for (const file of jsFiles) {
  const source = read(file);
  for (const match of source.matchAll(/helpButton\('([^']+)'/g)) helped.add(match[1]);
  for (const match of source.matchAll(/numericSpec\('([^']+)'/g)) helped.add(match[1]);
  for (const match of source.matchAll(/helpId:\s*'([^']+)'/g)) helped.add(match[1]);
}
helped.add('name');
helped.add('category');
helped.add('note');
for (const id of helped) {
  if (!helpTr[id]) fail(`help: no TR entry for input "${id}"`);
  if (!helpEn[id]) fail(`help: no EN entry for input "${id}"`);
}
notes.push(`help: ${helped.size} inputs have entries, ${glossaryIds.length} glossary terms`);

/* Unsafe APIs ------------------------------------------------------------ */

const unsafe = [
  { pattern: /\.innerHTML\s*=/, label: 'innerHTML assignment' },
  { pattern: /\.outerHTML\s*=/, label: 'outerHTML assignment' },
  { pattern: /document\.write\s*\(/, label: 'document.write' },
  { pattern: /insertAdjacentHTML\s*\(/, label: 'insertAdjacentHTML' },
  { pattern: /[^\w.]eval\s*\(/, label: 'eval()' },
  { pattern: /new\s+Function\s*\(/, label: 'new Function()' },
];
for (const file of jsFiles) {
  const source = read(file);
  for (const rule of unsafe) {
    if (rule.pattern.test(source)) fail(`unsafe: ${rel(file)} uses ${rule.label}`);
  }
}

/* Hard-coded user-facing strings ---------------------------------------- */

const ALLOWED_LITERALS = new Set(['Amon']);
for (const file of jsFiles) {
  if (file.includes('/locales/')) continue;
  const source = read(file);
  const literals = [
    ...source.matchAll(/text:\s*'([^']*)'/g),
    ...source.matchAll(/text:\s*"([^"]*)"/g),
    ...source.matchAll(/textContent\s*=\s*'([^']*)'/g),
  ].map((match) => match[1]);
  for (const literal of literals) {
    if (!/[A-Za-z]/.test(literal) || ALLOWED_LITERALS.has(literal)) continue;
    fail(`i18n: ${rel(file)} contains hard-coded text "${literal}"`);
  }
}

/* External URLs ---------------------------------------------------------- */

const allowedHosts = ['www.w3.org'];
for (const file of textFiles) {
  const source = read(file);
  for (const match of source.matchAll(/https?:\/\/[^\s"'<>)]+/g)) {
    const url = match[0];
    let host = '';
    try { host = new URL(url).host; } catch { continue; }
    if (!allowedHosts.includes(host)) fail(`external: ${rel(file)} references ${url}`);
  }
}

/* Referenced assets, imports and precache ------------------------------- */

const index = read(join(PUBLIC, 'index.html'));
const manifest = JSON.parse(read(join(PUBLIC, 'manifest.webmanifest')));
const sw = read(join(PUBLIC, 'sw.js'));
const coreMatch = sw.match(/const CORE = \[([\s\S]*?)\];/);
if (!coreMatch) fail('sw: could not find CORE precache array');
const core = [...(coreMatch?.[1] || '').matchAll(/'([^']+)'/g)]
  .map((match) => match[1])
  .filter((entry) => entry !== './');
const coreSet = new Set(core);
if (coreSet.size !== core.length) fail('sw: duplicate entries in CORE');

const localRefs = new Set();
for (const match of index.matchAll(/(?:href|src)="\.\/([^"]+)"/g)) localRefs.add(match[1]);
for (const icon of manifest.icons || []) {
  if (icon.src?.startsWith('./')) localRefs.add(icon.src.slice(2));
}
localRefs.add('index.html');
localRefs.add('manifest.webmanifest');

for (const ref of localRefs) {
  if (!existsSync(join(PUBLIC, ref))) fail(`asset: ${ref} is referenced but missing`);
  if (!coreSet.has(`./${ref}`)) fail(`sw: ${ref} is referenced but not precached`);
}

for (const entry of core) {
  if (!existsSync(join(PUBLIC, entry))) fail(`sw: precached path ${entry} is missing`);
}

const moduleFiles = new Set();
const pending = [join(PUBLIC, 'js/app.js')];
while (pending.length) {
  const file = pending.pop();
  if (moduleFiles.has(file)) continue;
  moduleFiles.add(file);
  const source = read(file);
  for (const match of source.matchAll(/(?:from|import)\s*\(?\s*'([^']+)'/g)) {
    const spec = match[1];
    if (!spec.startsWith('.')) continue;
    const resolved = normalize(join(dirname(file), spec));
    if (!existsSync(resolved)) {
      fail(`import: ${rel(file)} imports missing ${spec}`);
      continue;
    }
    pending.push(resolved);
  }
}
for (const file of moduleFiles) {
  const ref = `./${rel(file)}`;
  if (!coreSet.has(ref)) fail(`sw: imported module ${ref} is not precached`);
}
notes.push(`imports: ${moduleFiles.size} modules reachable from app.js`);
notes.push(`precache: ${core.length + 1} paths, all present`);

/* Icon dimensions -------------------------------------------------------- */

function pngSize(file) {
  const buffer = readFileSync(file);
  const signature = buffer.subarray(0, 8).toString('hex');
  if (signature !== '89504e470d0a1a0a') return null;
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
}

const expectedIcons = {
  'icon-192.png': 192,
  'icon-512.png': 512,
  'icon-maskable-192.png': 192,
  'icon-maskable-512.png': 512,
  'apple-touch-icon.png': 180,
};
for (const [name, size] of Object.entries(expectedIcons)) {
  const file = join(PUBLIC, 'icons', name);
  if (!existsSync(file)) {
    fail(`icon: ${name} is missing`);
    continue;
  }
  const dimensions = pngSize(file);
  if (!dimensions || dimensions.width !== size || dimensions.height !== size) {
    fail(`icon: ${name} should be ${size}x${size}`);
  }
}
for (const purpose of ['any', 'maskable']) {
  for (const size of [192, 512]) {
    if (!(manifest.icons || []).some((icon) => icon.purpose === purpose && icon.sizes === `${size}x${size}`)) {
      fail(`manifest: missing ${purpose} ${size}x${size} icon`);
    }
  }
}
if (!existsSync(join(PUBLIC, 'icons/favicon.svg'))) fail('icon: favicon.svg is missing');

/* Report ----------------------------------------------------------------- */

for (const note of notes) console.log(`  ${note}`);
if (problems.length) {
  console.error(`\nAudit failed with ${problems.length} problem(s):`);
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exitCode = 1;
} else {
  console.log('\nAudit passed: i18n, help, glossary, safety, assets, precache and icons.');
}
