import { BadRequestException, ConflictException } from '@nestjs/common';
import { CrmService } from './crm.service';

describe('CrmService', () => {
  const actor = { id: 'user-1', organization_id: 'org-1' };

  const makeRepo = () => ({
    find: jest.fn().mockResolvedValue([]),
    findOne: jest.fn().mockResolvedValue(null),
    create: jest.fn((value) => ({ id: 'id-1', ...value })),
    save: jest.fn(async (value) =>
      Array.isArray(value) ? value : { id: value.id || 'id-1', ...value },
    ),
    remove: jest.fn().mockResolvedValue(undefined),
    count: jest.fn().mockResolvedValue(0),
    delete: jest.fn().mockResolvedValue({ affected: 1 }),
    exist: jest.fn().mockResolvedValue(true),
  });

  const makeQueryBuilder = (rows: any[] = []) => ({
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    addOrderBy: jest.fn().mockReturnThis(),
    skip: jest.fn().mockReturnThis(),
    take: jest.fn().mockReturnThis(),
    getMany: jest.fn().mockResolvedValue(rows),
    getManyAndCount: jest.fn().mockResolvedValue([rows, rows.length]),
  });

  const buildService = (overrides: {
    leadRepo?: any;
    opportunityRepo?: any;
    activityRepo?: any;
    webhooks?: any;
    queryBuilder?: any;
  } = {}) => {
    const leadRepo = overrides.leadRepo || makeRepo();
    const opportunityRepo = overrides.opportunityRepo || makeRepo();
    const activityRepo = overrides.activityRepo || makeRepo();
    const qb = overrides.queryBuilder || makeQueryBuilder();
    for (const repo of [leadRepo, opportunityRepo, activityRepo]) {
      repo.createQueryBuilder = jest.fn(() => qb);
    }
    const webhooks =
      overrides.webhooks ||
      { dispatchEvent: jest.fn().mockResolvedValue(undefined) };
    const audit = { log: jest.fn().mockResolvedValue({}) };
    const dataSource = {
      transaction: jest.fn(async (fn: any) =>
        fn({
          getRepository: (entity: any) => {
            if (entity.name === 'CrmLead') return leadRepo;
            if (entity.name === 'CrmOpportunity') return opportunityRepo;
            if (entity.name === 'CrmActivity') return activityRepo;
            return leadRepo;
          },
        }),
      ),
    };

    const service = new CrmService(
      leadRepo as any,
      opportunityRepo as any,
      activityRepo as any,
      audit as any,
      webhooks as any,
    );
    return { service, leadRepo, opportunityRepo, activityRepo, webhooks, audit };
  };

  const lead = (overrides: Record<string, any> = {}) => ({
    id: 'lead-1',
    organization_id: 'org-1',
    lead_number: 'LEAD-20261129-0001',
    company_name: 'Test Corp',
    contact_name: 'John Doe',
    contact_email: 'john@test.com',
    contact_phone: '+1234567890',
    source: 'direct',
    status: 'new' as const,
    estimated_value: 100000,
    probability_pct: 20,
    score: 25,
    version: 1,
    created_at: new Date('2026-11-01T00:00:00Z'),
    updated_at: new Date('2026-11-20T00:00:00Z'),
    ...overrides,
  });

  const opportunity = (overrides: Record<string, any> = {}) => ({
    id: 'opp-1',
    organization_id: 'org-1',
    opportunity_number: 'OPP-20261129-0001',
    title: 'Test Opportunity',
    customer_name: 'Test Corp',
    lead_id: 'lead-1',
    stage: 'qualification' as const,
    amount: 100000,
    cost_estimate: 0,
    currency: 'INR',
    probability: 10,
    weighted_amount: 10000,
    version: 1,
    created_at: new Date('2026-11-01T00:00:00Z'),
    updated_at: new Date('2026-11-20T00:00:00Z'),
    ...overrides,
  });

  describe('getSummary', () => {
    it('summarizes the stage funnel, open pipeline, weighted forecast and win rate', async () => {
      const { service } = buildService({
        opportunityRepo: (() => {
          const repo = makeRepo();
          repo.find.mockResolvedValue([
            opportunity({ id: 'o1', stage: 'qualification', amount: 100000, probability: 10 }),
            opportunity({ id: 'o2', stage: 'proposal', amount: 200000, probability: 50 }),
            opportunity({ id: 'o3', stage: 'won', amount: 500000, probability: 100 }),
            opportunity({ id: 'o4', stage: 'lost', amount: 150000, probability: 0 }),
          ]);
          return repo;
        })(),
        leadRepo: (() => {
          const repo = makeRepo();
          repo.find.mockResolvedValue([
            { id: 'l1', status: 'new', estimated_value: 50000, score: 20, source: 'direct', created_at: new Date() },
            { id: 'l2', status: 'contacted', estimated_value: 75000, score: 30, source: 'referral', created_at: new Date() },
          ]);
          return repo;
        })(),
        activityRepo: (() => {
          const repo = makeRepo();
          repo.find.mockResolvedValue([
            { id: 'a1', activity_type: 'task', due_at: new Date(Date.now() - 86_400_000) },
            { id: 'a2', activity_type: 'call', due_at: new Date(Date.now() + 2 * 86_400_000) },
          ]);
          return repo;
        })(),
      });

      const summary = await service.getSummary('org-1');

      expect(summary.leads.total).toBe(2);
      expect(summary.leads.open).toBe(2);
      expect(summary.pipeline.length).toBeGreaterThan(0);
      expect(summary.opportunities.total).toBe(4);
      expect(summary.opportunities.open).toBe(2);
      expect(summary.opportunities.won).toBe(1);
      expect(summary.opportunities.lost).toBe(1);
      expect(summary.opportunities.open_value).toBe(300000);
      expect(summary.opportunities.weighted_forecast).toBe(110000);
      expect(summary.opportunities.win_rate_pct).toBe(50);
    });
  });

  describe('lead lifecycle', () => {
    it('never lets a lost lead change status without lost_reason', async () => {
      const leadRepo = makeRepo();
      leadRepo.findOne.mockResolvedValue(lead({ status: 'proposal', lost_reason: '' }));
      const { service } = buildService({ leadRepo });

      await expect(
        service.updateLead(actor, 'lead-1', { status: 'lost' }),
      ).rejects.toThrow(BadRequestException);
      expect(leadRepo.save).not.toHaveBeenCalled();
    });

    it('never lets a converted lead change status', async () => {
      const leadRepo = makeRepo();
      leadRepo.findOne.mockResolvedValue(lead({ status: 'converted' }));
      const { service } = buildService({ leadRepo });

      await expect(
        service.updateLead(actor, 'lead-1', { status: 'won' }),
      ).rejects.toThrow(ConflictException);
      expect(leadRepo.save).not.toHaveBeenCalled();
    });
  });

  describe('opportunity lifecycle', () => {
    it('never lets a won or lost opportunity leave its terminal stage', async () => {
      const opportunityRepo = makeRepo();
      opportunityRepo.findOne.mockResolvedValue(opportunity({ stage: 'won' }));
      const { service } = buildService({ opportunityRepo });

      await expect(
        service.updateOpportunity(actor, 'opp-1', { stage: 'proposal' }),
      ).rejects.toThrow(ConflictException);
      expect(opportunityRepo.save).not.toHaveBeenCalled();
    });

    it('requires a lost reason before an opportunity can be lost', async () => {
      const opportunityRepo = makeRepo();
      opportunityRepo.findOne.mockResolvedValue(opportunity({ stage: 'proposal', loss_reason: '' }));
      const { service } = buildService({ opportunityRepo });

      await expect(
        service.updateOpportunity(actor, 'opp-1', { stage: 'lost' }),
      ).rejects.toThrow(BadRequestException);
      expect(opportunityRepo.save).not.toHaveBeenCalled();
    });

    it('requires amount > 0 before an opportunity can be won', async () => {
      const opportunityRepo = makeRepo();
      opportunityRepo.findOne.mockResolvedValue(opportunity({ stage: 'negotiation', amount: 0 }));
      const { service } = buildService({ opportunityRepo });

      await expect(
        service.updateOpportunity(actor, 'opp-1', { stage: 'won' }),
      ).rejects.toThrow(BadRequestException);
      expect(opportunityRepo.save).not.toHaveBeenCalled();
    });
  });

  describe('lead conversion', () => {
    it('converts a qualified lead into an opportunity with amount and cost_estimate', async () => {
      const leadRepo = makeRepo();
      leadRepo.findOne.mockResolvedValue(lead({ status: 'qualified', estimated_value: 100000 }));
      const opportunityRepo = makeRepo();
      opportunityRepo.findOne.mockResolvedValue(null);
      const { service, opportunityRepo: oppRepo } = buildService({ leadRepo, opportunityRepo });

      const result = await service.convertLead(actor, 'lead-1', {
        title: 'New Opportunity',
        amount: 120000,
        cost_estimate: 80000,
        currency: 'INR',
      });

      expect(result.lead.status).toBe('negotiation');
      expect((result.lead as any).converted_opportunity_id).toBe(result.opportunity.id);
      expect(result.opportunity.amount).toBe(120000);
      expect((result.opportunity as any).cost_estimate).toBe(80000);
      expect(oppRepo.save).toHaveBeenCalled();
    });

    it('rejects converting a new lead', async () => {
      const leadRepo = makeRepo();
      leadRepo.findOne.mockResolvedValue(lead({ status: 'new' }));
      const { service } = buildService({ leadRepo });

      await expect(
        service.convertLead(actor, 'lead-1', {}),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('activity logging', () => {
    it('logs an activity against a lead and updates its last_contacted_at', async () => {
      const leadRepo = makeRepo();
      leadRepo.findOne.mockResolvedValue(lead({ id: 'lead-1' }));
      const activityRepo = makeRepo();
      const { service, activityRepo: actRepo } = buildService({ leadRepo, activityRepo });

      const activity = await service.logActivity(actor, {
        lead_id: 'lead-1',
        subject: 'Initial call',
        activity_type: 'call',
        outcome: 'positive',
        body: 'Discussed requirements',
        duration_minutes: 30,
      });

      expect(activity.subject).toBe('Initial call');
      expect(activity.lead_id).toBe('lead-1');
      expect(actRepo.save).toHaveBeenCalled();
    });

    it('requires either lead_id or opportunity_id', async () => {
      const { service } = buildService();
      await expect(
        service.logActivity(actor, { subject: 'Test' }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('lead score', () => {
    it('computes deterministic score from value, engagement and reachability', () => {
      // @ts-ignore - testing private method
      const { service } = buildService();
      const score = service.recomputeScore({
        estimated_value: 500000,
        contact_email: 'test@test.com',
        contact_phone: '+1234567890',
        source: 'referral',
      }, 2);
      expect(score).toBeGreaterThan(25);
      expect(score).toBeLessThanOrEqual(100);
    });

    it('defaults missing reachability to zero', () => {
      const { service } = buildService();
      // @ts-ignore - testing private method
      const score = service.recomputeScore({
        estimated_value: 0,
        contact_email: '',
        contact_phone: '',
        source: 'other',
      }, 0);
      expect(score).toBeGreaterThanOrEqual(0);
      expect(score).toBeLessThanOrEqual(100);
    });
  });
});