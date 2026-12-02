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
import { createGzip } from 'node:zlib';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';

const ROOT = path.resolve(new URL('.', import.meta.url).pathname, '..');

function usage() {
  process.stderr.write(
    'usage:\n' +
    '  node cli/makefun.mjs check\n' +
    '  node cli/makefun.mjs bundle [--repo <dir>] [--out <file>] [--session <file> ...]\n'
  );
}

function sha256File(file) {
  return createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

function check() {
  const failures = [];

  const license = path.join(ROOT, 'LICENSE');
  if (fs.existsSync(license)) {
    const text = fs.readFileSync(license, 'utf8');
    if (!/SPDX-License-Identifier:\s*MIT/.test(text)) {
      failures.push('LICENSE missing SPDX-License-Identifier: MIT');
    }
  } else {
    failures.push('LICENSE file missing');
  }

  const entrypoint = path.join(ROOT, 'main.py');
  if (!fs.existsSync(entrypoint)) {
    failures.push('main.py entrypoint missing');
  }

  const owner = path.join(ROOT, '.makefun', 'owner.json');
  if (fs.existsSync(owner)) {
    try {
      JSON.parse(fs.readFileSync(owner, 'utf8'));
    } catch {
      failures.push('.makefun/owner.json is not valid JSON');
    }
  }

  const sessionsDir = path.join(ROOT, 'sessions');
  let sessionCount = 0;
  if (fs.existsSync(sessionsDir)) {
    sessionCount = fs.readdirSync(sessionsDir).filter(f => f.endsWith('.json')).length;
  }
  if (sessionCount === 0) {
    failures.push('no session files under sessions/');
  }

  if (failures.length > 0) {
    for (const f of failures) process.stderr.write(`FAIL ${f}\n`);
    return 1;
  }
  process.stdout.write(`pass snapshot ${sessionCount} session file(s)\n`);
  return 0;
}

async function bundle(args) {
  const repo = path.resolve(args.repo || ROOT);
  const out = path.resolve(args.out || 'transcripts.tar.gz');
  const sessionFiles = args.session || [];

  const parts = [];
  const addFile = (rel, absPath) => {
    parts.push({ rel, abs: absPath });
  };

  const sessionsDir = path.join(repo, 'sessions');
  if (fs.existsSync(sessionsDir)) {
    for (const name of fs.readdirSync(sessionsDir).sort()) {
      if (name.endsWith('.json')) addFile(path.join('sessions', name), path.join(sessionsDir, name));
    }
  }

  for (const rel of sessionFiles) {
    const abs = path.isAbsolute(rel) ? rel : path.join(repo, rel);
    if (fs.existsSync(abs)) addFile(path.basename(abs), abs);
  }

  const tar = [];
  for (const part of parts) {
    const header = Buffer.alloc(512);
    const nameBuf = Buffer.from(part.rel, 'utf8');
    header.write(nameBuf.toString('binary').slice(0, 100), 0, 'binary');
    header.write('0000644', 100, 'ascii');
    header.write('0000000', 108, 'ascii');
    header.write('0000000', 116, 'ascii');
    const data = fs.readFileSync(part.abs);
    header.write(data.length.toString(8).padStart(11, '0'), 124, 'ascii');
    header.write('        ', 136, 'ascii');
    header.write('ustar', 257, 'ascii');
    tar.push(header, data);
    const pad = (512 - (data.length % 512)) % 512;
    if (pad > 0) tar.push(Buffer.alloc(pad));
  }
  tar.push(Buffer.alloc(1024));

  const tarBuffer = Buffer.concat(tar);
  const gz = fs.createWriteStream(out);
  await pipeline(Readable.from([tarBuffer]), gz);
  process.stdout.write(`wrote ${out} (${tarBuffer.length} bytes tar)\n`);
  return 0;
}

const [command, ...rest] = process.argv.slice(2);
const args = { session: [] };
for (let i = 0; i < rest.length; i++) {
  if (rest[i] === '--repo') args.repo = rest[++i];
  else if (rest[i] === '--out') args.out = rest[++i];
  else if (rest[i] === '--session') args.session.push(rest[++i]);
}

if (command === 'check') {
  process.exit(check());
} else if (command === 'bundle') {
  bundle(args).then(code => process.exit(code));
} else {
  usage();
  process.exit(2);
}
