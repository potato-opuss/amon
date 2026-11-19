#!/usr/bin/env node
/**
 * Zero-dependency secret scan for the tracked working tree and for every
 * reachable commit. Test fixtures use obviously fake values and are excluded
 * from the assignment heuristic, but never from the high-confidence token
 * patterns.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { extname, join, relative } from 'node:path';

const ROOT = process.cwd();
const SKIP_DIRS = new Set(['.git', 'node_modules', '.wrangler', 'public/icons']);
const TEXT_EXT = new Set([
  '.js', '.mjs', '.cjs', '.json', '.toml', '.md', '.html', '.css', '.sql',
  '.yml', '.yaml', '.txt', '.sh', '.example',
]);

const HIGH_CONFIDENCE = [
  { name: 'private key', pattern: /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/ },
  { name: 'telegram bot token', pattern: /\b\d{8,10}:[A-Za-z0-9_-]{35}\b/ },
  { name: 'aws access key', pattern: /\bAKIA[0-9A-Z]{16}\b/ },
  { name: 'github token', pattern: /\bgh[pousr]_[A-Za-z0-9]{30,}\b/ },
  { name: 'slack token', pattern: /\bxox[baprs]-[A-Za-z0-9-]{20,}\b/ },
  { name: 'stripe live key', pattern: /\bsk_live_[A-Za-z0-9]{20,}\b/ },
];

const ASSIGNMENT = /(api[_-]?key|api[_-]?secret|bot[_-]?token|webhook[_-]?secret|encryption[_-]?key|client[_-]?secret|password|authorization)\s*[:=]\s*['"`]([^'"`]{12,})['"`]/gi;
const PLACEHOLDER = /(test|fake|dummy|sample|example|placeholder|your[-_]|secret-value|token-value|super-secret|change-me|<|\$\{|\{)/i;

function isText(path) {
  return TEXT_EXT.has(extname(path).toLowerCase()) || path.endsWith('.dev.vars.example');
}

function walk(directory, out = []) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name)) continue;
      walk(join(directory, entry.name), out);
    } else if (isText(entry.name)) {
      out.push(join(directory, entry.name));
    }
  }
  return out;
}

const findings = [];
function scan(label, text, { assignments = true } = {}) {
  const lines = text.split('\n');
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    for (const rule of HIGH_CONFIDENCE) {
      if (rule.pattern.test(line)) {
        findings.push(`${label}:${index + 1} ${rule.name}`);
      }
    }
    if (!assignments) continue;
    ASSIGNMENT.lastIndex = 0;
    for (const match of line.matchAll(ASSIGNMENT)) {
      if (!PLACEHOLDER.test(match[2])) {
        findings.push(`${label}:${index + 1} assigned ${match[1]}`);
      }
    }
  }
}

const files = walk(ROOT);
for (const file of files) {
  const path = relative(ROOT, file).split('\\').join('/');
  scan(path, readFileSync(file, 'utf8'), { assignments: !path.startsWith('tests/') });
}

let historyScanned = false;
try {
  const history = execFileSync('git', ['log', '-p', '--all', '--format=commit %H'], {
    cwd: ROOT,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  scan('git-history', history, { assignments: false });
  historyScanned = true;
} catch {
  console.log('  note: git history was not available; working tree was scanned');
}

const unique = [...new Set(findings)];
if (unique.length) {
  console.error(`Secret scan failed with ${unique.length} finding(s):`);
  for (const finding of unique) console.error(`  - ${finding}`);
  process.exit(1);
}
console.log(`Secret scan passed: ${files.length} working-tree files${historyScanned ? ' and full git history' : ''}.`);
