import { DataSource } from 'typeorm';
import { OwnerActionCenterService } from './owner-action-center.service';

describe('OwnerActionCenterService', () => {
  it('only exposes queues the role can act on', async () => {
    const where = jest.fn().mockReturnValue({ getCount: async () => 3 });
    const db = { getRepository: jest.fn().mockReturnValue({
      createQueryBuilder: () => ({ where }),
    }) } as unknown as DataSource;
    const service = new OwnerActionCenterService(db);
    expect(await service.getQueues('platform_viewer')).toEqual([]);
    const queues = await service.getQueues('platform_support');
    expect(queues.map(queue => queue.id)).toEqual(['verification', 'chat', 'feedback']);
    expect(queues.every(queue => queue.count === 3)).toBe(true);
    expect(where).toHaveBeenCalledWith('item.status IN (:...statuses)', {
      statuses: ['pending', 'in_review', 'resubmitted'],
    });
  });

  it('reports unavailable counts independently of other queues', async () => {
    const db = { getRepository: jest.fn()
      .mockImplementationOnce(() => { throw new Error('unavailable'); })
      .mockReturnValue({ createQueryBuilder: () => ({
        where: () => ({ getCount: async () => 0 }),
      }) }) } as unknown as DataSource;
    const queues = await new OwnerActionCenterService(db).getQueues('owner');
    expect(queues).toHaveLength(7);
    expect(queues[0].count).toBeNull();
    expect(queues[1].count).toBe(0);
  });

  it('filters challenged settlements by settlement status', async () => {
    const where = jest.fn().mockReturnValue({ getCount: async () => 2 });
    const db = { getRepository: () => ({ createQueryBuilder: () => ({ where }) }) } as unknown as DataSource;
    const queues = await new OwnerActionCenterService(db).getQueues('platform_operations');
    expect(queues.find(queue => queue.id === 'settlements')).toMatchObject({
      href: '/admin/disputes?settlement=challenged', count: 2,
    });
    expect(where).toHaveBeenCalledWith('item.settlement_status IN (:...statuses)', { statuses: ['challenged'] });
  });
});
