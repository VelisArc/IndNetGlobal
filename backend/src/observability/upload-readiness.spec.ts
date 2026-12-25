import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { probeUploadDirectory } from './upload-readiness';
import { RuntimeReadinessService } from './runtime-readiness.service';
import { appConfig } from '../config/app.config';

describe('upload storage readiness', () => {
  it('verifies a write and removes its temporary file', async () => {
    const root = await mkdtemp(join(tmpdir(), 'indnet-readiness-'));
    try {
      const directory = join(root, 'products');
      await probeUploadDirectory(directory);
      expect(await readdir(directory)).toEqual([]);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it('rejects an unusable storage path', async () => {
    const root = await mkdtemp(join(tmpdir(), 'indnet-readiness-'));
    try {
      const file = join(root, 'not-a-directory');
      await writeFile(file, 'test');
      await expect(probeUploadDirectory(file)).rejects.toThrow();
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it('checks both storage roots and caches the result', async () => {
    const root = await mkdtemp(join(tmpdir(), 'indnet-readiness-'));
    const previousUpload = appConfig.uploadDir;
    const previousPrivate = process.env.PRIVATE_STORAGE_PATH;
    try {
      appConfig.uploadDir = join(root, 'uploads');
      process.env.PRIVATE_STORAGE_PATH = join(root, 'private');
      const service = new RuntimeReadinessService({} as any);
      expect((await service.uploads()).ok).toBe(true);
      appConfig.uploadDir = join(root, 'missing', 'uploads');
      expect((await service.uploads()).ok).toBe(true);
      const fresh = new RuntimeReadinessService({} as any);
      await writeFile(join(root, 'invalid'), 'test');
      appConfig.uploadDir = join(root, 'invalid');
      expect((await fresh.uploads()).ok).toBe(false);
    } finally {
      appConfig.uploadDir = previousUpload;
      if (previousPrivate === undefined) delete process.env.PRIVATE_STORAGE_PATH;
      else process.env.PRIVATE_STORAGE_PATH = previousPrivate;
      await rm(root, { recursive: true, force: true });
    }
  });
});
