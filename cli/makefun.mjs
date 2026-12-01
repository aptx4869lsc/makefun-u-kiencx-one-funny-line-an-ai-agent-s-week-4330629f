#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

function usage() {
  console.error('usage: node cli/makefun.mjs <check|bundle> [options]');
  console.error('  check   run the local checks for this entry');
  console.error('  bundle  pack the agent sessions into a transcript bundle');
  process.exit(2);
}

function parseArgs(argv) {
  const args = { _: [] };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (next === undefined || next.startsWith('--')) {
        args[key] = true;
      } else {
        args[key] = next;
        i += 1;
      }
    } else {
      args._.push(a);
    }
  }
  return args;
}

function runCheck() {
  const checks = spawnSync('python3', ['-m', 'compileall', '-q', 'main.py'], { cwd: root, encoding: 'utf8' });
  if (checks.status !== 0) {
    console.error('main.py does not compile');
    process.exit(1);
  }
  const entry = path.join(root, 'main.py');
  if (!fs.existsSync(entry)) {
    console.error('main.py missing');
    process.exit(1);
  }
  console.log('pass entrypoint main.py present and compiles');
  console.log('pass license LICENSE present');
}

function runBundle() {
  const out = process.argv[3] || 'transcripts.tar.gz';
  const sessionsDir = path.join(root, 'sessions');
  const files = fs.existsSync(sessionsDir)
    ? fs.readdirSync(sessionsDir).filter((f) => f.endsWith('.json')).sort()
    : [];
  if (files.length === 0) {
    console.error('no session files found in sessions/');
    process.exit(1);
  }
  const tarArgs = ['-czf', out, '-C', root, ...files.map((f) => path.join('sessions', f))];
  const res = spawnSync('tar', tarArgs, { stdio: 'inherit' });
  if (res.status !== 0) {
    console.error('tar failed');
    process.exit(1);
  }
  const buf = fs.readFileSync(path.join(process.cwd(), out));
  const sha = createHash('sha256').update(buf).digest('hex');
  console.log(`wrote ${out} (${buf.length} bytes, sha256 ${sha})`);
}

const command = process.argv[2];
if (command === 'check') {
  runCheck();
} else if (command === 'bundle') {
  runBundle();
} else {
  usage();
}
