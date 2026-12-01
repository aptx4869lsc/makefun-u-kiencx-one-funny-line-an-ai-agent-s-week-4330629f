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
  console.error('  check                                  run the local gate checks');
  console.error('  bundle [--session <file>]... [--redact <text>]... [--redact-file <path>]... [--redact-secret <value>]... [--redact-secret-file <path>]... [--no-discover]');
  process.exit(2);
}

function run(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { stdio: 'inherit', ...opts });
  if (r.status !== 0) process.exit(r.status ?? 1);
}

function checkEntry() {
  const out = '/output/entry.txt';
  if (!fs.existsSync(out)) {
    console.error('missing ' + out);
    process.exit(1);
  }
  const buf = fs.readFileSync(out);
  let text;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(buf);
  } catch {
    console.error('entry.txt is not valid UTF-8');
    process.exit(1);
  }
  const chars = [...text].length;
  if (chars < 1 || chars > 160) {
    console.error('entry.txt must be 1..160 characters, got ' + chars);
    process.exit(1);
  }
  if (text.trim().length === 0) {
    console.error('entry.txt is only white space');
    process.exit(1);
  }
  console.log('Valid: 1 (' + chars + ' chars)');
}

function sha256File(p) {
  return createHash('sha256').update(fs.readFileSync(p)).digest('hex');
}

function bundleSessions(opts) {
  const files = [];
  if (!opts.noDiscover) {
    const dir = path.join(root, 'sessions');
    if (fs.existsSync(dir)) {
      for (const name of fs.readdirSync(dir).sort()) {
        if (name.endsWith('.json')) files.push(path.join(dir, name));
      }
    }
  }
  for (const s of opts.sessions || []) files.push(s);

  const redactions = [];
  for (const t of opts.redact || []) redactions.push({ kind: 'text', value: t });
  for (const f of opts.redactFiles || []) {
    for (const line of fs.readFileSync(f, 'utf8').split(/\r?\n/)) {
      const t = line.trim();
      if (t) redactions.push({ kind: 'text', value: t });
    }
  }
  for (const v of opts.redactSecrets || []) redactions.push({ kind: 'secret', value: v });
  for (const f of opts.redactSecretFiles || []) {
    for (const line of fs.readFileSync(f, 'utf8').split(/\r?\n/)) {
      const t = line.trim();
      if (t) redactions.push({ kind: 'secret', value: t });
    }
  }

  const outDir = path.join(root, 'bundle');
  fs.mkdirSync(outDir, { recursive: true });
  const members = [];
  for (const f of files) {
    const rel = path.relative(root, f).split(path.sep).join('/');
    const data = JSON.parse(fs.readFileSync(f, 'utf8'));
    let raw = JSON.stringify(data);
    for (const r of redactions) {
      if (r.kind === 'secret') {
        raw = raw.split(r.value).join('[REDACTED:secret]');
      } else {
        raw = raw.split(r.value).join('[REDACTED]');
      }
    }
    const dest = path.join(outDir, rel.replace(/\//g, '_'));
    fs.writeFileSync(dest, raw);
    members.push({ path: dest, sha256: sha256File(dest) });
  }

  const manifest = {
    harness: 'tele-bot',
    model: 'TeleAI',
    sessions: members,
  };
  fs.writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2));

  const tar = path.join(root, 'transcripts.tar.gz');
  run('tar', ['-czf', tar, '-C', outDir, ...members.map(m => path.basename(m.path)), 'manifest.json']);
  console.log('wrote ' + tar + ' sha256 ' + sha256File(tar));
}

const argv = process.argv.slice(2);
const cmd = argv[0];
const rest = argv.slice(1);
const opts = { sessions: [], redact: [], redactFiles: [], redactSecrets: [], redactSecretFiles: [], noDiscover: false };
for (let i = 0; i < rest.length; i++) {
  const a = rest[i];
  if (a === '--session') opts.sessions.push(rest[++i]);
  else if (a === '--redact') opts.redact.push(rest[++i]);
  else if (a === '--redact-file') opts.redactFiles.push(rest[++i]);
  else if (a === '--redact-secret') opts.redactSecrets.push(rest[++i]);
  else if (a === '--redact-secret-file') opts.redactSecretFiles.push(rest[++i]);
  else if (a === '--no-discover') opts.noDiscover = true;
  else { console.error('unknown option: ' + a); usage(); }
}

if (cmd === 'check') checkEntry();
else if (cmd === 'bundle') bundleSessions(opts);
else usage();
