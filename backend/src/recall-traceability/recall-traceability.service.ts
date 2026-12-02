import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import {
  optionalDate,
  optionalUuid,
  pickDefined,
  requireEnum,
  requireFields,
  requireNumber,
  requireString,
  requireUuid,
} from '../utils/validation.util';
import { WebhooksService } from '../webhooks/webhooks.service';
import { DRILL_STATUSES, DrillStatus, MockDrill } from './entities/mock-drill.entity';
import { LOT_SOURCE_TYPES, LotGenealogy, LotSourceType } from './entities/lot-genealogy.entity';
import { NOTIFICATION_CHANNELS, NOTIFICATION_STATUSES, NotificationChannel, NotificationStatus, RecallNotification } from './entities/recall-notification.entity';
import { RECALL_DISPOSITIONS, RECALL_REASONS, RECALL_SEVERITIES, RECALL_STATUSES, RecallCase, RecallDisposition, RecallReason, RecallSeverity, RecallStatus } from './entities/recall-case.entity';
import { RECALL_TASK_ACTIONS, RECALL_TASK_STATUSES, RecallTask, RecallTaskAction, RecallTaskStatus } from './entities/recall-task.entity';
import { TRACE_DIRECTIONS, TraceDirection, TraceResult } from './entities/trace-result.entity';
import { blastRadius, buildGenealogyIndex, drillScore, recallRiskScore, round2, traceLots, GenealogyRecord } from './recall-graph.util';

/** Terminal states can never be reopened. */
const CASE_TRANSITIONS: Record<RecallStatus, RecallStatus[]> = {
  draft: ['investigating', 'cancelled'],
  investigating: ['active', 'contained', 'cancelled'],
  active: ['contained', 'completed', 'cancelled'],
  contained: ['completed', 'cancelled'],
  completed: [],
  cancelled: [],
};

const TASK_TRANSITIONS: Record<RecallTaskStatus, RecallTaskStatus[]> = {
  pending: ['in_progress', 'blocked', 'done', 'cancelled'],
  in_progress: ['pending', 'blocked', 'done', 'cancelled'],
  blocked: ['in_progress', 'done', 'cancelled'],
  done: [],
  cancelled: [],
};

const TERMINAL_CASE_STATUSES: RecallStatus[] = ['completed', 'cancelled'];
const OPEN_TASK_STATUSES: RecallTaskStatus[] = ['pending', 'in_progress', 'blocked'];

type LooseBody = Record<string, any>;

interface CaseFilters {
  status?: string;
  severity?: string;
  reason?: string;
  q?: string;
}

interface GenealogyFilters {
  lot_number?: string;
  sku?: string;
  source_type?: string;
  q?: string;
}

interface TaskFilters {
  case_id?: string;
  status?: string;
  action_type?: string;
  q?: string;
}

interface TraceFilters {
  case_id?: string;
  direction?: string;
}

@Injectable()
export class RecallTraceabilityService {
  private readonly logger = new Logger(RecallTraceabilityService.name);

  constructor(
    @InjectRepository(RecallCase)
    private readonly caseRepo: Repository<RecallCase>,
    @InjectRepository(LotGenealogy)
    private readonly genealogyRepo: Repository<LotGenealogy>,
    @InjectRepository(TraceResult)
    private readonly traceRepo: Repository<TraceResult>,
    @InjectRepository(RecallTask)
    private readonly taskRepo: Repository<RecallTask>,
    @InjectRepository(RecallNotification)
    private readonly notificationRepo: Repository<RecallNotification>,
    @InjectRepository(MockDrill)
    private readonly drillRepo: Repository<MockDrill>,
    private readonly dataSource: DataSource,
    private readonly audit: AuditService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  // ============================================================
  // Internal helpers
  // ============================================================

  private async tx<T>(work: (manager: EntityManager) => Promise<T>): Promise<T> {
    if (this.dataSource && typeof this.dataSource.transaction === 'function') {
      return this.dataSource.transaction((manager: EntityManager) => work(manager));
    }
    return work(this.dataSource?.manager as EntityManager);
  }

  /** Best-effort event dispatch: a webhook outage must never roll back a recall. */
  private async emit(
    orgId: string,
    topic: string,
    payload: Record<string, unknown>,
  ): Promise<void> {
    try {
      await this.webhooks?.dispatchEvent(orgId, topic, payload);
    } catch (error: any) {
      this.logger.warn(`Failed to dispatch ${topic}: ${error?.message || error}`);
    }
  }

  /** Server-generated, org-scoped document number with collision retry. */
  private async nextDocNumber(
    repo: Repository<any>,
    orgId: string,
    prefix: string,
    column: string,
  ): Promise<string> {
    const day = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const pattern = `${prefix}-${day}-%`;
    let count = 0;
    try {
      count = await repo
        .createQueryBuilder('doc')
        .where('doc.organization_id = :orgId', { orgId })
        .andWhere(`doc.${column} LIKE :pattern`, { pattern })
        .getCount();
    } catch {
      count = 0;
    }
    for (let attempt = 0; attempt < 100; attempt += 1) {
      const candidate = `${prefix}-${day}-${String(count + 1 + attempt).padStart(4, '0')}`;
      const existing = await repo.findOne({
        where: { organization_id: orgId, [column]: candidate } as any,
      });
      if (!existing) return candidate;
    }
    throw new ConflictException(
      `Could not allocate a unique ${prefix} number; retry the request`,
    );
  }

  private stringList(value: unknown, field: string, max = 200): string[] {
    if (value === undefined || value === null || value === '') return [];
    let raw: unknown[] = [];
    if (Array.isArray(value)) raw = value;
    else if (typeof value === 'string') {
      try {
        const parsed = JSON.parse(value);
        raw = Array.isArray(parsed) ? parsed : value.split(',');
      } catch {
        raw = value.split(',');
      }
    } else {
      throw new BadRequestException(`${field} must be an array of strings`);
    }
    return Array.from(
      new Set(
        raw
          .map((item) => (typeof item === 'string' ? item.trim() : ''))
          .filter(Boolean),
      ),
    ).slice(0, max);
  }

  private normalizeGenealogy(body: LooseBody): {
    lot_number: string;
    parent_lots: string[];
    child_lots: string[];
    source_type: LotSourceType;
    source_reference: string;
    item_id: string | null;
    sku: string;
    quantity: number;
    manufactured_at: Date | null;
    notes: string;
  } {
    requireFields(body, ['lot_number'], 'genealogy record');
    optionalUuid(body.item_id, 'item_id');
    const lotNumber = requireString(body.lot_number, 'lot_number', {
      required: true,
      min: 1,
      max: 120,
    });
    const sourceType = body.source_type
      ? requireEnum(body.source_type, 'source_type', LOT_SOURCE_TYPES)
      : 'manual';
    const quantity = requireNumber(body.quantity ?? 0, 'quantity', {
      min: 0,
      max: 1_000_000_000,
    });
    return {
      lot_number: lotNumber,
      parent_lots: this.stringList(body.parent_lots, 'parent_lots'),
      child_lots: this.stringList(body.child_lots, 'child_lots'),
      source_type: sourceType,
      source_reference: requireString(body.source_reference, 'source_reference', {
        max: 200,
      }) || '',
      item_id: body.item_id || null,
      sku: requireString(body.sku, 'sku', { max: 120 }) || '',
      quantity: round2(quantity),
      manufactured_at: optionalDate(body.manufactured_at, 'manufactured_at') || null,
      notes: requireString(body.notes, 'notes', { max: 4000 }) || '',
    };
  }

  private async requireCase(
    manager: EntityManager,
    orgId: string,
    caseId: string,
  ): Promise<RecallCase> {
    const found = await manager.getRepository(RecallCase).findOne({
      where: { id: caseId, organization_id: orgId },
    });
    if (!found) throw new NotFoundException('Recall case not found');
    return found;
  }

  // ============================================================
  // Cases
  // ============================================================

  async createCase(user: any, body: LooseBody) {
    const orgId = user.organization_id;
    requireFields(body, ['title', 'product_sku', 'product_name'], 'recall case');
    optionalUuid(body.owner_user_id, 'owner_user_id');

    const title = requireString(body.title, 'title', { required: true, min: 2, max: 240 });
    const productSku = requireString(body.product_sku, 'product_sku', {
      required: true,
      min: 1,
      max: 120,
    });
    const productName = requireString(body.product_name, 'product_name', {
      required: true,
      min: 1,
      max: 300,
    });
    const reason: RecallReason = body.reason
      ? requireEnum(body.reason, 'reason', RECALL_REASONS)
      : 'other';
    const severity: RecallSeverity = body.severity
      ? requireEnum(body.severity, 'severity', RECALL_SEVERITIES)
      : 'medium';
    const affected = requireNumber(body.affected_quantity ?? 0, 'affected_quantity', {
      min: 0,
      max: 1_000_000_000,
    });

    const saved = await this.tx(async (manager) => {
      const repo = manager.getRepository(RecallCase);
      const caseNumber = await this.nextDocNumber(repo, orgId, 'RC', 'case_number');
      return repo.save(
        repo.create({
          organization_id: orgId,
          case_number: caseNumber,
          title,
          product_sku: productSku,
          product_name: productName,
          reason,
          severity,
          status: 'draft',
          affected_quantity: round2(affected),
          discovered_date: optionalDate(body.discovered_date, 'discovered_date')
            ?.toISOString()
            .slice(0, 10) || null,
          initiated_by: user.id || null,
          owner_user_id: body.owner_user_id || null,
          containment_summary: requireString(body.containment_summary, 'containment_summary', {
            max: 4000,
          }) || '',
          root_cause: requireString(body.root_cause, 'root_cause', { max: 4000 }) || '',
          disposition: null,
          closed_at: null,
        }),
      );
    });

    await this.audit.log({
      organization_id: orgId,
      actor_user_id: user.id,
      action: 'recall.case_created',
      resource_type: 'recall_case',
      resource_id: saved.id,
      metadata: {
        case_number: saved.case_number,
        product_sku: saved.product_sku,
        severity: saved.severity,
      },
    });
    await this.emit(orgId, 'recall.case_created', {
      case_id: saved.id,
      case_number: saved.case_number,
      product_sku: saved.product_sku,
      severity: saved.severity,
    });
    return saved;
  }

  async listCases(orgId: string, filters: CaseFilters = {}): Promise<RecallCase[]> {
    const qb = this.caseRepo
      .createQueryBuilder('c')
      .where('c.organization_id = :orgId', { orgId });
    if (filters.status && RECALL_STATUSES.includes(filters.status as RecallStatus)) {
      qb.andWhere('c.status = :status', { status: filters.status });
    }
    if (filters.severity && RECALL_SEVERITIES.includes(filters.severity as RecallSeverity)) {
      qb.andWhere('c.severity = :severity', { severity: filters.severity });
    }
    if (filters.reason && RECALL_REASONS.includes(filters.reason as RecallReason)) {
      qb.andWhere('c.reason = :reason', { reason: filters.reason });
    }
    if (filters.q?.trim()) {
      const term = `%${filters.q.trim().toLowerCase()}%`;
      qb.andWhere(
        '(LOWER(c.case_number) LIKE :term OR LOWER(c.title) LIKE :term OR LOWER(c.product_sku) LIKE :term OR LOWER(c.product_name) LIKE :term)',
        { term },
      );
    }
    return qb.orderBy('c.created_at', 'DESC').take(200).getMany();
  }

  async getCaseDetail(orgId: string, id: string) {
    const recallCase = await this.caseRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!recallCase) throw new NotFoundException('Recall case not found');

    const [traces, tasks, notifications] = await Promise.all([
      this.traceRepo.find({
        where: { case_id: id, organization_id: orgId },
        order: { created_at: 'DESC' },
        take: 100,
      }),
      this.taskRepo.find({
        where: { case_id: id, organization_id: orgId },
        order: { created_at: 'DESC' },
        take: 200,
      }),
      this.notificationRepo.find({
        where: { case_id: id, organization_id: orgId },
        order: { created_at: 'DESC' },
        take: 200,
      }),
    ]);

    const discovered = recallCase.discovered_date
      ? new Date(recallCase.discovered_date)
      : new Date(recallCase.created_at);
    const exposureDays = Number.isFinite(discovered.getTime())
      ? Math.max(0, Math.floor((Date.now() - discovered.getTime()) / 86_400_000))
      : 0;
    const customers = notifications.filter((n) => n.channel !== 'manual').length;
    const risk = recallRiskScore({
      severity: recallCase.severity,
      affected_quantity: Number(recallCase.affected_quantity || 0),
      exposure_days: exposureDays,
      customer_count: customers,
      contained: ['contained', 'completed'].includes(recallCase.status),
    });

    return { case: recallCase, traces, tasks, notifications, risk };
  }

  async updateCase(user: any, id: string, body: LooseBody) {
    const orgId = user.organization_id;
    const allowed = pickDefined<RecallCase>(body, [
      'title',
      'product_sku',
      'product_name',
      'reason',
      'severity',
      'owner_user_id',
      'containment_summary',
      'root_cause',
      'disposition',
      'discovered_date',
      'affected_quantity',
    ]);

    const saved = await this.tx(async (manager) => {
      const repo = manager.getRepository(RecallCase);
      const recallCase = await this.requireCase(manager, orgId, id);
      if (TERMINAL_CASE_STATUSES.includes(recallCase.status)) {
        throw new ConflictException(`Cannot edit a ${recallCase.status} recall case`);
      }
      if (allowed.title !== undefined)
        recallCase.title = requireString(allowed.title, 'title', { min: 2, max: 240 });
      if (allowed.product_sku !== undefined)
        recallCase.product_sku = requireString(allowed.product_sku, 'product_sku', {
          min: 1,
          max: 120,
        });
      if (allowed.product_name !== undefined)
        recallCase.product_name = requireString(allowed.product_name, 'product_name', {
          min: 1,
          max: 300,
        });
      if (allowed.reason !== undefined)
        recallCase.reason = requireEnum(allowed.reason, 'reason', RECALL_REASONS);
      if (allowed.severity !== undefined)
        recallCase.severity = requireEnum(allowed.severity, 'severity', RECALL_SEVERITIES);
      if (allowed.owner_user_id !== undefined) {
        optionalUuid(allowed.owner_user_id, 'owner_user_id');
        recallCase.owner_user_id = allowed.owner_user_id || null;
      }
      if (allowed.containment_summary !== undefined)
        recallCase.containment_summary =
          requireString(allowed.containment_summary, 'containment_summary', { max: 4000 }) || '';
      if (allowed.root_cause !== undefined)
        recallCase.root_cause = requireString(allowed.root_cause, 'root_cause', { max: 4000 }) || '';
      if (allowed.disposition !== undefined) {
        recallCase.disposition = allowed.disposition
          ? requireEnum(allowed.disposition, 'disposition', RECALL_DISPOSITIONS)
          : null;
      }
      if (allowed.discovered_date !== undefined) {
        const parsed = optionalDate(allowed.discovered_date, 'discovered_date');
        recallCase.discovered_date = parsed ? parsed.toISOString().slice(0, 10) : null;
      }
      if (allowed.affected_quantity !== undefined) {
        recallCase.affected_quantity = round2(
          requireNumber(allowed.affected_quantity, 'affected_quantity', {
            min: 0,
            max: 1_000_000_000,
          }),
        );
      }
      return repo.save(recallCase);
    });

    await this.audit.log({
      organization_id: orgId,
      actor_user_id: user.id,
      action: 'recall.case_updated',
      resource_type: 'recall_case',
      resource_id: id,
      metadata: { fields: Object.keys(allowed) },
    });
    await this.emit(orgId, 'recall.case_updated', {
      case_id: id,
      case_number: saved.case_number,
      fields: Object.keys(allowed),
    });
    return saved;
  }

  async transitionCase(
    user: any,
    id: string,
    newStatus: RecallStatus,
    notes?: string,
  ) {
    const orgId = user.organization_id;
    if (!RECALL_STATUSES.includes(newStatus)) {
      throw new BadRequestException(
        `status must be one of: ${RECALL_STATUSES.join(', ')}`,
      );
    }

    let previous: RecallStatus;
    const saved = await this.tx(async (manager) => {
      const repo = manager.getRepository(RecallCase);
      const recallCase = await this.requireCase(manager, orgId, id);
      previous = recallCase.status;
      if (!CASE_TRANSITIONS[previous]?.includes(newStatus)) {
        throw new ConflictException(
          `Cannot transition recall case from ${previous} to ${newStatus}`,
        );
      }
      recallCase.status = newStatus;
      if (newStatus === 'contained' || newStatus === 'completed') {
        recallCase.closed_at = newStatus === 'completed' ? new Date() : recallCase.closed_at;
      }
      if (newStatus === 'cancelled') recallCase.closed_at = new Date();
      if (notes?.trim()) {
        if (newStatus === 'contained') {
          recallCase.containment_summary = notes.trim().slice(0, 4000);
        } else {
          recallCase.root_cause = `${recallCase.root_cause || ''}${recallCase.root_cause ? '\n' : ''}${notes.trim()}`.slice(
            0,
            4000,
          );
        }
      }
      return repo.save(recallCase);
    });

    await this.audit.log({
      organization_id: orgId,
      actor_user_id: user.id,
      action: 'recall.case_transitioned',
      resource_type: 'recall_case',
      resource_id: id,
      metadata: {
        case_number: saved.case_number,
        from: previous,
        to: newStatus,
        notes: notes || '',
      },
    });
    await this.emit(orgId, 'recall.case_transitioned', {
      case_id: id,
      case_number: saved.case_number,
      status: newStatus,
    });
    return saved;
  }

  // ============================================================
  // Genealogy
  // ============================================================

  async addGenealogy(user: any, body: LooseBody) {
    const orgId = user.organization_id;
    const values = this.normalizeGenealogy(body);
    const saved = await this.tx(async (manager) => {
      const repo = manager.getRepository(LotGenealogy);
      const duplicate = await repo.findOne({
        where: {
          organization_id: orgId,
          lot_number: values.lot_number,
          source_reference: values.source_reference,
        },
      });
      if (duplicate) {
        throw new ConflictException(
          `Lot ${values.lot_number} already recorded for source ${values.source_reference || 'manual'}`,
        );
      }
      return repo.save(repo.create({ organization_id: orgId, ...values }));
    });
    await this.audit.log({
      organization_id: orgId,
      actor_user_id: user.id,
      action: 'recall.genealogy_added',
      resource_type: 'lot_genealogy',
      resource_id: saved.id,
      metadata: { lot_number: saved.lot_number, source_type: saved.source_type },
    });
    await this.emit(orgId, 'recall.genealogy_added', {
      lot_id: saved.id,
      lot_number: saved.lot_number,
      source_type: saved.source_type,
    });
    return saved;
  }

  async addGenealogyBulk(user: any, rows: LooseBody[]) {
    const orgId = user.organization_id;
    if (!Array.isArray(rows) || rows.length === 0) {
      throw new BadRequestException('rows must be a non-empty array');
    }
    if (rows.length > 500) {
      throw new BadRequestException('rows must contain at most 500 records');
    }

    const saved = await this.tx(async (manager) => {
      const repo = manager.getRepository(LotGenealogy);
      const created: LotGenealogy[] = [];
      for (const row of rows) {
        const values = this.normalizeGenealogy(row);
        const duplicate = await repo.findOne({
          where: {
            organization_id: orgId,
            lot_number: values.lot_number,
            source_reference: values.source_reference,
          },
        });
        if (duplicate) {
          throw new ConflictException(
            `Lot ${values.lot_number} already recorded for source ${values.source_reference || 'manual'}`,
          );
        }
        created.push(repo.create({ organization_id: orgId, ...values }));
      }
      return repo.save(created);
    });

    await this.audit.log({
      organization_id: orgId,
      actor_user_id: user.id,
      action: 'recall.genealogy_bulk_added',
      resource_type: 'lot_genealogy',
      resource_id: saved[0]?.id || orgId,
      metadata: { row_count: saved.length },
    });
    await this.emit(orgId, 'recall.genealogy_bulk_added', {
      row_count: saved.length,
    });
    return saved;
  }

  async listGenealogy(orgId: string, filters: GenealogyFilters = {}): Promise<LotGenealogy[]> {
    const qb = this.genealogyRepo
      .createQueryBuilder('g')
      .where('g.organization_id = :orgId', { orgId });
    if (filters.lot_number?.trim())
      qb.andWhere('g.lot_number = :lotNumber', { lot_number: filters.lot_number.trim() });
    if (filters.sku?.trim())
      qb.andWhere('g.sku = :sku', { sku: filters.sku.trim() });
    if (filters.source_type && LOT_SOURCE_TYPES.includes(filters.source_type as LotSourceType))
      qb.andWhere('g.source_type = :sourceType', { source_type: filters.source_type });
    if (filters.q?.trim()) {
      const term = `%${filters.q.trim().toLowerCase()}%`;
      qb.andWhere(
        '(LOWER(g.lot_number) LIKE :term OR LOWER(g.sku) LIKE :term OR LOWER(g.source_reference) LIKE :term)',
        { term },
      );
    }
    return qb.orderBy('g.created_at', 'DESC').take(500).getMany();
  }

  // ============================================================
  // Trace results
  // ============================================================

  async runTrace(user: any, caseId: string, body: LooseBody) {
    const orgId = user.organization_id;
    requireFields(body, ['seed_lots'], 'trace request');
    const direction: TraceDirection = requireEnum(
      body.direction || 'backward',
      'direction',
      TRACE_DIRECTIONS,
    );
    const seeds = this.stringList(body.seed_lots, 'seed_lots', 200);
    if (seeds.length === 0) {
      throw new BadRequestException('seed_lots must contain at least one lot number');
    }
    const maxDepth = Math.trunc(
      requireNumber(body.max_depth ?? 12, 'max_depth', { min: 1, max: 24 }),
    );

    const records: GenealogyRecord[] = await this.genealogyRepo.find({
      where: { organization_id: orgId },
      take: 5000,
    });
    const index = buildGenealogyIndex(records);
    const graph = traceLots(seeds, index, direction, maxDepth);
    const radius = blastRadius(graph, index);

    const saved = await this.tx(async (manager) => {
      const recallCase = await this.requireCase(manager, orgId, caseId);
      const traceRepo = manager.getRepository(TraceResult);
      const trace = traceRepo.create({
        organization_id: orgId,
        case_id: caseId,
        direction,
        seed_lots: seeds,
        traced_lots: radius.lots,
        links: graph.links,
        affected_quantity: radius.quantity,
        depth: graph.depth,
        generated_by: user.id || null,
      });
      const persisted = await traceRepo.save(trace);
      recallCase.affected_quantity = radius.quantity;
      await manager.getRepository(RecallCase).save(recallCase);
      return persisted;
    });

    await this.audit.log({
      organization_id: orgId,
      actor_user_id: user.id,
      action: 'recall.trace_run',
      resource_type: 'trace_result',
      resource_id: saved.id,
      metadata: {
        case_id: caseId,
        direction,
        seeds,
        lots: radius.lot_count,
        affected_quantity: radius.quantity,
        cycles: graph.cycles.length,
      },
    });
    await this.emit(orgId, 'recall.trace_completed', {
      case_id: caseId,
      trace_id: saved.id,
      direction,
      affected_quantity: radius.quantity,
    });
    return { trace: saved, radius, cycles: graph.cycles };
  }

  async listTraces(orgId: string, filters: TraceFilters = {}): Promise<TraceResult[]> {
    const qb = this.traceRepo
      .createQueryBuilder('t')
      .where('t.organization_id = :orgId', { orgId });
    if (filters.case_id) qb.andWhere('t.case_id = :caseId', { case_id: filters.case_id });
    if (filters.direction && TRACE_DIRECTIONS.includes(filters.direction as TraceDirection))
      qb.andWhere('t.direction = :direction', { direction: filters.direction });
    return qb.orderBy('t.created_at', 'DESC').take(200).getMany();
  }

  // ============================================================
  // Tasks
  // ============================================================

  async createTask(user: any, body: LooseBody) {
    const orgId = user.organization_id;
    requireFields(body, ['case_id', 'action_type', 'title'], 'recall task');
    requireUuid(body.case_id, 'case_id');
    optionalUuid(body.assignee_user_id, 'assignee_user_id');
    const actionType = requireEnum(body.action_type, 'action_type', RECALL_TASK_ACTIONS);
    const title = requireString(body.title, 'title', { required: true, min: 2, max: 240 });

    const saved = await this.tx(async (manager) => {
      await this.requireCase(manager, orgId, body.case_id);
      const repo = manager.getRepository(RecallTask);
      const taskNumber = await this.nextDocNumber(repo, orgId, 'RT', 'task_number');
      return repo.save(
        repo.create({
          organization_id: orgId,
          case_id: body.case_id,
          task_number: taskNumber,
          action_type: actionType,
          title,
          assignee_user_id: body.assignee_user_id || null,
          due_date: optionalDate(body.due_date, 'due_date')
            ?.toISOString()
            .slice(0, 10) || null,
          status: 'pending',
          result_notes: '',
          completed_at: null,
        }),
      );
    });

    await this.audit.log({
      organization_id: orgId,
      actor_user_id: user.id,
      action: 'recall.task_created',
      resource_type: 'recall_task',
      resource_id: saved.id,
      metadata: { case_id: saved.case_id, task_number: saved.task_number, action_type: saved.action_type },
    });
    await this.emit(orgId, 'recall.task_created', {
      task_id: saved.id,
      case_id: saved.case_id,
      action_type: saved.action_type,
    });
    return saved;
  }

  async listTasks(orgId: string, filters: TaskFilters = {}): Promise<RecallTask[]> {
    const qb = this.taskRepo
      .createQueryBuilder('t')
      .where('t.organization_id = :orgId', { orgId });
    if (filters.case_id) qb.andWhere('t.case_id = :caseId', { case_id: filters.case_id });
    if (filters.status && RECALL_TASK_STATUSES.includes(filters.status as RecallTaskStatus))
      qb.andWhere('t.status = :status', { status: filters.status });
    if (filters.action_type && RECALL_TASK_ACTIONS.includes(filters.action_type as RecallTaskAction))
      qb.andWhere('t.action_type = :actionType', { action_type: filters.action_type });
    if (filters.q?.trim()) {
      const term = `%${filters.q.trim().toLowerCase()}%`;
      qb.andWhere(
        '(LOWER(t.task_number) LIKE :term OR LOWER(t.title) LIKE :term)',
        { term },
      );
    }
    return qb.orderBy('t.created_at', 'DESC').take(300).getMany();
  }

  async completeTask(user: any, id: string, body: LooseBody = {}) {
    const orgId = user.organization_id;
    const nextStatus: RecallTaskStatus = body.status
      ? requireEnum(body.status, 'status', RECALL_TASK_STATUSES)
      : 'done';
    if (nextStatus === 'pending' || nextStatus === 'in_progress') {
      throw new BadRequestException('status must be done, blocked or cancelled');
    }
    const notes = requireString(body.result_notes, 'result_notes', { max: 4000 }) || '';

    const saved = await this.tx(async (manager) => {
      const repo = manager.getRepository(RecallTask);
      const task = await repo.findOne({
        where: { id, organization_id: orgId },
      });
      if (!task) throw new NotFoundException('Recall task not found');
      if (!TASK_TRANSITIONS[task.status]?.includes(nextStatus)) {
        throw new ConflictException(
          `Cannot transition recall task from ${task.status} to ${nextStatus}`,
        );
      }
      task.status = nextStatus;
      task.result_notes = notes;
      task.completed_at = new Date();

      if (task.action_type === 'quarantine_stock' && nextStatus === 'done') {
        const recallCase = await this.requireCase(manager, orgId, task.case_id);
        const note = `Quarantine completed: ${notes || task.title}`.slice(0, 4000);
        recallCase.containment_summary = `${recallCase.containment_summary || ''}${
          recallCase.containment_summary ? '\n' : ''
        }${note}`.slice(0, 4000);
        await manager.getRepository(RecallCase).save(recallCase);
      }
      return repo.save(task);
    });

    await this.audit.log({
      organization_id: orgId,
      actor_user_id: user.id,
      action: 'recall.task_completed',
      resource_type: 'recall_task',
      resource_id: id,
      metadata: { case_id: saved.case_id, status: saved.status, action_type: saved.action_type },
    });
    await this.emit(orgId, 'recall.task_completed', {
      task_id: id,
      case_id: saved.case_id,
      status: saved.status,
    });
    return saved;
  }

  // ============================================================
  // Notifications
  // ============================================================

  async recordNotification(user: any, body: LooseBody) {
    const orgId = user.organization_id;
    requireFields(body, ['case_id', 'channel', 'recipient'], 'recall notification');
    requireUuid(body.case_id, 'case_id');
    const channel: NotificationChannel = requireEnum(
      body.channel,
      'channel',
      NOTIFICATION_CHANNELS,
    );
    const status: NotificationStatus = body.status
      ? requireEnum(body.status, 'status', NOTIFICATION_STATUSES)
      : 'pending';

    const saved = await this.tx(async (manager) => {
      await this.requireCase(manager, orgId, body.case_id);
      const repo = manager.getRepository(RecallNotification);
      return repo.save(
        repo.create({
          organization_id: orgId,
          case_id: body.case_id,
          channel,
          recipient: requireString(body.recipient, 'recipient', {
            required: true,
            min: 1,
            max: 300,
          }),
          subject: requireString(body.subject, 'subject', { max: 300 }) || '',
          status,
          sent_at: status === 'sent' ? optionalDate(body.sent_at, 'sent_at') || new Date() : null,
          error: requireString(body.error, 'error', { max: 2000 }) || '',
        }),
      );
    });

    await this.audit.log({
      organization_id: orgId,
      actor_user_id: user.id,
      action: 'recall.notification_recorded',
      resource_type: 'recall_notification',
      resource_id: saved.id,
      metadata: { case_id: saved.case_id, channel: saved.channel, status: saved.status },
    });
    await this.emit(orgId, 'recall.notification_recorded', {
      notification_id: saved.id,
      case_id: saved.case_id,
      channel: saved.channel,
      status: saved.status,
    });
    return saved;
  }

  async listNotifications(orgId: string, caseId?: string): Promise<RecallNotification[]> {
    const qb = this.notificationRepo
      .createQueryBuilder('n')
      .where('n.organization_id = :orgId', { orgId });
    if (caseId) qb.andWhere('n.case_id = :caseId', { caseId });
    return qb.orderBy('n.created_at', 'DESC').take(300).getMany();
  }

  // ============================================================
  // Mock drills
  // ============================================================

  async createDrill(user: any, body: LooseBody) {
    const orgId = user.organization_id;
    requireFields(body, ['product_sku', 'target_minutes'], 'mock drill');
    optionalUuid(body.case_id, 'case_id');
    const productSku = requireString(body.product_sku, 'product_sku', {
      required: true,
      min: 1,
      max: 120,
    });
    const targetMinutes = Math.round(
      requireNumber(body.target_minutes, 'target_minutes', { required: true, min: 1, max: 10_000 }),
    );
    const findings = this.stringList(body.findings, 'findings', 50);

    const saved = await this.tx(async (manager) => {
      if (body.case_id) await this.requireCase(manager, orgId, body.case_id);
      const repo = manager.getRepository(MockDrill);
      const drillNumber = await this.nextDocNumber(repo, orgId, 'MD', 'drill_number');
      return repo.save(
        repo.create({
          organization_id: orgId,
          drill_number: drillNumber,
          case_id: body.case_id || null,
          product_sku: productSku,
          target_minutes: targetMinutes,
          actual_minutes: 0,
          lots_traced: 0,
          findings,
          status: 'scheduled',
          score: 0,
          grade: 'D',
          performed_by: null,
          performed_at: null,
        }),
      );
    });

    await this.audit.log({
      organization_id: orgId,
      actor_user_id: user.id,
      action: 'recall.drill_scheduled',
      resource_type: 'mock_drill',
      resource_id: saved.id,
      metadata: { drill_number: saved.drill_number, product_sku: saved.product_sku },
    });
    await this.emit(orgId, 'recall.drill_scheduled', {
      drill_id: saved.id,
      drill_number: saved.drill_number,
    });
    return saved;
  }

  async completeDrill(user: any, id: string, body: LooseBody) {
    const orgId = user.organization_id;
    requireFields(body, ['actual_minutes', 'lots_traced'], 'drill completion');
    const actualMinutes = Math.round(
      requireNumber(body.actual_minutes, 'actual_minutes', { required: true, min: 0, max: 10_000 }),
    );
    const lotsTraced = Math.round(
      requireNumber(body.lots_traced, 'lots_traced', { required: true, min: 0, max: 100_000 }),
    );
    const findings = this.stringList(body.findings, 'findings', 50);
    const status: DrillStatus = body.status
      ? requireEnum(body.status, 'status', DRILL_STATUSES)
      : 'completed';
    if (status === 'scheduled') throw new BadRequestException('status must be completed or failed');

    const saved = await this.tx(async (manager) => {
      const repo = manager.getRepository(MockDrill);
      const drill = await repo.findOne({ where: { id, organization_id: orgId } });
      if (!drill) throw new NotFoundException('Mock drill not found');
      if (drill.status !== 'scheduled') {
        throw new ConflictException(`Drill already ${drill.status}`);
      }
      const scored = drillScore(
        Number(drill.target_minutes),
        actualMinutes,
        lotsTraced,
        findings.length,
      );
      drill.actual_minutes = actualMinutes;
      drill.lots_traced = lotsTraced;
      drill.findings = findings;
      drill.status = status;
      drill.score = scored.score;
      drill.grade = scored.grade;
      drill.performed_by = user.id || null;
      drill.performed_at = new Date();
      return repo.save(drill);
    });

    await this.audit.log({
      organization_id: orgId,
      actor_user_id: user.id,
      action: 'recall.drill_completed',
      resource_type: 'mock_drill',
      resource_id: id,
      metadata: {
        drill_number: saved.drill_number,
        score: saved.score,
        grade: saved.grade,
        status: saved.status,
      },
    });
    await this.emit(orgId, 'recall.drill_completed', {
      drill_id: id,
      drill_number: saved.drill_number,
      score: saved.score,
      grade: saved.grade,
    });
    return saved;
  }

  async listDrills(orgId: string): Promise<MockDrill[]> {
    return this.drillRepo.find({
      where: { organization_id: orgId },
      order: { created_at: 'DESC' },
      take: 200,
    });
  }

  // ============================================================
  // Summary + export
  // ============================================================

  async getSummary(orgId: string) {
    const [cases, tasks, traces, drills] = await Promise.all([
      this.caseRepo.find({ where: { organization_id: orgId }, take: 5000 }),
      this.taskRepo.find({ where: { organization_id: orgId }, take: 5000 }),
      this.traceRepo.find({ where: { organization_id: orgId }, take: 5000 }),
      this.drillRepo.find({ where: { organization_id: orgId }, take: 5000 }),
    ]);

    const casesByStatus: Record<string, number> = {};
    for (const status of RECALL_STATUSES) casesByStatus[status] = 0;
    const casesBySeverity: Record<string, number> = {};
    for (const severity of RECALL_SEVERITIES) casesBySeverity[severity] = 0;
    for (const recallCase of cases) {
      casesByStatus[recallCase.status] = (casesByStatus[recallCase.status] || 0) + 1;
      casesBySeverity[recallCase.severity] = (casesBySeverity[recallCase.severity] || 0) + 1;
    }

    const contained = cases.filter((c) =>
      ['contained', 'completed'].includes(c.status),
    ).length;
    const criticalCases = cases.filter(
      (c) => c.severity === 'critical' && !TERMINAL_CASE_STATUSES.includes(c.status),
    ).length;
    const completedDrills = drills.filter((d) => d.status === 'completed').length;

    return {
      total_cases: cases.length,
      cases_by_status: casesByStatus,
      cases_by_severity: casesBySeverity,
      open_cases: cases.filter((c) => !TERMINAL_CASE_STATUSES.includes(c.status)).length,
      critical_cases: criticalCases,
      affected_quantity: round2(
        cases.reduce((sum, c) => sum + Number(c.affected_quantity || 0), 0),
      ),
      open_tasks: tasks.filter((t) => OPEN_TASK_STATUSES.includes(t.status)).length,
      overdue_tasks: tasks.filter(
        (t) =>
          OPEN_TASK_STATUSES.includes(t.status) &&
          !!t.due_date &&
          new Date(t.due_date).getTime() < Date.now(),
      ).length,
      traces_run: traces.length,
      containment_rate_pct: cases.length
        ? round2((contained / cases.length) * 100)
        : 0,
      drills_completed: completedDrills,
      average_drill_score: completedDrills
        ? round2(
            drills
              .filter((d) => d.status === 'completed')
              .reduce((sum, d) => sum + Number(d.score || 0), 0) / completedDrills,
          )
        : 0,
    };
  }

  async exportCasesCsv(orgId: string): Promise<string> {
    const cases = await this.caseRepo.find({
      where: { organization_id: orgId },
      order: { created_at: 'DESC' },
      take: 5000,
    });
    const escape = (value: unknown): string => {
      if (value === undefined || value === null) return '';
      let text = typeof value === 'object' ? JSON.stringify(value) : String(value);
      // Neutralise spreadsheet formula injection on export.
      if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
      return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
    };
    const headers = [
      'case_number',
      'title',
      'product_sku',
      'product_name',
      'reason',
      'severity',
      'status',
      'affected_quantity',
      'discovered_date',
      'owner_user_id',
      'containment_summary',
      'root_cause',
      'disposition',
      'closed_at',
      'created_at',
    ];
    const rows = cases.map((c) =>
      [
        c.case_number,
        c.title,
        c.product_sku,
        c.product_name,
        c.reason,
        c.severity,
        c.status,
        round2(c.affected_quantity),
        c.discovered_date,
        c.owner_user_id,
        c.containment_summary,
        c.root_cause,
        c.disposition,
        c.closed_at,
        c.created_at,
      ]
        .map(escape)
        .join(','),
    );
    return [headers.join(','), ...rows].join('\r\n');
  }
}
