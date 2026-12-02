import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { ComplaintManagementService } from './complaint-management.service';
import {
  Complaint,
  ComplaintEscalation,
  ComplaintFeedback,
  ComplaintSLAPolicy,
  COMPLAINT_CATEGORY,
  COMPLAINT_CHANNEL,
  COMPLAINT_PRIORITY,
  COMPLAINT_STATUS,
} from './entities/index';

describe('ComplaintManagementService', () => {
  const actor = {
    id: 'user-1',
    user_id: 'user-1',
    organization_id: 'org-1',
  };

  const makeRepo = () => ({
    find: jest.fn().mockResolvedValue([]),
    findOne: jest.fn().mockResolvedValue(null),
    create: jest.fn((v: any) => ({ id: '11111111-1111-4111-8111-111111111111', ...v })),
    save: jest.fn(async (v: any) => ({ id: v.id || '11111111-1111-4111-8111-111111111111', ...v })),
    createQueryBuilder: jest.fn(() => ({
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      getMany: jest.fn().mockResolvedValue([]),
      getOne: jest.fn().mockResolvedValue(null),
    })),
    count: jest.fn().mockResolvedValue(0),
  });

  const audit = { log: jest.fn().mockResolvedValue({}) };
  const webhooks = { dispatchEvent: jest.fn().mockResolvedValue(undefined) };
  const dataSource = {
    transaction: jest.fn(async (cb: any) => cb({
      getRepository: () => makeRepo(),
    })),
  } as any;

  const complaintsRepo = makeRepo();
  const escalationsRepo = makeRepo();
  const feedbackRepo = makeRepo();
  const slaPoliciesRepo = makeRepo();

  const service = new ComplaintManagementService(
    complaintsRepo as any,
    escalationsRepo as any,
    feedbackRepo as any,
    slaPoliciesRepo as any,
    dataSource,
    audit as any,
    webhooks as any,
  );

  it('creates a complaint with SLA and default status open', async () => {
    complaintsRepo.count = jest.fn().mockResolvedValue(0);
    complaintsRepo.create = jest.fn((v: any) => ({ ...v }));
    complaintsRepo.save = jest.fn(async (v: any) => v);
    dataSource.transaction = jest.fn(async (cb: any) => cb(makeRepo()));

    const res = await service.createComplaint(actor, {
      customer_name: 'Priya Sharma',
      customer_email: 'priya@example.com',
      category: 'product_quality',
      priority: 'high',
      channel: 'email',
      subject: 'Product arrived damaged',
      description: 'The item was cracked on arrival',
      initial_interaction: 'Customer reports damaged packaging',
    });

    expect(res.status).toBe('open');
    expect(res.complaint_number).toMatch(/^CMP-/);
    expect(res.category).toBe('product_quality');
    expect(res.priority).toBe('high');
    expect(res.sla).toBeDefined();
    expect(res.sla.first_response_due).toBeDefined();
    expect(audit.log).toHaveBeenCalled();
    expect(webhooks.dispatchEvent).toHaveBeenCalled();
  });

  it('acknowledges an open complaint', async () => {
    const complaint = { id: 'cmp-1', status: 'open', ...makeRepo().create({}) } as any;
    complaintsRepo.findOne = jest.fn().mockResolvedValue(complaint);
    complaintsRepo.save = jest.fn(async (v: any) => v);

    const res = await service.acknowledgeComplaint(actor, 'cmp-1', {});
    expect(res.status).toBe('acknowledged');
    expect(res.acknowledged_at).toBeTruthy();
    expect(res.sla.first_response_at).toBeTruthy();
  });

  it('rejects acknowledging a non-open complaint', async () => {
    const complaint = { id: 'cmp-1', status: 'resolved', ...makeRepo().create({}) } as any;
    complaintsRepo.findOne = jest.fn().mockResolvedValue(complaint);

    await expect(service.acknowledgeComplaint(actor, 'cmp-1', {})).rejects.toThrow(ConflictException);
  });

  it('assigns a complaint to a user', async () => {
    const complaint = { id: 'cmp-1', status: 'open', sla: {}, ...makeRepo().create({}) } as any;
    complaintsRepo.findOne = jest.fn().mockResolvedValue(complaint);
    complaintsRepo.save = jest.fn(async (v: any) => v);

    const res = await service.assignComplaint(actor, 'cmp-1', { assigned_to: '11111111-1111-4111-8111-111111111111', assigned_to_team: 'Support' });
    expect(res.assigned_to).toBe('11111111-1111-4111-8111-111111111111');
    expect(res.assigned_to_team).toBe('Support');
  });

  it('escalates a complaint', async () => {
    const complaint = { id: 'cmp-1', status: 'investigating', priority: 'high', sla: {}, ...makeRepo().create({}) } as any;
    complaintsRepo.findOne = jest.fn().mockResolvedValue(complaint);
    complaintsRepo.save = jest.fn(async (v: any) => v);
    escalationsRepo.create = jest.fn((v: any) => ({ ...v }));
    escalationsRepo.save = jest.fn(async (v: any) => v);

    const res = await service.escalateComplaint(actor, 'cmp-1', {
      reason: 'Customer threatened legal action',
      escalated_to: '11111111-1111-4111-8111-111111111111',
    });
    expect(res.complaint.status).toBe('escalated');
    expect(res.complaint.is_escalated).toBe(true);
    expect(res.escalation.reason).toBe('Customer threatened legal action');
  });

  it('rejects escalation from closed status', async () => {
    const complaint = { id: 'cmp-1', status: 'closed', ...makeRepo().create({}) } as any;
    complaintsRepo.findOne = jest.fn().mockResolvedValue(complaint);

    await expect(service.escalateComplaint(actor, 'cmp-1', {
      reason: 'test',
      escalated_to: 'user-3',
    })).rejects.toThrow(ConflictException);
  });

  it('adds an interaction to a complaint', async () => {
    const complaint = { id: 'cmp-1', status: 'open', interactions: [], ...makeRepo().create({}) } as any;
    complaintsRepo.findOne = jest.fn().mockResolvedValue(complaint);
    complaintsRepo.save = jest.fn(async (v: any) => v);

    const res = await service.addInteraction(actor, 'cmp-1', {
      channel: 'phone',
      direction: 'outbound',
      subject: 'Callback to customer',
      message: 'Called customer to update status',
    });
    expect(res.interactions.length).toBe(1);
    expect(res.interactions[0].channel).toBe('phone');
  });

  it('resolves an investigating complaint', async () => {
    const complaint = { id: 'cmp-1', status: 'investigating', sla: {}, ...makeRepo().create({}) } as any;
    complaintsRepo.findOne = jest.fn().mockResolvedValue(complaint);
    complaintsRepo.save = jest.fn(async (v: any) => v);

    const res = await service.resolveComplaint(actor, 'cmp-1', {
      resolution: 'Replacement shipped',
      root_cause: 'Warehouse packing error',
    });
    expect(res.status).toBe('resolved');
    expect(res.resolution).toBe('Replacement shipped');
    expect(res.resolved_at).toBeTruthy();
  });

  it('closes a resolved complaint', async () => {
    const complaint = { id: 'cmp-1', status: 'resolved', ...makeRepo().create({}) } as any;
    complaintsRepo.findOne = jest.fn().mockResolvedValue(complaint);
    complaintsRepo.save = jest.fn(async (v: any) => v);

    const res = await service.closeComplaint(actor, 'cmp-1');
    expect(res.status).toBe('closed');
    expect(res.closed_at).toBeTruthy();
  });

  it('reopens a closed complaint', async () => {
    const complaint = { id: 'cmp-1', status: 'closed', ...makeRepo().create({}) } as any;
    complaintsRepo.findOne = jest.fn().mockResolvedValue(complaint);
    complaintsRepo.save = jest.fn(async (v: any) => v);

    const res = await service.reopenComplaint(actor, 'cmp-1', {});
    expect(res.status).toBe('reopened');
    expect(res.reopened_at).toBeTruthy();
  });

  it('submits customer feedback', async () => {
    const complaint = { id: 'cmp-1', status: 'closed', ...makeRepo().create({}) } as any;
    complaintsRepo.findOne = jest.fn().mockResolvedValue(complaint);
    complaintsRepo.save = jest.fn(async (v: any) => v);
    feedbackRepo.findOne = jest.fn().mockResolvedValue(null);
    feedbackRepo.create = jest.fn((v: any) => ({ ...v }));
    feedbackRepo.save = jest.fn(async (v: any) => v);

    const res = await service.submitFeedback(actor, 'cmp-1', {
      rating: 4,
      comment: 'Happy with the resolution',
    });
    expect(res.rating).toBe(4);
    expect(res.comment).toBe('Happy with the resolution');
    expect(complaint.customer_satisfaction_score).toBe(4);
  });

  it('rejects duplicate feedback', async () => {
    const complaint = { id: 'cmp-1', status: 'closed', ...makeRepo().create({}) } as any;
    complaintsRepo.findOne = jest.fn().mockResolvedValue(complaint);
    feedbackRepo.findOne = jest.fn().mockResolvedValue({ id: 'fb-1' });

    await expect(service.submitFeedback(actor, 'cmp-1', { rating: 5 })).rejects.toThrow(ConflictException);
  });

  it('creates an SLA policy', async () => {
    slaPoliciesRepo.findOne = jest.fn().mockResolvedValue(null);
    slaPoliciesRepo.create = jest.fn((v: any) => ({ ...v }));
    slaPoliciesRepo.save = jest.fn(async (v: any) => v);

    const res = await service.createSLAPolicy(actor, {
      category: 'product_quality',
      priority: 'critical',
      first_response_hours: 1,
      resolution_hours: 4,
    });
    expect(res.category).toBe('product_quality');
    expect(res.priority).toBe('critical');
    expect(res.first_response_hours).toBe(1);
    expect(res.resolution_hours).toBe(4);
  });

  it('rejects duplicate SLA policy', async () => {
    slaPoliciesRepo.findOne = jest.fn().mockResolvedValue({ id: 'sla-1' });

    await expect(service.createSLAPolicy(actor, {
      category: 'product_quality',
      priority: 'critical',
      first_response_hours: 1,
      resolution_hours: 4,
    })).rejects.toThrow(ConflictException);
  });

  it('checks SLA breaches and flags overdue complaints', async () => {
    const now = new Date();
    const overdue = {
      id: 'cmp-1',
      status: 'open',
      sla: {
        first_response_due: new Date(Date.now() - 3600_000).toISOString(),
        resolution_due: new Date(Date.now() + 86_400_000).toISOString(),
        first_response_at: null,
        resolved_at: null,
        breached: false,
      },
      is_sla_breached: false,
    } as any;
    complaintsRepo.find = jest.fn().mockResolvedValue([overdue]);
    complaintsRepo.save = jest.fn(async (v: any) => v);

    const res = await service.checkSLABreaches('org-1');
    expect(res.breached).toBe(1);
    expect(res.updated[0].is_sla_breached).toBe(true);
    expect(res.updated[0].sla.breached).toBe(true);
  });

  it('returns summary with CSAT and SLA metrics', async () => {
    complaintsRepo.find = jest.fn().mockResolvedValue([
      { status: 'open', priority: 'high', customer_satisfaction_score: 0, acknowledged_at: null, resolved_at: null, closed_at: null, is_escalated: false, is_sla_breached: false },
      { status: 'resolved', priority: 'medium', customer_satisfaction_score: 4, acknowledged_at: new Date(), resolved_at: new Date(), closed_at: null, is_escalated: false, is_sla_breached: false },
    ] as any);

    const summary = await service.getSummary('org-1');
    expect(summary.total_complaints).toBe(2);
    expect(summary.by_status.open).toBe(1);
    expect(summary.by_status.resolved).toBe(1);
    expect(summary.average_csat).toBe(4);
    expect(summary.complaints_with_feedback).toBe(1);
  });

  it('throws NotFound for missing complaint', async () => {
    complaintsRepo.findOne = jest.fn().mockResolvedValue(null);
    await expect(service.getComplaint('org-1', 'missing')).rejects.toThrow(NotFoundException);
  });
});
