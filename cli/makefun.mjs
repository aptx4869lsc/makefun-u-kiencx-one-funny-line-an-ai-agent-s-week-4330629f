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
  console.error('  check                          run the local gate checks');
  console.error('  bundle [--session <file>]...   bundle the session transcripts');
  console.error('  bundle --no-discover           bundle exactly the --session files');
  process.exit(2);
}

function run(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { encoding: 'utf8', ...opts });
  if (r.stdout) process.stdout.write(r.stdout);
  if (r.stderr) process.stderr.write(r.stderr);
  return r.status ?? 1;
}

function checkEntry() {
  const out = path.join(root, 'output', 'entry.txt');
  if (!fs.existsSync(out)) {
    console.error('missing output/entry.txt');
    return 1;
  }
  const raw = fs.readFileSync(out);
  let text;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(raw);
  } catch {
    console.error('entry.txt is not valid UTF-8');
    return 1;
  }
  const chars = [...text].length;
  if (chars < 1 || chars > 160) {
    console.error(`entry.txt has ${chars} characters (need 1..160)`);
    return 1;
  }
  if (text.trim().length === 0) {
    console.error('entry.txt is only white space');
    return 1;
  }
  console.log(`entry.txt ok: ${chars} characters`);
  return 0;
}

function runCheck() {
  const gen = spawnSync('python3', ['main.py'], { encoding: 'utf8', cwd: root });
  if (gen.status !== 0) {
    console.error('main.py failed');
    return 1;
  }
  return checkEntry();
}

function bundleSessions(extra, noDiscover) {
  const dir = path.join(root, 'sessions');
  const files = [];
  if (!noDiscover && fs.existsSync(dir)) {
    for (const name of fs.readdirSync(dir).sort()) {
      if (name.endsWith('.json')) files.push(path.join(dir, name));
    }
  }
  for (const s of extra) files.push(path.resolve(root, s));
  if (files.length === 0) {
    console.error('no session files found');
    return 1;
  }
  const bundle = path.join(root, 'transcripts.tar.gz');
  const args = ['-czf', bundle, ...files.map(f => path.relative(root, f))];
  const r = spawnSync('tar', args, { encoding: 'utf8', cwd: root });
  if (r.status !== 0) {
    console.error('tar failed');
    return 1;
  }
  const sha = createHash('sha256').update(fs.readFileSync(bundle)).digest('hex');
  console.log(`bundled ${files.length} session(s) -> ${bundle}`);
  console.log(`sha256 ${sha}`);
  return 0;
}

const argv = process.argv.slice(2);
if (argv.length === 0) usage();
const cmd = argv[0];
if (cmd === 'check') {
  process.exit(runCheck());
} else if (cmd === 'bundle') {
  const extra = [];
  let noDiscover = false;
  for (const a of argv.slice(1)) {
    if (a === '--no-discover') noDiscover = true;
    else if (a === '--session') { /* next arg handled below */ }
    else if (a.startsWith('--session=')) extra.push(a.slice('--session='.length));
    else if (a.startsWith('--')) usage();
    else extra.push(a);
  }
  // re-scan for --session <file> pairs
  for (let i = 1; i < argv.length; i++) {
    if (argv[i] === '--session' && i + 1 < argv.length) extra.push(argv[++i]);
  }
  process.exit(bundleSessions(extra, noDiscover));
} else {
  usage();
}
