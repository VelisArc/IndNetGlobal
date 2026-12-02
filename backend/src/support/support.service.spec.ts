import { ConflictException, ForbiddenException } from '@nestjs/common';
import { SupportService } from './support.service';

const actor = {
  id: 'user-1',
  organization_id: 'org-1',
  role: 'org_admin',
};

const platformActor = {
  id: 'agent-1',
  organization_id: 'org-platform',
  role: 'platform_support',
};

const makeRepo = () => ({
  find: jest.fn().mockResolvedValue([]),
  findOne: jest.fn().mockResolvedValue(null),
  create: jest.fn((v) => ({ ...v })),
  save: jest.fn(async (v) => (Array.isArray(v) ? v : { id: 'id-1', ...v })),
  update: jest.fn().mockResolvedValue({ affected: 1 }),
  createQueryBuilder: jest.fn(() => ({
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    skip: jest.fn().mockReturnThis(),
    take: jest.fn().mockReturnThis(),
    getMany: jest.fn().mockResolvedValue([]),
    getManyAndCount: jest.fn().mockResolvedValue([[], 0]),
  })),
});

const makeSlaRepo = (policies: any[] = []) => {
  const repo = makeRepo();
  repo.find.mockImplementation(async () => policies);
  return repo;
};

const makeDataSource = () => ({
  transaction: async (fn: any) => fn({ getRepository: () => null }),
});

const buildService = (
  ticketRepo: any,
  messageRepo: any,
  slaRepo: any,
  options: { webhooks?: any; audit?: any } = {},
) =>
  new SupportService(
    ticketRepo,
    messageRepo,
    slaRepo,
    makeDataSource() as any,
    options.audit || ({ log: jest.fn().mockResolvedValue({}) } as any),
    options.webhooks,
  );

describe('SupportService', () => {
  it('computes SLA due dates from an organization-specific policy in preference', async () => {
    const slaRepo = makeSlaRepo([
      {
        id: 'policy-org',
        organization_id: 'org-1',
        priority: 'high',
        first_response_minutes: 30,
        resolution_minutes: 180,
        is_active: true,
      },
      {
        id: 'policy-platform',
        organization_id: null,
        priority: 'high',
        first_response_minutes: 999,
        resolution_minutes: 9999,
        is_active: true,
      },
    ]);
    const service = buildService(makeRepo(), makeRepo(), slaRepo);

    const resolved = await service.resolvePolicy('org-1', 'high');

    expect(resolved.source).toBe('organization');
    expect(resolved.first_response_minutes).toBe(30);
    expect(resolved.policy?.id).toBe('policy-org');

    const ticket = await service.createTicket(actor, {
      subject: 'Invoice mismatch on PO-4471',
      description: 'The billed quantity does not match the received quantity.',
      priority: 'high',
    });

    const firstDue = new Date(ticket.first_response_due_at).getTime();
    const resolutionDue = new Date(ticket.resolution_due_at).getTime();
    expect((resolutionDue - firstDue) / 60000).toBe(180 - 30);
    expect(ticket.sla_policy_id).toBe('policy-org');
  });

  it('falls back to a platform-wide policy when the org has none', async () => {
    const slaRepo = makeSlaRepo([
      {
        id: 'policy-platform',
        organization_id: null,
        priority: 'low',
        first_response_minutes: 120,
        resolution_minutes: 600,
        is_active: true,
      },
    ]);
    const service = buildService(makeRepo(), makeRepo(), slaRepo);

    const resolved = await service.resolvePolicy('org-1', 'low');

    expect(resolved.source).toBe('platform');
    expect(resolved.first_response_minutes).toBe(120);
    expect(resolved.policy?.id).toBe('policy-platform');
  });

  it('falls back to the built-in targets when no policy exists', async () => {
    const service = buildService(makeRepo(), makeRepo(), makeSlaRepo([]));

    const urgent = await service.resolvePolicy('org-1', 'urgent');
    expect(urgent.source).toBe('builtin');
    expect(urgent.first_response_minutes).toBe(15);
    expect(urgent.resolution_minutes).toBe(480);
  });

  it('captures first_response_at when a platform agent replies', async () => {
    const ticketId = '11111111-1111-4111-8111-111111111111';
    const ticketRepo = makeRepo();
    const ticket = {
      id: ticketId,
      organization_id: 'org-1',
      ticket_number: 'SUP-20261130-1001',
      subject: 'Login fails',
      status: 'open',
      priority: 'normal',
      version: 1,
      first_response_at: null,
      first_response_due_at: new Date(Date.now() + 3600_000),
      resolution_due_at: new Date(Date.now() + 7200_000),
    };
    ticketRepo.findOne.mockResolvedValue(ticket);

    const service = buildService(ticketRepo, makeRepo(), makeSlaRepo([]));

    const result = await service.addMessage(platformActor, ticketId, {
      body: 'We are looking into this now.',
    });

    expect(result.ticket.first_response_at).toBeInstanceOf(Date);
    expect(ticketRepo.update).toHaveBeenCalledWith(
      { id: ticketId },
      expect.objectContaining({
        status: 'pending',
        first_response_at: expect.any(Date),
      }),
    );
  });

  it('reopening a closed ticket clears resolved_at/closed_at and re-arms the SLA clock', async () => {
    const ticketId = '22222222-2222-4222-8222-222222222222';
    const ticketRepo = makeRepo();
    const originalDue = new Date(Date.now() - 86_400_000);
    const closedTicket = {
      id: ticketId,
      organization_id: 'org-1',
      ticket_number: 'SUP-20261130-1002',
      subject: 'Billing question',
      status: 'closed',
      priority: 'low',
      version: 3,
      assigned_to_user_id: null,
      first_response_at: new Date(),
      resolved_at: new Date(Date.now() - 3600_000),
      closed_at: new Date(),
      first_response_due_at: originalDue,
      resolution_due_at: originalDue,
    };
    ticketRepo.findOne.mockResolvedValue(closedTicket);
    ticketRepo.save.mockImplementation(async (v: any) => ({ ...closedTicket, ...v }));

    const service = buildService(ticketRepo, makeRepo(), makeSlaRepo([]));

    const result = await service.updateTicket(platformActor, ticketId, {
      status: 'pending',
    });

    expect(result.ticket.resolved_at).toBeNull();
    expect(result.ticket.closed_at).toBeNull();
    expect(new Date(result.ticket.resolution_due_at).getTime()).toBeGreaterThan(
      Date.now(),
    );
    // Built-in low target: 480 first response / 5760 resolution minutes.
    expect(
      (new Date(result.ticket.resolution_due_at).getTime() -
        new Date(result.ticket.first_response_due_at).getTime()) /
        60000,
    ).toBe(5760 - 480);
  });

  it('rejects internal notes from organization members', async () => {
    const ticketId = '33333333-3333-4333-8333-333333333333';
    const ticketRepo = makeRepo();
    ticketRepo.findOne.mockResolvedValue({
      id: ticketId,
      organization_id: 'org-1',
      status: 'open',
      ticket_number: 'SUP-20261130-1003',
      version: 1,
    });
    const service = buildService(ticketRepo, makeRepo(), makeSlaRepo([]));

    await expect(
      service.addMessage(actor, ticketId, {
        body: 'Internal only',
        is_internal_note: true,
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('allows CSAT only on solved/closed tickets and only for the requester', async () => {
    const ticketId = '44444444-4444-4444-8444-444444444444';
    const ticketRepo = makeRepo();
    const openTicket = {
      id: ticketId,
      organization_id: 'org-1',
      ticket_number: 'SUP-20261130-1004',
      status: 'open',
      requester_user_id: 'user-1',
      version: 1,
    };
    ticketRepo.findOne.mockResolvedValue(openTicket);
    const service = buildService(ticketRepo, makeRepo(), makeSlaRepo([]));

    await expect(
      service.submitCsat(actor, ticketId, { score: 5 }),
    ).rejects.toThrow(ConflictException);

    // Only the requester may rate, and only once solved/closed.
    ticketRepo.findOne.mockResolvedValue({
      ...openTicket,
      status: 'solved',
      requester_user_id: 'someone-else',
    });
    await expect(
      service.submitCsat(actor, ticketId, { score: 5 }),
    ).rejects.toThrow(ForbiddenException);

    ticketRepo.findOne.mockResolvedValue({
      ...openTicket,
      status: 'solved',
    });
    const saved = await service.submitCsat(actor, ticketId, {
      score: 4,
      comment: 'Fast resolution',
    });
    expect(saved.csat_score).toBe(4);
    expect(saved.csat_comment).toBe('Fast resolution');
  });

  it('enforces status transition guards for organization admins', async () => {
    const ticketId = '55555555-5555-4555-8555-555555555555';
    const ticketRepo = makeRepo();
    ticketRepo.findOne.mockResolvedValue({
      id: ticketId,
      organization_id: 'org-1',
      ticket_number: 'SUP-20261130-1005',
      status: 'open',
      priority: 'normal',
      version: 1,
      assigned_to_user_id: null,
      first_response_at: null,
      first_response_due_at: new Date(Date.now() + 3600_000),
      resolution_due_at: new Date(Date.now() + 7200_000),
    });
    const service = buildService(ticketRepo, makeRepo(), makeSlaRepo([]));

    // Org admins may only park or close their own tickets.
    await expect(
      service.updateTicket(actor, ticketId, { status: 'solved' }),
    ).rejects.toThrow(ForbiddenException);
    await expect(
      service.updateTicket(actor, ticketId, { priority: 'urgent' }),
    ).rejects.toThrow(ForbiddenException);

    // Closing requires 'solved' first for non-platform roles.
    await expect(
      service.updateTicket(actor, ticketId, { status: 'closed' }),
    ).rejects.toThrow(ConflictException);

    const parked = await service.updateTicket(actor, ticketId, {
      status: 'awaiting_customer',
    });
    expect(parked.ticket.status).toBe('awaiting_customer');
  });

  it('allows a platform agent to close an unsolved ticket directly', async () => {
    const ticketId = '66666666-6666-4666-8666-666666666666';
    const ticketRepo = makeRepo();
    const ticket = {
      id: ticketId,
      organization_id: 'org-9',
      ticket_number: 'SUP-20261130-1006',
      status: 'open',
      priority: 'high',
      version: 2,
      assigned_to_user_id: null,
      first_response_at: null,
      resolved_at: null,
      closed_at: null,
      first_response_due_at: new Date(Date.now() + 3600_000),
      resolution_due_at: new Date(Date.now() + 7200_000),
    };
    ticketRepo.findOne.mockResolvedValue(ticket);
    ticketRepo.save.mockImplementation(async (v: any) => ({ ...ticket, ...v }));
    const service = buildService(ticketRepo, makeRepo(), makeSlaRepo([]));

    const result = await service.updateTicket(platformActor, ticketId, {
      status: 'closed',
    });

    expect(result.ticket.status).toBe('closed');
    expect(result.ticket.closed_at).toBeInstanceOf(Date);
  });

  it('retries ticket number allocation until a free number is found', async () => {
    const ticketRepo = makeRepo();
    ticketRepo.findOne
      .mockResolvedValueOnce({ id: 'taken-1' })
      .mockResolvedValueOnce({ id: 'taken-2' })
      .mockResolvedValue(null);
    ticketRepo.save.mockImplementation(async (v: any) => ({
      id: 'ticket-7',
      ...v,
    }));

    const service = buildService(ticketRepo, makeRepo(), makeSlaRepo([]));
    const created = await service.createTicket(actor, {
      subject: 'Portal outage',
      description: 'The dashboard will not load for any user.',
    });

    expect(created.ticket_number).toMatch(/^SUP-\d{8}-\d{4}$/);
    expect(ticketRepo.findOne).toHaveBeenCalledTimes(3);
  });

  it('raises ConflictException when every ticket number candidate collides', async () => {
    const ticketRepo = makeRepo();
    ticketRepo.findOne.mockResolvedValue({ id: 'always-taken' });
    const service = buildService(ticketRepo, makeRepo(), makeSlaRepo([]));

    await expect(
      service.createTicket(actor, {
        subject: 'Duplicate queue',
        description: 'This should exhaust the retry budget.',
      }),
    ).rejects.toThrow(ConflictException);
    expect(ticketRepo.findOne).toHaveBeenCalledTimes(6);
  });

  it('rejects a second active SLA policy for the same org and priority', async () => {
    const slaRepo = makeSlaRepo([
      {
        id: 'policy-existing',
        organization_id: 'org-1',
        priority: 'normal',
        is_active: true,
      },
    ]);
    const service = buildService(makeRepo(), makeRepo(), slaRepo);

    await expect(
      service.createSlaPolicy(actor, {
        name: 'Duplicate policy',
        priority: 'normal',
        first_response_minutes: 60,
        resolution_minutes: 600,
      }),
    ).rejects.toThrow(ConflictException);

    // A different priority on the same scope is accepted.
    slaRepo.find.mockResolvedValue([]);
    const created = await service.createSlaPolicy(actor, {
      name: 'High priority',
      priority: 'high',
      first_response_minutes: 45,
      resolution_minutes: 400,
    });
    expect(created.name).toBe('High priority');
  });

  it('emits webhook events for ticket creation and replies', async () => {
    const webhooks = { dispatchEvent: jest.fn().mockResolvedValue(undefined) };
    const ticketRepo = makeRepo();
    ticketRepo.save.mockImplementation(async (v: any) => ({
      id: 'ticket-8',
      ...v,
    }));
    const service = buildService(
      ticketRepo,
      makeRepo(),
      makeSlaRepo([]),
      { webhooks },
    );

    await service.createTicket(actor, {
      subject: 'Webhook check',
      description: 'Verify the created event fires.',
    });
    expect(webhooks.dispatchEvent).toHaveBeenCalledWith(
      'org-1',
      'support.ticket_created',
      expect.objectContaining({
        ticket_number: expect.stringMatching(/^SUP-\d{8}-\d{4}$/),
      }),
    );

    const detailTicket = {
      id: '88888888-8888-4888-8888-888888888888',
      organization_id: 'org-1',
      ticket_number: 'SUP-20261130-1008',
      status: 'open',
      version: 1,
      first_response_at: null,
    };
    ticketRepo.findOne.mockResolvedValue(detailTicket);
    await service.addMessage(actor, detailTicket.id, { body: 'Still investigating' });
    expect(webhooks.dispatchEvent).toHaveBeenCalledWith(
      'org-1',
      'support.ticket_replied',
      expect.objectContaining({ author_type: 'customer' }),
    );
  });
});