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
import { gzipSync } from 'node:zlib';

const repoRoot = process.cwd();

function run(cmd, args, opts = {}) {
  const res = spawnSync(cmd, args, { encoding: 'utf8', ...opts });
  return res;
}

function check() {
  const res = run('python3', ['main.py']);
  if (res.status !== 0) {
    console.error(res.stderr || res.stdout);
    process.exit(1);
  }
  const entryPath = path.join('/output', 'entry.txt');
  const raw = fs.readFileSync(entryPath);
  const text = raw.toString('utf8');
  const trimmed = text.trim();
  const ok = trimmed.length >= 1 && trimmed.length <= 160;
  console.log(ok ? 'pass gate' : 'FAIL gate');
  process.exit(ok ? 0 : 1);
}

function bundle() {
  const sessionsDir = path.join(repoRoot, 'sessions');
  const files = fs.readdirSync(sessionsDir).filter(f => f.endsWith('.json'));
  const payload = JSON.stringify({ sessions: files.map(f => JSON.parse(fs.readFileSync(path.join(sessionsDir, f), 'utf8'))) });
  const tarName = 'transcripts.tar.gz';
  fs.writeFileSync(tarName, gzipSync(Buffer.from(payload, 'utf8')));
  console.log('wrote ' + tarName);
}

const cmd = process.argv[2];
if (cmd === 'check') check();
else if (cmd === 'bundle') bundle();
else {
  console.error('usage: node cli/makefun.mjs [check|bundle]');
  process.exit(2);
}
