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

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function run(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { encoding: 'utf8', ...opts });
  return { status: r.status, stdout: r.stdout || '', stderr: r.stderr || '' };
}

function check() {
  const results = [];
  const add = (name, ok, detail = '') => results.push({ name, ok, detail });

  // entrypoint present
  const mainPy = path.join(ROOT, 'main.py');
  add('entrypoint', fs.existsSync(mainPy), fs.existsSync(mainPy) ? 'main.py at root' : 'main.py missing');

  // license
  const lic = path.join(ROOT, 'LICENSE');
  let licOk = false;
  if (fs.existsSync(lic)) {
    const txt = fs.readFileSync(lic, 'utf8');
    licOk = /SPDX-License-Identifier:\s*MIT/.test(txt);
  }
  add('license_osi', licOk, licOk ? 'LICENSE declares SPDX-License-Identifier: MIT' : 'LICENSE missing or no SPDX line');

  // owner claim
  const owner = path.join(ROOT, '.makefun', 'owner.json');
  let ownerOk = false;
  if (fs.existsSync(owner)) {
    try {
      const j = JSON.parse(fs.readFileSync(owner, 'utf8'));
      ownerOk = typeof j.wallet === 'string' && j.wallet.length > 10;
    } catch { ownerOk = false; }
  }
  add('owner_claim', ownerOk, ownerOk ? '.makefun/owner.json names a wallet' : '.makefun/owner.json missing or malformed');

  // sessions present
  const sessDir = path.join(ROOT, 'sessions');
  let sessCount = 0;
  if (fs.existsSync(sessDir)) {
    sessCount = fs.readdirSync(sessDir).filter(f => f.endsWith('.json')).length;
  }
  add('transcripts_present', sessCount > 0, sessCount > 0 ? `${sessCount} session file(s) in sessions/` : 'no session files');

  // determinism: run main.py twice, compare bytes
  const r1 = run('python3', ['main.py'], { cwd: ROOT });
  const r2 = run('python3', ['main.py'], { cwd: ROOT });
  const det = r1.status === 0 && r2.status === 0 && r1.stdout === r2.stdout;
  add('determinism', det, det ? 'two runs byte-identical' : `run1=${r1.status} run2=${r2.status}`);

  // output file exists and <= 160 chars
  const outFile = path.join(ROOT, 'output', 'entry.txt');
  let outOk = false;
  if (fs.existsSync(outFile)) {
    const line = fs.readFileSync(outFile, 'utf8').trimEnd();
    outOk = line.length <= 160 && line.length > 0;
  }
  add('one_line_output', outOk, outOk ? 'output/entry.txt has one line <= 160 chars' : 'output/entry.txt missing or too long');

  let failed = 0;
  for (const r of results) {
    console.log(`${r.ok ? 'pass' : 'FAIL'}  ${r.name}  ${r.detail}`);
    if (!r.ok) failed++;
  }
  return failed === 0 ? 0 : 1;
}

function bundle() {
  // Pack sessions/*.json into a tar.gz using only Node built-ins.
  // We build a minimal tar by hand (512-byte headers, no padding tricks)
  // and gzip via zlib.
  const zlib = await import('node:zlib');
  const sessionsDir = path.join(ROOT, 'sessions');
  if (!fs.existsSync(sessionsDir)) {
    console.error('no sessions directory');
    process.exit(1);
  }
  const files = fs.readdirSync(sessionsDir).filter(f => f.endsWith('.json')).sort();
  if (files.length === 0) {
    console.error('no session files');
    process.exit(1);
  }

  const chunks = [];
  for (const name of files) {
    const full = path.join(sessionsDir, name);
    const data = fs.readFileSync(full);
    // tar header
    const header = Buffer.alloc(512);
    header.write(name.slice(0, 100), 0, 'utf8');
    header.write('0000644', 100, 'utf8');
    header.write(String(data.length).padStart(11, '0'), 124, 'utf8');
    header.write('00000000000', 136, 'utf8');
    header.write('        ', 148, 'utf8');
    header.write('0', 156, 'utf8');
    header.write('ustar', 257, 'utf8');
    header.write('00', 263, 'utf8');
    // checksum
    let sum = 0;
    for (let i = 0; i < 512; i++) sum += header[i];
    header.write(String(sum).padStart(6, '0') + '\0 ', 148, 'utf8');
    chunks.push(header);
    // data padded to 512
    const pad = (512 - (data.length % 512)) % 512;
    chunks.push(data);
    if (pad) chunks.push(Buffer.alloc(pad));
  }
  // two 512 zero blocks end the archive
  chunks.push(Buffer.alloc(1024));
  const tar = Buffer.concat(chunks);
  const gz = zlib.gzipSync(tar);
  const out = path.join(ROOT, 'transcripts.tar.gz');
  fs.writeFileSync(out, gz);
  const sha = createHash('sha256').update(gz).digest('hex');
  console.log(`wrote ${out} (${gz.length} bytes, sha256=${sha})`);
}

const cmd = process.argv[2];
if (cmd === 'check') {
  process.exit(check());
} else if (cmd === 'bundle') {
  await bundle();
} else {
  console.error('usage: node cli/makefun.mjs [check|bundle]');
  process.exit(2);
}
