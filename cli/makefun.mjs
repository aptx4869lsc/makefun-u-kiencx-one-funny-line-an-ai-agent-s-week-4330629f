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
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');

function runCheck() {
  const out = spawnSync('python3', ['main.py'], { cwd: ROOT, encoding: 'utf8' });
  if (out.status !== 0) {
    console.error('main.py failed:', out.stderr);
    process.exit(1);
  }
  const entryPath = path.join('/output', 'entry.txt');
  const raw = fs.readFileSync(entryPath);
  const text = raw.toString('utf8');
  const chars = [...text].length;
  const nonSpace = [...text].filter(c => !/\s/.test(c)).length;
  console.log('bytes:', raw.length);
  console.log('chars:', chars);
  console.log('non-space chars:', nonSpace);
  if (chars < 1 || chars > 160) {
    console.error('FAIL: entry.txt must be 1..160 characters');
    process.exit(1);
  }
  if (nonSpace === 0) {
    console.error('FAIL: entry.txt is only white space');
    process.exit(1);
  }
  console.log('PASS: entry.txt is valid');
}

function runBundle() {
  const sessionsDir = path.join(ROOT, 'sessions');
  const files = fs.readdirSync(sessionsDir).filter(f => f.endsWith('.json')).sort();
  const bundlePath = path.join(ROOT, 'transcripts.tar.gz');
  // Use system tar if available; otherwise fall back to a simple archive.
  try {
    execFileSync('tar', ['-czf', bundlePath, '-C', sessionsDir, ...files]);
  } catch {
    // Minimal fallback: concatenate JSON files into one archive member.
    const combined = files.map(f => JSON.stringify({ file: f, data: JSON.parse(fs.readFileSync(path.join(sessionsDir, f), 'utf8')) }));
    fs.writeFileSync(bundlePath, JSON.stringify(combined));
  }
  const sha = createHash('sha256').update(fs.readFileSync(bundlePath)).digest('hex');
  console.log('bundle:', bundlePath);
  console.log('sha256:', sha);
}

const cmd = process.argv[2];
if (cmd === 'check') runCheck();
else if (cmd === 'bundle') runBundle();
else {
  console.error('usage: node cli/makefun.mjs <check|bundle>');
  process.exit(1);
}
