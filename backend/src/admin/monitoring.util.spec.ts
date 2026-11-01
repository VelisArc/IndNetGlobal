import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { probeBackups, resolveIntegrationStatus } from './monitoring.util';

describe('resolveIntegrationStatus', () => {
  it('reports the API as healthy only when the request reaches it', () => {
    expect(
      resolveIntegrationStatus('backend', false, 'unavailable', false),
    ).toBe('healthy');
  });

  it('preserves database probe failures', () => {
    expect(
      resolveIntegrationStatus('database', true, 'unavailable', false),
    ).toBe('unavailable');
  });

  it('distinguishes enabled and disabled manual payment workflows from missing credentials', () => {
    expect(
      resolveIntegrationStatus('manual_payments', false, 'unknown', true),
    ).toBe('enabled');
    expect(
      resolveIntegrationStatus('manual_payments', false, 'unknown', false),
    ).toBe('disabled');
  });

  it('does not treat configured third-party credentials as a successful live probe', () => {
    expect(resolveIntegrationStatus('razorpay', true, 'unknown', false)).toBe(
      'configured',
    );
    expect(resolveIntegrationStatus('stripe', false, 'unknown', false)).toBe(
      'not_configured',
    );
  });
});

describe('probeBackups', () => {
  const makeDir = () =>
    fs.mkdtempSync(path.join(os.tmpdir(), 'indnet-backup-'));

  it('reports the newest dump and its age', () => {
    const dir = makeDir();
    const now = Date.now();
    const recent = path.join(dir, 'indnetglobal-20261029T190000Z.dump');
    const older = path.join(dir, 'indnetglobal-20261028T190000Z.dump');
    fs.writeFileSync(recent, 'x');
    fs.writeFileSync(older, 'x');
    fs.utimesSync(recent, new Date(now - 3_600_000), new Date(now - 3_600_000));
    fs.utimesSync(
      older,
      new Date(now - 30 * 3_600_000),
      new Date(now - 30 * 3_600_000),
    );

    const probe = probeBackups(dir, now);
    expect(probe.status).toBe('healthy');
    expect(probe.age_hours).toBe(1);
    expect(probe.note).toContain('indnetglobal-20261029T190000Z.dump');
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('flags a stale dump and an empty directory as unavailable', () => {
    const dir = makeDir();
    const now = Date.now();
    const stale = path.join(dir, 'indnetglobal-20261001T190000Z.dump');
    fs.writeFileSync(stale, 'x');
    fs.utimesSync(
      stale,
      new Date(now - 96 * 3_600_000),
      new Date(now - 96 * 3_600_000),
    );
    expect(probeBackups(dir, now).status).toBe('unavailable');

    const emptyDir = makeDir();
    expect(probeBackups(emptyDir, now).status).toBe('unavailable');
    fs.rmSync(dir, { recursive: true, force: true });
    fs.rmSync(emptyDir, { recursive: true, force: true });
  });

  it('reports an unreadable directory instead of throwing', () => {
    const probe = probeBackups(
      path.join(os.tmpdir(), 'indnet-missing-dir'),
      Date.now(),
    );
    expect(probe.status).toBe('unavailable');
    expect(probe.note).toContain('not readable');
  });
});
