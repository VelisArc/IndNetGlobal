import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  Obligation,
  ObligationEscalation,
  ObligationEvent,
  ObligationEvidence,
} from './entities';
import { ObligationRegisterService } from './obligation-register.service';

const inMemoryRepo = <T extends { id: string }>() => {
  const rows: T[] = [];
  // `scanOverdue` uses a query builder; the fixture returns this list instead.
  let overdue: any[] = [];
  const repo = {
    rows,
    get overdue() {
      return overdue;
    },
    set overdue(value: any[]) {
      overdue = value;
    },
    findOne: jest.fn(async (opts: any) => {
      const where = opts?.where || {};
      const found = rows.find((row) =>
        Object.entries(where).every(
          ([key, value]) => (row as any)[key] === value,
        ),
      );
      return found || null;
    }),
    find: jest.fn(async (opts: any) => {
      const where = opts?.where || {};
      return rows.filter((row) =>
        Object.entries(where).every(([key, value]) => (row as any)[key] === value),
      );
    }),
    save: jest.fn(async (entity: any) => {
      if (entity.id) {
        const index = rows.findIndex((r) => r.id === entity.id);
        if (index >= 0) {
          rows[index] = entity;
          return entity;
        }
      }
      entity.id = entity.id || Math.random().toString(36).slice(2);
      rows.push(entity);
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
  return repo;
};

const obligationRepo = inMemoryRepo<Obligation>();
const evidenceRepo = inMemoryRepo<ObligationEvidence>();
const escalationRepo = inMemoryRepo<ObligationEscalation>();
const eventRepo = inMemoryRepo<ObligationEvent>();

let service: ObligationRegisterService;

beforeEach(() => {
  obligationRepo.rows.length = 0;
  evidenceRepo.rows.length = 0;
  escalationRepo.rows.length = 0;
  eventRepo.rows.length = 0;
  service = new ObligationRegisterService(
    obligationRepo as unknown as Repository<Obligation>,
    evidenceRepo as unknown as Repository<ObligationEvidence>,
    escalationRepo as unknown as Repository<ObligationEscalation>,
    eventRepo as unknown as Repository<ObligationEvent>,
    { log: jest.fn(async () => ({})) } as any,
    { dispatchEvent: jest.fn(async () => undefined) } as any,
    // No decision module wired: the breach→decision bridge is exercised in
    // obligation-decision-bridge.spec.ts.
    undefined,
  );
});

describe('ObligationRegisterService', () => {
  it('creates an obligation in draft with a baseline risk score', async () => {
    const saved = await service.createObligation(
      { id: 'u1', organization_id: 'org1' },
      { title: 'Publish ESG disclosure', source_type: 'regulatory', priority: 'high', due_date: '2026-06-01' },
    );
    expect(saved.status).toBe('draft');
    expect(saved.risk_score).toBe(20);
    expect(eventRepo.rows).toHaveLength(1);
    expect(eventRepo.rows[0].event_type).toBe('created');
  });

  it('rejects a duplicate title and source reference', async () => {
    await service.createObligation({ id: 'u1', organization_id: 'org1' }, { title: 'Dupe title' });
    await expect(
      service.createObligation({ id: 'u1', organization_id: 'org1' }, { title: 'Dupe title' }),
    ).rejects.toThrow(BadRequestException);
  });

  it('enforces the status transition matrix', async () => {
    const saved = await service.createObligation({ id: 'u1', organization_id: 'org1' }, { title: 'Transitions' });
    await expect(
      service.changeStatus('org1', saved.id, 'completed', { id: 'u1' }),
    ).rejects.toThrow(/Cannot transition/);
    await service.changeStatus('org1', saved.id, 'active', { id: 'u1' });
    const after = obligationRepo.rows[0];
    expect(after.status).toBe('active');
  });

  it('records a breach and raises an escalation when an obligation is overdue', async () => {
    const saved = await service.createObligation(
      { id: 'u1', organization_id: 'org1' },
      { title: 'Overdue obligation', due_date: '2020-01-01', auto_escalate: true },
    );
    await service.changeStatus('org1', saved.id, 'active', { id: 'u1' });
    obligationRepo.overdue = [obligationRepo.rows[0]];
    const result = await service.scanOverdue({ organization_id: 'org1' });
    expect(result.breached).toBe(1);
    expect(result.escalated).toBe(1);
    expect(obligationRepo.rows[0].breach_count).toBe(1);
    expect(escalationRepo.rows).toHaveLength(1);
    expect(eventRepo.rows.map((e) => e.event_type)).toContain('breached');
  });

  it('does not breach when verified evidence exists', async () => {
    const saved = await service.createObligation(
      { id: 'u1', organization_id: 'org1' },
      { title: 'Overdue but evidenced', due_date: '2020-01-01' },
    );
    await service.changeStatus('org1', saved.id, 'active', { id: 'u1' });
    await evidenceRepo.save({
      id: 'ev1',
      organization_id: 'org1',
      obligation_id: saved.id,
      verification_status: 'verified',
    } as any);
    evidenceRepo.rows.push({
      id: 'ev1',
      organization_id: 'org1',
      obligation_id: saved.id,
      verification_status: 'verified',
    } as any);
    obligationRepo.overdue = [obligationRepo.rows[0]];
    const result = await service.scanOverdue({ organization_id: 'org1' });
    expect(result.breached).toBe(0);
  });

  it('recomputes risk without verified evidence but zeroes it when closed', () => {
    const obligation = {
      priority: 'medium',
      escalation_level: 0,
      status: 'active',
      next_due_date: null,
      evidence: [],
    } as unknown as Obligation;
    // Base 10 (medium) + 15 (no verified evidence) with no overdue penalty.
    expect((service as any).computeRisk(obligation)).toBe(25);
    // Verified evidence removes the 15-point evidence penalty.
    obligation.evidence = [{ verification_status: 'verified' }] as never;
    expect((service as any).computeRisk(obligation)).toBe(10);
    obligation.status = 'completed';
    expect((service as any).computeRisk(obligation)).toBe(0);
  });

  it('finds overdue obligations through the query builder sweep', async () => {
    const saved = await service.createObligation(
      { id: 'u1', organization_id: 'org1' },
      { title: 'Overdue obligation', due_date: '2020-01-01', auto_escalate: true },
    );
    await service.changeStatus('org1', saved.id, 'active', { id: 'u1' });
    obligationRepo.overdue = [
      { ...obligationRepo.rows[0], obligation_id: saved.id, organization_id: 'org1' },
    ];
    const result = await service.scanOverdue({ organization_id: 'org1' });
    expect(result.scanned).toBe(1);
    expect(result.breached).toBe(1);
    expect(result.escalated).toBe(1);
    expect(escalationRepo.rows).toHaveLength(1);
    expect(obligationRepo.rows[0].breach_count).toBe(1);
    expect(obligationRepo.rows[0].escalation_level).toBe(1);
  });

  it('throws when an obligation is missing', async () => {
    await expect(service.getObligation('org1', 'missing')).rejects.toThrow(NotFoundException);
  });

  it('escalates manually at the requested level', async () => {
    const saved = await service.createObligation(
      { id: 'u1', organization_id: 'org1' },
      { title: 'Escalate me' },
    );
    await service.escalate('org1', saved.id, { id: 'u1' }, { level: 2, escalated_to: 'cfo', reason: 'late' });
    expect(escalationRepo.rows[0].level).toBe(2);
    expect(obligationRepo.rows[0].escalation_level).toBe(2);
  });
});