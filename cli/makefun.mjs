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
import { Readable } from 'node:stream';

const ROOT = process.cwd();

function read(p) {
  return fs.readFileSync(path.join(ROOT, p), 'utf8');
}

function exists(p) {
  return fs.existsSync(path.join(ROOT, p));
}

function check() {
  const results = [];
  const ok = (name, pass, detail) =>
    results.push({ name, status: pass ? 'pass' : 'FAIL', detail: detail || '' });

  // license_osi
  try {
    const lic = read('LICENSE');
    const m = lic.match(/SPDX-License-Identifier:\s*([A-Za-z0-9.+-]+)/);
    ok('license_osi', !!m, m ? `declares ${m[1]}` : 'no SPDX line');
  } catch {
    ok('license_osi', false, 'LICENSE missing');
  }

  // entrypoint
  const entry = exists('main.py') ? 'main.py' : exists('main.ts') ? 'main.ts' : null;
  ok('entrypoint', !!entry, entry ? `${entry} at the root` : 'no entrypoint');

  // owner.json
  try {
    const owner = JSON.parse(read('.makefun/owner.json'));
    ok('owner_claim', !!owner.wallet, `wallet ${owner.wallet}`);
  } catch {
    ok('owner_claim', false, '.makefun/owner.json missing or invalid');
  }

  // transcripts_present
  const sessionsDir = path.join(ROOT, 'sessions');
  let sessionCount = 0;
  if (fs.existsSync(sessionsDir)) {
    sessionCount = fs.readdirSync(sessionsDir).filter(f => f.endsWith('.json')).length;
  }
  ok('transcripts_present', sessionCount > 0, `${sessionCount} session file(s) in sessions/`);

  // determinism smoke: run main.py twice, compare bytes
  if (entry === 'main.py') {
    const r1 = spawnSync('python3', ['main.py'], { cwd: ROOT, encoding: 'utf8' });
    const r2 = spawnSync('python3', ['main.py'], { cwd: ROOT, encoding: 'utf8' });
    const same = r1.stdout === r2.stdout;
    ok('determinism', same, same ? 'two runs byte-identical' : 'two runs differ');
  }

  for (const r of results) {
    console.log(`${r.status.padEnd(4)} ${r.name}${r.detail ? '  ' + r.detail : ''}`);
  }
  const failed = results.filter(r => r.status === 'FAIL');
  process.exit(failed.length ? 1 : 0);
}

function bundle() {
  const out = process.argv[3] && process.argv[3].startsWith('--out')
    ? process.argv[3].slice(5)
    : 'transcripts.tar.gz';
  const sessionsDir = path.join(ROOT, 'sessions');
  const files = fs.existsSync(sessionsDir)
    ? fs.readdirSync(sessionsDir).filter(f => f.endsWith('.json')).sort()
    : [];
  if (files.length === 0) {
    console.error('bundle: no session files found in sessions/');
    process.exit(1);
  }
  const tar = [];
  for (const f of files) {
    const content = fs.readFileSync(path.join(sessionsDir, f));
    const name = `sessions/${f}`;
    const header = Buffer.alloc(512);
    header.write(name, 0, 'utf8');
    header.write('0000644', 100, 'utf8');
    header.write(content.length.toString(8).padStart(11, '0'), 124, 'utf8');
    header.write('ustar', 257, 'utf8');
    tar.push(header, content);
    const pad = (512 - (content.length % 512)) % 512;
    if (pad) tar.push(Buffer.alloc(pad));
  }
  const end = Buffer.alloc(1024);
  tar.push(end);
  const gz = Readable.from(tar).pipe(createGzip());
  const outPath = path.join(ROOT, out);
  const write = fs.createWriteStream(outPath);
  gz.pipe(write);
  write.on('finish', () => {
    const sha = createHash('sha256').update(fs.readFileSync(outPath)).digest('hex');
    console.log(`bundle: wrote ${out} (${files.length} sessions), sha256=${sha}`);
  });
}

const cmd = process.argv[2];
if (cmd === 'check') check();
else if (cmd === 'bundle') bundle();
else console.error('usage: node cli/makefun.mjs [check|bundle]');
