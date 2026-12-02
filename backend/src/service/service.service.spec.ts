import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { ServiceDeskService } from './service.service';

describe('ServiceDeskService', () => {
  const actor = { id: 'user-1', organization_id: 'org-1', first_name: 'Asha' };

  const makeRepo = (seed: any[] = []) => ({
    find: jest.fn().mockResolvedValue(seed),
    findOne: jest.fn().mockResolvedValue(seed[0] ?? null),
    create: jest.fn((v) => ({ ...v })),
    save: jest.fn(async (v) => ({ id: '44444444-4444-4444-8444-444444444444', ...v })),
    createQueryBuilder: jest.fn(() => ({
      select: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getRawOne: jest.fn().mockResolvedValue(null),
      getMany: jest.fn().mockResolvedValue(seed),
      getManyAndCount: jest.fn().mockResolvedValue([seed, seed.length]),
    })),
  });

  const audit = { log: jest.fn().mockResolvedValue({}) };
  const webhooks = { dispatchEvent: jest.fn().mockResolvedValue(undefined) };

  const build = (warrantySeed: any[] = [], ticketSeed: any[] = []) =>
    new ServiceDeskService(
      makeRepo(warrantySeed) as any,
      makeRepo(ticketSeed) as any,
      makeRepo([]) as any,
      audit as any,
      undefined,
      webhooks as any,
    );

  it('registers a warranty with a computed end date and emits an event', async () => {
    const service = build();
    const warranty = await service.registerWarranty(actor, {
      item_name: 'Centrifugal Pump 50kW',
      serial_number: 'SN-20261130-0001',
      sku: 'PUMP-50',
      customer_name: 'Sunrise Foods Pvt Ltd',
      start_date: '2026-11-30',
      coverage_months: 12,
      sla_hours: 24,
      visits_included: 4,
    });
    expect(warranty.registration_number).toMatch(/^WAR-\d{8}-0001$/);
    expect(warranty.end_date).toBe('2027-11-30');
    expect(warranty.status).toBe('active');
    expect(webhooks.dispatchEvent).toHaveBeenCalledWith(
      'org-1',
      'warranty.registered',
      expect.objectContaining({ end_date: '2027-11-30' }),
    );
  });

  it('rejects a claim raised against an expired warranty', async () => {
    const warrantyId = '11111111-1111-4111-8111-111111111111';
    const warrantySeed = [
      {
        id: warrantyId,
        organization_id: 'org-1',
        status: 'active',
        start_date: '2025-01-01',
        end_date: '2026-01-01',
        sla_hours: 24,
        visits_included: 0,
        visits_used: 0,
      },
    ];
    const service = build(warrantySeed);
    await expect(
      service.createTicket(actor, {
        title: 'Motor seizure',
        issue_type: 'warranty_claim',
        warranty_id: warrantyId,
        sla_hours: 24,
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('enforces the ticket lifecycle and blocks terminal transitions', async () => {
    const ticketSeed = [
      {
        id: 'tkt-1',
        organization_id: 'org-1',
        ticket_number: 'SVC-20261130-0001',
        status: 'open',
        covered_by_warranty: false,
        resolved_at: null,
        created_at: new Date(),
      },
    ];
    const service = build([], ticketSeed);
    const updated = await service.updateTicket(actor, 'tkt-1', {
      status: 'assigned',
      assignee_id: null,
    });
    expect(updated.status).toBe('assigned');

    const terminalSeed = [{ ...ticketSeed[0], id: 'tkt-2', status: 'closed', resolved_at: new Date() }];
    const service2 = build([], terminalSeed);
    await expect(
      service2.updateTicket(actor, 'tkt-2', { status: 'in_progress' }),
    ).rejects.toThrow(ConflictException);
  });

  it('requires a resolution summary before closing a ticket', async () => {
    const ticketSeed = [
      {
        id: 'tkt-3',
        organization_id: 'org-1',
        ticket_number: 'SVC-20261130-0003',
        status: 'in_progress',
        covered_by_warranty: true,
        resolved_at: null,
        created_at: new Date(),
      },
    ];
    const service = build([], ticketSeed);
    await expect(
      service.updateTicket(actor, 'tkt-3', { status: 'resolved' }),
    ).rejects.toThrow(BadRequestException);
  });

  it('summarises SLA exposure and warranty coverage', async () => {
    const now = Date.now();
    const ticketSeed = [
      {
        id: 't',
        organization_id: 'org-1',
        status: 'open',
        sla_due_at: new Date(now - 3600000),
        created_at: new Date(now - 7200000),
        resolved_at: null,
        resolution_cost: 0,
        issue_type: 'repair',
      },
      {
        id: 't2',
        organization_id: 'org-1',
        status: 'closed',
        sla_due_at: new Date(now + 3600000),
        created_at: new Date(now - 7200000),
        resolved_at: new Date(now - 3600000),
        resolution_cost: 2500,
        issue_type: 'repair',
      },
    ];
    const warrantySeed = [
      {
        organization_id: 'org-1',
        status: 'active',
        end_date: '2027-01-01',
      },
    ];
    const service = build(warrantySeed, ticketSeed);
    const summary = await service.summary(actor);
    expect(summary.tickets.open).toBe(1);
    expect(summary.tickets.sla_breached).toBe(1);
    expect(summary.warranties.active).toBe(1);
    expect(summary.tickets.avg_resolution_hours).toBeGreaterThan(0);
  });
});