#!/usr/bin/env node
/**
 * Stamp public/sw.js with a hash of the exact precached bytes and bump the
 * patch version when the hash changes. Run after editing any precached file:
 *
 *   npm run sw:hash
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { computeBuild, readCore, SW_PATH } from './sw-build.mjs';

const source = readFileSync(SW_PATH, 'utf8');
const versionMatch = source.match(/const VERSION = '([^']+)';/);
if (!versionMatch) throw new Error('sw: could not find VERSION');
const currentVersion = versionMatch[1];
const buildMatch = source.match(/const BUILD = '([^']+)';/);
if (!buildMatch) throw new Error('sw: could not find BUILD');
const currentBuild = buildMatch[1];

const build = computeBuild(readCore(source));
let nextVersion = currentVersion;
if (build !== currentBuild) {
  const parts = currentVersion.split('.').map(Number);
  if (parts.length !== 3 || parts.some((part) => !Number.isInteger(part))) {
    throw new Error(`sw: VERSION must be numeric semver, got ${currentVersion}`);
  }
  parts[2] += 1;
  nextVersion = parts.join('.');
}

if (nextVersion === currentVersion && build === currentBuild) {
  console.log(`sw: ${currentVersion} / ${build} is already current.`);
} else {
  const next = source
    .replace(/const VERSION = '[^']+';/, `const VERSION = '${nextVersion}';`)
    .replace(/const BUILD = '[^']+';/, `const BUILD = '${build}';`);
  writeFileSync(SW_PATH, next);
  console.log(`sw: ${currentVersion} -> ${nextVersion}, build ${build}`);
}
