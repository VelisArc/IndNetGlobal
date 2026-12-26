import { DataSource } from 'typeorm';
import { ScheduledJobHealth } from './job-health.entity';
import { JobHealthService } from './job-health.service';

describe('shared scheduled job health', () => {
  let db: DataSource;
  beforeAll(async () => {
    db = await new DataSource({ type: 'better-sqlite3', database: ':memory:',
      entities: [ScheduledJobHealth], synchronize: true }).initialize();
  });
  afterAll(async () => { if (db?.isInitialized) await db.destroy(); });
  beforeEach(async () => { await db.getRepository(ScheduledJobHealth).clear(); });

  it('reports a stalled local execution even when shared history is available', async () => {
    const health = new JobHealthService(db);
    await health.begin('retention')();
    const finish = health.begin('retention');
    const now = Date.now();
    const clock = jest.spyOn(Date, 'now').mockReturnValue(now + 15 * 60_000 + 1000);
    try {
      const read = async () => (await health.sharedSnapshot()).find(job => job.name === 'retention')!;
      expect(await read()).toMatchObject({ status: 'stalled', running_for_ms: expect.any(Number) });
      await finish();
      expect((await read()).status).toBe('healthy');
    } finally { clock.mockRestore(); }
  });

  it('shares completed outcomes across instances and resets the failure streak on success', async () => {
    const first = new JobHealthService(db);
    const second = new JobHealthService(db);
    const read = async () => (await second.sharedSnapshot()).find(job => job.name === 'retention')!;
    const finish = first.begin('retention');
    await finish(true);
    await finish(true);
    expect(await read()).toMatchObject({ status: 'failed', consecutive_failures: 1, persistence_scope: 'shared' });
    await first.begin('retention')(true);
    expect(await read()).toMatchObject({ consecutive_failures: 2 });
    await second.begin('retention')();
    expect(await read()).toMatchObject({ status: 'healthy', consecutive_failures: 0 });
    expect((await read()).last_failure_at).toBeTruthy();
  });
});
