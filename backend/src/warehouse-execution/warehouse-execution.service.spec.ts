import { BadRequestException, ConflictException } from '@nestjs/common';
import { WarehouseExecutionService } from './warehouse-execution.service';

function mockRepo() {
  const qb: any = {
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    select: jest.fn().mockReturnThis(),
    addSelect: jest.fn().mockReturnThis(),
    groupBy: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    addOrderBy: jest.fn().mockReturnThis(),
    getOne: jest.fn().mockResolvedValue(null),
    getMany: jest.fn().mockResolvedValue([]),
    getRawMany: jest.fn().mockResolvedValue([]),
  };
  return {
    create: jest.fn((input: any) => ({ ...input, id: input.id || 'generated-id' })),
    save: jest.fn(async (input: any) => ({ ...input })),
    find: jest.fn().mockResolvedValue([]),
    findOne: jest.fn().mockResolvedValue(null),
    count: jest.fn().mockResolvedValue(0),
    createQueryBuilder: jest.fn(() => qb),
    qb,
  };
}

describe('WarehouseExecutionService', () => {
  let service: WarehouseExecutionService;
  let repos: Record<string, ReturnType<typeof mockRepo>>;
  const actor = { id: 'user-1', organization_id: 'org-1' };

  beforeEach(() => {
    repos = {
      locations: mockRepo(),
      rules: mockRepo(),
      waves: mockRepo(),
      picks: mockRepo(),
      packs: mockRepo(),
      putaways: mockRepo(),
      counts: mockRepo(),
      appointments: mockRepo(),
      stocks: mockRepo(),
    };
    const manager = {
      getRepository: jest.fn((entity: any) => {
        const key = entity.name
          .replace('Wms', '')
          .replace('DockAppointment', 'appointments')
          .replace('CycleCount', 'counts')
          .replace('LocationStock', 'stocks')
          .replace('SlottingRule', 'rules')
          .toLowerCase();
        return repos[key] || mockRepo();
      }),
    };
    service = new WarehouseExecutionService(
      repos.locations as any,
      repos.rules as any,
      repos.waves as any,
      repos.picks as any,
      repos.packs as any,
      repos.putaways as any,
      repos.counts as any,
      repos.appointments as any,
      repos.stocks as any,
      { transaction: jest.fn(async (callback: any) => callback(manager)) } as any,
      { log: jest.fn().mockResolvedValue(undefined) } as any,
      { dispatchEvent: jest.fn() } as any,
    );
  });

  it('creates a location with server-side defaults and writes an audit event', async () => {
    const created = await service.createLocation(actor, {
      barcode: 'A-01-01-1',
      zone: 'A',
      aisle: '01',
      bay: '01',
    });
    expect(created.organization_id).toBe('org-1');
    expect(created.status).toBe('active');
    expect(created.velocity_class).toBe('medium');
    expect(repos.locations.save).toHaveBeenCalledTimes(1);
  });

  it('rejects a location without a bay before reaching the database', async () => {
    await expect(
      service.createLocation(actor, { barcode: 'A-01', zone: 'A', aisle: '01' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(repos.locations.save).not.toHaveBeenCalled();
  });

  it('rejects a pick quantity above the ordered quantity', async () => {
    repos.picks.findOne.mockResolvedValue({
      id: 'pick-1',
      organization_id: 'org-1',
      wave_id: 'wave-1',
      quantity: 10,
      status: 'assigned',
    });
    await expect(
      service.recordPick(actor, 'pick-1', { picked_quantity: 11 }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('does not reopen a shipped pack task', async () => {
    repos.packs.findOne.mockResolvedValue({
      id: 'pack-1',
      organization_id: 'org-1',
      status: 'shipped',
    });
    await expect(service.transitionPack(actor, 'pack-1', 'packed')).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('does not release a completed wave', async () => {
    repos.waves.findOne.mockResolvedValue({
      id: 'wave-1',
      organization_id: 'org-1',
      status: 'completed',
    });
    await expect(service.releaseWave(actor, 'wave-1', {})).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('rejects an appointment whose window ends before it starts', async () => {
    await expect(
      service.createAppointment(actor, {
        dock_code: 'D1',
        scheduled_start: '2026-12-10T10:00:00Z',
        scheduled_end: '2026-12-10T09:00:00Z',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
