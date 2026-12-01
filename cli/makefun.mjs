#!/usr/bin/env node
// Local kit CLI for the One Funny Line entry.
//
//   node cli/makefun.mjs check   run the local gate checks
//   node cli/makefun.mjs bundle   pack the agent sessions into transcripts.tar.gz
//
// Only Node.js built-ins are used; no third-party dependencies.

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const SESSIONS_DIR = path.join(ROOT, 'sessions');
const OUT = path.join(ROOT, 'transcripts.tar.gz');

function usage() {
  console.log(
    [
      'Usage:',
      '  node cli/makefun.mjs check',
      '  node cli/makefun.mjs bundle [--repo <dir>] [--system-prompt <file>]',
      '                             [--effort <level>] [--session <file>]...',
      '                             [--redact "<text>"]... [--redact-file <path>]',
      '                             [--redact-secret "<value>"]...',
      '                             [--redact-secret-file <path>] [--out <file>]',
    ].join('\n')
  );
}

function parseArgs(argv) {
  const flags = {
    repo: null,
    systemPrompt: null,
    effort: null,
    out: OUT,
    sessions: [],
    redact: [],
    redactFiles: [],
    redactSecret: [],
    redactSecretFiles: [],
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--repo') flags.repo = argv[++i];
    else if (a === '--system-prompt') flags.systemPrompt = argv[++i];
    else if (a === '--effort') flags.effort = argv[++i];
    else if (a === '--session') flags.sessions.push(argv[++i]);;
    else if (a === '--redact') flags.redact.push(argv[++i]);
    else if (a === '--redact-file') flags.redactFiles.push(argv[++i]);
    else if (a === '--redact-secret') flags.redactSecret.push(argv[++i]);
    else if (a === '--redact-secret-file') flags.redactSecretFiles.push(argv[++i]);
    else if (a === '--out') flags.out = argv[++i];
    else if (a === '--help' || a === '-h') {
      usage();
      process.exit(0);
    } else {
      console.error('unknown argument: ' + a);
      usage();
      process.exit(2);
    }
  }
  return flags;
}

function readText(p) {
  return fs.readFileSync(p, 'utf8');
}

function writeText(p, text) {
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, text, 'utf8');
}

function sha256(buf) {
  return createHash('sha256').update(buf).digest('hex');
}

function redactAll(text, terms) {
  let out = text;
  for (const t of terms) {
    if (!t) continue;
    out = out.split(t).join('[REDACTED]');
  }
  return out;
}

function redactSecrets(text, values) {
  let out = text;
  for (const v of values) {
    if (!v) continue;
    const variants = [
      v,
      encodeURIComponent(v),
      JSON.stringify(v).slice(1, -1),
      Buffer.from(v, 'utf8').toString('base64'),
    ];
    for (const variant of variants) {
      out = out.split(variant).join('[REDACTED:secret]');
    }
  }
  return out;
}

function loadSessions(flags) {
  const found = [];
  const seen = new Set();
  const push = (file) => {
    const abs = path.resolve(file);
    if (seen.has(abs)) return;
    seen.add(abs);
    found.push(abs);
  };
  if (fs.existsSync(SESSIONS_DIR)) {
    for (const name of fs.readdirSync(SESSIONS_DIR).sort()) {
      if (name.endsWith('.json')) push(path.join(SESSIONS_DIR, name));
    }
  }
  for (const file of flags.sessions) push(file);
  return found;
}

function normalizeSession(abs) {
  const raw = JSON.parse(readText(abs));
  const messages = Array.isArray(raw.messages) ? raw.messages : [];
  const out = {
    harness: raw.harness || 'tele-bot',
    model: raw.model || 'TeleAI',
    handed_over: String(raw.handed_over || 'false'),
    messages,
  };
  if (raw.effort) out.effort = raw.effort;
  return out;
}

function buildTarGz(files) {
  // Minimal tar writer (ustar) + gzip via the system gzip when present.
  const chunks = [];
  for (const { name, data } of files) {
    const header = Buffer.alloc(512);
    header.write(name.slice(0, 100), 0, 'utf8');
    header.write('0000644', 100, 'utf8');
    header.write('0000000', 108, 'utf8');
    header.write('0000000', 116, 'utf8');
    const size = Buffer.alloc(12);
    size.write(data.length.toString(8).padStart(11, '0'), 0, 'utf8');
    header.write(size.toString(8).padStart(11, '0'), 124, 'utf8');
    header.write(Math.floor(Date.now() / 1000).toString(8).padStart(11, '0'), 136, 'utf8');
    header.write('        ', 148, 'utf8');
    header.write('0', 156, 'utf8');
    header.write('ustar', 257, 'utf8');
    header.write('00', 263, 'utf8');
    let checksum = 0;
    for (let i = 0; i < 512; i++) checksum += header[i];
    header.write(checksum.toString(8).padStart(6, '0'), 148, 'utf8');
    header[154] = 0;
    header[155] = 0x20;
    chunks.push(header, data);
    const pad = (512 - (data.length % 512)) % 512;
    if (pad) chunks.push(Buffer.alloc(pad));
  }
  chunks.push(Buffer.alloc(1024));
  const tar = Buffer.concat(chunks);
  const gz = spawnSync('gzip', ['-9', '-n'], { input: tar, maxBuffer: 64 * 1024 * 1024 });
  if (gz.status === 0) return gz.stdout;
  return tar;
}

function cmdBundle(flags) {
  const terms = flags.redact.slice();
  for (const f of flags.redactFiles) {
    for (const line of readText(f).split(/\r?\n/)) {
      const t = line.trim();
      if (t) terms.push(t);
    }
  }
  const secrets = flags.redactSecret.slice();
  for (const f of flags.redactSecretFiles) {
    for (const line of readText(f).split(/\r?\n/)) {
      const t = line.trim();
      if (t) secrets.push(t);
    }
  }
  const sessionFiles = loadSessions(flags);
  if (!sessionFiles.length) {
    console.error('bundle: no session files found in sessions/ and none passed with --session');
    process.exit(1);
  }
  const entries = [];
  for (const abs of sessionFiles) {
    const session = normalizeSession(abs);
    const text = JSON.stringify(session, null, 2);
    const redacted = redactSecrets(redactAll(text, terms), secrets);
    const name = path.basename(abs);
    entries.push({ name, data: Buffer.from(redacted, 'utf8') });
  }
  if (flags.systemPrompt) {
    const sp = redactSecrets(redactAll(readText(flags.systemPrompt), terms), secrets);
    entries.unshift({ name: 'system-prompt.txt', data: Buffer.from(sp, 'utf8') });
  }
  const tar = buildTarGz(entries);
  fs.mkdirSync(path.dirname(flags.out), { recursive: true });
  fs.writeFileSync(flags.out, tar);
  console.log('bundle: wrote ' + flags.out + ' with ' + entries.length + ' files (' + tar.length + ' bytes)');
  console.log('bundle: sha256 ' + sha256(tar));
}

function cmdCheck() {
  const entryPath = '/output/entry.txt';
  const problems = [];
  if (!fs.existsSync(entryPath)) {
    problems.push('missing /output/entry.txt');
  } else {
    const buf = fs.readFileSync(entryPath);
    let text = '';
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(buf);
    } catch {
      problems.push('entry.txt is not valid UTF-8');
    }
    if (text) {
      if (text.length < 1 || text.length > 160) {
        problems.push('entry.txt is ' + text.length + ' characters (need 1..160)');
      }
      if (text.trim().length === 0) {
        problems.push('entry.txt is only white space');
      }
    }
  }
  const mainPath = path.join(ROOT, 'main.py');
  if (!fs.existsSync(mainPath)) problems.push('missing main.py entrypoint');
  const licensePath = path.join(ROOT, 'LICENSE');
  if (!fs.existsSync(licensePath)) problems.push('missing LICENSE');
  if (problems.length) {
    console.log('check: FAIL');
    for (const p of problems) console.log('  - ' + p);
    process.exit(1);
  }
  console.log('check: PASS (entry.txt gate, entrypoint, license)');
}

const [cmd, ...rest] = process.argv.slice(2);
const flags = parseArgs(rest);
if (cmd === 'check') cmdCheck();
else if (cmd === 'bundle') cmdBundle(flags);
else {
  usage();
  process.exit(cmd ? 2 : 0);
}
