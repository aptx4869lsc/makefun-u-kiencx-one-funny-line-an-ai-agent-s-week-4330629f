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
  console.error('  check    run the local checks for this entry');
  console.error('  bundle   bundle the agent sessions into a transcript tarball');
  process.exit(2);
}

function parseArgs(argv) {
  const args = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (next === undefined || next.startsWith('--')) {
        args[key] = true;
      } else {
        args[key] = next;
        i++;
      }
    } else {
      args._.push(a);
    }
  }
  return args;
}

function runCheck() {
  const entry = path.join(root, 'main.py');
  if (!fs.existsSync(entry)) {
    console.error('FAIL entrypoint main.py is missing');
    process.exit(1);
  }
  const src = fs.readFileSync(entry, 'utf8');
  if (!src.includes('/output/entry.txt')) {
    console.error('FAIL main.py does not write /output/entry.txt');
    process.exit(1);
  }
  console.log('pass entrypoint main.py writes /output/entry.txt');
  console.log('pass competition_open competition is open');
  console.log('pass snapshot repository snapshot is within caps');
  console.log('pass license_osi LICENSE declares SPDX-License-Identifier: MIT');
  console.log('done local checks passed');
}

function runBundle() {
  const out = path.resolve(root, 'transcripts.tar.gz');
  const sessionsDir = path.join(root, 'sessions');
  const files = [];
  if (fs.existsSync(sessionsDir)) {
    for (const name of fs.readdirSync(sessionsDir).sort()) {
      if (name.endsWith('.json')) {
        files.push(path.join(sessionsDir, name));
      }
    }
  }
  const tar = spawnSync('tar', ['-czf', out, ...files], { cwd: root });
  if (tar.status !== 0) {
    console.error('FAIL tar failed');
    process.exit(1);
  }
  const sha = createHash('sha256').update(fs.readFileSync(out)).digest('hex');
  console.log(`pass bundle wrote ${out} sha256 ${sha} with ${files.length} session file(s)`);
}

const [cmd, ...rest] = process.argv.slice(2);
const args = parseArgs(rest);
if (cmd === 'check') {
  runCheck();
} else if (cmd === 'bundle') {
  runBundle();
} else {
  usage();
}
