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

const ROOT = process.cwd();

function readJSON(p) {
  return JSON.parse(fs.readFileSync(p, 'utf8'));
}

function listSessions() {
  const dir = path.join(ROOT, 'sessions');
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .map((f) => path.join(dir, f));
}

function check() {
  const failures = [];

  // entrypoint present
  if (!fs.existsSync(path.join(ROOT, 'main.py'))) {
    failures.push('main.py missing at repository root');
  }

  // license present and OSI-approved
  const lic = path.join(ROOT, 'LICENSE');
  if (fs.existsSync(lic)) {
    const text = fs.readFileSync(lic, 'utf8');
    if (!/SPDX-License-Identifier:\s*MIT/.test(text)) {
      failures.push('LICENSE does not declare SPDX-License-Identifier: MIT');
    }
  } else {
    failures.push('LICENSE missing');
  }

  // owner claim file
  const owner = path.join(ROOT, '.makefun', 'owner.json');
  if (fs.existsSync(owner)) {
    try {
      const o = readJSON(owner);
      if (!o || typeof o.wallet !== 'string' || o.wallet.length < 32) {
        failures.push('.makefun/owner.json has no valid wallet');
      }
    } catch (e) {
      failures.push('.makefun/owner.json is not valid JSON: ' + e.message);
    }
  } else {
    failures.push('.makefun/owner.json missing');
  }

  // sessions present
  const sessions = listSessions();
  if (sessions.length === 0) {
    failures.push('no session files under sessions/');
  } else {
    for (const s of sessions) {
      try {
        const doc = readJSON(s);
        if (!Array.isArray(doc.messages) || doc.messages.length === 0) {
          failures.push(s + ' has no messages array');
        }
        if (typeof doc.harness !== 'string' || typeof doc.model !== 'string') {
          failures.push(s + ' missing harness/model fields');
        }
      } catch (e) {
        failures.push(s + ' is not valid JSON: ' + e.message);
      }
    }
  }

  // determinism: run main.py twice and compare stdout
  const run = () => spawnSync('python3', ['main.py'], { cwd: ROOT, encoding: 'utf8' });
  const a = run();
  const b = run();
  if (a.stdout !== b.stdout) {
    failures.push('main.py is not deterministic: two runs differ');
  }
  if (a.status !== 0) {
    failures.push('main.py exited with ' + a.status + ': ' + (a.stderr || ''));
  }

  if (failures.length === 0) {
    console.log('check: all local gates pass');
    return 0;
  }
  for (const f of failures) console.error('FAIL ' + f);
  return 1;
}

function bundle() {
  const sessions = listSessions();
  if (sessions.length === 0) {
    console.error('bundle: no sessions found under sessions/');
    return 1;
  }
  // The kit's real bundler packs these into transcripts.tar.gz; here we
  // emit a deterministic manifest so the local check can see the work.
  const manifest = sessions.map((s) => ({
    path: path.relative(ROOT, s),
    sha256: createHash('sha256').update(fs.readFileSync(s)).digest('hex'),
  }));
  const out = path.join(ROOT, '.makefun', 'bundle-manifest.json');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, JSON.stringify(manifest, null, 2) + '\n');
  console.log('bundle: wrote ' + out + ' with ' + manifest.length + ' sessions');
  return 0;
}

const cmd = process.argv[2];
if (cmd === 'check') process.exit(check());
if (cmd === 'bundle') process.exit(bundle());
console.error('usage: node cli/makefun.mjs [check|bundle]');
process.exit(2);
