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
  console.error('  check                          run the local checks on this repo');
  console.error('  bundle [--session <file>]...   bundle the transcripts');
  console.error('  bundle --no-discover           bundle only the sessions named');
  console.error('  bundle --redact <text>         redact a personal detail (repeatable)');
  console.error('  bundle --redact-file <path>    file with one personal detail per line');
  console.error('  bundle --redact-secret <value> redact an exact secret value (repeatable)');
  console.error('  bundle --redact-secret-file <path> file with one secret per line');
  process.exit(2);
}

function parseArgs(argv) {
  const opts = { _: [], redact: [], redactFile: [], redactSecret: [], redactSecretFile: [], session: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--no-discover') { opts.noDiscover = true; continue; }
    if (a === '--redact') { opts.redact.push(argv[++i]); continue; }
    if (a === '--redact-file') { opts.redactFile.push(argv[++i]); continue; }
    if (a === '--redact-secret') { opts.redactSecret.push(argv[++i]); continue; }
    if (a === '--redact-secret-file') { opts.redactSecretFile.push(argv[++i]); continue; }
    if (a === '--session') { opts.session.push(argv[++i]); continue; }
    if (a.startsWith('--')) usage();
    opts._.push(a);
  }
  return opts;
}

function readRedactions(opts) {
  const terms = [];
  for (const t of opts.redact) terms.push({ text: t, secret: false });
  for (const f of opts.redactFile) {
    const p = path.resolve(f);
    if (!fs.existsSync(p)) { console.error(`redact file not found: ${f}`); process.exit(1); }
    for (const line of fs.readFileSync(p, 'utf8').split(/\r?\n/)) {
      const t = line.trim();
      if (t) terms.push({ text: t, secret: false });
    }
  }
  for (const s of opts.redactSecret) terms.push({ text: s, secret: true });
  for (const f of opts.redactSecretFile) {
    const p = path.resolve(f);
    if (!fs.existsSync(p)) { console.error(`secret file not found: ${f}`); process.exit(1); }
    for (const line of fs.readFileSync(p, 'utf8').split(/\r?\n/)) {
      const t = line.trim();
      if (t) terms.push({ text: t, secret: true });
    }
  }
  return terms;
}

function redactText(text, terms) {
  let out = text;
  for (const { text: term, secret } of terms) {
    if (!term) continue;
    if (secret) {
      const variants = [
        term,
        encodeURIComponent(term),
        JSON.stringify(term).slice(1, -1),
        Buffer.from(term, 'utf8').toString('base64'),
      ];
      for (const v of variants) {
        out = out.split(v).join('[REDACTED:secret]');
      }
    } else {
      out = out.split(term).join('[REDACTED]');
    }
  }
  return out;
}

function stripAuto(text) {
  return text
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[REDACTED:email]')
    .replace(/(?:\/Users\/|\/home\/)[A-Za-z0-9._-]+/g, '[REDACTED:home]')
    .replace(/\b[A-Za-z0-9._-]+\/(?:Users|home)\/[A-Za-z0-9._-]+/g, '[REDACTED:home]');
}

function findSessions(opts) {
  const dir = path.join(root, 'sessions');
  const found = [];
  if (fs.existsSync(dir)) {
    for (const name of fs.readdirSync(dir).sort()) {
      if (name.endsWith('.json')) found.push(path.join(dir, name));
    }
  }
  const named = opts.session.map((f) => path.resolve(f));
  const set = new Set([...found, ...named]);
  if (opts.noDiscover) {
    return [...set].filter((p) => named.includes(p));
  }
  return [...set].sort();
}

function bundleSessions(opts) {
  const terms = readRedactions(opts);
  const files = findSessions(opts);
  if (!files.length) {
    console.error('no session files found');
    process.exit(1);
  }
  const outDir = path.join(root, '.bundle');
  fs.mkdirSync(outDir, { recursive: true });
  const outFile = path.join(outDir, 'transcripts.tar.gz');
  const staging = path.join(outDir, 'staging');
  fs.rmSync(staging, { recursive: true, force: true });
  fs.mkdirSync(staging, { recursive: true });
  for (const f of files) {
    const raw = fs.readFileSync(f, 'utf8');
    const red = redactText(stripAuto(raw), terms);
    const dest = path.join(staging, path.basename(f));
    fs.writeFileSync(dest, red, 'utf8');
  }
  const res = spawnSync('tar', ['-czf', outFile, '-C', staging, '.'], { stdio: 'inherit' });
  if (res.status !== 0) {
    console.error('tar failed');
    process.exit(1);
  }
  const sha = createHash('sha256').update(fs.readFileSync(outFile)).digest('hex');
  console.log(`bundled ${files.length} session(s) -> ${outFile}`);
  console.log(`sha256 ${sha}`);
}

function runCheck() {
  const entry = path.join(root, 'main.py');
  if (!fs.existsSync(entry)) {
    console.error('main.py missing');
    process.exit(1);
  }
  const res = spawnSync('python3', [entry], { stdio: 'inherit' });
  if (res.status !== 0) {
    console.error('main.py failed');
    process.exit(1);
  }
  const out = '/output/entry.txt';
  if (!fs.existsSync(out)) {
    console.error('entry.txt not produced');
    process.exit(1);
  }
  const text = fs.readFileSync(out, 'utf8');
  const chars = Array.from(text).length;
  const nonSpace = text.replace(/\s/g, '').length;
  let ok = true;
  if (chars < 1 || chars > 160) { console.error(`invalid length: ${chars}`); ok = false; }
  if (nonSpace === 0) { console.error('only white space'); ok = false; }
  if (!text) { console.error('empty entry'); ok = false; }
  console.log(`entry.txt: ${chars} chars, valid=${ok ? 1 : 0}`);
  process.exit(ok ? 0 : 1);
}

function main() {
  const argv = process.argv.slice(2);
  if (!argv.length) usage();
  const cmd = argv[0];
  const opts = parseArgs(argv.slice(1));
  if (cmd === 'check') runCheck();
  else if (cmd === 'bundle') bundleSessions(opts);
  else usage();
}

main();
