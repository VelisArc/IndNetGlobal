import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { RegulatoryService } from './regulatory.service';
import { RegulatoryObligation } from './entities/regulatory-obligation.entity';
import { RegulatoryDocument } from './entities/regulatory-document.entity';

describe('RegulatoryService', () => {
  const actor = {
    id: 'user-1',
    organization_id: 'org-1',
    first_name: 'Asha',
    email: 'asha@example.com',
  };

  const audit = { log: jest.fn().mockResolvedValue(undefined) };
  const operations = { create: jest.fn().mockResolvedValue(undefined) };
  const webhooks = { dispatchEvent: jest.fn().mockResolvedValue(undefined) };

  const makeRepo = () => {
    const rows = new Map<string, any>();
    const repo = {
      create: jest.fn((value: any) => ({ id: undefined, version: 1, ...value })),
      save: jest.fn(async (value: any) => {
        // The spread must not clobber a generated id with an undefined one.
        const row = Array.isArray(value)
          ? value.map((v) => ({ ...v, id: v.id || `id-${rows.size + 1}` }))
          : { ...value, id: value.id || `id-${rows.size + 1}` };
        if (Array.isArray(row)) row.forEach((r) => rows.set(r.id, r));
        else rows.set(row.id, row);
        return row;
      }),
      findOne: jest.fn(async (opts: any) => {
        const id = typeof opts === 'string' ? opts : opts?.where?.id;
        if (opts?.where?.organization_id && id) {
          const row = rows.get(id);
          return row && row.organization_id === opts.where.organization_id ? row : null;
        }
        return (id && rows.get(id)) || null;
      }),
      find: jest.fn(async () => Array.from(rows.values())),
      delete: jest.fn(async (criteria: any) => {
        rows.delete(criteria.id);
      }),
      createQueryBuilder: jest.fn(() => {
        const qb = {
          where: jest.fn().mockReturnThis(),
          andWhere: jest.fn().mockReturnThis(),
          orderBy: jest.fn().mockReturnThis(),
          addOrderBy: jest.fn().mockReturnThis(),
          skip: jest.fn().mockReturnThis(),
          take: jest.fn().mockReturnThis(),
          getCount: jest.fn(async () => rows.size),
          getMany: jest.fn(async () => Array.from(rows.values())),
          getManyAndCount: jest.fn(async () => [Array.from(rows.values()), rows.size]),
        };
        return qb;
      }),
    };
    (repo as any).__rows = rows;
    return repo;
  };

  const build = (obligationRepo = makeRepo(), documentRepo = makeRepo()) =>
    new RegulatoryService(
      obligationRepo as unknown as any,
      documentRepo as unknown as any,
      audit as any,
      operations as any,
      webhooks as any,
    );

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('creates obligations with a server-side number and validates dates', async () => {
    const service = build();
    const saved = await service.createObligation(actor, {
      title: 'GSTR-3B November 2026',
      category: 'gst',
      authority: 'GSTN',
      frequency: 'monthly',
      due_date: '2026-12-20',
      amount: 25000,
    });
    expect(saved.obligation_number).toMatch(/^RGL-OBL-\d{5}$/);
    expect(saved.status).toBe('upcoming');
    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'regulatory.obligation_create' }),
    );

    await expect(
      service.createObligation(actor, {
        title: 'Bad period',
        due_date: '2026-12-20',
        period_start: '2026-12-25',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('files an obligation and then refuses edits', async () => {
    const service = build();
    const created = await service.createObligation(actor, {
      title: 'Annual ROC filing',
      category: 'roc',
      due_date: '2026-12-31',
    });
    const filed = await service.fileObligation(actor, created.id, {
      reference_number: 'ACK-8891',
    });
    expect(filed.status).toBe('filed');
    expect(filed.filed_by_name).toBe('Asha');

    await expect(
      service.updateObligation(actor, created.id, { title: 'Renamed' }),
    ).rejects.toThrow(ConflictException);
    await expect(
      service.fileObligation(actor, created.id, {}),
    ).rejects.toThrow(ConflictException);
  });

  it('keeps vault generations when renewing a document', async () => {
    const documentRepo = makeRepo();
    const service = build(makeRepo(), documentRepo);
    const created = await service.createDocument(actor, {
      title: 'ISO 9001:2015 certificate',
      document_type: 'certificate',
      expiry_date: '2027-01-31',
    });
    await service.activateDocument(actor, created.id);
    const result = await service.renewDocument(actor, created.id, {
      expiry_date: '2028-01-31',
    });
    expect(result.superseded.status).toBe('superseded');
    expect(result.renewed.status).toBe('draft');
    expect(result.renewed.supersedes_document_id).toBe(created.id);
    expect(result.renewed.document_number).not.toBe(created.document_number);

    await expect(
      service.renewDocument(actor, result.superseded.id, { expiry_date: '2029-01-31' }),
    ).rejects.toThrow(ConflictException);
  });

  it('rejects verification of a draft document and requires a rejection reason', async () => {
    const service = build();
    const draft = await service.createDocument(actor, {
      title: 'Factory licence',
      document_type: 'license',
    });
    await expect(
      service.verifyDocument(actor, draft.id, { decision: 'verified' }),
    ).rejects.toThrow(ConflictException);
    await service.activateDocument(actor, draft.id);
    await expect(
      service.verifyDocument(actor, draft.id, { decision: 'rejected' }),
    ).rejects.toThrow(BadRequestException);
    const verified = await service.verifyDocument(actor, draft.id, {
      decision: 'verified',
    });
    expect(verified.verification_state).toBe('verified');
    expect(verified.verified_by_name).toBe('Asha');
  });

  it('scopes reads to the caller organization', async () => {
    const obligationRepo = makeRepo();
    const service = build(obligationRepo, makeRepo());
    obligationRepo.__rows.set('other-org', {
      id: 'other-org',
      organization_id: 'org-2',
      obligation_number: 'RGL-OBL-00001',
    });
    await expect(service.getObligation('org-1', 'other-org')).rejects.toThrow(
      NotFoundException,
    );
  });

  it('summarises overdue obligations and expiring documents', async () => {
    const obligationRepo = makeRepo();
    const documentRepo = makeRepo();
    const past = new Date(Date.now() - 5 * 86_400_000).toISOString().slice(0, 10);
    const soon = new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10);
    obligationRepo.__rows.set('o1', {
      id: 'o1',
      organization_id: 'org-1',
      obligation_number: 'RGL-OBL-00001',
      title: 'TDS payment',
      status: 'upcoming',
      due_date: past,
      reminder_days: 7,
    });
    documentRepo.__rows.set('d1', {
      id: 'd1',
      organization_id: 'org-1',
      document_number: 'RGL-DOC-00001',
      title: 'Insurance policy',
      status: 'active',
      expiry_date: soon,
      renewal_lead_days: 30,
      verification_state: 'unverified',
    });
    const service = build(obligationRepo, documentRepo);
    const summary = await service.getSummary('org-1');
    expect(summary.obligations.overdue).toBe(1);
    expect(summary.documents.expiring_30d).toBe(1);
    expect(summary.reminders.length).toBe(2);
    expect(summary.reminders[0].severity).toBe('overdue');
  });

  it('adds no date or amount drift to obligations', async () => {
    const service = build();
    const saved = await service.createObligation(actor, {
      title: 'Professional tax',
      category: 'income_tax',
      due_date: '2027-03-15',
      amount: 1234.5678,
      penalty_amount: 0.1 + 0.2,
    });
    expect(saved.amount).toBe(1234.57);
    expect(saved.penalty_amount).toBe(0.3);
    expect(saved.due_date).toBe('2027-03-15');
  });
});