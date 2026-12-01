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
  console.error('  check                        run the local entry checks');
  console.error('  bundle [options]             bundle the agent sessions');
  console.error('options:');
  console.error('  --session <file>             add a session file (repeatable)');
  console.error('  --no-discover               use only the sessions passed');
  console.error('  --redact <text>             redact one personal detail (repeatable)');
  console.error('  --redact-file <path>        file with one personal detail per line');
  console.error('  --redact-secret <value>     redact one secret by exact value');
  console.error('  --redact-secret-file <path> file with one secret per line');
  process.exit(2);
}

function parseArgs(argv) {
  const opts = { _: [], redact: [], redactFile: [], redactSecret: [], redactSecretFile: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--session') opts._.push(argv[++i]);
    else if (a === '--redact') opts.redact.push(argv[++i]);
    else if (a === '--redact-file') opts.redactFile.push(argv[++i]);
    else if (a === '--redact-secret') opts.redactSecret.push(argv[++i]);
    else if (a === '--redact-secret-file') opts.redactSecretFile.push(argv[++i]);
    else if (a === '--no-discover') opts.noDiscover = true;
    else if (a === '--help' || a === '-h') usage();
    else opts._.push(a);
  }
  return opts;
}

function readLines(file) {
  return fs.readFileSync(file, 'utf8').split(/\r?\n/).filter(l => l.trim().length > 0);
}

function redactText(text, terms) {
  let out = text;
  for (const t of terms) {
    if (!t) continue;
    const esc = t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    out = out.split(t).join('[REDACTED]');
    out = out.replace(new RegExp(esc, 'g'), '[REDACTED]');
  }
  return out;
}

function redactSecrets(text, secrets) {
  let out = text;
  for (const s of secrets) {
    if (!s) continue;
    const variants = new Set([s]);
    try {
      variants.add(encodeURIComponent(s));
      variants.add(JSON.stringify(s).slice(1, -1));
      variants.add(Buffer.from(s, 'utf8').toString('base64'));
    } catch {}
    for (const v of variants) {
      const esc = v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      out = out.split(v).join('[REDACTED:secret]');
      out = out.replace(new RegExp(esc, 'g'), '[REDACTED:secret]');
    }
  }
  return out;
}

function stripAuto(text) {
  return text
    .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '[REDACTED:email]')
    .replace(/(?:\/Users\/|\/home\/)[^\s"'<>]+/g, '[REDACTED:path]')
    .replace(/\b[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+\b/g, '[REDACTED:credential]');
}

function collectSessions(opts) {
  const files = [...opts._];
  if (!opts.noDiscover) {
    const sessDir = path.join(root, 'sessions');
    if (fs.existsSync(sessDir)) {
      for (const name of fs.readdirSync(sessDir).sort()) {
        if (name.endsWith('.json')) files.push(path.join(sessDir, name));
      }
    }
  }
  return files.map(f => path.resolve(f)).filter(f => fs.existsSync(f));
}

function cmdCheck() {
  const res = spawnSync('python3', ['main.py'], { cwd: root, encoding: 'utf8', timeout: 60000 });
  if (res.status !== 0) {
    console.error('entry program failed:', res.stderr);
    process.exit(1);
  }
  const outPath = '/output/entry.txt';
  if (!fs.existsSync(outPath)) {
    console.error('missing /output/entry.txt');
    process.exit(1);
  }
  const buf = fs.readFileSync(outPath);
  let text;
  try {
    text = buf.toString('utf8');
  } catch {
    console.error('entry is not valid UTF-8');
    process.exit(1);
  }
  const chars = Array.from(text);
  if (chars.length < 1 || chars.length > 160) {
    console.error('entry length', chars.length, 'outside 1..160 characters');
    process.exit(1);
  }
  if (chars.every(c => /\s/.test(c))) {
    console.error('entry is only white space');
    process.exit(1);
  }
  console.log('Valid: 1');
  console.log('chars:', chars.length);
  console.log('bytes:', buf.length);
  process.exit(0);
}

function cmdBundle(opts) {
  const files = collectSessions(opts);
  if (files.length === 0) {
    console.error('no session files found; pass --session <file>');
    process.exit(1);
  }
  const redactTerms = [...opts.redact, ...opts.redactFile.flatMap(readLines)];
  const secrets = [...opts.redactSecret, ...opts.redactSecretFile.flatMap(readLines)];
  const bundleDir = path.join(root, '.bundle');
  fs.rmSync(bundleDir, { recursive: true, force: true });
  fs.mkdirSync(bundleDir, { recursive: true });
  const manifest = [];
  for (const f of files) {
    let raw = fs.readFileSync(f, 'utf8');
    raw = redactSecrets(raw, secrets);
    raw = redactText(raw, redactTerms);
    raw = stripAuto(raw);
    const name = path.basename(f);
    fs.writeFileSync(path.join(bundleDir, name), raw);
    manifest.push({ path: name, sha256: createHash('sha256').update(raw).digest('hex') });
  }
  const manifestPath = path.join(bundleDir, 'manifest.json');
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
  const out = path.join(root, 'transcripts.tar.gz');
  const res = spawnSync('tar', ['-czf', out, '-C', bundleDir, '.'], { encoding: 'utf8' });
  if (res.status !== 0) {
    console.error('tar failed:', res.stderr);
    process.exit(1);
  }
  console.log('wrote', out, 'with', files.length, 'session(s)');
}

function main() {
  const argv = process.argv.slice(2);
  if (argv.length === 0) usage();
  const cmd = argv[0];
  const opts = parseArgs(argv.slice(1));
  if (cmd === 'check') cmdCheck();
  else if (cmd === 'bundle') cmdBundle(opts);
  else usage();
}

main();
