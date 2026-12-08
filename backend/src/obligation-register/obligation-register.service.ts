import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import { DecisionRegisterService } from '../decision-register/decision-register.service';
import {
  optionalDate,
  optionalUuid,
  parseBoundedInt,
  requireBoolean,
  requireEnum,
  requireFields,
  requireNumber,
  requireString,
} from '../utils/validation.util';
import {
  EVIDENCE_TYPE,
  ESCALATION_STATUS,
  EvidenceVerification,
  OBLIGATION_PRIORITY,
  OBLIGATION_RECURRENCE,
  OBLIGATION_SOURCE,
  OBLIGATION_STATUS,
  OBLIGATION_TRANSITIONS,
  Obligation,
  ObligationEscalation,
  ObligationEvidence,
  ObligationEvent,
  ObligationStatus,
} from './entities';

const DAY_MS = 24 * 60 * 60 * 1000;
const round2 = (n: number): number => Math.round(n * 100) / 100;

/** Move a due date forward by one recurrence period. */
function advanceRecurrence(from: Date, recurrence: string): Date {
  const next = new Date(from.getTime());
  switch (recurrence) {
    case 'daily':
      next.setUTCDate(next.getUTCDate() + 1);
      break;
    case 'weekly':
      next.setUTCDate(next.getUTCDate() + 7);
      break;
    case 'monthly':
      next.setUTCMonth(next.getUTCMonth() + 1);
      break;
    case 'quarterly':
      next.setUTCMonth(next.getUTCMonth() + 3);
      break;
    case 'annually':
      next.setUTCFullYear(next.getUTCFullYear() + 1);
      break;
    default:
      return from;
  }
  return next;
}

function daysBetween(later: Date, earlier: Date): number {
  return Math.floor((later.getTime() - earlier.getTime()) / DAY_MS);
}

@Injectable()
export class ObligationRegisterService {
  private readonly logger = new Logger(ObligationRegisterService.name);

  constructor(
    @InjectRepository(Obligation)
    private readonly obligationRepo: Repository<Obligation>,
    @InjectRepository(ObligationEvidence)
    private readonly evidenceRepo: Repository<ObligationEvidence>,
    @InjectRepository(ObligationEscalation)
    private readonly escalationRepo: Repository<ObligationEscalation>,
    @InjectRepository(ObligationEvent)
    private readonly eventRepo: Repository<ObligationEvent>,
    private readonly auditService: AuditService,
    @Optional() private readonly webhooks?: WebhooksService,
    @Optional() private readonly decisions?: DecisionRegisterService,
  ) {}

  // ------------------------------------------------------------------ reads

  async listObligations(
    orgId: string,
    filters: {
      status?: string;
      source_type?: string;
      priority?: string;
      owner_user_id?: string;
      overdue?: boolean;
      due_before?: string;
      page: number;
      limit: number;
    },
  ) {
    const qb = this.obligationRepo
      .createQueryBuilder('o')
      .where('o.organization_id = :orgId', { orgId });

    if (filters.status) qb.andWhere('o.status = :status', { status: filters.status });
    if (filters.source_type) {
      qb.andWhere('o.source_type = :sourceType', { sourceType: filters.source_type });
    }
    if (filters.priority) {
      qb.andWhere('o.priority = :priority', { priority: filters.priority });
    }
    if (filters.owner_user_id) {
      qb.andWhere('o.owner_user_id = :owner', { owner: filters.owner_user_id });
    }
    if (filters.overdue) {
      qb.andWhere('o.next_due_date < :now', { now: new Date() });
      qb.andWhere('o.status NOT IN (:...closed)', {
        closed: ['completed', 'waived', 'archived'],
      });
    }
    if (filters.due_before) {
      const date = new Date(filters.due_before);
      if (Number.isFinite(date.getTime())) {
        qb.andWhere('o.next_due_date <= :dueBefore', { dueBefore: date });
      }
    }

    const [obligations, total] = await qb
      .orderBy('o.next_due_date', 'ASC')
      .addOrderBy('o.priority', 'ASC')
      .skip((filters.page - 1) * filters.limit)
      .take(filters.limit)
      .getManyAndCount();

    return {
      obligations,
      total,
      page: filters.page,
      limit: filters.limit,
      totalPages: Math.max(Math.ceil(total / filters.limit), 1),
    };
  }

  async getObligation(orgId: string, id: string) {
    const obligation = await this.obligationRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!obligation) {
      throw new NotFoundException(`Obligation ${id} not found`);
    }
    const [evidence, escalations, events] = await Promise.all([
      this.evidenceRepo.find({
        where: { organization_id: orgId, obligation_id: id },
        order: { created_at: 'DESC' },
      }),
      this.escalationRepo.find({
        where: { organization_id: orgId, obligation_id: id },
        order: { level: 'DESC' },
      }),
      this.eventRepo.find({
        where: { organization_id: orgId, obligation_id: id },
        order: { created_at: 'DESC' },
        take: 100,
      }),
    ]);
    return {
      ...obligation,
      evidence_records: evidence,
      escalation_records: escalations,
      timeline: events,
      days_until_due: obligation.next_due_date
        ? daysBetween(obligation.next_due_date, new Date())
        : null,
    };
  }

  async listEvidence(orgId: string, obligationId: string) {
    await this.assertObligation(orgId, obligationId);
    return this.evidenceRepo.find({
      where: { organization_id: orgId, obligation_id: obligationId },
      order: { created_at: 'DESC' },
    });
  }

  async listEscalations(orgId: string, obligationId: string) {
    await this.assertObligation(orgId, obligationId);
    return this.escalationRepo.find({
      where: { organization_id: orgId, obligation_id: obligationId },
      order: { level: 'DESC' },
    });
  }

  async getTimeline(orgId: string, obligationId: string) {
    await this.assertObligation(orgId, obligationId);
    return this.eventRepo.find({
      where: { organization_id: orgId, obligation_id: obligationId },
      order: { created_at: 'DESC' },
      take: 200,
    });
  }

  // ----------------------------------------------------------------- writes

  async createObligation(actor: any, body: any) {
    requireFields(body, ['title']);
    const orgId = actor.organization_id;
    const title = requireString(body.title, 'title', { required: true, min: 3, max: 240 });
    const sourceType = requireEnum(
      body.source_type || 'internal',
      'source_type',
      OBLIGATION_SOURCE,
    );
    const priority = requireEnum(
      body.priority || 'medium',
      'priority',
      OBLIGATION_PRIORITY,
    );
    const recurrence = requireEnum(
      body.recurrence || 'none',
      'recurrence',
      OBLIGATION_RECURRENCE,
    );
    const dueDate = optionalDate(body.due_date, 'due_date') || null;
    const startDate = optionalDate(body.start_date, 'start_date') || null;
    const reminderDays =
      requireNumber(body.reminder_days, 'reminder_days', { min: 0, max: 365 }) ?? 7;
    const autoEscalate = requireBoolean(body.auto_escalate, true);
    optionalUuid(body.owner_user_id, 'owner_user_id');

    const duplicate = await this.obligationRepo.findOne({
      where: {
        organization_id: orgId,
        title,
        source_reference: body.source_reference || null,
      },
    });
    if (duplicate) {
      throw new BadRequestException(
        'An obligation with this title and source reference already exists',
      );
    }

    const saved = await this.obligationRepo.save(
      this.obligationRepo.create({
        organization_id: orgId,
        title,
        description: requireString(body.description, 'description', { max: 4000 }) || null,
        source_type: sourceType,
        source_reference: requireString(body.source_reference, 'source_reference', {
          max: 160,
        }) || null,
        obligor: requireString(body.obligor, 'obligor', { max: 200 }) || null,
        obligee: requireString(body.obligee, 'obligee', { max: 200 }) || null,
        owner_user_id: body.owner_user_id || null,
        owner_team: requireString(body.owner_team, 'owner_team', { max: 160 }) || null,
        priority,
        status: 'draft',
        recurrence,
        start_date: startDate,
        due_date: dueDate,
        next_due_date: dueDate,
        reminder_days: reminderDays,
        auto_escalate: autoEscalate,
        risk_score: this.baseRisk(priority),
        breach_count: 0,
        escalation_level: 0,
        evidence: [],
        tags: Array.isArray(body.tags)
          ? body.tags.filter((tag: unknown) => typeof tag === 'string').slice(0, 30)
          : [],
        metadata: body.metadata && typeof body.metadata === 'object' ? body.metadata : {},
        created_by: actor.id || null,
        completed_at: null,
        last_scanned_at: null,
      }),
    );

    await this.recordEvent(orgId, saved.id, 'created', actor?.id, {
      title: saved.title,
      source_type: saved.source_type,
      priority: saved.priority,
    });
    await this.audit(actor, orgId, 'obligation.create', saved.id, { title: saved.title });
    await this.dispatch(orgId, 'obligation.created', {
      obligation_id: saved.id,
      title: saved.title,
      priority: saved.priority,
    });
    return saved;
  }

  async updateObligation(orgId: string, id: string, actor: any, body: any) {
    const obligation = await this.assertObligation(orgId, id);
    const editable = ['title', 'description', 'owner_user_id', 'owner_team', 'source_reference',
      'obligor', 'obligee', 'tags', 'metadata', 'reminder_days', 'auto_escalate'];
    const changes: Record<string, unknown> = {};
    for (const field of editable) {
      if (body[field] !== undefined) changes[field] = body[field];
    }
    if (changes.title !== undefined) {
      changes.title = requireString(changes.title, 'title', { required: true, min: 3, max: 240 });
    }
    if (body.priority !== undefined) {
      changes.priority = requireEnum(body.priority, 'priority', OBLIGATION_PRIORITY);
    }
    if (body.recurrence !== undefined) {
      changes.recurrence = requireEnum(body.recurrence, 'recurrence', OBLIGATION_RECURRENCE);
    }
    if (body.due_date !== undefined) {
      changes.due_date = optionalDate(body.due_date, 'due_date') || null;
      changes.next_due_date = changes.due_date;
    }
    if (body.start_date !== undefined) {
      changes.start_date = optionalDate(body.start_date, 'start_date') || null;
    }
    if (Object.keys(changes).length === 0) {
      throw new BadRequestException('No updatable fields supplied');
    }
    Object.assign(obligation, changes);
    const saved = await this.obligationRepo.save(obligation);
    await this.recordEvent(orgId, id, 'updated', actor?.id, { fields: Object.keys(changes) });
    await this.audit(actor, orgId, 'obligation.update', id, { fields: Object.keys(changes) });
    return saved;
  }

  async changeStatus(orgId: string, id: string, status: string, actor: any, reason?: string) {
    const obligation = await this.assertObligation(orgId, id);
    const next = requireEnum(status, 'status', OBLIGATION_STATUS);
    const allowed = OBLIGATION_TRANSITIONS[obligation.status as ObligationStatus] || [];
    if (!allowed.includes(next)) {
      throw new BadRequestException(
        `Cannot transition from ${obligation.status} to ${next}. Allowed: ${allowed.join(', ')}`,
      );
    }
    const previous = obligation.status;
    obligation.status = next;
    if (next === 'completed') obligation.completed_at = new Date();
    if (next === 'active') {
      obligation.completed_at = null;
      if (!obligation.next_due_date && obligation.due_date) {
        obligation.next_due_date = obligation.due_date;
      }
    }
    obligation.risk_score = this.computeRisk(obligation);
    const saved = await this.obligationRepo.save(obligation);
    await this.recordEvent(orgId, id, 'status_changed', actor?.id, {
      from: previous,
      to: next,
      reason: reason || null,
    });
    await this.audit(actor, orgId, 'obligation.status_change', id, { from: previous, to: next });
    await this.dispatch(orgId, 'obligation.status_changed', {
      obligation_id: id,
      from: previous,
      to: next,
    });
    return saved;
  }

  async addEvidence(orgId: string, id: string, actor: any, body: any) {
    await this.assertObligation(orgId, id);
    requireFields(body, ['title']);
    const title = requireString(body.title, 'title', { required: true, min: 2, max: 240 });
    const evidenceType = requireEnum(
      body.evidence_type || 'document',
      'evidence_type',
      EVIDENCE_TYPE,
    );
    const evidence = await this.evidenceRepo.save(
      this.evidenceRepo.create({
        organization_id: orgId,
        obligation_id: id,
        title,
        evidence_type: evidenceType,
        reference: requireString(body.reference, 'reference', { max: 500 }) || null,
        notes: requireString(body.notes, 'notes', { max: 4000 }) || null,
        verification_status: 'pending',
        submitted_by: actor?.id || null,
        submitted_at: new Date(),
        verified_by: null,
        verified_at: null,
        metadata: body.metadata && typeof body.metadata === 'object' ? body.metadata : {},
      }),
    );
    await this.recordEvent(orgId, id, 'evidence_added', actor?.id, {
      evidence_id: evidence.id,
      evidence_type: evidenceType,
    });
    await this.audit(actor, orgId, 'obligation.evidence_add', id, { evidence_id: evidence.id });
    return evidence;
  }

  async verifyEvidence(
    orgId: string,
    obligationId: string,
    evidenceId: string,
    actor: any,
    body: { decision?: string; notes?: string } = {},
  ) {
    const evidence = await this.evidenceRepo.findOne({
      where: { id: evidenceId, organization_id: orgId, obligation_id: obligationId },
    });
    if (!evidence) throw new NotFoundException(`Evidence ${evidenceId} not found`);
    const decision = requireEnum(
      body.decision || 'verified',
      'decision',
      ['verified', 'rejected'] as const,
    ) as EvidenceVerification;
    evidence.verification_status = decision;
    evidence.verified_by = actor?.id || null;
    evidence.verified_at = new Date();
    if (body.notes) evidence.notes = requireString(body.notes, 'notes', { max: 4000 });
    const saved = await this.evidenceRepo.save(evidence);

    const obligation = await this.assertObligation(orgId, obligationId);
    obligation.risk_score = this.computeRisk(obligation);
    await this.obligationRepo.save(obligation);
    await this.recordEvent(orgId, obligationId, 'evidence_verified', actor?.id, {
      evidence_id: evidenceId,
      decision,
    });
    await this.audit(actor, orgId, 'obligation.evidence_verify', obligationId, {
      evidence_id: evidenceId,
      decision,
    });
    return saved;
  }

  async escalate(
    orgId: string,
    id: string,
    actor: any,
    body: { escalated_to?: string; reason?: string; level?: number } = {},
  ) {
    const obligation = await this.assertObligation(orgId, id);
    const level = parseBoundedInt(
      body.level,
      Math.min(5, obligation.escalation_level + 1),
      1,
      5,
    );
    const escalation = await this.escalationRepo.save(
      this.escalationRepo.create({
        organization_id: orgId,
        obligation_id: id,
        level,
        escalated_to: requireString(body.escalated_to, 'escalated_to', { max: 160 }) || null,
        reason: requireString(body.reason, 'reason', { max: 2000 }) || null,
        status: 'open',
        acknowledged_by: null,
        acknowledged_at: null,
        resolved_at: null,
        escalated_at: new Date(),
      }),
    );
    obligation.escalation_level = Math.max(obligation.escalation_level, level);
    obligation.risk_score = this.computeRisk(obligation);
    await this.obligationRepo.save(obligation);
    await this.recordEvent(orgId, id, 'escalated', actor?.id, {
      escalation_id: escalation.id,
      level,
    });
    await this.audit(actor, orgId, 'obligation.escalate', id, { level });
    await this.dispatch(orgId, 'obligation.escalated', {
      obligation_id: id,
      level,
      reason: escalation.reason,
    });
    return escalation;
  }

  async respondToEscalation(
    orgId: string,
    obligationId: string,
    escalationId: string,
    actor: any,
    body: { status?: string } = {},
  ) {
    const escalation = await this.escalationRepo.findOne({
      where: { id: escalationId, organization_id: orgId, obligation_id: obligationId },
    });
    if (!escalation) throw new NotFoundException(`Escalation ${escalationId} not found`);
    const status = requireEnum(
      body.status || 'acknowledged',
      'status',
      ESCALATION_STATUS,
    );
    escalation.status = status;
    if (status === 'acknowledged') {
      escalation.acknowledged_by = actor?.id || null;
      escalation.acknowledged_at = new Date();
    }
    if (status === 'resolved') escalation.resolved_at = new Date();
    const saved = await this.escalationRepo.save(escalation);
    await this.audit(actor, orgId, 'obligation.escalation_response', obligationId, {
      escalation_id: escalationId,
      status,
    });
    return saved;
  }

  /**
   * Idempotent overdue sweep. Finds obligations whose next due date has passed,
   * records a breach, advances recurring obligations, raises an escalation when
   * configured, and recomputes risk. Safe to run on a schedule every few minutes.
   */
  async scanOverdue(actor?: any) {
    const now = new Date();
    const candidates = await this.obligationRepo
      .createQueryBuilder('o')
      .where('o.organization_id = :orgId', { orgId: actor?.organization_id || '' })
      .andWhere('o.next_due_date < :now', { now })
      .andWhere('o.status IN (:...open)', {
        open: ['active', 'in_progress', 'blocked'],
      })
      .getMany();

    const result = {
      scanned: candidates.length,
      breached: 0,
      escalated: 0,
      advanced: 0,
      orgId: actor?.organization_id || null,
    };

    for (const obligation of candidates) {
      const orgId = obligation.organization_id;
      const evidence = await this.evidenceRepo.find({
        where: { obligation_id: obligation.id, organization_id: orgId },
      });
      const hasVerified = evidence.some((item) => item.verification_status === 'verified');
      const overdueDays = Math.max(1, daysBetween(now, obligation.next_due_date));

      obligation.breach_count += 1;
      obligation.last_scanned_at = now;

      if (hasVerified) {
        // Evidence exists — the due date is stale, roll it forward without a breach.
        if (obligation.recurrence !== 'none') {
          obligation.next_due_date = advanceRecurrence(obligation.next_due_date, obligation.recurrence);
          while (obligation.next_due_date < now) {
            obligation.next_due_date = advanceRecurrence(
              obligation.next_due_date,
              obligation.recurrence,
            );
          }
          result.advanced += 1;
        }
        obligation.risk_score = this.computeRisk(obligation);
        await this.obligationRepo.save(obligation);
        await this.recordEvent(orgId, obligation.id, 'scanned', actor?.id, {
          overdue_days: overdueDays,
          evidence_present: true,
        });
        continue;
      }

      if (obligation.auto_escalate && obligation.escalation_level < 3) {
        const level = Math.min(3, obligation.escalation_level + 1);
        await this.escalationRepo.save(
          this.escalationRepo.create({
            organization_id: orgId,
            obligation_id: obligation.id,
            level,
            escalated_to: obligation.owner_team || null,
            reason: `Automatic escalation: obligation ${overdueDays} day(s) overdue without verified evidence`,
            status: 'open',
            acknowledged_by: null,
            acknowledged_at: null,
            resolved_at: null,
            escalated_at: now,
          }),
        );
        obligation.escalation_level = level;
        result.escalated += 1;
      }

      obligation.status = 'breached';
      obligation.risk_score = this.computeRisk(obligation);
      await this.obligationRepo.save(obligation);
      await this.recordEvent(orgId, obligation.id, 'breached', actor?.id, {
        overdue_days: overdueDays,
        breach_count: obligation.breach_count,
        escalation_level: obligation.escalation_level,
      });
      result.breached += 1;
      await this.dispatch(orgId, 'obligation.breached', {
        obligation_id: obligation.id,
        title: obligation.title,
        overdue_days: overdueDays,
      });
      await this.raiseBreachDecision(orgId, obligation, actor?.id, overdueDays);
    }
    return result;
  }

  /**
   * Turn a breach into a governed remediation decision. The reference is
   * derived from the obligation id, so repeated sweeps cannot create duplicates
   * even when the decision service rejects the second write. A missing decision
   * module (or any failure) never rolls back the breach that was already saved.
   */
  private async raiseBreachDecision(
    orgId: string,
    obligation: Obligation,
    actorId: string | undefined,
    overdueDays: number,
  ): Promise<void> {
    if (!this.decisions) return;
    const priority = ['critical', 'high'].includes(obligation.priority)
      ? obligation.priority
      : 'medium';
    try {
      await this.decisions.createDecision(
        { organization_id: orgId, id: actorId || null },
        {
          title: `Remediate breached obligation: ${obligation.title}`,
          reference: `OBL-${obligation.id}`,
          question: `How should the breached obligation "${obligation.title}" be remediated?`,
          context: [
            `Obligation ${obligation.source_reference || obligation.id} was ${overdueDays} day(s) overdue without verified evidence.`,
            obligation.description || '',
          ]
            .filter(Boolean)
            .join(' ')
            .slice(0, 8000),
          category: 'compliance',
          impact: priority,
          owner_user_id: obligation.owner_user_id || actorId || null,
          stakeholders: obligation.owner_team ? [obligation.owner_team] : [],
          linked_records: [{ type: 'obligation', id: obligation.id }],
          tags: ['obligation', 'breach', `priority:${obligation.priority}`],
          metadata: {
            obligation_id: obligation.id,
            breach_count: obligation.breach_count,
            escalation_level: obligation.escalation_level,
            overdue_days: overdueDays,
          },
        },
      );
    } catch (error) {
      this.logger.warn(
        `Decision record for breached obligation ${obligation.id} was not created: ${
          error instanceof Error ? error.message : 'unknown error'
        }`,
      );
    }
  }

  /** Sweep every tenant. Intended for the scheduler, never exposed to the API. */
  async scanAllOrganizations() {
    const orgRows = await this.obligationRepo
      .createQueryBuilder('o')
      .select('DISTINCT o.organization_id', 'organization_id')
      .getRawMany<{ organization_id: string }>();
    let total = 0;
    for (const row of orgRows) {
      const result = await this.scanOverdue({ organization_id: row.organization_id });
      total += result.breached + result.advanced;
    }
    return { organizations: orgRows.length, affected: total };
  }

  async archive(orgId: string, id: string, actor: any) {
    const obligation = await this.assertObligation(orgId, id);
    obligation.status = 'archived';
    const saved = await this.obligationRepo.save(obligation);
    await this.recordEvent(orgId, id, 'archived', actor?.id, {});
    await this.audit(actor, orgId, 'obligation.archive', id, {});
    return saved;
  }

  // ------------------------------------------------------------- analytics

  async getSummary(orgId: string) {
    const obligations = await this.obligationRepo.find({
      where: { organization_id: orgId },
    });
    const now = new Date();
    const byStatus: Record<string, number> = {};
    const byPriority: Record<string, number> = {};
    const bySource: Record<string, number> = {};
    let overdue = 0;
    let dueSoon = 0;
    let highRisk = 0;
    let verifiedEvidence = 0;

    for (const item of obligations) {
      byStatus[item.status] = (byStatus[item.status] || 0) + 1;
      byPriority[item.priority] = (byPriority[item.priority] || 0) + 1;
      bySource[item.source_type] = (bySource[item.source_type] || 0) + 1;
      if (item.risk_score >= 60) highRisk += 1;
      const days = item.next_due_date ? daysBetween(item.next_due_date, now) : null;
      if (days !== null && days < 0 && !['completed', 'waived', 'archived'].includes(item.status)) {
        overdue += 1;
      } else if (days !== null && days >= 0 && days <= 7) {
        dueSoon += 1;
      }
      if (Array.isArray(item.evidence) && item.evidence.some((e: any) => e?.verification_status === 'verified')) {
        verifiedEvidence += 1;
      }
    }
    const closed = (byStatus.completed || 0) + (byStatus.waived || 0);
    return {
      total: obligations.length,
      by_status: byStatus,
      by_priority: byPriority,
      by_source: bySource,
      overdue,
      due_soon: dueSoon,
      high_risk: highRisk,
      verified_evidence_count: verifiedEvidence,
      compliance_rate: obligations.length
        ? round2((closed / obligations.length) * 100)
        : 0,
      average_risk_score: obligations.length
        ? round2(obligations.reduce((sum, o) => sum + (o.risk_score || 0), 0) / obligations.length)
        : 0,
    };
  }

  async getAgingReport(orgId: string) {
    const obligations = await this.obligationRepo
      .createQueryBuilder('o')
      .where('o.organization_id = :orgId', { orgId })
      .andWhere('o.status NOT IN (:...closed)', {
        closed: ['completed', 'waived', 'archived'],
      })
      .getMany();
    const now = new Date();
    const buckets: Record<string, number> = {
      not_due: 0,
      '0_7_days': 0,
      '8_30_days': 0,
      '31_60_days': 0,
      '61_90_days': 0,
      over_90_days: 0,
    };
    const items: Array<{ id: string; title: string; days_overdue: number; risk_score: number }> = [];
    for (const item of obligations) {
      const days = item.next_due_date ? -daysBetween(item.next_due_date, now) : -1;
      if (days <= 0) buckets.not_due += 1;
      else if (days <= 7) buckets['0_7_days'] += 1;
      else if (days <= 30) buckets['8_30_days'] += 1;
      else if (days <= 60) buckets['31_60_days'] += 1;
      else if (days <= 90) buckets['61_90_days'] += 1;
      else buckets.over_90_days += 1;
      if (days > 0) {
        items.push({
          id: item.id,
          title: item.title,
          days_overdue: days,
          risk_score: item.risk_score,
        });
      }
    }
    items.sort((a, b) => b.days_overdue - a.days_overdue);
    return {
      buckets,
      items: items.slice(0, 200),
      generated_at: new Date().toISOString(),
    };
  }

  async listUpcoming(orgId: string, days = 30) {
    const horizon = new Date(Date.now() + Math.max(1, Math.min(365, days)) * DAY_MS);
    return this.obligationRepo
      .createQueryBuilder('o')
      .where('o.organization_id = :orgId', { orgId })
      .andWhere('o.next_due_date BETWEEN :now AND :horizon', {
        now: new Date(),
        horizon,
      })
      .andWhere('o.status IN (:...open)', { open: ['active', 'in_progress', 'blocked'] })
      .orderBy('o.next_due_date', 'ASC')
      .take(200)
      .getMany();
  }

  // ---------------------------------------------------------------- helpers

  private baseRisk(priority: string): number {
    switch (priority) {
      case 'critical':
        return 30;
      case 'high':
        return 20;
      case 'medium':
        return 10;
      default:
        return 5;
    }
  }

  private computeRisk(obligation: Obligation): number {
    let score = this.baseRisk(obligation.priority);
    if (obligation.next_due_date && obligation.next_due_date.getTime() < Date.now()) {
      const overdue = Math.max(1, daysBetween(new Date(), obligation.next_due_date));
      score += Math.min(30, overdue * 2);
    }
    const evidence = Array.isArray(obligation.evidence) ? obligation.evidence : [];
    const hasVerified = evidence.some((e: any) => e?.verification_status === 'verified');
    if (!hasVerified) score += 15;
    score += 5 * (obligation.escalation_level || 0);
    if (obligation.status === 'blocked') score += 10;
    if (obligation.status === 'breached') score += 10;
    if (obligation.status === 'completed' || obligation.status === 'waived') score = 0;
    return Math.max(0, Math.min(100, score));
  }

  private async assertObligation(orgId: string, id: string): Promise<Obligation> {
    const obligation = await this.obligationRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!obligation) throw new NotFoundException(`Obligation ${id} not found`);
    return obligation;
  }

  private async recordEvent(
    orgId: string,
    obligationId: string,
    eventType: string,
    actorId: string | null,
    payload: Record<string, unknown>,
  ) {
    try {
      await this.eventRepo.save(
        this.eventRepo.create({
          organization_id: orgId,
          obligation_id: obligationId,
          event_type: eventType,
          actor_user_id: actorId || null,
          payload,
        }),
      );
    } catch (error) {
      this.logger.warn(`Could not record obligation event ${eventType}: ${error}`);
    }
  }

  private async audit(actor: any, orgId: string, action: string, resourceId: string, metadata: Record<string, unknown>) {
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor?.id || null,
      action,
      resource_type: 'obligation',
      resource_id: resourceId,
      metadata,
    });
  }

  private async dispatch(orgId: string, event: string, data: Record<string, unknown>) {
    try {
      await this.webhooks?.dispatchEvent(orgId, event, data);
    } catch (error) {
      this.logger.warn(`Webhook ${event} failed: ${error}`);
    }
  }
}
