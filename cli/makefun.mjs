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
  console.error('  bundle  bundle the agent sessions into a transcript archive');
  process.exit(2);
}

function parseArgs(argv) {
  const opts = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (next === undefined || next.startsWith('--')) {
        opts[key] = true;
      } else {
        opts[key] = next;
        i++;
      }
    } else {
      opts._.push(a);
    }
  }
  return opts;
}

function runCheck(opts) {
  const entryDir = opts.repo ? path.resolve(root, opts.repo) : root;
  if (!fs.existsSync(entryDir)) {
    console.error('entry directory not found: ' + entryDir);
    process.exit(1);
  }
  const mainPy = path.join(entryDir, 'main.py');
  if (!fs.existsSync(mainPy)) {
    console.error('FAIL entrypoint: main.py missing at the root');
    process.exit(1);
  }
  const outDir = path.join(entryDir, 'output');
  fs.mkdirSync(outDir, { recursive: true });
  const r = spawnSync('python3', [mainPy], { cwd: entryDir, encoding: 'utf8' });
  if (r.status !== 0) {
    console.error('FAIL program: python3 main.py exited ' + r.status);
    process.stderr.write(r.stderr || '');
    process.exit(1);
  }
  const entryFile = path.join(outDir, 'entry.txt');
  if (!fs.existsSync(entryFile)) {
    console.error('FAIL gate: /output/entry.txt was not written');
    process.exit(1);
  }
  const raw = fs.readFileSync(entryFile);
  let text;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(raw);
  } catch {
    console.error('FAIL gate: entry.txt is not valid UTF-8');
    process.exit(1);
  }
  const chars = Array.from(text).length;
  if (chars < 1 || chars > 160) {
    console.error('FAIL gate: entry.txt has ' + chars + ' characters (need 1..160)');
    process.exit(1);
  }
  if (text.trim().length === 0) {
    console.error('FAIL gate: entry.txt is only white space');
    process.exit(1);
  }
  console.log('pass gate: entry.txt is ' + chars + ' characters, valid UTF-8, not only white space');
  console.log('pass entrypoint: main.py at the root runs under python3');
  console.log('entry text: ' + text);
}

function bundleSessions(opts) {
  const sessionsDir = path.join(root, 'sessions');
  const out = opts.out || 'transcripts.tar.gz';
  const files = [];
  if (fs.existsSync(sessionsDir)) {
    for (const name of fs.readdirSync(sessionsDir).sort()) {
      if (name.endsWith('.json')) files.push(path.join(sessionsDir, name));
    }
  }
  for (const extra of opts.session ? String(opts.session).split(',') : []) {
    const p = extra.trim();
    if (p && fs.existsSync(p)) files.push(path.resolve(p));
  }
  if (files.length === 0) {
    console.error('no session files found; pass --session <file> with your harness export');
    process.exit(1);
  }
  const tar = spawnSync('tar', ['-czf', out, ...files.map((f) => path.basename(f))], {
    cwd: path.dirname(files[0]),
    encoding: 'utf8',
  });
  if (tar.status !== 0) {
    console.error('FAIL bundle: tar exited ' + tar.status);
    process.stderr.write(tar.stderr || '');
    process.exit(1);
  }
  const sha = createHash('sha256').update(fs.readFileSync(out)).digest('hex');
  console.log('bundled ' + files.length + ' session(s) into ' + out + ' sha256 ' + sha);
}

const [cmd, ...rest] = process.argv.slice(2);
const opts = parseArgs(rest);
if (cmd === 'check') runCheck(opts);
else if (cmd === 'bundle') bundleSessions(opts);
else usage();
