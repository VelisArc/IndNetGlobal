import { randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { mkdir, open, readFile, unlink } from 'node:fs/promises';
import { join, resolve } from 'node:path';

/** Check the same directory used by private document and chat uploads. */
export async function probeUploadDirectory(directory: string): Promise<void> {
  const root = resolve(directory);
  await mkdir(root, { recursive: true });
  const path = join(root, `.readiness-${randomUUID()}`);
  const expected = randomBytes(32);
  const handle = await open(path, 'wx', 0o600);
  try {
    try {
      await handle.writeFile(expected);
      await handle.sync();
    } finally {
      await handle.close();
    }
    const actual = await readFile(path);
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
      throw new Error('Upload storage verification failed');
    }
  } finally {
    await unlink(path);
  }
}
