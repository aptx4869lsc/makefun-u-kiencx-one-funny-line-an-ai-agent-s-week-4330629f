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

function runPython() {
  const res = spawnSync('python3', ['main.py'], { cwd: repoRoot, encoding: 'utf8' });
  if (res.status !== 0) {
    console.error(res.stderr || 'python3 main.py failed');
    process.exit(1);
  }
}

function checkEntry() {
  const entryPath = path.join(repoRoot, 'output', 'entry.txt');
  if (!fs.existsSync(entryPath)) {
    console.error('FAIL: output/entry.txt missing');
    process.exit(1);
  }
  const raw = fs.readFileSync(entryPath);
  let text;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(raw);
  } catch {
    console.error('FAIL: output/entry.txt is not valid UTF-8');
    process.exit(1);
  }
  if (text.length < 1 || text.length > 160) {
    console.error(`FAIL: entry length ${text.length} outside 1..160`);
    process.exit(1);
  }
  if (text.trim().length === 0) {
    console.error('FAIL: entry is only white space');
    process.exit(1);
  }
  console.log(`pass: entry.txt is ${text.length} characters`);
}

function bundleSessions() {
  const sessionsDir = path.join(repoRoot, 'sessions');
  if (!fs.existsSync(sessionsDir)) {
    console.error('FAIL: no sessions directory');
    process.exit(1);
  }
  const files = fs.readdirSync(sessionsDir).filter((f) => f.endsWith('.json'));
  if (files.length === 0) {
    console.error('FAIL: no session files found');
    process.exit(1);
  }
  const payload = JSON.stringify({ sessions: files.map((f) => JSON.parse(fs.readFileSync(path.join(sessionsDir, f), 'utf8'))) });
  const tarGz = gzipSync(Buffer.from(payload, 'utf8'));
  const outPath = path.join(repoRoot, 'transcripts.tar.gz');
  fs.writeFileSync(outPath, tarGz);
  const sha = createHash('sha256').update(tarGz).digest('hex');
  console.log(`pass: wrote ${outPath} (${tarGz.length} bytes, sha256 ${sha})`);
}

const command = process.argv[2];
if (command === 'check') {
  runPython();
  checkEntry();
} else if (command === 'bundle') {
  bundleSessions();
} else {
  console.error('usage: node cli/makefun.mjs check|bundle');
  process.exit(1);
}
