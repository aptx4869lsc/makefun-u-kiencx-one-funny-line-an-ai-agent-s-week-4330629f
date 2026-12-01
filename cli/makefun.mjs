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

const ROOT = process.cwd();

function readJSON(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function writeJSON(file, data) {
  fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n');
}

function findSessions() {
  const dir = path.join(ROOT, 'sessions');
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir)
    .filter((name) => name.endsWith('.json'))
    .sort()
    .map((name) => path.join(dir, name));
}

function tarGz(files, outFile) {
  // Minimal POSIX tar writer, then gzip via the platform gzip binary.
  const chunks = [];
  for (const { name, data } of files) {
    const header = Buffer.alloc(512);
    header.write(name, 0, 'utf8');
    header.write('0000644', 100, 'utf8');
    header.write('0000000', 108, 'utf8');
    header.write('0000000', 116, 'utf8');
    header.write(data.length.toString(8).padStart(11, '0'), 124, 'utf8');
    header.write('ustar', 257, 'utf8');
    let checksum = 0;
    for (let i = 0; i < 512; i += 1) checksum += header[i];
    header.write(checksum.toString(8).padStart(6, '0'), 148, 'utf8');
    header[156] = 0x20;
    chunks.push(header);
    chunks.push(data);
    const pad = (512 - (data.length % 512)) % 512;
    if (pad) chunks.push(Buffer.alloc(pad));
  }
  chunks.push(Buffer.alloc(1024));
  const tar = Buffer.concat(chunks);
  const gz = spawnSync('gzip', ['-9'], { input: tar, maxBuffer: 64 * 1024 * 1024 });
  if (gz.status !== 0) throw new Error('gzip failed');
  fs.writeFileSync(outFile, gz.stdout);
}

function cmdCheck() {
  const entry = path.join(ROOT, 'main.py');
  if (!fs.existsSync(entry)) {
    console.log('FAIL entrypoint main.py missing');
    process.exit(1);
  }
  const out = path.join(ROOT, 'output', 'entry.txt');
  if (!fs.existsSync(out)) {
    console.log('FAIL output/entry.txt missing');
    process.exit(1);
  }
  const text = fs.readFileSync(out, 'utf8');
  const chars = Array.from(text.trim());
  if (chars.length < 1 || chars.length > 160) {
    console.log(`FAIL entry length ${chars.length} not in 1..160`);
    process.exit(1);
  }
  if (chars.every((c) => /\s/.test(c))) {
    console.log('FAIL entry is only white space');
    process.exit(1);
  }
  console.log('pass entrypoint main.py present');
  console.log('pass gate entry valid, ' + chars.length + ' chars');
}

function cmdBundle() {
  const sessions = findSessions();
  if (sessions.length === 0) {
    console.log('no sessions found under sessions/');
    process.exit(1);
  }
  const files = sessions.map((file) => ({
    name: path.basename(file),
    data: fs.readFileSync(file),
  }));
  const out = path.join(ROOT, 'transcripts.tar.gz');
  tarGz(files, out);
  const sha = createHash('sha256').update(fs.readFileSync(out)).digest('hex');
  console.log('wrote ' + out + ' with ' + files.length + ' sessions');
  console.log('sha256 ' + sha);
}

const command = process.argv[2];
if (command === 'check') cmdCheck();
else if (command === 'bundle') cmdBundle();
else {
  console.log('usage: node cli/makefun.mjs <check|bundle>');
  process.exit(1);
}
