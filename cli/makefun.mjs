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
  console.error('  check   run the local gate checks on the entry');
  console.error('  bundle  pack the session transcripts into a .tar.gz bundle');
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
  const out = spawnSync('python3', ['main.py'], { cwd: root, encoding: 'utf8' });
  if (out.status !== 0) {
    console.error(out.stderr || 'python3 main.py failed');
    process.exit(1);
  }
  const entryPath = '/output/entry.txt';
  if (!fs.existsSync(entryPath)) {
    console.error('missing ' + entryPath);
    process.exit(1);
  }
  const raw = fs.readFileSync(entryPath);
  let text;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(raw);
  } catch {
    console.error('entry.txt is not valid UTF-8');
    process.exit(1);
  }
  const chars = [...text].length;
  if (chars < 1 || chars > 160) {
    console.error('entry.txt has ' + chars + ' characters; need 1..160');
    process.exit(1);
  }
  if (text.trim().length === 0) {
    console.error('entry.txt is only white space');
    process.exit(1);
  }
  console.log('Valid=1 chars=' + chars);
}

function collectSessions(extraFiles, noDiscover) {
  const sessionsDir = path.join(root, 'sessions');
  const files = [];
  if (fs.existsSync(sessionsDir)) {
    for (const name of fs.readdirSync(sessionsDir).sort()) {
      if (name.endsWith('.json')) files.push(path.join(sessionsDir, name));
    }
  }
  for (const arg of extraFiles) {
    if (fs.existsSync(arg)) files.push(path.resolve(arg));
  }
  if (noDiscover) return files;
  return files;
}

function redactTerms(terms) {
  return terms.filter((t) => t.length > 0);
}

function runBundle(args) {
  const extraFiles = [];
  const noDiscover = args.includes('--no-discover');
  const redactions = [];
  const secrets = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--session') extraFiles.push(args[++i]);
    else if (args[i] === '--redact') redactions.push(args[++i]);
    else if (args[i] === '--redact-file') {
      const p = args[++i];
      if (fs.existsSync(p)) redactions.push(...fs.readFileSync(p, 'utf8').split('\n').filter(Boolean));
    } else if (args[i] === '--redact-secret') secrets.push(args[++i]);
    else if (args[i] === '--redact-secret-file') {
      const p = args[++i];
      if (fs.existsSync(p)) secrets.push(...fs.readFileSync(p, 'utf8').split('\n').filter(Boolean));
    }
  }
  const sessionFiles = collectSessions(extraFiles, noDiscover);
  if (sessionFiles.length === 0) {
    console.error('no session files found');
    process.exit(1);
  }
  const payload = [];
  for (const file of sessionFiles) {
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
    let text = JSON.stringify(parsed);
    for (const term of redactTerms(redactions)) {
      text = text.split(term).join('[REDACTED]');
    }
    payload.push({ path: path.relative(root, file), content: text });
  }
  const bundleDir = path.join(root, '.bundle');
  fs.rmSync(bundleDir, { recursive: true, force: true });
  fs.mkdirSync(bundleDir, { recursive: true });
  for (const item of payload) {
    const target = path.join(bundleDir, item.path);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, item.content);
  }
  const out = spawnSync('tar', ['-czf', 'transcripts.tar.gz', '-C', bundleDir, '.'], { cwd: root, encoding: 'utf8' });
  if (out.status !== 0) {
    console.error(out.stderr || 'tar failed');
    process.exit(1);
  }
  const sha = createHash('sha256').update(fs.readFileSync(path.join(root, 'transcripts.tar.gz'))).digest('hex');
  console.log('bundle=transcripts.tar.gz sha256=' + sha + ' sessions=' + payload.length);
}

function main() {
  const args = process.argv.slice(2);
  if (args.length === 0) usage();
  const cmd = args[0];
  const rest = args.slice(1);
  if (cmd === 'check') runCheck();
  else if (cmd === 'bundle') runBundle(rest);
  else usage();
}

main();
