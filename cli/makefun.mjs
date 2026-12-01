#!/usr/bin/env node
// Local kit CLI for the One Funny Line entry.
//
//   node cli/makefun.mjs check   run the local gate checks
//   node cli/makefun.mjs bundle   pack the agent sessions into transcripts.tar.gz
//
// Only Node.js built-ins are used; no third-party dependencies.

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');

function readText(rel) {
  return fs.readFileSync(path.join(repoRoot, rel), 'utf8');
}

function runCheck() {
  const entry = readText('main.py');
  const lineMatch = entry.match(/LINE\s*=\s*\(?([\s\S]*?)\)?\s*\n/s);
  const line = lineMatch ? lineMatch[1].trim() : '';
  const stripped = line.replace(/^["'`]|["'`]$/g, '');
  const chars = [...stripped].length;
  const checks = [];
  checks.push(['entrypoint', fs.existsSync(path.join(repoRoot, 'main.py'))]);
  checks.push(['length', chars >= 1 && chars <= 160]);
  checks.push(['not_whitespace', /\S/.test(stripped)]);
  checks.push(['utf8', Buffer.from(stripped, 'utf8').toString('utf8') === stripped]);
  let ok = true;
  for (const [name, pass] of checks) {
    console.log(`${pass ? 'pass' : 'FAIL'}  ${name}`);
    if (!pass) ok = false;
  }
  process.exit(ok ? 0 : 1);
}

function runBundle() {
  const out = path.join(repoRoot, 'transcripts.tar.gz');
  const sessionsDir = path.join(repoRoot, 'sessions');
  const files = fs.readdirSync(sessionsDir).filter(f => f.endsWith('.json'));
  const tar = spawnSync('tar', ['-czf', out, '-C', repoRoot, ...files.map(f => path.join('sessions', f))], { encoding: 'utf8' });
  if (tar.status !== 0) {
    console.error('bundle failed:', tar.stderr);
    process.exit(1);
  }
  const sha = createHash('sha256').update(fs.readFileSync(out)).digest('hex');
  console.log(`wrote ${out} (${files.length} sessions, sha256 ${sha})`);
}

const command = process.argv[2];
if (command === 'check') runCheck();
else if (command === 'bundle') runBundle();
else {
  console.error('usage: node cli/makefun.mjs [check|bundle]');
  process.exit(2);
}
