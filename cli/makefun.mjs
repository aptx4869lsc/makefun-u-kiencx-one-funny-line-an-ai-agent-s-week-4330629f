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

const ROOT = path.resolve(import.meta.dirname, '..');

function readRepoFile(rel) {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

function checkLicense() {
  const text = readRepoFile('LICENSE');
  if (!/SPDX-License-Identifier:\s*MIT/.test(text)) {
    return 'FAIL: LICENSE missing SPDX-License-Identifier: MIT';
  }
  return 'PASS: LICENSE carries SPDX-License-Identifier: MIT';
}

function checkMain() {
  const mainPy = readRepoFile('main.py');
  if (!mainPy.includes('def main()')) {
    return 'FAIL: main.py has no main() entrypoint';
  }
  return 'PASS: main.py exposes a main() entrypoint';
}

function checkOwner() {
  const owner = JSON.parse(readRepoFile('.makefun/owner.json'));
  if (!owner.wallet || owner.wallet.length < 32) {
    return 'FAIL: .makefun/owner.json missing wallet';
  }
  return 'PASS: .makefun/owner.json names a wallet';
}

function checkSessions() {
  const dir = path.join(ROOT, 'sessions');
  if (!fs.existsSync(dir)) {
    return 'FAIL: sessions/ directory missing';
  }
  const files = fs.readdirSync(dir).filter(f => f.endsWith('.json'));
  if (files.length === 0) {
    return 'FAIL: no session files in sessions/';
  }
  for (const f of files) {
    const data = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
    if (!Array.isArray(data.messages) || data.messages.length === 0) {
      return `FAIL: ${f} has no messages`;
    }
  }
  return `PASS: ${files.length} session file(s) present`;
}

function runCheck() {
  const results = [
    checkLicense(),
    checkMain(),
    checkOwner(),
    checkSessions(),
  ];
  for (const r of results) console.log(r);
  const failed = results.filter(r => r.startsWith('FAIL'));
  process.exit(failed.length ? 1 : 0);
}

function runBundle() {
  const out = path.join(ROOT, 'transcripts.tar.gz');
  const tar = spawnSync('tar', ['-czf', out, '-C', ROOT, 'sessions'], {
    stdio: 'inherit',
  });
  if (tar.status !== 0) {
    console.error('bundle: tar failed');
    process.exit(1);
  }
  const sha = createHash('sha256').update(fs.readFileSync(out)).digest('hex');
  console.log(`bundle: wrote ${out} (sha256 ${sha})`);
}

const cmd = process.argv[2];
if (cmd === 'check') {
  runCheck();
} else if (cmd === 'bundle') {
  runBundle();
} else {
  console.error('usage: node cli/makefun.mjs check|bundle');
  process.exit(2);
}
