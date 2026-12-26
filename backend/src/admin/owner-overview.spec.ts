import { AdminController } from './admin.controller';

describe('owner overview action queues', () => {
  it('returns role-filtered queues with the existing overview response', async () => {
    const overview = { stats: { users: { total: 5 } } };
    const queues = [{ id: 'verification', label: 'Verification reviews', href: '/admin/verifications', count: 2 }];
    const admin = { getOverview: jest.fn().mockResolvedValue(overview) };
    const actions = { getQueues: jest.fn().mockResolvedValue(queues) };
    const controller = new AdminController(admin as any, {} as any, {} as any, {} as any, actions as any);
    await expect(controller.overview({ user: { role: 'platform_support' } }))
      .resolves.toEqual({ ...overview, action_center: queues });
    expect(actions.getQueues).toHaveBeenCalledWith('platform_support');
  });
});
