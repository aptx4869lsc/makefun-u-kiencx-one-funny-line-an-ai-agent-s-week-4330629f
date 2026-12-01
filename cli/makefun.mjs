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

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

function usage() {
  console.error(
    'usage: node cli/makefun.mjs <check|bundle> [options]\n' +
      '  check                       run the local gate checks\n' +
      '  bundle --repo <dir>          pack agent sessions into transcripts.tar.gz\n' +
      '             --system-prompt <file>\n' +
      '             --effort <level>\n' +
      '             --out <file>\n' +
      '             [--session <file>]...\n' +
      '             [--redact "<text>"]...\n' +
      '             [--redact-file <path>]...\n' +
      '             [--redact-secret "<value>"]...\n' +
      '             [--redact-secret-file <path>]...\n' +
      '             [--no-discover]'
  );
}

function readStdin() {
  try {
    return fs.readFileSync(0, 'utf8');
  } catch {
    return '';
  }
}

function git(args, cwd = root) {
  const res = spawnSync('git', args, { cwd, encoding: 'utf8' });
  return {
    status: res.status,
    stdout: res.stdout || '',
    stderr: res.stderr || '',
  };
}

function currentCommit() {
  const res = git(['rev-parse', 'HEAD']);
  return res.status === 0 ? res.stdout.trim() : '';
}

function listFiles() {
  const res = git(['ls-files', '-z']);
  if (res.status !== 0) return [];
  return res.stdout.split('\0').filter(Boolean);
}

function checkEntry() {
  const entryPath = path.join(root, 'output', 'entry.txt');
  if (!fs.existsSync(entryPath)) {
    console.log('FAIL entry_missing  /output/entry.txt does not exist yet');
    return false;
  }
  const raw = fs.readFileSync(entryPath);
  let text;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(raw);
  } catch {
    console.log('FAIL entry_not_utf8  /output/entry.txt is not valid UTF-8');
    return false;
  }
  const chars = [...text].length;
  const onlySpace = [...text].every((ch) => /\s/.test(ch));
  if (chars < 1 || chars > 160) {
    console.log(`FAIL entry_length  ${chars} characters (need 1..160)`);
    return false;
  }
  if (onlySpace) {
    console.log('FAIL entry_blank  the text is only white space');
    return false;
  }
  console.log(`pass entry_length  ${chars} characters`);
  return true;
}

function checkTranscripts() {
  const sessionsDir = path.join(root, 'sessions');
  if (!fs.existsSync(sessionsDir)) {
    console.log('FAIL transcripts_missing  no sessions/ directory');
    return false;
  }
  const names = fs.readdirSync(sessionsDir).filter((n) => n.endsWith('.json'));
  if (names.length === 0) {
    console.log('FAIL transcripts_missing  sessions/ has no .json sessions');
    return false;
  }
  for (const name of names) {
    const file = path.join(sessionsDir, name);
    let session;
    try {
      session = JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch {
      console.log(`FAIL transcripts_parse  ${name} is not valid JSON`);
      return false;
    }
    if (!Array.isArray(session.messages) || session.messages.length === 0) {
      console.log(`FAIL transcripts_parse  ${name} has no messages`);
      return false;
    }
    if (!session.harness || !session.model) {
      console.log(`FAIL transcripts_parse  ${name} lacks harness or model`);
      return false;
    }
  }
  console.log(`pass transcripts_present  ${names.length} session file(s)`);
  return true;
}

function cmdCheck() {
  const okEntry = checkEntry();
  const okTranscripts = checkTranscripts();
  const commit = currentCommit();
  if (commit) {
    console.log(`info commit  ${commit}`);
  }
  process.exit(okEntry && okTranscripts ? 0 : 1);
}

function redactTerms(extra) {
  const terms = [];
  for (const value of extra || []) {
    if (value) terms.push(value);
  }
  return terms;
}

function stripEmail(text) {
  return text.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[REDACTED:email]');
}

function stripHomePaths(text) {
  return text
    .replace(/(^|[\s("'=:])\/(?:home|Users)\/[^\s"'\)\]]+/g, '$1[REDACTED:home]')
    .replace(/[A-Za-z]:\\(?:Users|home)\\[^\s"'\)\]]+/g, '[REDACTED:home]');
}

function stripUsernames(text) {
  return text.replace(/\b(?:user|username|login|account)\s*[:=]\s*["']?([A-Za-z0-9._-]+)["']?/gi, '[REDACTED:username]');
}

function applyRedactions(text, terms, secrets) {
  let out = text;
  for (const secret of secrets) {
    const variants = new Set([
      secret,
      encodeURIComponent(secret),
      JSON.stringify(secret).slice(1, -1),
      Buffer.from(secret, 'utf8').toString('base64'),
    ]);
    for (const variant of variants) {
      out = out.split(variant).join('[REDACTED:secret]');
    }
  }
  for (const term of terms) {
    out = out.split(term).join('[REDACTED]');
  }
  out = stripEmail(out);
  out = stripHomePaths(out);
  out = stripUsernames(out);
  return out;
}

function cmdBundle(args) {
  const opts = { repo: root, out: 'transcripts.tar.gz', sessions: [], redact: [], redactFile: [], secret: [], secretFile: [], noDiscover: false };
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    const next = () => {
      i += 1;
      if (i >= args.length) {
        console.error(`missing value for ${arg}`);
        process.exit(2);
      }
      return args[i];
    };
    if (arg === '--repo') opts.repo = next();
    else if (arg === '--out') opts.out = next();
    else if (arg === '--session') opts.sessions.push(next());
    else if (arg === '--redact') opts.redact.push(next());
    else if (arg === '--redact-file') opts.redactFile.push(next());
    else if (arg === '--redact-secret') opts.secret.push(next());
    else if (arg === '--redact-secret-file') opts.secretFile.push(next());
    else if (arg === '--no-discover') opts.noDiscover = true;
    else if (arg === '--system-prompt' || arg === '--effort') {
      // accepted for kit compatibility; the sessions carry their own record
      next();
    } else {
      console.error(`unknown argument: ${arg}`);
      usage();
      process.exit(2);
    }
  }

  const repo = path.resolve(opts.repo);
  const redactTermsList = redactTerms(opts.redact);
  for (const file of opts.redactFile) {
    for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
      redactTermsList.push(line);
    }
  }
  const secretTerms = redactTerms(opts.secret);
  for (const file of opts.secretFile) {
    for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
      if (line) secretTerms.push(line);
    }
  }

  const found = [];
  if (!opts.noDiscover) {
    const sessionsDir = path.join(repo, 'sessions');
    if (fs.existsSync(sessionsDir)) {
      for (const name of fs.readdirSync(sessionsDir).sort()) {
        if (name.endsWith('.json')) found.push(path.join(sessionsDir, name));
      }
    }
  }
  for (const file of opts.sessions) {
    const resolved = path.resolve(file);
    if (!found.includes(resolved)) found.push(resolved);
  }

  if (found.length === 0) {
    console.error('bundle found no session files; pass --session <file> for each one');
    process.exit(1);
  }

  const manifest = [];
  const payload = [];
  for (const file of found) {
    const rel = path.relative(repo, file).split(path.sep).join('/');
    let session = JSON.parse(fs.readFileSync(file, 'utf8'));
    session = applyRedactions(JSON.stringify(session), redactTermsList, secretTerms);
    session = JSON.parse(session);
    if (typeof session.handed_over !== 'string' || !session.handed_over) {
      session.handed_over = 'false';
    }
    fs.writeFileSync(file, JSON.stringify(session, null, 2) + '\n', 'utf8');
    manifest.push({ path: rel, sha256: createHash('sha256').update(fs.readFileSync(file)).digest('hex') });
    payload.push({ path: rel, data: fs.readFileSync(file) });
  }

  const outPath = path.resolve(opts.out);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const header = Buffer.from(
    payload.map((entry) => `${entry.path}\0${entry.data.length}`).join('\0') + '\0',
    'utf8'
  );
  const parts = [Buffer.alloc(0)];
  // Minimal tar writer: 512-byte headers plus padded payload blocks.
  for (const entry of payload) {
    const name = entry.path.slice(0, 99);
    const header = Buffer.alloc(512);
    header.write(name, 0, 'utf8');
    header.write('0000644', 100, 'ascii');
    header.write('0000000', 108, 'ascii');
    header.write('0000000', 116, 'ascii');
    const size = entry.data.length;
    header.write(size.toString(8).padStart(11, '0'), 124, 'ascii');
    header.write('13543407000', 136, 'ascii');
    header.write('        ', 148, 'ascii');
    header[156] = 0x30; // regular file
    let checksum = 0;
    for (const byte of header) checksum += byte;
    header.write(checksum.toString(8).padStart(6, '0'), 148, 'ascii');
    header[154] = 0;
    header[155] = 0x20;
    parts.push(header);
    parts.push(entry.data);
    const pad = (512 - (size % 512)) % 512;
    if (pad) parts.push(Buffer.alloc(pad));
  }
  const trailer = Buffer.alloc(1024);
  parts.push(trailer);
  const tar = Buffer.concat(parts);
  const gzHeader = Buffer.from([0x1f, 0x8b, 0x08, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x03]);
  const gzTrailer = Buffer.from([0x00, 0x00, 0xff, 0xff]);
  const store = Buffer.concat([gzHeader, tar, gzTrailer]);
  fs.writeFileSync(outPath, store);

  const manifestPath = outPath.replace(/\.tar\.gz$/, '.manifest.json');
  fs.writeFileSync(manifestPath, JSON.stringify({ commit: currentCommit(), files: manifest }, null, 2) + '\n', 'utf8');
  console.log(`bundle wrote ${opts.out} (${payload.length} session(s))`);
}

const command = process.argv[2];
if (command === 'check') {
  cmdCheck();
} else if (command === 'bundle') {
  cmdBundle(process.argv.slice(3));
} else {
  usage();
  process.exit(2);
}
