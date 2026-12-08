import { Repository } from 'typeorm';

import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import { DecisionRegisterService } from '../decision-register/decision-register.service';
import {
  Obligation,
  ObligationEscalation,
  ObligationEvent,
  ObligationEvidence,
} from './entities';
import { ObligationRegisterService } from './obligation-register.service';

const repo = <T extends { id: string }>(overdue: any[] = []) => {
  const rows: T[] = [];
  return {
    rows,
    overdue,
    findOne: jest.fn(async (opts: any) => {
      const where = opts?.where || {};
      return (
        rows.find((row) =>
          Object.entries(where).every(([key, value]) => (row as any)[key] === value),
        ) || null
      );
    }),
    find: jest.fn(async (opts: any) => {
      const where = opts?.where || {};
      return rows.filter((row) =>
        Object.entries(where).every(([key, value]) => (row as any)[key] === value),
      );
    }),
    save: jest.fn(async (entity: any) => {
      if (!entity.id) entity.id = `row-${rows.length + 1}`;
      const index = rows.findIndex((row) => row.id === entity.id);
      if (index >= 0) rows[index] = entity;
      else rows.push(entity);
      return entity;
    }),
    create: jest.fn((entity: any) => entity),
    count: jest.fn(async () => rows.length),
    createQueryBuilder: jest.fn(() => {
      const query: any = {
        where: () => query,
        andWhere: () => query,
        orderBy: () => query,
        addOrderBy: () => query,
        skip: () => query,
        take: () => query,
        getMany: async () => overdue,
        getManyAndCount: async () => [rows, rows.length],
        getRawMany: async () => [],
        getRawOne: async () => ({ total: '0' }),
      };
      return query;
    }),
  };
};

const makeService = (decisions: DecisionRegisterService | undefined, overdue: any[]) => {
  const obligations = repo<Obligation>(overdue);
  const evidence = repo<ObligationEvidence>();
  const escalations = repo<ObligationEscalation>();
  const events = repo<ObligationEvent>();
  const service = new ObligationRegisterService(
    obligations as unknown as Repository<Obligation>,
    evidence as unknown as Repository<ObligationEvidence>,
    escalations as unknown as Repository<ObligationEscalation>,
    events as unknown as Repository<ObligationEvent>,
    { log: jest.fn(async () => ({})) } as unknown as AuditService,
    { dispatchEvent: jest.fn(async () => undefined) } as unknown as WebhooksService,
    decisions,
  );
  return { service, obligations, evidence };
};

const breachedRow = (overrides: Record<string, unknown> = {}) => ({
  id: '11111111-1111-4111-8111-111111111111',
  organization_id: 'org1',
  title: 'File annual ESG report',
  description: 'Statutory filing',
  source_reference: 'REG-2026-01',
  priority: 'high',
  status: 'active',
  recurrence: 'none',
  next_due_date: new Date('2020-01-01T00:00:00Z'),
  breach_count: 0,
  escalation_level: 0,
  risk_score: 0,
  owner_user_id: 'u1',
  owner_team: 'sustainability',
  auto_escalate: false,
  last_scanned_at: null,
  ...overrides,
});

describe('Obligation breach → Decision Register bridge', () => {
  it('creates one governed remediation decision per breached obligation', async () => {
    const createDecision = jest.fn(async (_actor: any, _body: any) => ({ id: 'decision-1' }));
    const overdue = [breachedRow()];
    const { service } = makeService({ createDecision } as unknown as DecisionRegisterService, overdue);

    const result = await service.scanOverdue({ organization_id: 'org1' });

    expect(result.breached).toBe(1);
    expect(createDecision).toHaveBeenCalledTimes(1);
    const [actor, body] = createDecision.mock.calls[0];
    expect(actor).toMatchObject({ organization_id: 'org1' });
    expect(body).toMatchObject({
      reference: 'OBL-11111111-1111-4111-8111-111111111111',
      category: 'compliance',
      impact: 'high',
    });
    expect(body.linked_records).toEqual([
      { type: 'obligation', id: '11111111-1111-4111-8111-111111111111' },
    ]);
    expect(body.metadata).toMatchObject({ breach_count: 1, overdue_days: expect.any(Number) });
  });

  it('keeps the breach when decision creation fails', async () => {
    const createDecision = jest.fn(async (_actor: any, _body: any) => {
      throw new Error('reference already in use');
    });
    const { service, obligations } = makeService(
      { createDecision } as unknown as DecisionRegisterService,
      [breachedRow()],
    );

    const result = await service.scanOverdue({ organization_id: 'org1' });

    expect(result.breached).toBe(1);
    expect(obligations.rows[0].status).toBe('breached');
    expect(createDecision).toHaveBeenCalledTimes(1);
  });

  it('does not create a decision when no decision module is available', async () => {
    const { service } = makeService(undefined, [breachedRow()]);
    const result = await service.scanOverdue({ organization_id: 'org1' });
    expect(result.breached).toBe(1);
  });

  it('does not create a decision when verified evidence avoids a breach', async () => {
    const createDecision = jest.fn(async (_actor: any, _body: any) => ({ id: 'decision-1' }));
    const { service, evidence } = makeService(
      { createDecision } as unknown as DecisionRegisterService,
      [breachedRow()],
    );
    evidence.rows.push({
      id: 'ev1',
      obligation_id: '11111111-1111-4111-8111-111111111111',
      organization_id: 'org1',
      verification_status: 'verified',
    } as unknown as ObligationEvidence);

    const result = await service.scanOverdue({ organization_id: 'org1' });

    expect(result.breached).toBe(0);
    expect(createDecision).not.toHaveBeenCalled();
  });
});
