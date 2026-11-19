import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ENTRY = join(ROOT, 'src/worker/index.js');

function importsOf(source) {
  const specs = [];
  const staticPattern = /(?:import|export)\s+(?:[^'"]*?\sfrom\s*)?['"]([^'"]+)['"]/g;
  const dynamicPattern = /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g;
  for (const pattern of [staticPattern, dynamicPattern]) {
    for (const match of source.matchAll(pattern)) specs.push(match[1]);
  }
  return specs;
}

function walkWorkerImports() {
  const seen = new Set();
  const stack = [ENTRY];
  const edges = [];
  while (stack.length) {
    const file = stack.pop();
    if (seen.has(file)) continue;
    seen.add(file);
    const source = readFileSync(file, 'utf8');
    for (const spec of importsOf(source)) {
      edges.push({ from: relative(ROOT, file), spec });
      assert.ok(spec.startsWith('.'), `worker import "${spec}" in ${relative(ROOT, file)} must be relative`);
      assert.ok(!spec.startsWith('node:'), `worker import "${spec}" uses a Node-only built-in`);
      assert.ok(spec.endsWith('.js'), `worker import "${spec}" must use an explicit .js extension`);
      const target = resolve(dirname(file), spec);
      assert.ok(target.startsWith(ROOT + sep), `worker import "${spec}" escapes the repository`);
      assert.ok(existsSync(target), `worker import "${spec}" in ${relative(ROOT, file)} does not exist`);
      stack.push(target);
    }
  }
  return { files: seen, edges };
}

test('every Worker import is relative, explicit, case-exact and present', () => {
  const { files, edges } = walkWorkerImports();
  assert.ok(files.size >= 25, 'expected the whole Worker tree to be reachable');
  assert.ok(edges.length >= 25);
  for (const file of files) {
    const path = relative(ROOT, file).split(sep).join('/');
    assert.ok(path.startsWith('src/worker/') || path.startsWith('public/js/live/'),
      `unexpected Worker source location: ${path}`);
  }
});

test('the Wrangler config has a Worker entry, asset routing and a cron trigger', () => {
  const config = readFileSync(join(ROOT, 'wrangler.toml'), 'utf8');
  const active = config.split('\n')
    .map((line) => line.replace(/\s+#.*$/, '').trim())
    .filter((line) => line && !line.startsWith('#'));
  const text = active.join('\n');

  assert.match(text, /^main\s*=\s*"src\/worker\/index\.js"$/m);
  assert.match(text, /^\[assets\]$/m);
  assert.match(text, /^directory\s*=\s*"\.\/public"$/m);
  assert.match(text, /^binding\s*=\s*"ASSETS"$/m);
  assert.match(text, /^run_worker_first\s*=\s*\["\/api\/\*"\]$/m);
  assert.match(text, /^\[triggers\]$/m);
  assert.match(text, /^crons\s*=\s*\["\*\/5 \* \* \* \*"\]$/m);
  assert.match(text, /^compatibility_date\s*=\s*"\d{4}-\d{2}-\d{2}"$/m);

  const idLines = active.filter((line) => /^database_id\s*=/i.test(line));
  for (const line of idLines) {
    assert.doesNotMatch(line, /(<|>|placeholder|example|your[-_]|todo|0{8,}|x{4,})/i,
      `wrangler.toml contains a placeholder D1 database id: ${line}`);
  }
});
