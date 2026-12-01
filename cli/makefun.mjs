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

const ROOT = process.cwd();
const ENTRY = path.join(ROOT, 'main.py');
const OUT = '/output/entry.txt';

function run(cmd, args) {
  const r = spawnSync(cmd, args, { stdio: 'inherit' });
  if (r.status !== 0) process.exit(r.status ?? 1);
}

function check() {
  // Run the program in a temp sandbox so /output is writable.
  const tmp = fs.mkdtempSync('/tmp/entry-');
  const outDir = path.join(tmp, 'output');
  fs.mkdirSync(outDir, { recursive: true });
  const code = spawnSync('python3', [ENTRY], { env: { ...process.env, OUTPUT_DIR: outDir } });
  if (code.status !== 0) { console.error('program failed'); process.exit(1); }
  const file = path.join(outDir, 'entry.txt');
  if (!fs.existsSync(file)) { console.error('no entry.txt'); process.exit(1); }
  const text = fs.readFileSync(file, 'utf8');
  const trimmed = text.replace(/\s+/g, '');
  if (text.length < 1 || text.length > 160) { console.error('length', text.length); process.exit(1); }
  if (trimmed.length === 0) { console.error('whitespace only'); process.exit(1); }
  console.log('Valid: 1');
  console.log('chars:', text.length);
}

function bundle() {
  const sessionsDir = path.join(ROOT, 'sessions');
  const out = path.join(ROOT, 'transcripts.tar.gz');
  const files = fs.readdirSync(sessionsDir).filter(f => f.endsWith('.json'));
  if (files.length === 0) { console.error('no sessions'); process.exit(1); }
  // tar the sessions directory
  execFileSync('tar', ['-czf', out, '-C', ROOT, 'sessions'], { stdio: 'inherit' });
  const sha = createHash('sha256').update(fs.readFileSync(out)).digest('hex');
  console.log('bundle:', out);
  console.log('sha256:', sha);
}

const cmd = process.argv[2];
if (cmd === 'check') check();
else if (cmd === 'bundle') bundle();
else { console.error('usage: makefun.mjs <check|bundle>'); process.exit(1); }
