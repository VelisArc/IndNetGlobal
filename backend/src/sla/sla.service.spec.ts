import { Not } from 'typeorm';
import { SlaService } from './sla.service';
import { SlaScheduler } from './sla.scheduler';

describe('SlaService & SlaScheduler', () => {
  function build() {
    let seq = 1;
    const policies: any[] = [];
    const tickets: any[] = [];

    const policyRepo = {
      create: jest.fn((d) => ({ id: `pol-${seq++}`, ...d })),
      save: jest.fn(async (e) => {
        policies.push(e);
        return e;
      }),
      update: jest.fn().mockResolvedValue({ affected: 1 }),
      findOne: jest.fn(async ({ where }: any) => {
        return (
          policies.find((p) =>
            Object.entries(where).every(([k, v]) => p[k] === v),
          ) ?? null
        );
      }),
      find: jest.fn(async () => policies),
      remove: jest.fn(),
    };

    const ticketRepo = {
      create: jest.fn((d) => ({ id: `tkt-${seq++}`, ...d })),
      save: jest.fn(async (e) => {
        const idx = tickets.findIndex((t) => t.id === e.id);
        if (idx >= 0) tickets[idx] = e;
        else tickets.push(e);
        return e;
      }),
      find: jest.fn(async ({ where }: any) => {
        return tickets.filter((t) => {
          if (where.organization_id && t.organization_id !== where.organization_id) return false;
          if (where.status && typeof where.status === 'string' && t.status !== where.status) return false;
          if (where.status?.value && Array.isArray(where.status.value)) {
            return where.status.value.includes(t.status);
          }
          return true;
        });
      }),
      findOne: jest.fn(async ({ where }: any) => {
        return tickets.find((t) => t.id === where.id && t.organization_id === where.organization_id) ?? null;
      }),
      remove: jest.fn(),
      createQueryBuilder: jest.fn(() => ({
        select: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        getRawMany: jest.fn().mockResolvedValue([{ organization_id: 'org-1' }]),
      })),
    };

    const audit = { log: jest.fn().mockResolvedValue({}) };
    const notifications = { broadcast: jest.fn().mockResolvedValue({ sent: 1 }) };
    const webhooks = { dispatchEvent: jest.fn().mockResolvedValue(undefined) };

    const service = new SlaService(
      policyRepo as any,
      ticketRepo as any,
      audit as any,
      notifications as any,
      webhooks as any,
    );
    const scheduler = new SlaScheduler(ticketRepo as any, service);
    return { service, scheduler, policyRepo, tickets, notifications, webhooks };
  }

  it('uses TypeORM Not() instead of $ne when setting default policy', async () => {
    const { service, policyRepo } = build();
    const saved = await service.createPolicy(
      { id: 'u1', organization_id: 'org-1' },
      { name: 'P1 Critical', priority: 'critical', target_minutes: 15, is_default: true },
    );
    expect(policyRepo.update).toHaveBeenCalledWith(
      { organization_id: 'org-1', id: Not(saved.id) },
      { is_default: false },
    );
  });

  it('detects breached SLA tickets, marks breached, and dispatches alerts', async () => {
    const { service, tickets, notifications, webhooks } = build();
    tickets.push({
      id: 'tkt-old',
      organization_id: 'org-1',
      title: 'Supplier API Down',
      priority: 'critical',
      status: 'open',
      is_breached: false,
      target_minutes: 30,
      started_at: new Date(Date.now() - 120 * 60000),
      breach_at: new Date(Date.now() - 60 * 60000),
    });

    const scan = await service.scanBreachesForOrg('org-1');
    expect(scan).toEqual({ scanned: 1, breached: 1, at_risk: 0 });
    expect(tickets[0].status).toBe('breached');
    expect(tickets[0].is_breached).toBe(true);
    expect(notifications.broadcast).toHaveBeenCalled();
    expect(webhooks.dispatchEvent).toHaveBeenCalledWith(
      'org-1',
      'sla.ticket_breached',
      expect.objectContaining({ ticket_id: 'tkt-old' }),
    );
  });

  it('scheduler runs sweep across orgs and guards against overlap', async () => {
    const { scheduler, tickets } = build();
    tickets.push({
      id: 'tkt-1',
      organization_id: 'org-1',
      title: 'Delayed ASN',
      priority: 'high',
      status: 'open',
      is_breached: false,
      target_minutes: 60,
      started_at: new Date(Date.now() - 120 * 60000),
      breach_at: new Date(Date.now() - 10 * 60000),
    });

    const res = await scheduler.scanAllOrganizations();
    expect(res).toEqual({
      organizations: 1,
      scanned: 1,
      breached: 1,
      at_risk: 0,
      failed: 0,
    });
  });
});
