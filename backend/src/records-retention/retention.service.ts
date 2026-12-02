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
  requireEnum,
  requireFields,
  requireNumber,
  requireString,
  requireUuid,
} from '../utils/validation.util';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  DisposalRun,
  LegalHold,
  LEGAL_HOLD_STATUSES,
  LegalHoldRecord,
  RECORD_CATEGORIES,
  RECORD_STATUSES,
  RecordCategory,
  RecordStatus,
  RETENTION_ACTIONS,
  RETENTION_EVENT_TYPES,
  RetentionAction,
  RetentionEvent,
  RetentionEventType,
  RetentionPolicy,
  RetentionPolicyStatus,
  RetainedRecord,
} from './entities';
import {
  disposalDecision,
  disposalStats,
  recordLifecycle,
  retentionDueDate,
} from './retention-math.util';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_ROWS = 500;

export interface RetentionActor {
  id: string;
  organization_id: string;
}

type LooseBody = Record<string, any>;

/**
 * Records retention governance: policy-driven due dates, legal holds that
 * override disposal, auditable disposal batches and a compliance timeline.
 */
@Injectable()
export class RetentionService {
  private readonly logger = new Logger(RetentionService.name);

  constructor(
    @InjectRepository(RetentionPolicy)
    private readonly policies: Repository<RetentionPolicy>,
    @InjectRepository(RetainedRecord)
    private readonly records: Repository<RetainedRecord>,
    @InjectRepository(LegalHold)
    private readonly holds: Repository<LegalHold>,
    @InjectRepository(LegalHoldRecord)
    private readonly holdRecords: Repository<LegalHoldRecord>,
    @InjectRepository(DisposalRun)
    private readonly runs: Repository<DisposalRun>,
    @InjectRepository(RetentionEvent)
    private readonly events: Repository<RetentionEvent>,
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

  private async emit(org: string, topic: string, data: Record<string, unknown>) {
    try {
      await this.webhooks?.dispatchEvent(org, topic, data);
    } catch (error) {
      this.logger.warn(`Retention event ${topic} could not be dispatched: ${String(error)}`);
    }
  }

  private async log(
    actor: RetentionActor,
    action: string,
    resourceType: string,
    resourceId: string,
    metadata?: Record<string, unknown>,
  ) {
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
      this.logger.warn(`Retention audit ${action} failed: ${String(error)}`);
    }
  }

  private async event(
    org: string,
    type: RetentionEventType,
    summary: string,
    detail = '',
    recordId: string | null = null,
    actorId: string | null = null,
  ) {
    if (!RETENTION_EVENT_TYPES.includes(type)) {
      throw new BadRequestException('Invalid retention event type');
    }
    await this.events.save(
      this.events.create({
        organization_id: org,
        record_id: recordId,
        event_type: type,
        summary,
        detail,
        actor_id: actorId,
      }),
    );
  }

  private requireDateString(value: unknown, field: string): string {
    if (typeof value !== 'string' || !DATE_RE.test(value)) {
      throw new BadRequestException(`${field} must be YYYY-MM-DD`);
    }
    if (!Number.isFinite(new Date(`${value}T00:00:00Z`).getTime())) {
      throw new BadRequestException(`${field} must be a valid date`);
    }
    return value;
  }

  private async policyOrFail(org: string, id: string): Promise<RetentionPolicy> {
    requireUuid(id, 'policy_id');
    const row = await this.policies.findOne({ where: { id, organization_id: org } });
    if (!row) throw new NotFoundException('Retention policy not found');
    return row;
  }

  private async recordOrFail(org: string, id: string): Promise<RetainedRecord> {
    requireUuid(id, 'record_id');
    const row = await this.records.findOne({ where: { id, organization_id: org } });
    if (!row) throw new NotFoundException('Retained record not found');
    return row;
  }

  private async holdOrFail(org: string, id: string): Promise<LegalHold> {
    requireUuid(id, 'hold_id');
    const row = await this.holds.findOne({ where: { id, organization_id: org } });
    if (!row) throw new NotFoundException('Legal hold not found');
    return row;
  }

  async summary(org: string) {
    const [statusRows, policyCount, holdCount, runCount] = await Promise.all([
      this.records
        .createQueryBuilder('r')
        .select('r.status', 'status')
        .addSelect('COUNT(*)', 'count')
        .where('r.organization_id = :org', { org })
        .groupBy('r.status')
        .getRawMany<{ status: RecordStatus; count: string }>(),
      this.policies.count({ where: { organization_id: org } }),
      this.holds.count({
        where: { organization_id: org, status: 'active' as const },
      }),
      this.runs.count({ where: { organization_id: org } }),
    ]);
    const statuses: Record<string, number> = {};
    for (const status of RECORD_STATUSES) statuses[status] = 0;
    for (const row of statusRows) statuses[row.status] = Number(row.count) || 0;
    const governed = await this.records.find({
      where: { organization_id: org },
      take: MAX_ROWS * 4,
    });
    const stats = disposalStats(
      governed.map((row) => ({
        retention_due: row.retention_due,
        hold_count: row.hold_count,
        status: row.status,
      })),
    );
    return {
      record_statuses: statuses,
      record_count: governed.length,
      policy_count: policyCount,
      active_holds: holdCount,
      disposal_runs: runCount,
      eligible_for_disposal: stats.eligible,
      under_hold: stats.under_hold,
      compliance_pct: stats.compliance_pct,
    };
  }

  listPolicies(org: string, status?: RetentionPolicyStatus) {
    return this.policies.find({
      where: status ? { organization_id: org, status } : { organization_id: org },
      order: { created_at: 'DESC' },
      take: MAX_ROWS,
    });
  }

  async createPolicy(actor: RetentionActor, body: LooseBody) {
    requireFields(body, ['code', 'name', 'category']);
    const code = requireString(body.code, 'code', { required: true, max: 40 })!;
    const duplicate = await this.policies.findOne({
      where: { organization_id: actor.organization_id, code },
    });
    if (duplicate) throw new ConflictException('Retention policy code already exists');
    const policy = await this.policies.save(
      this.policies.create({
        organization_id: actor.organization_id,
        code,
        name: requireString(body.name, 'name', { required: true, max: 200 })!,
        category: requireEnum(body.category, 'category', RECORD_CATEGORIES),
        retention_days: requireNumber(body.retention_days, 'retention_days', {
          required: true,
          min: 1,
          max: 36500,
        })!,
        action: body.action
          ? requireEnum(body.action, 'action', RETENTION_ACTIONS)
          : ('archive' as RetentionAction),
        legal_basis: requireString(body.legal_basis, 'legal_basis', { max: 200 }) ?? '',
        status: 'draft' as any,
        notes: requireString(body.notes, 'notes', { max: 2000 }) ?? '',
        created_by: actor.id,
      }),
    );
    await this.event(
      actor.organization_id,
      'policy_created',
      `Retention policy ${code} created`,
      '',
      null,
      actor.id,
    );
    await this.log(actor, 'retention.policy.create', 'retention_policy', policy.id);
    return policy;
  }

  async activatePolicy(actor: RetentionActor, id: string) {
    const policy = await this.policyOrFail(actor.organization_id, id);
    if (policy.status === 'active') return policy;
    policy.status = 'active';
    await this.policies.save(policy);
    await this.event(
      actor.organization_id,
      'policy_activated',
      `Retention policy ${policy.code} activated`,
      '',
      null,
      actor.id,
    );
    await this.log(actor, 'retention.policy.activate', 'retention_policy', policy.id);
    await this.emit(actor.organization_id, 'retention.policy.activated', {
      id: policy.id,
    });
    return policy;
  }

  listRecords(
    org: string,
    filters: { category?: RecordCategory; status?: RecordStatus; policyId?: string } = {},
  ) {
    const query = this.records
      .createQueryBuilder('r')
      .where('r.organization_id = :org', { org });
    if (filters.category) query.andWhere('r.category = :category', { category: filters.category });
    if (filters.status) query.andWhere('r.status = :status', { status: filters.status });
    if (filters.policyId) query.andWhere('r.policy_id = :policyId', { policyId: filters.policyId });
    return query.orderBy('r.retention_due', 'ASC').take(MAX_ROWS).getMany();
  }

  getRecord(org: string, id: string) {
    return this.recordOrFail(org, id);
  }

  async registerRecord(actor: RetentionActor, body: LooseBody) {
    requireFields(body, ['title', 'category', 'created_on']);
    const createdOn = this.requireDateString(body.created_on, 'created_on');
    let policy: RetentionPolicy | null = null;
    if (body.policy_id) policy = await this.policyOrFail(actor.organization_id, body.policy_id);
    const category = requireEnum(body.category, 'category', RECORD_CATEGORIES);
    const retentionDays =
      requireNumber(body.retention_days, 'retention_days', { min: 1, max: 36500 }) ??
      policy?.retention_days ??
      2555;
    if (!policy && !body.retention_days) {
      throw new BadRequestException('retention_days is required without a policy');
    }
    const due = retentionDueDate(createdOn, retentionDays);
    if (!due) throw new BadRequestException('created_on must be a valid date');
    const record = await this.records.save(
      this.records.create({
        organization_id: actor.organization_id,
        record_number: await this.nextNumber(
          this.records,
          actor.organization_id,
          'record_number',
          'REC',
        ),
        policy_id: policy?.id ?? null,
        category,
        title: requireString(body.title, 'title', { required: true, max: 240 })!,
        reference_id: requireString(body.reference_id, 'reference_id', { max: 160 }) ?? '',
        owner_id: body.owner_id ?? null,
        created_on: createdOn,
        retention_due: due,
        status: 'active' as RecordStatus,
        hold_count: 0,
        notes: requireString(body.notes, 'notes', { max: 2000 }) ?? '',
        created_by: actor.id,
      }),
    );
    await this.event(
      actor.organization_id,
      'record_registered',
      `Record ${record.record_number} registered`,
      `Due ${due}`,
      record.id,
      actor.id,
    );
    await this.log(actor, 'retention.record.create', 'retained_record', record.id);
    await this.emit(actor.organization_id, 'retention.record.registered', { id: record.id });
    return record;
  }

  async listRecordEvents(org: string, recordId: string) {
    await this.recordOrFail(org, recordId);
    return this.events.find({
      where: { organization_id: org, record_id: recordId },
      order: { created_at: 'DESC' },
      take: MAX_ROWS,
    });
  }

  listHolds(org: string, status?: 'active' | 'released') {
    if (status) requireEnum(status, 'status', LEGAL_HOLD_STATUSES);
    return this.holds.find({
      where: status ? { organization_id: org, status } : { organization_id: org },
      order: { created_at: 'DESC' },
      take: MAX_ROWS,
    });
  }

  async getHold(org: string, id: string) {
    const hold = await this.holdOrFail(org, id);
    const links = await this.holdRecords.find({
      where: { organization_id: org, hold_id: id },
      order: { created_at: 'DESC' },
      take: MAX_ROWS,
    });
    return { ...hold, records: links };
  }

  async placeHold(actor: RetentionActor, body: LooseBody) {
    requireFields(body, ['matter', 'record_ids']);
    if (!Array.isArray(body.record_ids) || body.record_ids.length === 0) {
      throw new BadRequestException('record_ids must be a non-empty array');
    }
    const ids = body.record_ids as string[];
    for (const id of ids) requireUuid(id, 'record_ids[]');
    const unique = [...new Set(ids)];
    if (unique.length > MAX_ROWS) {
      throw new BadRequestException(`A hold may cover at most ${MAX_ROWS} records`);
    }
    const result = await this.dataSource.transaction(async (manager) => {
      const hold = await manager.save(
        manager.create(LegalHold, {
          organization_id: actor.organization_id,
          hold_number: await this.nextNumber(
            this.holds,
            actor.organization_id,
            'hold_number',
            'HOLD',
          ),
          matter: requireString(body.matter, 'matter', { required: true, max: 240 })!,
          description: requireString(body.description, 'description', { max: 4000 }) ?? '',
          status: 'active' as const,
          issued_on: this.today(),
          issued_by: actor.id,
        }),
      );
      let linked = 0;
      for (const recordId of unique) {
        const record = await manager.findOne(RetainedRecord, {
          where: { id: recordId, organization_id: actor.organization_id },
        });
        if (!record || record.status === 'disposed') continue;
        const existing = await manager.findOne(LegalHoldRecord, {
          where: {
            organization_id: actor.organization_id,
            hold_id: hold.id,
            record_id: recordId,
          },
        });
        if (!existing) {
          await manager.save(
            manager.create(LegalHoldRecord, {
              organization_id: actor.organization_id,
              hold_id: hold.id,
              record_id: recordId,
              added_on: this.today(),
              released_on: null,
            }),
          );
        }
        if (record.status !== 'held') record.status = 'held';
        record.hold_count += 1;
        await manager.save(record);
        await manager.save(
          manager.create(RetentionEvent, {
            organization_id: actor.organization_id,
            record_id: record.id,
            event_type: 'hold_placed',
            summary: `Legal hold ${hold.hold_number} placed`,
            detail: hold.matter,
            actor_id: actor.id,
          }),
        );
        linked += 1;
      }
      return { hold, linked };
    });
    await this.log(actor, 'retention.hold.place', 'legal_hold', result.hold.id, {
      linked: result.linked,
    });
    await this.emit(actor.organization_id, 'retention.hold.placed', { id: result.hold.id });
    return result;
  }

  async addRecordToHold(actor: RetentionActor, holdId: string, recordId: string) {
    const hold = await this.holdOrFail(actor.organization_id, holdId);
    if (hold.status !== 'active') throw new BadRequestException('Hold is released');
    const record = await this.recordOrFail(actor.organization_id, recordId);
    if (record.status === 'disposed') {
      throw new BadRequestException('A disposed record cannot be placed under hold');
    }
    const existing = await this.holdRecords.findOne({
      where: {
        organization_id: actor.organization_id,
        hold_id: holdId,
        record_id: recordId,
      },
    });
    if (existing && !existing.released_on) {
      throw new ConflictException('Record is already under this hold');
    }
    await this.dataSource.transaction(async (manager) => {
      if (existing) {
        existing.released_on = null;
        await manager.save(existing);
      } else {
        await manager.save(
          manager.create(LegalHoldRecord, {
            organization_id: actor.organization_id,
            hold_id: holdId,
            record_id: recordId,
            added_on: this.today(),
            released_on: null,
          }),
        );
      }
      record.status = 'held';
      record.hold_count += 1;
      await manager.save(record);
      await manager.save(
        manager.create(RetentionEvent, {
          organization_id: actor.organization_id,
          record_id: recordId,
          event_type: 'hold_extended',
          summary: `Record added to hold ${hold.hold_number}`,
          detail: '',
          actor_id: actor.id,
        }),
      );
    });
    await this.log(actor, 'retention.hold.extend', 'legal_hold', holdId);
    return { added: true };
  }

  async releaseHold(actor: RetentionActor, id: string, body: LooseBody = {}) {
    const hold = await this.holdOrFail(actor.organization_id, id);
    if (hold.status === 'released') throw new BadRequestException('Hold already released');
    await this.dataSource.transaction(async (manager) => {
      hold.status = 'released';
      hold.released_on = this.today();
      await manager.save(hold);
      const links = await manager.find(LegalHoldRecord, {
        where: { organization_id: actor.organization_id, hold_id: id, released_on: null },
      });
      for (const link of links) {
        link.released_on = this.today();
        await manager.save(link);
        const record = await manager.findOne(RetainedRecord, {
          where: { id: link.record_id, organization_id: actor.organization_id },
        });
        if (!record) continue;
        record.hold_count = Math.max(0, record.hold_count - 1);
        const lifecycle = recordLifecycle({
          retention_due: record.retention_due,
          hold_count: record.hold_count,
          status: 'active',
        });
        record.status = lifecycle === 'eligible' ? ('archived' as RecordStatus) : ('active' as RecordStatus);
        await manager.save(record);
        await manager.save(
          manager.create(RetentionEvent, {
            organization_id: actor.organization_id,
            record_id: record.id,
            event_type: 'hold_released',
            summary: `Legal hold ${hold.hold_number} released`,
            detail: requireString(body.reason, 'reason', { max: 500 }) ?? '',
            actor_id: actor.id,
          }),
        );
      }
    });
    await this.log(actor, 'retention.hold.release', 'legal_hold', id);
    await this.emit(actor.organization_id, 'retention.hold.released', { id });
    return hold;
  }

  async previewDisposal(org: string, asOf?: string) {
    const date = asOf ? this.requireDateString(asOf, 'as_of') : this.today();
    const records = await this.records.find({
      where: { organization_id: org },
      take: MAX_ROWS * 4,
    });
    const reference = new Date(`${date}T00:00:00Z`);
    const eligible = records.filter(
      (row) =>
        disposalDecision({
          retention_due: row.retention_due,
          hold_count: row.hold_count,
          status: row.status,
          asOf: reference,
        }).eligible,
    );
    return {
      as_of: date,
      stats: disposalStats(
        records.map((row) => ({
          retention_due: row.retention_due,
          hold_count: row.hold_count,
          status: row.status,
          asOf: reference,
        })),
        reference,
      ),
      eligible_records: eligible.map((row) => ({
        id: row.id,
        record_number: row.record_number,
        title: row.title,
        retention_due: row.retention_due,
        category: row.category,
      })),
    };
  }

  async executeDisposal(actor: RetentionActor, body: LooseBody = {}) {
    const date = body.as_of ? this.requireDateString(body.as_of, 'as_of') : this.today();
    const override = body.action
      ? requireEnum(body.action, 'action', RETENTION_ACTIONS)
      : undefined;
    const preview = await this.previewDisposal(actor.organization_id, date);
    if (preview.eligible_records.length === 0) {
      throw new BadRequestException('No records are eligible for disposal');
    }
    const eligibleIds = preview.eligible_records.map((row) => row.id);
    const result = await this.dataSource.transaction(async (manager) => {
      let processed = 0;
      let skipped = 0;
      for (const id of eligibleIds) {
        const record = await manager.findOne(RetainedRecord, {
          where: { id, organization_id: actor.organization_id },
        });
        if (!record) {
          skipped += 1;
          continue;
        }
        const decision = disposalDecision({
          retention_due: record.retention_due,
          hold_count: record.hold_count,
          status: record.status,
          asOf: new Date(`${date}T00:00:00Z`),
        });
        if (!decision.eligible) {
          skipped += 1;
          continue;
        }
        let action: RetentionAction = override ?? 'archive';
        if (!override && record.policy_id) {
          const policy = await manager.findOne(RetentionPolicy, {
            where: { id: record.policy_id, organization_id: actor.organization_id },
          });
          if (policy) action = policy.action;
        }
        // "delete"/"anonymize" are represented by the terminal disposed status;
        // the row is retained as an audit artifact rather than physically erased.
        record.status = action === 'archive' ? 'archived' : 'disposed';
        await manager.save(record);
        await manager.save(
          manager.create(RetentionEvent, {
            organization_id: actor.organization_id,
            record_id: record.id,
            event_type: action === 'archive' ? 'record_archived' : 'record_disposed',
            summary: `Record ${record.record_number} ${record.status}`,
            detail: `Retention due ${record.retention_due}; action ${action}`,
            actor_id: actor.id,
          }),
        );
        processed += 1;
      }
      const run = await manager.save(
        manager.create(DisposalRun, {
          organization_id: actor.organization_id,
          run_number: await this.nextNumber(
            this.runs,
            actor.organization_id,
            'run_number',
            'DSP',
          ),
          executed_on: date,
          action: override ?? 'policy',
          requested_count: eligibleIds.length,
          disposed_count: processed,
          skipped_count: skipped,
          status: 'completed' as const,
          notes: requireString(body.notes, 'notes', { max: 2000 }) ?? '',
          executed_by: actor.id,
        }),
      );
      await manager.save(
        manager.create(RetentionEvent, {
          organization_id: actor.organization_id,
          record_id: null,
          event_type: 'disposal_run',
          summary: `Disposal run ${run.run_number} completed`,
          detail: `${processed} processed; ${skipped} skipped`,
          actor_id: actor.id,
        }),
      );
      return run;
    });
    await this.log(actor, 'retention.disposal.execute', 'disposal_run', result.id, {
      processed: result.disposed_count,
    });
    await this.emit(actor.organization_id, 'retention.disposal.executed', { id: result.id });
    return result;
  }

  listRuns(org: string) {
    return this.runs.find({
      where: { organization_id: org },
      order: { created_at: 'DESC' },
      take: MAX_ROWS,
    });
  }

  listEvents(org: string) {
    return this.events.find({
      where: { organization_id: org },
      order: { created_at: 'DESC' },
      take: MAX_ROWS,
    });
  }
}
