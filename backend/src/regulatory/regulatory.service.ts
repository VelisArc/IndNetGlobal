import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { OperationsService } from '../operations/operations.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  optionalDate,
  optionalUuid,
  parsePagination,
  pickDefined,
  requireEnum,
  requireFields,
  requireNumber,
  requireString,
} from '../utils/validation.util';
import {
  OBLIGATION_CATEGORIES,
  OBLIGATION_FREQUENCIES,
  OBLIGATION_STATUSES,
  RegulatoryObligation,
  daysUntilDue,
  effectiveObligationStatus,
  type ObligationCategory,
  type ObligationFrequency,
  type ObligationStatus,
} from './entities/regulatory-obligation.entity';
import {
  DOCUMENT_VAULT_STATUSES,
  DOCUMENT_VAULT_TYPES,
  DOCUMENT_VERIFICATION_STATES,
  RegulatoryDocument,
  daysUntilExpiry,
  effectiveVaultStatus,
  type DocumentVaultStatus,
  type DocumentVaultType,
  type DocumentVerificationState,
} from './entities/regulatory-document.entity';

const OBLIGATION_WRITE_FIELDS = [
  'title',
  'category',
  'authority',
  'frequency',
  'reference_number',
  'period_start',
  'period_end',
  'due_date',
  'amount',
  'penalty_amount',
  'currency',
  'owner_id',
  'owner_name',
  'notes',
  'reminder_days',
] as const;

const DOCUMENT_WRITE_FIELDS = [
  'title',
  'document_type',
  'issuing_authority',
  'external_reference',
  'scope',
  'supplier_id',
  'supplier_name',
  'issued_date',
  'effective_date',
  'expiry_date',
  'renewal_lead_days',
  'file_url',
  'file_name',
  'mime_type',
  'file_size',
  'tags',
  'notes',
] as const;

function round2(value: number): number {
  return Number(value.toFixed(2));
}

function actorName(actor: any): string {
  return (
    [actor?.first_name, actor?.last_name].filter(Boolean).join(' ').trim() ||
    actor?.email ||
    'Workspace member'
  );
}

function toDateOnly(value: unknown, field: string): string | null {
  if (value === undefined || value === null || value === '') return null;
  const date = optionalDate(value, field);
  return date ? date.toISOString().slice(0, 10) : null;
}

export interface RegulatoryReminder {
  kind: 'obligation' | 'document';
  id: string;
  reference: string;
  title: string;
  days_remaining: number;
  severity: 'overdue' | 'critical' | 'warning';
  href: string;
}

@Injectable()
export class RegulatoryService {
  private readonly logger = new Logger(RegulatoryService.name);

  constructor(
    @InjectRepository(RegulatoryObligation)
    private readonly obligationRepo: Repository<RegulatoryObligation>,
    @InjectRepository(RegulatoryDocument)
    private readonly documentRepo: Repository<RegulatoryDocument>,
    private readonly auditService: AuditService,
    @Optional() private readonly operations?: OperationsService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  // ------------------------------------------------------------------ helpers

  private async nextObligationNumber(orgId: string): Promise<string> {
    const counts = await this.obligationRepo
      .createQueryBuilder('obligation')
      .where('obligation.organization_id = :orgId', { orgId })
      .getCount();
    return `RGL-OBL-${String(counts + 1).padStart(5, '0')}`;
  }

  private async nextDocumentNumber(orgId: string): Promise<string> {
    const counts = await this.documentRepo
      .createQueryBuilder('document')
      .where('document.organization_id = :orgId', { orgId })
      .getCount();
    return `RGL-DOC-${String(counts + 1).padStart(5, '0')}`;
  }

  private async assertObligation(
    orgId: string,
    id: string,
  ): Promise<RegulatoryObligation> {
    const obligation = await this.obligationRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!obligation) throw new NotFoundException('Compliance obligation not found');
    return obligation;
  }

  private async assertDocument(
    orgId: string,
    id: string,
  ): Promise<RegulatoryDocument> {
    const document = await this.documentRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!document) throw new NotFoundException('Compliance document not found');
    return document;
  }

  private sanitizeTags(raw: unknown): string[] {
    if (!Array.isArray(raw)) return [];
    return raw
      .slice(0, 20)
      .map((tag) => String(tag ?? '').trim().slice(0, 60))
      .filter((tag) => tag.length > 0);
  }

  /** Reminder rows for the sweep and the dashboard: obligations due soon or
   * overdue plus documents inside their renewal lead window or already
   * expired. Overdue items always outrank upcoming ones. */
  async listReminders(
    orgId: string,
    options: { limit?: number } = {},
  ): Promise<RegulatoryReminder[]> {
    const obligations = await this.obligationRepo.find({
      where: { organization_id: orgId },
    });
    const documents = await this.documentRepo.find({
      where: { organization_id: orgId },
    });

    const reminders: RegulatoryReminder[] = [];
    for (const obligation of obligations) {
      const days = daysUntilDue(obligation.due_date);
      if (days === null || obligation.status === 'filed' || obligation.status === 'waived') {
        continue;
      }
      if (days > Math.max(obligation.reminder_days || 7, 0)) continue;
      reminders.push({
        kind: 'obligation',
        id: obligation.id,
        reference: obligation.obligation_number,
        title: obligation.title,
        days_remaining: days,
        severity: days < 0 ? 'overdue' : days <= 2 ? 'critical' : 'warning',
        href: '/workspace/regulatory?obligation=' + obligation.id,
      });
    }
    for (const document of documents) {
      if (document.status === 'revoked' || document.status === 'superseded') continue;
      const days = daysUntilExpiry(document.expiry_date);
      if (days === null) continue;
      if (days > Math.max(document.renewal_lead_days || 30, 0)) continue;
      reminders.push({
        kind: 'document',
        id: document.id,
        reference: document.document_number,
        title: document.title,
        days_remaining: days,
        severity: days < 0 ? 'overdue' : days <= 7 ? 'critical' : 'warning',
        href: '/workspace/regulatory?document=' + document.id,
      });
    }

    const severityRank = { overdue: 0, critical: 1, warning: 2 } as const;
    reminders.sort(
      (a, b) =>
        a.days_remaining - b.days_remaining ||
        severityRank[a.severity] - severityRank[b.severity] ||
        a.title.localeCompare(b.title),
    );
    const limit = Math.max(1, Math.min(options.limit ?? 50, 200));
    return reminders.slice(0, limit);
  }

  async getSummary(orgId: string) {
    const [obligations, documents] = await Promise.all([
      this.obligationRepo.find({ where: { organization_id: orgId } }),
      this.documentRepo.find({ where: { organization_id: orgId } }),
    ]);

    const byStatus: Record<string, number> = {};
    let filed = 0;
    let overdue = 0;
    let dueSoon = 0;
    let dueThisWeek = 0;
    for (const obligation of obligations) {
      const status = effectiveObligationStatus(obligation);
      byStatus[status] = (byStatus[status] || 0) + 1;
      const days = daysUntilDue(obligation.due_date);
      if (status === 'overdue') overdue += 1;
      if (status !== 'filed' && status !== 'waived' && days !== null) {
        if (days >= 0 && days <= 30) dueSoon += 1;
        if (days >= 0 && days <= 7) dueThisWeek += 1;
      }
      if (obligation.filed_at) filed += 1;
    }

    const docStatusCounts: Record<string, number> = {};
    let expiring30 = 0;
    let expiring60 = 0;
    let expiring90 = 0;
    let expired = 0;
    let verificationBacklog = 0;
    for (const document of documents) {
      const status = effectiveVaultStatus(document);
      docStatusCounts[status] = (docStatusCounts[status] || 0) + 1;
      const days = daysUntilExpiry(document.expiry_date);
      if (days !== null && document.status !== 'revoked' && document.status !== 'superseded') {
        if (days < 0) expired += 1;
        if (days >= 0 && days <= 30) expiring30 += 1;
        if (days >= 0 && days <= 60) expiring60 += 1;
        if (days >= 0 && days <= 90) expiring90 += 1;
      }
      if (document.verification_state === 'pending') verificationBacklog += 1;
    }

    const now = new Date();
    const monthStart = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1),
    );
    const monthEnd = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0, 23, 59, 59),
    );
    const filedThisMonth = obligations.filter(
      (o) =>
        o.filed_at &&
        new Date(o.filed_at) >= monthStart &&
        new Date(o.filed_at) <= monthEnd,
    ).length;

    return {
      obligations: {
        total: obligations.length,
        upcoming: byStatus.upcoming || 0,
        in_progress: byStatus.in_progress || 0,
        filed,
        overdue,
        due_soon_30d: dueSoon,
        due_this_week: dueThisWeek,
        filed_this_month: filedThisMonth,
      },
      documents: {
        total: documents.length,
        active: docStatusCounts.active || 0,
        expired,
        draft: docStatusCounts.draft || 0,
        revoked: docStatusCounts.revoked || 0,
        superseded: docStatusCounts.superseded || 0,
        expiring_30d: expiring30,
        expiring_60d: expiring60,
        expiring_90d: expiring90,
        verification_backlog: verificationBacklog,
      },
      reminders: await this.listReminders(orgId, { limit: 10 }),
    };
  }

  // -------------------------------------------------------------- obligations

  async listObligations(
    orgId: string,
    filters: {
      status?: string;
      category?: string;
      due_within_days?: unknown;
      q?: string;
      page?: unknown;
      limit?: unknown;
    } = {},
  ) {
    const window = parsePagination(
      { page: filters.page, limit: filters.limit },
      { defaultLimit: 50, maxLimit: 200 },
    );
    const qb = this.obligationRepo
      .createQueryBuilder('obligation')
      .where('obligation.organization_id = :orgId', { orgId });

    if (
      filters.status &&
      OBLIGATION_STATUSES.includes(filters.status as ObligationStatus)
    ) {
      qb.andWhere('obligation.status = :status', { status: filters.status });
    }
    if (
      filters.category &&
      OBLIGATION_CATEGORIES.includes(filters.category as ObligationCategory)
    ) {
      qb.andWhere('obligation.category = :category', { category: filters.category });
    }
    if (filters.q?.trim()) {
      const term = `%${filters.q.trim().toLowerCase()}%`;
      qb.andWhere(
        '(LOWER(obligation.title) LIKE :term OR LOWER(obligation.obligation_number) LIKE :term OR LOWER(obligation.authority) LIKE :term OR LOWER(obligation.reference_number) LIKE :term)',
        { term },
      );
    }

    const [rows, total] = await qb
      .orderBy('obligation.due_date', 'ASC', 'NULLS LAST')
      .addOrderBy('obligation.created_at', 'DESC')
      .skip(window.skip)
      .take(window.take)
      .getManyAndCount();

    let items = rows.map((row) => ({
      ...row,
      effective_status: effectiveObligationStatus(row),
      days_until_due: daysUntilDue(row.due_date),
    }));

    if (filters.due_within_days !== undefined) {
      const days = Math.trunc(
        requireNumber(filters.due_within_days, 'due_within_days', {
          required: true,
          min: 0,
          max: 3650,
        })!,
      );
      items = items.filter((row) => {
        const remaining = row.days_until_due;
        return remaining !== null && remaining >= 0 && remaining <= days;
      });
    }

    return {
      items,
      total,
      page: window.page,
      limit: window.limit,
      total_pages: Math.max(1, Math.ceil(total / window.limit)),
    };
  }

  async getObligation(orgId: string, id: string) {
    const obligation = await this.assertObligation(orgId, id);
    const linked = await this.documentRepo.find({
      where: { organization_id: orgId },
    });
    return {
      ...obligation,
      effective_status: effectiveObligationStatus(obligation),
      days_until_due: daysUntilDue(obligation.due_date),
      linked_documents: linked
        .filter((doc) =>
          Array.isArray(obligation.evidence_document_ids)
            ? obligation.evidence_document_ids.includes(doc.id)
            : false,
        )
        .map((doc) => ({
          id: doc.id,
          document_number: doc.document_number,
          title: doc.title,
          effective_status: effectiveVaultStatus(doc),
        })),
    };
  }

  async createObligation(actor: any, body: any): Promise<RegulatoryObligation> {
    const orgId = actor.organization_id;
    requireFields(body, ['title', 'due_date']);
    const title = requireString(body.title, 'title', { min: 3, max: 250 })!;
    const category = requireEnum<ObligationCategory>(
      body.category || 'other',
      'category',
      OBLIGATION_CATEGORIES,
    );
    const frequency = requireEnum<ObligationFrequency>(
      body.frequency || 'yearly',
      'frequency',
      OBLIGATION_FREQUENCIES,
    );
    optionalUuid(body.owner_id, 'owner_id');

    const dueDate = toDateOnly(body.due_date, 'due_date')!;
    const periodStart = toDateOnly(body.period_start, 'period_start');
    const periodEnd = toDateOnly(body.period_end, 'period_end');
    if (periodStart && periodEnd && periodStart > periodEnd) {
      throw new BadRequestException('period_end must not precede period_start');
    }
    if (periodStart && periodStart > dueDate) {
      throw new BadRequestException('due_date must not precede period_start');
    }

    const obligation = this.obligationRepo.create({
      organization_id: orgId,
      obligation_number: await this.nextObligationNumber(orgId),
      title,
      category,
      authority: requireString(body.authority, 'authority', { max: 120 }) || '',
      frequency,
      status: 'upcoming',
      reference_number:
        requireString(body.reference_number, 'reference_number', { max: 160 }) || '',
      period_start: periodStart,
      period_end: periodEnd,
      due_date: dueDate,
      amount: round2(
        requireNumber(body.amount ?? 0, 'amount', { min: 0, max: 1_000_000_000_000 })!,
      ),
      penalty_amount: round2(
        requireNumber(body.penalty_amount ?? 0, 'penalty_amount', {
          min: 0,
          max: 1_000_000_000_000,
        })!,
      ),
      currency: (requireString(body.currency, 'currency', { max: 10 }) || 'INR').toUpperCase(),
      owner_id: body.owner_id || null,
      owner_name: requireString(body.owner_name, 'owner_name', { max: 200 }) || '',
      evidence_document_ids: [],
      notes: requireString(body.notes, 'notes', { max: 4000 }) || '',
      reminder_days: Math.round(
        requireNumber(body.reminder_days ?? 7, 'reminder_days', {
          min: 0,
          max: 365,
        })!,
      ),
    });

    const saved = await this.obligationRepo.save(obligation);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'regulatory.obligation_create',
      resource_type: 'regulatory_obligation',
      resource_id: saved.id,
      metadata: {
        obligation_number: saved.obligation_number,
        category: saved.category,
        due_date: saved.due_date,
      },
    });
    await this.webhooks?.dispatchEvent(orgId, 'regulatory.obligation_created', {
      obligation_id: saved.id,
      obligation_number: saved.obligation_number,
      category: saved.category,
      due_date: saved.due_date,
    });
    return saved;
  }

  async updateObligation(
    actor: any,
    id: string,
    body: any,
  ): Promise<RegulatoryObligation> {
    const orgId = actor.organization_id;
    const obligation = await this.assertObligation(orgId, id);
    if (obligation.status === 'filed') {
      throw new ConflictException(
        'A filed obligation is closed; create the next period instead',
      );
    }

    const patch = pickDefined(body, OBLIGATION_WRITE_FIELDS);
    if (patch.title !== undefined) {
      patch.title = requireString(patch.title, 'title', { min: 3, max: 250 })!;
    }
    if (patch.category !== undefined) {
      patch.category = requireEnum<ObligationCategory>(
        patch.category,
        'category',
        OBLIGATION_CATEGORIES,
      );
    }
    if (patch.frequency !== undefined) {
      patch.frequency = requireEnum<ObligationFrequency>(
        patch.frequency,
        'frequency',
        OBLIGATION_FREQUENCIES,
      );
    }
    if (patch.due_date !== undefined) {
      patch.due_date = toDateOnly(patch.due_date, 'due_date');
    }
    if (patch.period_start !== undefined) {
      patch.period_start = toDateOnly(patch.period_start, 'period_start');
    }
    if (patch.period_end !== undefined) {
      patch.period_end = toDateOnly(patch.period_end, 'period_end');
    }
    if (patch.amount !== undefined) {
      patch.amount = round2(
        requireNumber(patch.amount, 'amount', { min: 0, max: 1_000_000_000_000 })!,
      );
    }
    if (patch.penalty_amount !== undefined) {
      patch.penalty_amount = round2(
        requireNumber(patch.penalty_amount, 'penalty_amount', {
          min: 0,
          max: 1_000_000_000_000,
        })!,
      );
    }
    if (patch.reminder_days !== undefined) {
      patch.reminder_days = Math.round(
        requireNumber(patch.reminder_days, 'reminder_days', { min: 0, max: 365 })!,
      );
    }
    if (patch.owner_id !== undefined) {
      optionalUuid(patch.owner_id, 'owner_id');
      patch.owner_id = patch.owner_id || null;
    }
    if (body.evidence_document_ids !== undefined) {
      if (!Array.isArray(body.evidence_document_ids)) {
        throw new BadRequestException('evidence_document_ids must be an array');
      }
      const ids = body.evidence_document_ids
        .slice(0, 50)
        .map((value: unknown) => {
          optionalUuid(value, 'evidence_document_ids');
          return value as string;
        });
      const owned = await this.documentRepo
        .createQueryBuilder('document')
        .where('document.organization_id = :orgId', { orgId })
        .andWhere('document.id IN (:...ids)', { ids })
        .getCount();
      if (owned !== ids.length) {
        throw new BadRequestException(
          'Every evidence document must belong to this organization',
        );
      }
      obligation.evidence_document_ids = ids;
    }

    const nextStart = patch.period_start ?? obligation.period_start;
    const nextEnd = patch.period_end ?? obligation.period_end;
    const nextDue = patch.due_date ?? obligation.due_date;
    if (nextStart && nextEnd && nextStart > nextEnd) {
      throw new BadRequestException('period_end must not precede period_start');
    }
    if (nextStart && nextDue && nextStart > nextDue) {
      throw new BadRequestException('due_date must not precede period_start');
    }

    Object.assign(obligation, patch);
    obligation.version += 1;
    const saved = await this.obligationRepo.save(obligation);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'regulatory.obligation_update',
      resource_type: 'regulatory_obligation',
      resource_id: saved.id,
      metadata: { fields: Object.keys(patch) },
    });
    await this.webhooks?.dispatchEvent(orgId, 'regulatory.obligation_updated', {
      obligation_id: saved.id,
      obligation_number: saved.obligation_number,
      status: saved.status,
      due_date: saved.due_date,
    });
    return saved;
  }

  /** Mark an obligation filed with its acknowledgement reference. */
  async fileObligation(
    actor: any,
    id: string,
    body: any,
  ): Promise<RegulatoryObligation> {
    const orgId = actor.organization_id;
    const obligation = await this.assertObligation(orgId, id);
    if (obligation.status === 'filed') {
      throw new ConflictException('Obligation is already filed');
    }
    if (obligation.status === 'waived') {
      throw new ConflictException('A waived obligation cannot be filed');
    }
    if (body.evidence_document_ids !== undefined) {
      if (!Array.isArray(body.evidence_document_ids)) {
        throw new BadRequestException('evidence_document_ids must be an array');
      }
      const ids = body.evidence_document_ids
        .slice(0, 50)
        .map((value: unknown) => {
          optionalUuid(value, 'evidence_document_ids');
          return value as string;
        });
      if (ids.length) {
        const owned = await this.documentRepo
          .createQueryBuilder('document')
          .where('document.organization_id = :orgId', { orgId })
          .andWhere('document.id IN (:...ids)', { ids })
          .getCount();
        if (owned !== ids.length) {
          throw new BadRequestException(
            'Every evidence document must belong to this organization',
          );
        }
        obligation.evidence_document_ids = ids;
      }
    }
    if (body.reference_number !== undefined) {
      obligation.reference_number =
        requireString(body.reference_number, 'reference_number', { max: 160 }) || '';
    }

    obligation.status = 'filed';
    obligation.filed_at = new Date();
    obligation.filed_by = actor.id || null;
    obligation.filed_by_name = actorName(actor);
    obligation.version += 1;
    const saved = await this.obligationRepo.save(obligation);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'regulatory.obligation_file',
      resource_type: 'regulatory_obligation',
      resource_id: saved.id,
      metadata: {
        obligation_number: saved.obligation_number,
        reference_number: saved.reference_number,
      },
    });
    await this.webhooks?.dispatchEvent(orgId, 'regulatory.obligation_filed', {
      obligation_id: saved.id,
      obligation_number: saved.obligation_number,
      reference_number: saved.reference_number,
    });
    return saved;
  }

  async waiveObligation(
    actor: any,
    id: string,
    body: any,
  ): Promise<RegulatoryObligation> {
    const orgId = actor.organization_id;
    const obligation = await this.assertObligation(orgId, id);
    if (obligation.status === 'filed') {
      throw new ConflictException('A filed obligation cannot be waived');
    }
    if (obligation.status === 'waived') {
      throw new ConflictException('Obligation is already waived');
    }
    const reason = requireString(body.reason, 'reason', { min: 3, max: 500 })!;
    obligation.status = 'waived';
    obligation.notes = `${obligation.notes}\n[Waived ${new Date().toISOString().slice(0, 10)}] ${reason}`.trim();
    obligation.version += 1;
    const saved = await this.obligationRepo.save(obligation);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'regulatory.obligation_waive',
      resource_type: 'regulatory_obligation',
      resource_id: saved.id,
      metadata: { reason },
    });
    await this.webhooks?.dispatchEvent(orgId, 'regulatory.obligation_waived', {
      obligation_id: saved.id,
      obligation_number: saved.obligation_number,
      reason,
    });
    return saved;
  }

  // ---------------------------------------------------------------- documents

  async deleteObligation(actor: any, id: string): Promise<void> {
    const orgId = actor.organization_id;
    const obligation = await this.assertObligation(orgId, id);
    if (obligation.status === 'filed') {
      throw new ConflictException(
        'A filed obligation is part of the compliance record and cannot be deleted',
      );
    }
    await this.obligationRepo.delete({ id, organization_id: orgId });
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'regulatory.obligation_delete',
      resource_type: 'regulatory_obligation',
      resource_id: id,
      metadata: {
        obligation_number: obligation.obligation_number,
        status: obligation.status,
      },
    });
  }

  async listDocuments(
    orgId: string,
    filters: {
      type?: string;
      status?: string;
      verification_state?: string;
      expiring_within_days?: unknown;
      supplier_id?: string;
      q?: string;
      page?: unknown;
      limit?: unknown;
    } = {},
  ) {
    const window = parsePagination(
      { page: filters.page, limit: filters.limit },
      { defaultLimit: 50, maxLimit: 200 },
    );
    const qb = this.documentRepo
      .createQueryBuilder('document')
      .where('document.organization_id = :orgId', { orgId });

    if (
      filters.type &&
      DOCUMENT_VAULT_TYPES.includes(filters.type as DocumentVaultType)
    ) {
      qb.andWhere('document.document_type = :type', { type: filters.type });
    }
    if (
      filters.verification_state &&
      DOCUMENT_VERIFICATION_STATES.includes(
        filters.verification_state as DocumentVerificationState,
      )
    ) {
      qb.andWhere('document.verification_state = :state', {
        state: filters.verification_state,
      });
    }
    if (filters.supplier_id) {
      optionalUuid(filters.supplier_id, 'supplier_id');
      qb.andWhere('document.supplier_id = :supplierId', {
        supplierId: filters.supplier_id,
      });
    }
    if (filters.q?.trim()) {
      const term = `%${filters.q.trim().toLowerCase()}%`;
      qb.andWhere(
        '(LOWER(document.title) LIKE :term OR LOWER(document.document_number) LIKE :term OR LOWER(document.external_reference) LIKE :term OR LOWER(document.supplier_name) LIKE :term OR LOWER(document.issuing_authority) LIKE :term)',
        { term },
      );
    }

    const [rows, total] = await qb
      .orderBy('document.expiry_date', 'ASC', 'NULLS LAST')
      .addOrderBy('document.created_at', 'DESC')
      .skip(window.skip)
      .take(window.take)
      .getManyAndCount();

    let items = rows.map((row) => ({
      ...row,
      effective_status: effectiveVaultStatus(row),
      days_until_expiry: daysUntilExpiry(row.expiry_date),
    }));
    if (filters.status) {
      items = items.filter((row) => row.effective_status === filters.status);
    }
    if (filters.expiring_within_days !== undefined) {
      const days = Math.trunc(
        requireNumber(filters.expiring_within_days, 'expiring_within_days', {
          required: true,
          min: 0,
          max: 3650,
        })!,
      );
      items = items.filter((row) => {
        const remaining = row.days_until_expiry;
        return remaining !== null && remaining >= 0 && remaining <= days;
      });
    }

    return {
      items,
      total,
      page: window.page,
      limit: window.limit,
      total_pages: Math.max(1, Math.ceil(total / window.limit)),
    };
  }

  async getDocument(orgId: string, id: string) {
    const document = await this.assertDocument(orgId, id);
    return {
      ...document,
      effective_status: effectiveVaultStatus(document),
      days_until_expiry: daysUntilExpiry(document.expiry_date),
    };
  }

  async createDocument(actor: any, body: any): Promise<RegulatoryDocument> {
    const orgId = actor.organization_id;
    requireFields(body, ['title', 'document_type']);
    const title = requireString(body.title, 'title', { min: 3, max: 250 })!;
    const documentType = requireEnum<DocumentVaultType>(
      body.document_type,
      'document_type',
      DOCUMENT_VAULT_TYPES,
    );
    optionalUuid(body.supplier_id, 'supplier_id');
    optionalUuid(body.supersedes_document_id, 'supersedes_document_id');

    const issuedDate = toDateOnly(body.issued_date, 'issued_date');
    const effectiveDate = toDateOnly(body.effective_date, 'effective_date');
    const expiryDate = toDateOnly(body.expiry_date, 'expiry_date');
    if (issuedDate && effectiveDate && effectiveDate < issuedDate) {
      throw new BadRequestException('effective_date must not precede issued_date');
    }
    if (effectiveDate && expiryDate && expiryDate < effectiveDate) {
      throw new BadRequestException('expiry_date must not precede effective_date');
    }
    if (issuedDate && expiryDate && expiryDate < issuedDate) {
      throw new BadRequestException('expiry_date must not precede issued_date');
    }

    const document = this.documentRepo.create({
      organization_id: orgId,
      document_number: await this.nextDocumentNumber(orgId),
      title,
      document_type: documentType,
      status: 'draft',
      verification_state: 'unverified',
      issuing_authority:
        requireString(body.issuing_authority, 'issuing_authority', { max: 200 }) || '',
      external_reference:
        requireString(body.external_reference, 'external_reference', { max: 160 }) || '',
      scope: requireString(body.scope, 'scope', { max: 40 }) || 'organization',
      supplier_id: body.supplier_id || null,
      supplier_name:
        requireString(body.supplier_name, 'supplier_name', { max: 300 }) || '',
      issued_date: issuedDate,
      effective_date: effectiveDate,
      expiry_date: expiryDate,
      renewal_lead_days: Math.round(
        requireNumber(body.renewal_lead_days ?? 30, 'renewal_lead_days', {
          min: 0,
          max: 365,
        })!,
      ),
      file_url: requireString(body.file_url, 'file_url', { max: 500 }) || '',
      file_name: requireString(body.file_name, 'file_name', { max: 300 }) || '',
      mime_type: requireString(body.mime_type, 'mime_type', { max: 100 }) || '',
      file_size: Math.round(
        requireNumber(body.file_size ?? 0, 'file_size', {
          min: 0,
          max: 536_870_912,
        })!,
      ),
      tags: this.sanitizeTags(body.tags),
      supersedes_document_id: body.supersedes_document_id || null,
      notes: requireString(body.notes, 'notes', { max: 4000 }) || '',
      created_by: actor.id || null,
    });

    const saved = await this.documentRepo.save(document);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'regulatory.document_create',
      resource_type: 'regulatory_document',
      resource_id: saved.id,
      metadata: {
        document_number: saved.document_number,
        document_type: saved.document_type,
        expiry_date: saved.expiry_date,
      },
    });
    await this.webhooks?.dispatchEvent(orgId, 'regulatory.document_created', {
      document_id: saved.id,
      document_number: saved.document_number,
      document_type: saved.document_type,
      expiry_date: saved.expiry_date,
    });
    return saved;
  }

  async updateDocument(
    actor: any,
    id: string,
    body: any,
  ): Promise<RegulatoryDocument> {
    const orgId = actor.organization_id;
    const document = await this.assertDocument(orgId, id);

    const patch = pickDefined(body, DOCUMENT_WRITE_FIELDS);
    if (patch.title !== undefined) {
      patch.title = requireString(patch.title, 'title', { min: 3, max: 250 })!;
    }
    if (patch.document_type !== undefined) {
      patch.document_type = requireEnum<DocumentVaultType>(
        patch.document_type,
        'document_type',
        DOCUMENT_VAULT_TYPES,
      );
    }
    if (patch.issued_date !== undefined) {
      patch.issued_date = toDateOnly(patch.issued_date, 'issued_date');
    }
    if (patch.effective_date !== undefined) {
      patch.effective_date = toDateOnly(patch.effective_date, 'effective_date');
    }
    if (patch.expiry_date !== undefined) {
      patch.expiry_date = toDateOnly(patch.expiry_date, 'expiry_date');
    }
    if (patch.renewal_lead_days !== undefined) {
      patch.renewal_lead_days = Math.round(
        requireNumber(patch.renewal_lead_days, 'renewal_lead_days', {
          min: 0,
          max: 365,
        })!,
      );
    }
    if (patch.file_size !== undefined) {
      patch.file_size = Math.round(
        requireNumber(patch.file_size, 'file_size', { min: 0, max: 536_870_912 })!,
      );
    }
    if (patch.tags !== undefined) {
      patch.tags = this.sanitizeTags(patch.tags);
    }
    if (patch.supplier_id !== undefined) {
      optionalUuid(patch.supplier_id, 'supplier_id');
      patch.supplier_id = patch.supplier_id || null;
    }
    if (body.supersedes_document_id !== undefined) {
      optionalUuid(body.supersedes_document_id, 'supersedes_document_id');
      document.supersedes_document_id = body.supersedes_document_id || null;
    }

    const nextIssued = patch.issued_date ?? document.issued_date;
    const nextEffective = patch.effective_date ?? document.effective_date;
    const nextExpiry = patch.expiry_date ?? document.expiry_date;
    if (nextIssued && nextEffective && nextEffective < nextIssued) {
      throw new BadRequestException('effective_date must not precede issued_date');
    }
    if (nextEffective && nextExpiry && nextExpiry < nextEffective) {
      throw new BadRequestException('expiry_date must not precede effective_date');
    }
    if (nextIssued && nextExpiry && nextExpiry < nextIssued) {
      throw new BadRequestException('expiry_date must not precede issued_date');
    }

    Object.assign(document, patch);
    document.version += 1;
    const saved = await this.documentRepo.save(document);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'regulatory.document_update',
      resource_type: 'regulatory_document',
      resource_id: saved.id,
      metadata: { fields: Object.keys(patch) },
    });
    await this.webhooks?.dispatchEvent(orgId, 'regulatory.document_updated', {
      document_id: saved.id,
      document_number: saved.document_number,
      expiry_date: saved.expiry_date,
    });
    return saved;
  }

  /** Activate a draft vault document; superseded/revoked rows stay terminal. */
  async activateDocument(
    actor: any,
    id: string,
  ): Promise<RegulatoryDocument> {
    const orgId = actor.organization_id;
    const document = await this.assertDocument(orgId, id);
    if (document.status === 'active') {
      throw new ConflictException('Document is already active');
    }
    if (document.status === 'revoked' || document.status === 'superseded') {
      throw new ConflictException('Renew the document instead of reactivating it');
    }
    document.status = 'active';
    document.version += 1;
    const saved = await this.documentRepo.save(document);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'regulatory.document_activate',
      resource_type: 'regulatory_document',
      resource_id: saved.id,
      metadata: { document_number: saved.document_number },
    });
    await this.webhooks?.dispatchEvent(orgId, 'regulatory.document_activated', {
      document_id: saved.id,
      document_number: saved.document_number,
      expiry_date: saved.expiry_date,
    });
    return saved;
  }

  /**
   * Review decision on a vault document. A rejection requires a reason so the
   * claimant can fix the upload; verification re-opens the renewal clock only
   * through the explicit renew flow.
   */
  async verifyDocument(
    actor: any,
    id: string,
    body: any,
  ): Promise<RegulatoryDocument> {
    const orgId = actor.organization_id;
    const document = await this.assertDocument(orgId, id);
    const decision = requireEnum<DocumentVerificationState>(
      body.decision,
      'decision',
      ['verified', 'rejected', 'pending', 'unverified'],
    );
    if (decision === 'verified' && document.status !== 'active') {
      throw new ConflictException('Only an active document can be verified');
    }
    if (decision === 'rejected') {
      const reason = requireString(body.verification_notes, 'verification_notes', {
        min: 3,
        max: 500,
      });
      if (!reason) {
        throw new BadRequestException(
          'A rejection requires verification_notes describing what to fix',
        );
      }
    }

    document.verification_state = decision;
    document.verification_notes =
      requireString(body.verification_notes, 'verification_notes', { max: 500 }) ||
      document.verification_notes;
    if (decision === 'verified') {
      document.verified_by = actor.id || null;
      document.verified_by_name = actorName(actor);
      document.verified_at = new Date();
    } else if (decision === 'rejected' || decision === 'unverified') {
      document.verified_by = null;
      document.verified_by_name = '';
      document.verified_at = null;
    }
    document.version += 1;
    const saved = await this.documentRepo.save(document);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: `compliance.document_${decision}`,
      resource_type: 'regulatory_document',
      resource_id: saved.id,
      metadata: { decision, document_number: saved.document_number },
    });
    await this.webhooks?.dispatchEvent(orgId, 'regulatory.document_verified', {
      document_id: saved.id,
      document_number: saved.document_number,
      decision,
    });
    return saved;
  }

  /**
   * Renew a document: the current row is marked superseded and a fresh draft is
   * created from it with the new validity window, so the audit trail keeps both
   * generations. Terminal statuses cannot be renewed.
   */
  async renewDocument(
    actor: any,
    id: string,
    body: any,
  ): Promise<{ superseded: RegulatoryDocument; renewed: RegulatoryDocument }> {
    const orgId = actor.organization_id;
    const document = await this.assertDocument(orgId, id);
    if (document.status === 'revoked' || document.status === 'superseded') {
      throw new ConflictException('This document generation is already closed');
    }

    const issuedDate = toDateOnly(body.issued_date, 'issued_date') ?? document.issued_date;
    const expiryDate = toDateOnly(body.expiry_date, 'expiry_date');
    if (!expiryDate) {
      throw new BadRequestException('A renewal requires the new expiry_date');
    }
    const effectiveDate =
      toDateOnly(body.effective_date, 'effective_date') ?? issuedDate;
    if (issuedDate && effectiveDate && effectiveDate < issuedDate) {
      throw new BadRequestException('effective_date must not precede issued_date');
    }
    if (effectiveDate && expiryDate < effectiveDate) {
      throw new BadRequestException('expiry_date must not precede effective_date');
    }
    if (issuedDate && expiryDate < issuedDate) {
      throw new BadRequestException('expiry_date must not precede issued_date');
    }

    document.status = 'superseded';
    document.version += 1;
    const superseded = await this.documentRepo.save(document);

    const renewed = this.documentRepo.create({
      ...superseded,
      id: undefined,
      document_number: await this.nextDocumentNumber(orgId),
      status: 'draft',
      verification_state: 'unverified',
      issued_date: issuedDate,
      effective_date: effectiveDate,
      expiry_date: expiryDate,
      renewal_lead_days: Math.round(
        requireNumber(
          body.renewal_lead_days ?? superseded.renewal_lead_days,
          'renewal_lead_days',
          { min: 0, max: 365 },
        )!,
      ),
      supersedes_document_id: superseded.id,
      verified_by: null,
      verified_by_name: '',
      verified_at: null,
      verification_notes: '',
      reminded_at: null,
      external_reference:
        requireString(body.external_reference, 'external_reference', { max: 160 }) ||
        superseded.external_reference,
      file_url:
        requireString(body.file_url, 'file_url', { max: 500 }) || superseded.file_url,
      file_name:
        requireString(body.file_name, 'file_name', { max: 300 }) ||
        superseded.file_name,
      notes: requireString(body.notes, 'notes', { max: 4000 }) || superseded.notes,
      version: 1,
      created_by: actor.id || null,
    });
    const savedRenewal = await this.documentRepo.save(renewed);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'regulatory.document_renew',
      resource_type: 'regulatory_document',
      resource_id: savedRenewal.id,
      metadata: {
        superseded: superseded.document_number,
        renewed: savedRenewal.document_number,
        expiry_date: savedRenewal.expiry_date,
      },
    });
    await this.webhooks?.dispatchEvent(orgId, 'regulatory.document_renewed', {
      document_id: savedRenewal.id,
      document_number: savedRenewal.document_number,
      superseded_id: superseded.id,
      expiry_date: savedRenewal.expiry_date,
    });
    return { superseded, renewed: savedRenewal };
  }

  async deleteDocument(actor: any, id: string): Promise<void> {
    const orgId = actor.organization_id;
    const document = await this.assertDocument(orgId, id);
    if (document.status !== 'draft') {
      throw new ConflictException(
        'Only draft vault documents can be deleted; use renew for active generations',
      );
    }
    await this.documentRepo.delete({ id, organization_id: orgId });
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'regulatory.document_delete',
      resource_type: 'regulatory_document',
      resource_id: id,
      metadata: { document_number: document.document_number },
    });
  }

  /** Month view combining obligation due dates with document expiries. */
  async getCalendar(orgId: string, year: number, month: number) {
    const start = new Date(Date.UTC(year, month - 1, 1));
    const end = new Date(Date.UTC(year, month, 0, 23, 59, 59));
    const startKey = start.toISOString().slice(0, 10);
    const endKey = end.toISOString().slice(0, 10);

    const [obligations, documents] = await Promise.all([
      this.obligationRepo
        .createQueryBuilder('obligation')
        .where('obligation.organization_id = :orgId', { orgId })
        .andWhere('obligation.due_date BETWEEN :start AND :end', {
          start: startKey,
          end: endKey,
        })
        .orderBy('obligation.due_date', 'ASC')
        .getMany(),
      this.documentRepo
        .createQueryBuilder('document')
        .where('document.organization_id = :orgId', { orgId })
        .andWhere('document.expiry_date BETWEEN :start AND :end', {
          start: startKey,
          end: endKey,
        })
        .orderBy('document.expiry_date', 'ASC')
        .getMany(),
    ]);

    return {
      year,
      month,
      obligations: obligations.map((row) => ({
        id: row.id,
        date: row.due_date,
        obligation_number: row.obligation_number,
        title: row.title,
        category: row.category,
        effective_status: effectiveObligationStatus(row),
        days_until_due: daysUntilDue(row.due_date),
      })),
      documents: documents.map((row) => ({
        id: row.id,
        date: row.expiry_date,
        document_number: row.document_number,
        title: row.title,
        document_type: row.document_type,
        effective_status: effectiveVaultStatus(row),
        days_until_expiry: daysUntilExpiry(row.expiry_date),
      })),
    };
  }
}