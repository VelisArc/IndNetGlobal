import { CalibrationScheduler } from './calibration.scheduler';

describe('CalibrationScheduler', () => {
  it('scans distinct organizations and isolates per-org failures', async () => {
    const getRawMany = jest
      .fn()
      .mockResolvedValue([{ organization_id: 'org-1' }, { organization_id: 'org-2' }]);
    const instrumentRepo = {
      createQueryBuilder: jest.fn(() => ({
        select: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        getRawMany,
      })),
    };
    const calibrationService = {
      scanOverdueForOrg: jest
        .fn()
        .mockResolvedValueOnce({ overdue: 2, due_soon: 3 })
        .mockRejectedValueOnce(new Error('DB hiccup')),
    };

    const scheduler = new CalibrationScheduler(
      instrumentRepo as any,
      calibrationService as any,
    );
    const res = await scheduler.scanAllOrganizations();
    expect(res).toEqual({
      organizations: 2,
      overdue: 2,
      due_soon: 3,
      failed: 1,
    });
  });

  it('prevents overlapping cron ticks', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => {
      release = r;
    });
    const instrumentRepo = {
      createQueryBuilder: jest.fn(() => ({
        select: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        getRawMany: jest.fn(async () => {
          await gate;
          return [];
        }),
      })),
    };
    const calibrationService = { scanOverdueForOrg: jest.fn() };
    const scheduler = new CalibrationScheduler(
      instrumentRepo as any,
      calibrationService as any,
    );

    const p1 = scheduler.scanAllOrganizations();
    const p2 = await scheduler.scanAllOrganizations();
    expect(p2).toEqual({ organizations: 0, overdue: 0, due_soon: 0, failed: 0 });
    release();
    await p1;
  });
});
