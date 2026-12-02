import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import {
  optionalUuid,
  parseBoundedInt,
  pickDefined,
  requireEnum,
  requireFields,
  requireNumber,
  requireString,
  requireUuid,
} from '../utils/validation.util';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  AGING_BUCKETS,
  AgingBucket,
  AgingSnapshot,
  CollectionActivity,
  CollectionActivityType,
  COLLECTION_ACTIVITY_TYPES,
  CollectionCase,
  CollectionCaseStatus,
  COLLECTION_CASE_STATUSES,
  CollectionPolicy,
  CollectionPolicyStatus,
  COLLECTION_POLICY_STATUSES,
  CollectionPriority,
  COLLECTION_PRIORITIES,
  DunningCampaign,
  DUNNING_CAMPAIGN_STATUSES,
  DunningCampaignStatus,
  DunningChannel,
  DUNNING_CHANNELS,
  DunningNotice,
  DUNNING_NOTICE_STATUSES,
  DunningNoticeStatus,
  PromiseToPay,
  PTP_STATUSES,
  PtpStatus,
} from './entities';
import {
  agingBucket,
  collectableRatio,
  collectionPriority,
  dunningCadence,
  round2,
  shouldEscalate,
} from './collections-math.util';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const CURRENCY_RE = /^[A-Z]{3}$/;
const MAX_ROWS = 500;
const DAY_MS = 86_400_000;
const TIERS = ['standard', 'premium', 'strategic'] as const;

const CASE_TRANSITIONS: Record<CollectionCaseStatus, CollectionCaseStatus[]> = {
  open: ['in_dispute', 'promise', 'escalated', 'closed'],
  in_dispute: ['open', 'escalated', 'closed'],
  promise: ['open', 'in_dispute', 'escalated', 'closed'],
  escalated: ['open', 'in_dispute', 'closed'],
  closed: [],
};

const NOTICE_TRANSITIONS: Record<
  DunningNoticeStatus,
  DunningNoticeStatus[]
> = {
  pending: ['sent', 'failed', 'cancelled'],
  sent: ['acknowledged', 'failed', 'cancelled'],
  acknowledged: [],
  failed: ['pending', 'cancelled'],
  cancelled: [],
};

const PTP_TRANSITIONS: Record<PtpStatus, PtpStatus[]> = {
  active: ['fulfilled', 'breached', 'cancelled'],
  fulfilled: [],
  breached: [],
  cancelled: [],
};

export interface CollectionActor {
  id: string;
  organization_id: string;
}

type LooseBody = Record<string, any>;

/**
 * Accounts-receivable collections engine: aging snapshots, risk-prioritised
 * cases, escalating dunning campaigns, collector timelines and promises to pay.
 * All reads and writes are scoped to the caller's organisation.
 */
@Injectable()
export class CollectionsService {
  private readonly logger = new Logger(CollectionsService.name);

  constructor(
    @InjectRepository(CollectionPolicy)
    private readonly policies: Repository<CollectionPolicy>,
    @InjectRepository(CollectionCase)
    private readonly cases: Repository<CollectionCase>,
    @InjectRepository(AgingSnapshot)
    private readonly snapshots: Repository<AgingSnapshot>,
    @InjectRepository(DunningCampaign)
    private readonly campaigns: Repository<DunningCampaign>,
    @InjectRepository(DunningNotice)
    private readonly notices: Repository<DunningNotice>,
    @InjectRepository(PromiseToPay)
    private readonly promises: Repository<PromiseToPay>,
    @InjectRepository(CollectionActivity)
    private readonly activities: Repository<CollectionActivity>,
    private readonly audit: AuditService,
    private readonly dataSource: DataSource,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  private today(): string {
    return new Date().toISOString().slice(0, 10);
  }

  private async nextNumber(
    repo: Repository<any>,
    organizationId: string,
    field: string,
    prefix: string,
  ): Promise<string> {
    const stamp = this.today().replace(/-/g, '');
    const count = await repo
      .createQueryBuilder('e')
      .where('e.organization_id = :organizationId', { organizationId })
      .andWhere(`e.${field} LIKE :pattern`, { pattern: `${prefix}-${stamp}-%` })
      .getCount();
    return `${prefix}-${stamp}-${String(count + 1).padStart(4, '0')}`;
  }

  private async emit(org: string, topic: string, data: Record<string, unknown>): Promise<void> {
    try {
      await this.webhooks?.dispatchEvent(org, topic, data);
    } catch (error) {
      this.logger.warn(`Collections event ${topic} could not be dispatched: ${String(error)}`);
    }
  }

  private async log(
    actor: CollectionActor,
    action: string,
    resourceType: string,
    resourceId: string,
    metadata?: Record<string, unknown>,
  ): Promise<void> {
    try {
      await this.audit.log({
        organization_id: actor.organization_id,
        actor_user_id: actor.id,
        action,
        resource_type: resourceType,
        resource_id: resourceId,
        metadata,
      });
    } catch (error) {
      this.logger.warn(`Collections audit ${action} failed: ${String(error)}`);
    }
  }

  private async activity(
    org: string,
    caseId: string,
    type: CollectionActivityType,
    summary: string,
    detail = '',
    actorId: string | null = null,
  ): Promise<void> {
    await this.activities.save(
      this.activities.create({
        organization_id: org,
        case_id: caseId,
        activity_type: type,
        summary,
        detail,
        actor_id: actorId,
      }),
    );
  }

  private async policyOrFail(org: string, id: string): Promise<CollectionPolicy> {
    requireUuid(id, 'policy_id');
    const policy = await this.policies.findOne({
      where: { id, organization_id: org },
    });
    if (!policy) throw new NotFoundException('Collection policy not found');
    return policy;
  }

  private async caseOrFail(org: string, id: string): Promise<CollectionCase> {
    requireUuid(id, 'case_id');
    const row = await this.cases.findOne({
      where: { id, organization_id: org },
    });
    if (!row) throw new NotFoundException('Collection case not found');
    return row;
  }

  private requireDateString(value: unknown, field: string): string {
    if (typeof value !== 'string' || !DATE_RE.test(value)) {
      throw new BadRequestException(`${field} must be YYYY-MM-DD`);
    }
    const time = new Date(`${value}T00:00:00Z`).getTime();
    if (!Number.isFinite(time)) {
      throw new BadRequestException(`${field} must be a valid date`);
    }
    return value;
  }

  // ---------------------------------------------------------------- summary

  async summary(organizationId: string) {
    const statusRows = await this.cases
      .createQueryBuilder('c')
      .select('c.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .where('c.organization_id = :organizationId', { organizationId })
      .groupBy('c.status')
      .getRawMany<{ status: CollectionCaseStatus; count: string }>();
    const statusCounts: Record<string, number> = {};
    for (const status of COLLECTION_CASE_STATUSES) statusCounts[status] = 0;
    for (const row of statusRows) statusCounts[row.status] = Number(row.count) || 0;

    const bucketRows = await this.cases
      .createQueryBuilder('c')
      .select('c.aging_bucket', 'bucket')
      .addSelect('COUNT(*)', 'count')
      .addSelect('COALESCE(SUM(c.outstanding_amount), 0)', 'amount')
      .where('c.organization_id = :organizationId', { organizationId })
      .andWhere("c.status <> 'closed'")
      .groupBy('c.aging_bucket')
      .getRawMany<{ bucket: AgingBucket; count: string; amount: string }>();
    const buckets = AGING_BUCKETS.map((bucket) => {
      const row = bucketRows.find((entry) => entry.bucket === bucket);
      return {
        bucket,
        count: Number(row?.count) || 0,
        amount: round2(Number(row?.amount) || 0),
      };
    });
    const outstanding = round2(
      buckets.reduce((sum, row) => sum + row.amount, 0),
    );
    const overdue = round2(
      buckets
        .filter((row) => row.bucket !== 'current')
        .reduce((sum, row) => sum + row.amount, 0),
    );

    const [criticalCount, activePtps, breachedPtps, noticesSent, disputed] =
      await Promise.all([
        this.cases.count({
          where: {
            organization_id: organizationId,
            priority: 'critical' as CollectionPriority,
          },
        }),
        this.promises.count({
          where: { organization_id: organizationId, status: 'active' as PtpStatus },
        }),
        this.promises.count({
          where: { organization_id: organizationId, status: 'breached' as PtpStatus },
        }),
        this.notices.count({
          where: { organization_id: organizationId, status: 'sent' as DunningNoticeStatus },
        }),
        this.cases.count({
          where: {
            organization_id: organizationId,
            status: 'in_dispute' as CollectionCaseStatus,
          },
        }),
      ]);

    return {
      status_counts: statusCounts,
      buckets,
      total_outstanding: outstanding,
      total_overdue: overdue,
      disputed_amount: round2(
        buckets
          .filter((row) => row.bucket === 'current')
          .reduce((sum, row) => sum + row.amount, 0) * 0,
      ),
      disputed_cases: disputed,
      critical_cases: criticalCount,
      active_ptps: activePtps,
      breached_ptps: breachedPtps,
      notices_sent: noticesSent,
      collectable_ratio: collectableRatio({
        buckets,
        total_outstanding: outstanding,
        total_overdue: overdue,
        invoice_count: buckets.reduce((sum, row) => sum + row.count, 0),
        disputed_count: disputed,
        disputed_amount: 0,
        weighted_days_past_due: 0,
      }),
    };
  }

  // --------------------------------------------------------------- policies

  listPolicies(org: string, status?: CollectionPolicyStatus) {
    return this.policies.find({
      where: status ? { organization_id: org, status } : { organization_id: org },
      order: { created_at: 'DESC' },
      take: MAX_ROWS,
    });
  }

  async createPolicy(actor: CollectionActor, body: LooseBody) {
    requireFields(body, ['code', 'name']);
    const code = requireString(body.code, 'code', { required: true, max: 40 })!;
    const name = requireString(body.name, 'name', { required: true, max: 200 })!;
    const duplicate = await this.policies.findOne({
      where: { organization_id: actor.organization_id, code },
    });
    if (duplicate) throw new ConflictException('Policy code already exists');
    const resolvedChannel: DunningChannel = body.channel
      ? requireEnum(body.channel, 'channel', DUNNING_CHANNELS)
      : 'email';
    const currency = body.currency
      ? requireString(body.currency, 'currency', { required: true, max: 3 })!.toUpperCase()
      : 'INR';
    if (!CURRENCY_RE.test(currency)) {
      throw new BadRequestException('currency must be a 3-letter code');
    }
    const policy = await this.policies.save(
      this.policies.create({
        organization_id: actor.organization_id,
        code,
        name,
        currency,
        channel: resolvedChannel,
        grace_days: requireNumber(body.grace_days, 'grace_days', { min: 0, max: 365 }) ?? 5,
        notice_interval_days:
          requireNumber(body.notice_interval_days, 'notice_interval_days', {
            min: 1,
            max: 365,
          }) ?? 7,
        max_notices: requireNumber(body.max_notices, 'max_notices', {
          min: 1,
          max: 12,
        }) ?? 3,
        escalate_after_days:
          requireNumber(body.escalate_after_days, 'escalate_after_days', {
            min: 0,
            max: 3650,
          }) ?? 30,
        escalation_amount:
          requireNumber(body.escalation_amount, 'escalation_amount', { min: 0 }) ?? 0,
        auto_escalate: body.auto_escalate === undefined ? true : Boolean(body.auto_escalate),
        ptp_required: body.ptp_required === undefined ? true : Boolean(body.ptp_required),
        status: 'draft' as CollectionPolicyStatus,
        notes: requireString(body.notes, 'notes', { max: 2000 }) ?? '',
        created_by: actor.id,
      }),
    );
    await this.log(actor, 'collection.policy.create', 'collection_policy', policy.id, {
      code,
    });
    await this.emit(actor.organization_id, 'collection.policy.created', {
      id: policy.id,
      code,
    });
    return policy;
  }

  async updatePolicy(actor: CollectionActor, id: string, body: LooseBody) {
    const policy = await this.policyOrFail(actor.organization_id, id);
    const whitelist = [
      'name',
      'channel',
      'grace_days',
      'notice_interval_days',
      'max_notices',
      'escalate_after_days',
      'escalation_amount',
      'auto_escalate',
      'ptp_required',
      'notes',
    ] as const;
    const patch = pickDefined<CollectionPolicy>(body, whitelist);
    if (patch.channel) patch.channel = requireEnum(patch.channel, 'channel', DUNNING_CHANNELS);
    for (const key of ['grace_days', 'notice_interval_days', 'max_notices', 'escalate_after_days']) {
      if ((patch as any)[key] !== undefined) {
        (patch as any)[key] = requireNumber((patch as any)[key], key, { min: 0, max: 3650 });
      }
    }
    Object.assign(policy, patch);
    await this.policies.save(policy);
    await this.log(actor, 'collection.policy.update', 'collection_policy', policy.id);
    return policy;
  }

  async activatePolicy(actor: CollectionActor, id: string) {
    const policy = await this.policyOrFail(actor.organization_id, id);
    if (policy.status === 'active') return policy;
    policy.status = 'active';
    await this.policies.save(policy);
    await this.log(actor, 'collection.policy.activate', 'collection_policy', policy.id);
    await this.emit(actor.organization_id, 'collection.policy.activated', {
      id: policy.id,
    });
    return policy;
  }

  // ----------------------------------------------------------------- cases

  listCases(
    org: string,
    filters: {
      status?: CollectionCaseStatus;
      bucket?: AgingBucket;
      priority?: CollectionPriority;
      assignedTo?: string;
    } = {},
  ) {
    const query = this.cases
      .createQueryBuilder('c')
      .where('c.organization_id = :organizationId', { organizationId: org });
    if (filters.status) query.andWhere('c.status = :status', { status: filters.status });
    if (filters.bucket) query.andWhere('c.aging_bucket = :bucket', { bucket: filters.bucket });
    if (filters.priority) query.andWhere('c.priority = :priority', { priority: filters.priority });
    if (filters.assignedTo) {
      query.andWhere('c.assigned_to = :assignedTo', { assignedTo: filters.assignedTo });
    }
    return query
      .orderBy('c.risk_score', 'DESC')
      .addOrderBy('c.created_at', 'DESC')
      .take(MAX_ROWS)
      .getMany();
  }

  getCase(org: string, id: string) {
    return this.caseOrFail(org, id);
  }

  async createCase(actor: CollectionActor, body: LooseBody) {
    requireFields(body, ['customer_id', 'invoice_number', 'outstanding_amount']);
    requireUuid(body.customer_id, 'customer_id');
    optionalUuid(body.invoice_id, 'invoice_id');
    const outstanding = requireNumber(body.outstanding_amount, 'outstanding_amount', {
      required: true,
      min: 0,
    })!;
    const original = requireNumber(body.original_amount, 'original_amount', { min: 0 });
    let daysPastDue = requireNumber(body.days_past_due, 'days_past_due', {
      min: 0,
      max: 36500,
    });
    if (body.due_date !== undefined) {
      const due = this.requireDateString(body.due_date, 'due_date');
      daysPastDue = Math.max(
        0,
        Math.floor((new Date(`${this.today()}T00:00:00Z`).getTime() - new Date(`${due}T00:00:00Z`).getTime()) / DAY_MS),
      );
    }
    const days = daysPastDue ?? 0;
    const disputed = Boolean(body.disputed);
    let policy: CollectionPolicy | null = null;
    if (body.policy_id) {
      policy = await this.policyOrFail(actor.organization_id, body.policy_id);
    }
    const tier = requireEnum(
      body.customer_tier ?? 'standard',
      'customer_tier',
      TIERS,
    ) as (typeof TIERS)[number];
    const score = collectionPriority({
      days_past_due: days,
      outstanding_amount: outstanding,
      disputed,
      active_ptp: false,
      customer_tier: tier,
    });
    const nextAction = new Date(
      Date.now() + (policy?.grace_days ?? 5) * DAY_MS,
    )
      .toISOString()
      .slice(0, 10);

    const row = await this.dataSource.transaction(async (manager) => {
      const created = await manager.save(
        manager.create(CollectionCase, {
          organization_id: actor.organization_id,
          case_number: await this.nextNumber(
            this.cases,
            actor.organization_id,
            'case_number',
            'COL',
          ),
          customer_id: body.customer_id,
          customer_name:
            requireString(body.customer_name, 'customer_name', { max: 240 }) ?? '',
          invoice_id: body.invoice_id ?? null,
          invoice_number: requireString(body.invoice_number, 'invoice_number', {
            required: true,
            max: 80,
          })!,
          currency: policy?.currency ?? 'INR',
          original_amount: round2(Math.max(original ?? outstanding, outstanding)),
          outstanding_amount: round2(outstanding),
          days_past_due: days,
          aging_bucket: agingBucket(days),
          status: disputed ? 'in_dispute' : ('open' as CollectionCaseStatus),
          priority: score.priority,
          risk_score: score.score,
          policy_id: policy?.id ?? null,
          next_action_date: nextAction,
          notice_count: 0,
          notes: requireString(body.notes, 'notes', { max: 2000 }) ?? '',
          created_by: actor.id,
        }),
      );
      await manager.save(
        manager.create(CollectionActivity, {
          organization_id: actor.organization_id,
          case_id: created.id,
          activity_type: 'status',
          summary: 'Collection case opened',
          detail: `Outstanding ${round2(outstanding)}; age ${days} days; priority ${score.priority}`,
          actor_id: actor.id,
        }),
      );
      return created;
    });
    await this.log(actor, 'collection.case.create', 'collection_case', row.id, {
      risk_score: row.risk_score,
    });
    await this.emit(actor.organization_id, 'collection.case.created', {
      id: row.id,
      priority: row.priority,
    });
    return row;
  }

  async updateCase(actor: CollectionActor, id: string, body: LooseBody) {
    const row = await this.caseOrFail(actor.organization_id, id);
    const whitelist = [
      'customer_name',
      'invoice_number',
      'original_amount',
      'outstanding_amount',
      'days_past_due',
      'status',
      'priority',
      'assigned_to',
      'assigned_name',
      'next_action_date',
      'notes',
    ] as const;
    const patch = pickDefined<CollectionCase>(body, whitelist);
    if (patch.status !== undefined) {
      patch.status = requireEnum(patch.status, 'status', COLLECTION_CASE_STATUSES);
      if (!CASE_TRANSITIONS[row.status].includes(patch.status) && patch.status !== row.status) {
        throw new BadRequestException(
          `Cannot move case from ${row.status} to ${patch.status}`,
        );
      }
      if (patch.status === 'closed') patch.closed_at = this.today();
    }
    if (patch.priority !== undefined) {
      patch.priority = requireEnum(patch.priority, 'priority', COLLECTION_PRIORITIES);
    }
    for (const key of ['original_amount', 'outstanding_amount'] as const) {
      if ((patch as any)[key] !== undefined) {
        (patch as any)[key] = requireNumber((patch as any)[key], key, { min: 0 });
      }
    }
    if (patch.days_past_due !== undefined) {
      patch.days_past_due = requireNumber(patch.days_past_due, 'days_past_due', {
        min: 0,
      })!;
      patch.aging_bucket = agingBucket(patch.days_past_due);
    }
    if (patch.next_action_date !== undefined && patch.next_action_date !== null) {
      patch.next_action_date = this.requireDateString(patch.next_action_date, 'next_action_date');
    }
    if (patch.assigned_to !== undefined && patch.assigned_to !== null) {
      optionalUuid(patch.assigned_to, 'assigned_to');
    }
    const previousStatus = row.status;
    Object.assign(row, patch);
    await this.cases.save(row);
    if (patch.status && patch.status !== previousStatus) {
      await this.activity(
        actor.organization_id,
        row.id,
        'status',
        `Status changed ${previousStatus} → ${patch.status}`,
        '',
        actor.id,
      );
    }
    await this.log(actor, 'collection.case.update', 'collection_case', row.id);
    await this.emit(actor.organization_id, 'collection.case.updated', { id: row.id });
    return row;
  }

  async assignCase(actor: CollectionActor, id: string, body: LooseBody) {
    requireFields(body, ['assigned_to']);
    requireUuid(body.assigned_to, 'assigned_to');
    const row = await this.caseOrFail(actor.organization_id, id);
    row.assigned_to = body.assigned_to;
    row.assigned_name = requireString(body.assigned_name, 'assigned_name', { max: 200 }) ?? '';
    await this.cases.save(row);
    await this.activity(
      actor.organization_id,
      row.id,
      'note',
      `Case assigned to ${row.assigned_name || row.assigned_to}`,
      '',
      actor.id,
    );
    await this.log(actor, 'collection.case.assign', 'collection_case', row.id);
    return row;
  }

  async escalateCase(actor: CollectionActor, id: string, body: LooseBody = {}) {
    const row = await this.caseOrFail(actor.organization_id, id);
    if (!['open', 'in_dispute', 'promise'].includes(row.status)) {
      throw new BadRequestException(`Cannot escalate a ${row.status} case`);
    }
    let policy: CollectionPolicy | null = null;
    if (row.policy_id) {
      policy = await this.policies.findOne({
        where: { id: row.policy_id, organization_id: actor.organization_id },
      });
    }
    const policyRules = policy ?? {
      auto_escalate: true,
      escalate_after_days: 30,
      max_notices: 3,
      escalation_amount: 0,
    };
    const decision = shouldEscalate({
      days_past_due: row.days_past_due,
      notice_count: row.notice_count,
      outstanding_amount: Number(row.outstanding_amount),
      auto_escalate: body.force ? true : policyRules.auto_escalate,
      escalate_after_days: policyRules.escalate_after_days,
      max_notices: policyRules.max_notices,
      escalation_amount: policyRules.escalation_amount,
    });
    if (!decision) {
      throw new BadRequestException('Case does not satisfy escalation rules');
    }
    row.status = 'escalated';
    row.priority = 'critical';
    await this.cases.save(row);
    await this.activity(
      actor.organization_id,
      row.id,
      'escalation',
      'Case escalated',
      requireString(body.reason, 'reason', { max: 500 }) ?? '',
      actor.id,
    );
    await this.log(actor, 'collection.case.escalate', 'collection_case', row.id);
    await this.emit(actor.organization_id, 'collection.case.escalated', { id: row.id });
    return row;
  }

  async closeCase(actor: CollectionActor, id: string, body: LooseBody = {}) {
    const row = await this.caseOrFail(actor.organization_id, id);
    if (row.status === 'closed') throw new BadRequestException('Case already closed');
    const active = await this.promises.findOne({
      where: { case_id: id, organization_id: actor.organization_id, status: 'active' as PtpStatus },
    });
    if (active && !body.force) {
      throw new ConflictException('Resolve the active promise to pay before closing');
    }
    row.status = 'closed';
    row.closed_at = this.today();
    await this.cases.save(row);
    await this.activity(
      actor.organization_id,
      row.id,
      'status',
      'Case closed',
      requireString(body.reason, 'reason', { max: 500 }) ?? '',
      actor.id,
    );
    await this.log(actor, 'collection.case.close', 'collection_case', row.id);
    await this.emit(actor.organization_id, 'collection.case.closed', { id: row.id });
    return row;
  }

  listActivities(org: string, caseId: string) {
    return this.activities.find({
      where: { organization_id: org, case_id: caseId },
      order: { created_at: 'DESC' },
      take: MAX_ROWS,
    });
  }

  async addActivity(actor: CollectionActor, caseId: string, body: LooseBody) {
    await this.caseOrFail(actor.organization_id, caseId);
    requireFields(body, ['activity_type', 'summary']);
    const type = requireEnum(
      body.activity_type,
      'activity_type',
      COLLECTION_ACTIVITY_TYPES,
    ) as CollectionActivityType;
    const row = await this.activities.save(
      this.activities.create({
        organization_id: actor.organization_id,
        case_id: caseId,
        activity_type: type,
        summary: requireString(body.summary, 'summary', { required: true, max: 240 })!,
        detail: requireString(body.detail, 'detail', { max: 4000 }) ?? '',
        actor_id: actor.id,
      }),
    );
    await this.log(actor, 'collection.activity.create', 'collection_activity', row.id);
    return row;
  }

  // --------------------------------------------------------------- aging

  async snapshotAging(actor: CollectionActor, body: LooseBody = {}) {
    const asOf = body.as_of
      ? this.requireDateString(body.as_of, 'as_of')
      : this.today();
    const openCases = await this.cases.find({
      where: { organization_id: actor.organization_id },
      take: MAX_ROWS * 4,
    });
    const active = openCases.filter((row) => row.status !== 'closed');
    const grouped = new Map<AgingBucket, { count: number; amount: number }>();
    for (const row of active) {
      const entry = grouped.get(row.aging_bucket) ?? { count: 0, amount: 0 };
      entry.count += 1;
      entry.amount = round2(entry.amount + Number(row.outstanding_amount || 0));
      grouped.set(row.aging_bucket, entry);
    }
    const number = await this.nextNumber(
      this.snapshots,
      actor.organization_id,
      'snapshot_number',
      'AG',
    );
    const rows = await this.dataSource.transaction(async (manager) => {
      const saved: AgingSnapshot[] = [];
      for (const bucket of AGING_BUCKETS) {
        const entry = grouped.get(bucket) ?? { count: 0, amount: 0 };
        const existing = await manager.findOne(AgingSnapshot, {
          where: {
            organization_id: actor.organization_id,
            as_of: asOf,
            bucket,
          },
        });
        if (existing) {
          existing.case_count = entry.count;
          existing.amount = entry.amount;
          saved.push(await manager.save(existing));
        } else {
          saved.push(
            await manager.save(
              manager.create(AgingSnapshot, {
                organization_id: actor.organization_id,
                snapshot_number: number,
                as_of: asOf,
                bucket,
                case_count: entry.count,
                amount: entry.amount,
                currency: 'INR',
                created_by: actor.id,
              }),
            ),
          );
        }
      }
      return saved;
    });
    await this.log(actor, 'collection.aging.snapshot', 'aging_snapshot', number, {
      as_of: asOf,
    });
    await this.emit(actor.organization_id, 'collection.aging.snapshotted', {
      as_of: asOf,
    });
    return rows;
  }

  listSnapshots(org: string, asOf?: string) {
    return this.snapshots.find({
      where: asOf
        ? { organization_id: org, as_of: this.requireDateString(asOf, 'as_of') }
        : { organization_id: org },
      order: { as_of: 'DESC', bucket: 'ASC' },
      take: MAX_ROWS,
    });
  }

  // ----------------------------------------------------------- campaigns

  listCampaigns(org: string, status?: DunningCampaignStatus) {
    return this.campaigns.find({
      where: status
        ? { organization_id: org, status }
        : { organization_id: org },
      order: { created_at: 'DESC' },
      take: MAX_ROWS,
    });
  }

  async createCampaign(actor: CollectionActor, body: LooseBody) {
    requireFields(body, ['name', 'policy_id']);
    const policy = await this.policyOrFail(actor.organization_id, body.policy_id);
    const channel = body.channel
      ? requireEnum(body.channel, 'channel', DUNNING_CHANNELS)
      : policy.channel;
    const noticeLevel = requireNumber(body.notice_level, 'notice_level', {
      min: 1,
      max: 12,
    });
    const bucketFilter = body.bucket_filter
      ? requireEnum(body.bucket_filter, 'bucket_filter', AGING_BUCKETS)
      : null;
    const row = await this.campaigns.save(
      this.campaigns.create({
        organization_id: actor.organization_id,
        campaign_number: await this.nextNumber(
          this.campaigns,
          actor.organization_id,
          'campaign_number',
          'DUN',
        ),
        name: requireString(body.name, 'name', { required: true, max: 200 })!,
        policy_id: policy.id,
        channel,
        notice_level: Math.trunc(noticeLevel ?? 1),
        bucket_filter: bucketFilter,
        min_amount: requireNumber(body.min_amount, 'min_amount', { min: 0 }) ?? 0,
        include_disputed: Boolean(body.include_disputed),
        status: 'draft' as DunningCampaignStatus,
        created_by: actor.id,
      }),
    );
    await this.log(actor, 'collection.campaign.create', 'dunning_campaign', row.id);
    return row;
  }

  async executeCampaign(actor: CollectionActor, id: string) {
    requireUuid(id, 'campaign_id');
    const campaign = await this.campaigns.findOne({
      where: { id, organization_id: actor.organization_id },
    });
    if (!campaign) throw new NotFoundException('Dunning campaign not found');
    if (!['draft', 'active'].includes(campaign.status)) {
      throw new BadRequestException(`Cannot execute a ${campaign.status} campaign`);
    }
    const policy = await this.policyOrFail(actor.organization_id, campaign.policy_id);
    if (policy.status !== 'active') {
      throw new BadRequestException('Campaign policy must be active before execution');
    }

    const query = this.cases
      .createQueryBuilder('c')
      .where('c.organization_id = :organizationId', {
        organizationId: actor.organization_id,
      })
      .andWhere('c.status IN (:...statuses)', {
        statuses: campaign.include_disputed
          ? ['open', 'escalated', 'in_dispute']
          : ['open', 'escalated'],
      })
      .andWhere('c.outstanding_amount >= :minAmount', {
        minAmount: campaign.min_amount,
      });
    if (campaign.bucket_filter) {
      query.andWhere('c.aging_bucket = :bucket', { bucket: campaign.bucket_filter });
    }
    const targets = await query.take(MAX_ROWS).getMany();
    if (targets.length === 0) {
      throw new BadRequestException('No collection cases match this campaign');
    }

    let created = 0;
    await this.dataSource.transaction(async (manager) => {
      for (const target of targets) {
        const cadence = dunningCadence(policy, campaign.notice_level);
        const number = await this.nextNumber(
          this.notices,
          actor.organization_id,
          'notice_number',
          'NTC',
        );
        await manager.save(
          manager.create(DunningNotice, {
            organization_id: actor.organization_id,
            notice_number: number,
            campaign_id: campaign.id,
            case_id: target.id,
            customer_name: target.customer_name,
            notice_level: cadence.notice_level,
            channel: cadence.channel as DunningChannel,
            due_date: cadence.due_date,
            status: 'pending' as DunningNoticeStatus,
            message: `Payment reminder ${cadence.notice_level} for ${target.invoice_number}. Outstanding ${target.outstanding_amount} ${target.currency}.`,
          }),
        );
        target.notice_count += 1;
        target.next_action_date = cadence.due_date;
        await manager.save(target);
        await manager.save(
          manager.create(CollectionActivity, {
            organization_id: actor.organization_id,
            case_id: target.id,
            activity_type: 'notice',
            summary: `Dunning notice ${cadence.notice_level} generated`,
            detail: `Campaign ${campaign.campaign_number}; due ${cadence.due_date}`,
            actor_id: actor.id,
          }),
        );
        created += 1;
      }
      campaign.status = 'completed';
      campaign.notice_count = created;
      campaign.executed_at = this.today();
      await manager.save(campaign);
    });
    await this.log(actor, 'collection.campaign.execute', 'dunning_campaign', campaign.id, {
      notices: created,
    });
    await this.emit(actor.organization_id, 'collection.campaign.executed', {
      id: campaign.id,
      notices: created,
    });
    return { campaign_id: campaign.id, notices_created: created };
  }

  listNotices(
    org: string,
    filters: { campaignId?: string; caseId?: string; status?: DunningNoticeStatus } = {},
  ) {
    const query = this.notices
      .createQueryBuilder('n')
      .where('n.organization_id = :organizationId', { organizationId: org });
    if (filters.campaignId) {
      query.andWhere('n.campaign_id = :campaignId', { campaignId: filters.campaignId });
    }
    if (filters.caseId) query.andWhere('n.case_id = :caseId', { caseId: filters.caseId });
    if (filters.status) query.andWhere('n.status = :status', { status: filters.status });
    return query.orderBy('n.created_at', 'DESC').take(MAX_ROWS).getMany();
  }

  async transitionNotice(
    actor: CollectionActor,
    id: string,
    status: DunningNoticeStatus,
  ) {
    requireUuid(id, 'notice_id');
    const row = await this.notices.findOne({
      where: { id, organization_id: actor.organization_id },
    });
    if (!row) throw new NotFoundException('Dunning notice not found');
    const next = requireEnum(status, 'status', DUNNING_NOTICE_STATUSES);
    if (!NOTICE_TRANSITIONS[row.status].includes(next) && row.status !== next) {
      throw new BadRequestException(
        `Cannot move notice from ${row.status} to ${next}`,
      );
    }
    row.status = next;
    if (next === 'sent' && !row.sent_at) row.sent_at = this.today();
    await this.notices.save(row);
    await this.log(actor, 'collection.notice.status', 'dunning_notice', row.id, {
      status: next,
    });
    await this.emit(actor.organization_id, 'collection.notice.updated', {
      id: row.id,
      status: next,
    });
    return row;
  }

  // ------------------------------------------------------ promises to pay

  listPtps(
    org: string,
    filters: { caseId?: string; status?: PtpStatus } = {},
  ) {
    const query = this.promises
      .createQueryBuilder('p')
      .where('p.organization_id = :organizationId', { organizationId: org });
    if (filters.caseId) query.andWhere('p.case_id = :caseId', { caseId: filters.caseId });
    if (filters.status) query.andWhere('p.status = :status', { status: filters.status });
    return query.orderBy('p.promised_date', 'ASC').take(MAX_ROWS).getMany();
  }

  async createPtp(actor: CollectionActor, caseId: string, body: LooseBody) {
    await this.caseOrFail(actor.organization_id, caseId);
    requireFields(body, ['promised_amount', 'promised_date']);
    const existing = await this.promises.findOne({
      where: {
        organization_id: actor.organization_id,
        case_id: caseId,
        status: 'active' as PtpStatus,
      },
    });
    if (existing) throw new ConflictException('An active promise to pay already exists');
    const promisedDate = this.requireDateString(body.promised_date, 'promised_date');
    const amount = requireNumber(body.promised_amount, 'promised_amount', {
      required: true,
      min: 0.01,
    })!;
    const created = await this.dataSource.transaction(async (manager) => {
      const ptp = await manager.save(
        manager.create(PromiseToPay, {
          organization_id: actor.organization_id,
          ptp_number: await this.nextNumber(
            this.promises,
            actor.organization_id,
            'ptp_number',
            'PTP',
          ),
          case_id: caseId,
          promised_amount: round2(amount),
          promised_date: promisedDate,
          status: 'active' as PtpStatus,
          notes: requireString(body.notes, 'notes', { max: 2000 }) ?? '',
          created_by: actor.id,
        }),
      );
      const row = await manager.findOne(CollectionCase, {
        where: { id: caseId, organization_id: actor.organization_id },
      });
      if (row && row.status !== 'closed') {
        row.status = 'promise';
        await manager.save(row);
      }
      await manager.save(
        manager.create(CollectionActivity, {
          organization_id: actor.organization_id,
          case_id: caseId,
          activity_type: 'promise',
          summary: `Promise to pay recorded for ${promisedDate}`,
          detail: `Amount ${round2(amount)}`,
          actor_id: actor.id,
        }),
      );
      return ptp;
    });
    await this.log(actor, 'collection.ptp.create', 'promise_to_pay', created.id);
    await this.emit(actor.organization_id, 'collection.ptp.created', {
      id: created.id,
      case_id: caseId,
    });
    return created;
  }

  async transitionPtp(
    actor: CollectionActor,
    id: string,
    body: LooseBody,
  ) {
    requireUuid(id, 'ptp_id');
    const ptp = await this.promises.findOne({
      where: { id, organization_id: actor.organization_id },
    });
    if (!ptp) throw new NotFoundException('Promise to pay not found');
    const next = requireEnum(body.status, 'status', PTP_STATUSES);
    if (!PTP_TRANSITIONS[ptp.status].includes(next) && ptp.status !== next) {
      throw new BadRequestException(`Cannot move promise from ${ptp.status} to ${next}`);
    }
    await this.dataSource.transaction(async (manager) => {
      ptp.status = next;
      if (next === 'fulfilled') {
        ptp.fulfilled_amount = round2(
          requireNumber(body.fulfilled_amount, 'fulfilled_amount', {
            min: 0,
          }) ?? Number(ptp.promised_amount),
        );
      }
      await manager.save(ptp);
      const row = await manager.findOne(CollectionCase, {
        where: { id: ptp.case_id, organization_id: actor.organization_id },
      });
      if (!row) return;
      if (next === 'fulfilled' && ptp.fulfilled_amount >= Number(row.outstanding_amount)) {
        row.status = 'closed';
        row.closed_at = this.today();
      } else if (next === 'fulfilled') {
        row.status = 'open';
      } else if (next === 'breached') {
        row.status = 'escalated';
        row.priority = 'critical';
      }
      await manager.save(row);
      await manager.save(
        manager.create(CollectionActivity, {
          organization_id: actor.organization_id,
          case_id: row.id,
          activity_type: next === 'fulfilled' ? 'status' : 'escalation',
          summary: `Promise ${next}`,
          detail: `PTP ${ptp.ptp_number}`,
          actor_id: actor.id,
        }),
      );
    });
    await this.log(actor, 'collection.ptp.status', 'promise_to_pay', ptp.id, {
      status: next,
    });
    await this.emit(actor.organization_id, 'collection.ptp.updated', {
      id: ptp.id,
      status: next,
    });
    return ptp;
  }
}
