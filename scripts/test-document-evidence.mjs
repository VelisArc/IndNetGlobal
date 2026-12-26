import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

test('verify exported manifest and independently recovered bytes', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'indnet-evidence-'));
  const script = fileURLToPath(new URL('./verify-document-evidence.mjs', import.meta.url));
  const digest = value => createHash('sha256').update(value).digest('hex');
  const run = (...args) => spawnSync(process.execPath, [script, join(dir, 'export.json'), ...args], { encoding: 'utf8' });
  try {
    const bytes = Buffer.from('recovered document');
    const file = { status: 'verified', bytes: bytes.length, sha256: digest(bytes) };
    const manifest = { format: 'document-hold-evidence-v1', document_id: 'doc',
      document: { file }, holds: [], revisions: [], signatures: [] };
    await writeFile(join(dir, 'export.json'), JSON.stringify({ manifest, sha256: digest(JSON.stringify(manifest)) }));
    await writeFile(join(dir, 'mapping.json'), JSON.stringify({ document: 'document.bin' }));
    await writeFile(join(dir, 'document.bin'), bytes);
    assert.equal(run('--require-files').status, 2);
    const result = run('--files', join(dir, 'mapping.json'), '--require-files');
    assert.equal(result.status, 0, result.stderr);
    assert.equal(JSON.parse(result.stdout).files[0].status, 'verified');
    await writeFile(join(dir, 'document.bin'), 'changed');
    assert.equal(run('--files', join(dir, 'mapping.json')).status, 1);
    await writeFile(join(dir, 'export.json'), JSON.stringify({ manifest, sha256: '0'.repeat(64) }));
    assert.equal(run().status, 1);
  } finally { await rm(dir, { recursive: true, force: true }); }
});
