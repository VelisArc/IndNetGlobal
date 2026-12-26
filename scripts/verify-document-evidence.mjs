#!/usr/bin/env node
import { createHash, timingSafeEqual } from 'node:crypto';
import { promises as fs, constants } from 'node:fs';
import { dirname, resolve } from 'node:path';

// Verify the JSON export's compact serialization and optionally compare
// independently recovered files. Never follows paths supplied by the export.
const [manifestPath, ...args] = process.argv.slice(2);
const mappingIndex = args.indexOf('--files');
const mappingPath = mappingIndex >= 0 ? args[mappingIndex + 1] : null;
const requireFiles = args.includes('--require-files');
function fail(message) { throw new Error(message); }
function hash(value) { return createHash('sha256').update(value).digest('hex'); }
async function readJson(path) {
  const stat = await fs.stat(path);
  if (!stat.isFile() || stat.size > 16 * 1024 * 1024) fail('JSON input must be a file under 16 MiB');
  return JSON.parse(await fs.readFile(path, 'utf8'));
}
async function verifyFile(path, expected) {
  // Reject symlinks and check the opened file for changes during hashing.
  const before = await fs.lstat(path);
  if (!before.isFile() || before.isSymbolicLink() || before.size > 256 * 1024 * 1024)
    fail('Evidence file must be a regular file under 256 MiB');
  const handle = await fs.open(path, constants.O_RDONLY | (constants.O_NOFOLLOW || 0));
  try {
    const opened = await handle.stat();
    if (!opened.isFile() || opened.ino !== before.ino || opened.dev !== before.dev) fail('Evidence file changed');
    const digest = createHash('sha256');
    let bytes = 0;
    for await (const chunk of handle.createReadStream({ autoClose: false })) {
      bytes += chunk.length;
      if (bytes > 256 * 1024 * 1024) fail('Evidence file exceeds limit');
      digest.update(chunk);
    }
    const after = await handle.stat();
    if (after.size !== opened.size || after.mtimeMs !== opened.mtimeMs || bytes !== expected.bytes ||
        digest.digest('hex') !== expected.sha256) fail('Evidence file differs from manifest');
  } finally { await handle.close(); }
}
try {
  if (!manifestPath || (mappingIndex >= 0 && !mappingPath))
    fail('Usage: node verify-document-evidence.mjs export.json [--files mapping.json] [--require-files]');
  const { manifest, sha256 } = await readJson(manifestPath);
  if (manifest?.format !== 'document-hold-evidence-v1' || !Array.isArray(manifest.revisions) ||
      !Array.isArray(manifest.holds) || !Array.isArray(manifest.signatures) ||
      typeof sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(sha256)) fail('Invalid evidence manifest');
  const actual = hash(JSON.stringify(manifest));
  if (!timingSafeEqual(Buffer.from(actual, 'hex'), Buffer.from(sha256, 'hex'))) fail('Manifest checksum mismatch');
  const mapping = mappingPath ? await readJson(mappingPath) : {};
  const entries = [['document', manifest.document?.file],
    ...manifest.revisions.map(revision => [revision.id, revision.file, revision.recorded_sha256])];
  const results = [];
  let checkedBytes = 0;
  for (const [id, file, recorded] of entries) {
    const supplied = typeof mapping[id] === 'string' && mapping[id];
    if (file?.status !== 'verified' || !/^[a-f0-9]{64}$/.test(file.sha256 || '') ||
        !Number.isSafeInteger(file.bytes) || file.bytes < 0) {
      results.push({ id, status: 'unavailable' }); continue;
    }
    if (recorded && recorded !== file.sha256) fail(`Recorded checksum mismatch for ${id}`);
    if (!supplied) { results.push({ id, status: 'not_checked' }); continue; }
    checkedBytes += file.bytes;
    if (checkedBytes > 1024 * 1024 * 1024) fail('Evidence files exceed the 1 GiB limit');
    await verifyFile(resolve(dirname(resolve(mappingPath)), supplied), file);
    results.push({ id, status: 'verified' });
  }
  console.log(JSON.stringify({ manifest_sha256: actual, document_id: manifest.document_id, files: results }, null, 2));
  if (requireFiles && results.some(result => result.status !== 'verified')) process.exitCode = 2;
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
