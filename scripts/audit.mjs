import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, normalize, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { computeBuild, readCore } from './sw-build.mjs';
import { tr } from '../public/js/locales/tr.js';
import { en } from '../public/js/locales/en.js';
import { helpTr, helpUiTr } from '../public/js/locales/help.tr.js';
import { helpEn, helpUiEn } from '../public/js/locales/help.en.js';
import { glossaryTr } from '../public/js/locales/glossary.tr.js';
import { glossaryEn } from '../public/js/locales/glossary.en.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = join(ROOT, 'public');
const SRC = join(ROOT, 'src');
const MIGRATIONS = join(ROOT, 'migrations');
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
const workerFiles = walk(SRC).filter((file) => file.endsWith('.js'));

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

/* Live-mode parity and help ---------------------------------------------- */

const trLive = trKeys.filter((key) => key.startsWith('live.'));
const enLive = enKeys.filter((key) => key.startsWith('live.'));
if (!trLive.length) fail('live i18n: no live.* keys found');
if (trLive.join('|') !== enLive.join('|')) {
  fail(`live i18n: TR has ${trLive.length} keys but EN has ${enLive.length}`);
} else {
  notes.push(`live i18n: ${trLive.length} live.* keys mirrored in TR and EN`);
}

const liveHelpIds = [
  'loginCode', 'sellerId', 'storeName', 'apiKey', 'apiSecret', 'environment',
  'quietStart', 'quietEnd', 'cost', 'shipping', 'ad', 'other', 'stock', 'lowStockAt',
];
for (const id of liveHelpIds) {
  if (!helpTr[id]) fail(`live help: no TR entry for "${id}"`);
  if (!helpEn[id]) fail(`live help: no EN entry for "${id}"`);
}
notes.push(`live help: ${liveHelpIds.length} live inputs covered in both languages`);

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

/* Worker logging --------------------------------------------------------- */

const allowedConsole = new Set([
  "console.error('api_error', error?.name || 'Error');",
  "console.error('scheduled_error', error?.name || 'Error');",
  "console.error('telegram_update_failed');",
]);
for (const file of workerFiles) {
  const path = relative(ROOT, file).split('\\').join('/');
  for (const line of read(file).split('\n')) {
    if (!line.includes('console.')) continue;
    if (!allowedConsole.has(line.trim())) {
      fail(`logging: ${path} has an unapproved console call: ${line.trim()}`);
    }
  }
}
notes.push(`logging: ${workerFiles.length} Worker files use only no-payload console calls`);

/* Worker imports --------------------------------------------------------- */

const workerEntry = join(SRC, 'worker/index.js');
const workerSeen = new Set();
const workerStack = [workerEntry];
while (workerStack.length) {
  const file = workerStack.pop();
  if (workerSeen.has(file)) continue;
  workerSeen.add(file);
  const path = relative(ROOT, file).split('\\').join('/');
  const source = read(file);
  for (const match of source.matchAll(/(?:import|export)\s+(?:[^'"]*?\sfrom\s*)?['"]([^'"]+)['"]|import\s*\(\s*['"]([^'"]+)['"]\s*\)/g)) {
    const spec = match[1] || match[2];
    if (!spec) continue;
    if (!spec.startsWith('.')) {
      fail(`worker import: ${path} uses non-relative or Node-only import "${spec}"`);
      continue;
    }
    if (!spec.endsWith('.js')) fail(`worker import: ${path} lacks an explicit .js extension: ${spec}`);
    const resolved = normalize(join(dirname(file), spec));
    if (!existsSync(resolved)) {
      fail(`worker import: ${path} imports missing ${spec}`);
      continue;
    }
    workerStack.push(resolved);
  }
}
notes.push(`worker imports: ${workerSeen.size} modules reachable from src/worker/index.js`);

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
  if (/fetch\s*\(\s*[`'"](?:https?:)?\/\//.test(source)) {
    const literal = source.match(/fetch\s*\(\s*[`'"]([^`'"]+)/)?.[1] || '';
    if (!literal.startsWith('/')) fail(`external: ${rel(file)} fetches a non-relative URL`);
  }
}

const workerHosts = new Set(['api.telegram.org', 'apigw.trendyol.com', 'stageapigw.trendyol.com']);
for (const file of workerFiles) {
  const path = relative(ROOT, file).split('\\').join('/');
  const source = read(file);
  for (const match of source.matchAll(/https?:\/\/[^\s"'<>)]+/g)) {
    const url = match[0];
    if (url.includes('${')) continue;
    let host = '';
    try { host = new URL(url).host; } catch { continue; }
    if (!workerHosts.has(host)) fail(`external: ${path} references ${url}`);
  }
  if (/[^:]\/\/[a-z0-9.-]+\.[a-z]{2,}/i.test(source) && path.endsWith('client.js')) {
    fail(`external: ${path} must not contain a protocol-relative URL`);
  }
}

const clientSource = read(join(SRC, 'worker/marketplaces/client.js'));
const hostMatch = clientSource.match(/const ALLOWED_HOSTS = new Set\(\[([\s\S]*?)\]\)/);
const hostList = [...(hostMatch?.[1] || '').matchAll(/'([^']+)'/g)].map((match) => match[1]).sort();
const expectedHosts = ['apigw.trendyol.com', 'stageapigw.trendyol.com'].sort();
if (hostList.join('|') !== expectedHosts.join('|')) {
  fail(`marketplace: host allowlist is ${hostList.join(', ') || 'missing'}`);
}
if (!/method:\s*'GET'/.test(clientSource)) fail('marketplace: requests are not pinned to GET');
if (!/redirect:\s*'manual'/.test(clientSource)) fail('marketplace: redirects are not disabled');
notes.push('marketplace: GET-only, exact host allowlist, redirects disabled');

/* Referenced assets, imports and precache ------------------------------- */

const index = read(join(PUBLIC, 'index.html'));
const manifest = JSON.parse(read(join(PUBLIC, 'manifest.webmanifest')));
const sw = read(join(PUBLIC, 'sw.js'));
const core = readCore(sw);
const coreSet = new Set(core);
if (coreSet.size !== core.length) fail('sw: duplicate entries in CORE');

const versionMatch = sw.match(/const VERSION = '([^']+)';/);
if (!versionMatch || !/^\d+\.\d+\.\d+$/.test(versionMatch[1])) {
  fail('sw: VERSION must be a numeric semver string');
}
const buildMatch = sw.match(/const BUILD = '([^']+)';/);
if (!buildMatch) {
  fail('sw: BUILD hash is missing');
} else {
  try {
    const expected = computeBuild(core);
    if (buildMatch[1] !== expected) {
      fail(`sw: BUILD is stale (${buildMatch[1]} != ${expected}); run npm run sw:hash`);
    }
  } catch (error) {
    fail(error.message);
  }
}
notes.push(`service worker: v${versionMatch?.[1] || '?'} with a verified build hash`);

/* Wrangler configuration -------------------------------------------------- */

const wrangler = read(join(ROOT, 'wrangler.toml'));
const activeConfig = wrangler.split('\n')
  .map((line) => line.replace(/\s+#.*$/, '').trim())
  .filter((line) => line && !line.startsWith('#'))
  .join('\n');
if (!/^main\s*=\s*"src\/worker\/index\.js"$/m.test(activeConfig)) fail('wrangler: main Worker entry is missing');
if (!/^\[assets\]$/m.test(activeConfig)) fail('wrangler: [assets] section is missing');
if (!/^directory\s*=\s*"\.\/public"$/m.test(activeConfig)) fail('wrangler: assets directory must be ./public');
if (!/^binding\s*=\s*"ASSETS"$/m.test(activeConfig)) fail('wrangler: ASSETS binding is missing');
if (!/^run_worker_first\s*=\s*\["\/api\/\*"\]$/m.test(activeConfig)) fail('wrangler: Worker must run first for /api/*');
if (!/^\[triggers\]$/m.test(activeConfig) || !/^crons\s*=\s*\["\*\/5 \* \* \* \*"\]$/m.test(activeConfig)) {
  fail('wrangler: five-minute cron trigger is missing');
}
if (!/^compatibility_date\s*=\s*"\d{4}-\d{2}-\d{2}"$/m.test(activeConfig)) fail('wrangler: compatibility_date is missing');
for (const line of activeConfig.split('\n').filter((entry) => /^database_id\s*=/i.test(entry))) {
  if (/(<|>|placeholder|example|your[-_]|todo|0{8,}|x{4,})/i.test(line)) {
    fail(`wrangler: placeholder D1 database id: ${line}`);
  }
}
notes.push('wrangler: Worker entry, ASSETS routing, cron and no placeholder D1 id');

/* Migrations -------------------------------------------------------------- */

const migrationFiles = readdirSync(MIGRATIONS).filter((name) => name.endsWith('.sql')).sort();
if (!migrationFiles.length) fail('migrations: no SQL files found');
migrationFiles.forEach((name, index) => {
  const expected = String(index + 1).padStart(4, '0');
  const match = name.match(/^(\d{4})_[a-z0-9_]+\.sql$/);
  if (!match) fail(`migrations: ${name} is not named NNNN_name.sql`);
  else if (match[1] !== expected) fail(`migrations: expected ${expected}_*.sql, found ${name}`);
});
try {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON');
  for (const name of migrationFiles) db.exec(read(join(MIGRATIONS, name)));
  const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all()
    .map((row) => row.name);
  for (const table of ['users', 'sessions', 'stores', 'orders', 'order_lines', 'sync_state', 'notifications']) {
    if (!tables.includes(table)) fail(`migrations: ${table} was not created`);
  }
  db.close();
  notes.push(`migrations: ${migrationFiles.length} file(s) apply cleanly to an empty database`);
} catch (error) {
  fail(`migrations: ${error.message}`);
}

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
  console.log('\nAudit passed: i18n, live parity, help, glossary, safety, logging, Worker imports, marketplace allowlist, migrations, Wrangler config, assets, precache, service-worker build and icons.');
}
