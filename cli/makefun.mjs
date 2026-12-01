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
  console.error('  check   run the local competition checks');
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
  const result = spawnSync('python3', ['-m', 'compileall', '-q', 'main.py'], { cwd: root, encoding: 'utf8' });
  if (result.status !== 0) {
    console.error('main.py does not compile');
    process.exit(1);
  }
  const out = '/output/entry.txt';
  fs.mkdirSync('/output', { recursive: true });
  spawnSync('python3', [path.join(root, 'main.py')], { cwd: root, encoding: 'utf8' });
  const text = fs.readFileSync(out, 'utf8');
  const chars = Array.from(text).length;
  const ok = chars >= 1 && chars <= 160 && text.trim().length > 0;
  console.log('entry.txt chars=' + chars + ' valid=' + (ok ? 1 : 0));
  process.exit(ok ? 0 : 1);
}

function bundleSessions() {
  const sessionsDir = path.join(root, 'sessions');
  const files = fs.existsSync(sessionsDir)
    ? fs.readdirSync(sessionsDir).filter((f) => f.endsWith('.json')).sort()
    : [];
  if (files.length === 0) {
    console.error('no session files found under sessions/');
    process.exit(1);
  }
  const manifest = files.map((f) => ({ session: f, sha256: createHash('sha256').update(fs.readFileSync(path.join(sessionsDir, f))).digest('hex') }));
  fs.writeFileSync(path.join(root, 'bundle-manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  console.log('bundled ' + files.length + ' session files');
}

const args = parseArgs(process.argv.slice(2));
const command = args._[0];
if (command === 'check') {
  runCheck();
} else if (command === 'bundle') {
  bundleSessions();
} else {
  usage();
}
