import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';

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
    expect(admin.getOverview).toHaveBeenCalledWith(false);
    await controller.overview({ user: { role: 'platform_auditor' } });
    expect(admin.getOverview).toHaveBeenLastCalledWith(true);
  });

  it('does not query or return audit records for roles without audit access', async () => {
    const builder = () => ({ where() { return this; }, select() { return this; },
      addSelect() { return this; }, groupBy() { return this; }, orderBy() { return this; },
      getCount: async () => 3, getRawMany: async () => [] });
    const repo = () => ({ count: async () => 0, find: async () => [], createQueryBuilder: builder,
      manager: { connection: { options: { type: 'postgres' } } } });
    const audit = { createQueryBuilder: jest.fn(builder), find: jest.fn(async () => [
      { id: 'event', action: 'user.update', resource_type: 'user', organization_id: null },
    ]) };
    const service = Object.assign(Object.create(AdminService.prototype), {
      userRepo: repo(), orgRepo: repo(), productRepo: repo(), inquiryRepo: repo(), poRepo: repo(),
      geoListingRepo: repo(), subscriptionRepo: repo(), planRepo: repo(), connectionRepo: repo(), auditRepo: audit,
    }) as AdminService;
    const restricted = await service.getOverview(false);
    expect(restricted.stats.audit_events_24h).toBeNull();
    expect(restricted.recent_activity).toEqual([]);
    expect(audit.createQueryBuilder).not.toHaveBeenCalled();
    expect(audit.find).not.toHaveBeenCalled();
    const authorized = await service.getOverview(true);
    expect(authorized.stats.audit_events_24h).toBe(3);
    expect(authorized.recent_activity[0].id).toBe('event');
  });
});
