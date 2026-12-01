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
  process.exit(2);
}

function readStdin() {
  try {
    return fs.readFileSync(0, 'utf8');
  } catch {
    return '';
  }
}

function runCheck() {
  const outDir = path.join(root, 'output');
  fs.mkdirSync(outDir, { recursive: true });
  const res = spawnSync('python3', [path.join(root, 'main.py')], {
    cwd: root,
    encoding: 'utf8',
    env: { ...process.env, OUTPUT_DIR: outDir },
  });
  if (res.status !== 0) {
    console.error('main.py failed:', res.stderr);
    process.exit(1);
  }
  const entryPath = path.join(outDir, 'entry.txt');
  if (!fs.existsSync(entryPath)) {
    console.error('missing /output/entry.txt');
    process.exit(1);
  }
  const raw = fs.readFileSync(entryPath);
  const text = raw.toString('utf8');
  let chars = 0;
  for (const _ of text) chars += 1;
  const valid = chars >= 1 && chars <= 160 && text.trim().length > 0;
  console.log(JSON.stringify({ valid, chars, bytes: raw.length }));
  process.exit(valid ? 0 : 1);
}

function runBundle(rest) {
  const out = path.join(root, 'transcripts.tar.gz');
  const entries = [];
  for (let i = 0; i < rest.length; i++) {
    if (rest[i] === '--session') {
      const p = rest[i + 1];
      if (!p || !fs.existsSync(p)) { console.error('missing session file:', p); process.exit(2); }
      entries.push(p);
      i++;
    } else if (rest[i] === '--redact') {
      i++;
    } else if (rest[i] === '--redact-file') {
      i++;
    } else if (rest[i] === '--redact-secret') {
      i++;
    } else if (rest[i] === '--redact-secret-file') {
      i++;
    } else if (rest[i] === '--no-discover') {
      continue;
    } else {
      console.error('unknown bundle option:', rest[i]);
      usage();
    }
  }
  if (entries.length === 0) {
    const sessDir = path.join(root, 'sessions');
    if (fs.existsSync(sessDir)) {
      for (const name of fs.readdirSync(sessDir).sort()) {
        entries.push(path.join(sessDir, name));
      }
    }
  }
  if (entries.length === 0) {
    console.error('no session files found');
    process.exit(2);
  }
  const tmp = path.join(root, '.bundle-tmp');
  fs.rmSync(tmp, { recursive: true, force: true });
  fs.mkdirSync(tmp, { recursive: true });
  for (const f of entries) {
    fs.copyFileSync(f, path.join(tmp, path.basename(f)));
  }
  const res = spawnSync('tar', ['-czf', out, '-C', tmp, ...entries.map((f) => path.basename(f))], { stdio: 'inherit' });
  if (res.status !== 0) process.exit(res.status || 1);
  const sha = createHash('sha256').update(fs.readFileSync(out)).digest('hex');
  console.log(JSON.stringify({ bundle: out, sha256: sha, sessions: entries.length }));
}

const [cmd, ...rest] = process.argv.slice(2);
if (cmd === 'check') runCheck();
else if (cmd === 'bundle') runBundle(rest);
else usage();
