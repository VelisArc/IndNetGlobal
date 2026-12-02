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
  requireBoolean,
  requireEnum,
  requireFields,
  requireNumber,
  requireString,
  requireUuid,
} from '../utils/validation.util';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  ContainmentAction,
  ContainmentStatus,
  CONTAINMENT_STATUSES,
  CorrectiveAction,
  CorrectiveActionStatus,
  CORRECTIVE_ACTION_STATUSES,
  DefectCategory,
  DEFECT_CATEGORIES,
  DetectionStage,
  DETECTION_STAGES,
  NcrSeverity,
  NCR_SEVERITIES,
  QualityAgreement,
  QualityAgreementStatus,
  QUALITY_AGREEMENT_STATUSES,
  ScaMilestone,
  SCA_MILESTONES,
  ScaTask,
  ScaTaskStatus,
  SCA_TASK_STATUSES,
  SupplierNcr,
  SupplierNcrStatus,
  SUPPLIER_NCR_STATUSES,
  SupplierScorecard,
  VerificationMethod,
  VERIFICATION_METHODS,
} from './entities';
import {
  containmentCoveragePct,
  containmentEffectiveness,
  copqShare,
  ncrRatePerReceipt,
  otifPct,
  overdueFlag,
  ppm,
  renewalWindow,
  responseDueDate,
  responseTimeHours,
  round2,
  scarCycleTimeDays,
  scorecardComposite,
  scorecardGrade,
  scorecardTrend,
  slaCompliancePct,
} from './supplier-corrective-action-math.util';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_ROWS = 500;
const DAY_MS = 86_400_000;
const DEFAULT_RESPONSE_DUE_DAYS = 10;
const DEFAULT_AUDIT_FREQUENCY_MONTHS = 12;
const DEFAULT_RENEWAL_NOTICE_DAYS = 60;
const DEFAULT_CONTAINMENT_DUE_DAYS = 7;
const SCORECARD_TRENDS = ['improving', 'stable', 'declining'] as const;
const SCORECARD_GRADES = ['A', 'B', 'C', 'D', 'F'] as const;

export interface ScaActor {
  id: string;
  organization_id: string;
}

type LooseBody = Record<string, any>;

const NCR_TRANSITIONS: Record<SupplierNcrStatus, SupplierNcrStatus[]> = {
  open: ['containment', 'supplier_response', 'scar_issued', 'verification', 'closed', 'cancelled'],
  containment: ['containment', 'supplier_response', 'scar_issued', 'verification', 'closed', 'cancelled'],
  supplier_response: ['supplier_response', 'scar_issued', 'verification', 'closed', 'cancelled'],
  scar_issued: ['scar_issued', 'supplier_response', 'verification', 'closed', 'cancelled'],
  verification: ['verification', 'closed', 'scar_issued', 'cancelled'],
  closed: [],
  cancelled: [],
};

const CA_TRANSITIONS: Record<CorrectiveActionStatus, CorrectiveActionStatus[]> = {
  issued: ['supplier_response', 'sqe_review', 'escalated', 'overdue'],
  supplier_response: ['sqe_review', 'approved', 'escalated', 'overdue'],
  sqe_review: ['approved', 'supplier_response', 'escalated', 'overdue'],
  approved: ['verification', 'sqe_review', 'escalated', 'overdue'],
  verification: ['closed', 'escalated'],
  closed: [],
  escalated: ['supplier_response', 'sqe_review', 'approved', 'verification', 'closed', 'overdue'],
  overdue: ['supplier_response', 'sqe_review', 'escalated', 'closed'],
};

const CONTAINMENT_TRANSITIONS: Record<ContainmentStatus, ContainmentStatus[]> = {
  open: ['in_progress', 'complete', 'verified', 'cancelled'],
  in_progress: ['complete', 'verified', 'cancelled'],
  complete: ['verified', 'cancelled'],
  verified: [],
  cancelled: [],
};

const TASK_TRANSITIONS: Record<ScaTaskStatus, ScaTaskStatus[]> = {
  pending: ['in_progress', 'complete', 'late'],
  in_progress: ['pending', 'complete', 'late'],
  complete: [],
  late: ['in_progress', 'pending', 'complete'],
};

const QA_TRANSITIONS: Record<QualityAgreementStatus, QualityAgreementStatus[]> = {
  draft: ['active', 'terminated'],
  active: ['expiring', 'expired', 'terminated'],
  expiring: ['active', 'expired', 'terminated'],
  expired: ['active', 'terminated'],
  terminated: [],
};

/**
 * Supplier Corrective Action & Quality Agreement Management (SCAR / 8D).
 *
 * Owns the supplier-quality workflow end to end: raise a nonconformance
 * report, contain the affected stock, issue the SCAR with the 8D template,
 * drive the supplier response through SQE review and approval, verify the
 * implemented fix, close the NCR with an effectiveness score, and roll the
 * result into the supplier scorecard and quality-agreement book.
 *
 * All reads and writes are scoped to the caller's organisation.
 */
@Injectable()
export class SupplierCorrectiveActionService {
  private readonly logger = new Logger(SupplierCorrectiveActionService.name);

  constructor(
    @InjectRepository(SupplierNcr)
    private readonly ncrs: Repository<SupplierNcr>,
    @InjectRepository(CorrectiveAction)
    private readonly correctiveActions: Repository<CorrectiveAction>,
    @InjectRepository(ContainmentAction)
    private readonly containments: Repository<ContainmentAction>,
    @InjectRepository(QualityAgreement)
    private readonly agreements: Repository<QualityAgreement>,
    @InjectRepository(SupplierScorecard)
    private readonly scorecards: Repository<SupplierScorecard>,
    @InjectRepository(ScaTask)
    private readonly tasks: Repository<ScaTask>,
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
      this.logger.warn(`SCA event ${topic} could not be dispatched: ${String(error)}`);
    }
  }

  private async log(
    actor: ScaActor,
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
      this.logger.warn(`SCA audit ${action} failed: ${String(error)}`);
    }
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

  private optionalDateString(value: unknown, field: string): string | undefined {
    if (value === undefined || value === null || value === '') return undefined;
    return this.requireDateString(value, field);
  }

  private daysBetween(from: string, to: string): number {
    const start = new Date(`${from}T00:00:00Z`).getTime();
    const end = new Date(`${to}T00:00:00Z`).getTime();
    if (!Number.isFinite(start) || !Number.isFinite(end)) return 0;
    return Math.round((end - start) / DAY_MS);
  }

  private isScarOverdue(row: CorrectiveAction): boolean {
    if (row.status === 'closed') return false;
    return overdueFlag(row.due_date, this.today(), row.closed_date ?? undefined);
  }

  private isTaskOverdue(row: ScaTask): boolean {
    if (row.status === 'complete') return false;
    return overdueFlag(row.due_date, this.today(), row.completed_date ?? undefined);
  }

  // ---------------------------------------------------------------- lookup

  private async ncrOrFail(org: string, id: string): Promise<SupplierNcr> {
    requireUuid(id, 'ncr_id');
    const row = await this.ncrs.findOne({ where: { id, organization_id: org } });
    if (!row) throw new NotFoundException('Supplier NCR not found');
    return row;
  }

  private async scarOrFail(org: string, id: string): Promise<CorrectiveAction> {
    requireUuid(id, 'corrective_action_id');
    const row = await this.correctiveActions.findOne({
      where: { id, organization_id: org },
    });
    if (!row) throw new NotFoundException('Corrective action not found');
    return row;
  }

  private async containmentOrFail(
    org: string,
    id: string,
  ): Promise<ContainmentAction> {
    requireUuid(id, 'containment_id');
    const row = await this.containments.findOne({
      where: { id, organization_id: org },
    });
    if (!row) throw new NotFoundException('Containment action not found');
    return row;
  }

  private async agreementOrFail(
    org: string,
    id: string,
  ): Promise<QualityAgreement> {
    requireUuid(id, 'agreement_id');
    const row = await this.agreements.findOne({
      where: { id, organization_id: org },
    });
    if (!row) throw new NotFoundException('Quality agreement not found');
    return row;
  }

  private async scorecardOrFail(
    org: string,
    id: string,
  ): Promise<SupplierScorecard> {
    requireUuid(id, 'scorecard_id');
    const row = await this.scorecards.findOne({ where: { id, organization_id: org } });
    if (!row) throw new NotFoundException('Supplier scorecard not found');
    return row;
  }

  private async taskOrFail(org: string, id: string): Promise<ScaTask> {
    requireUuid(id, 'task_id');
    const row = await this.tasks.findOne({ where: { id, organization_id: org } });
    if (!row) throw new NotFoundException('SCA task not found');
    return row;
  }

  // ---------------------------------------------------------------- summary

  async summary(organizationId: string) {
    const today = this.today();

    const ncrStatusRows = await this.ncrs
      .createQueryBuilder('n')
      .select('n.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .where('n.organization_id = :organizationId', { organizationId })
      .groupBy('n.status')
      .getRawMany<{ status: SupplierNcrStatus; count: string }>();
    const ncrStatusCounts: Record<string, number> = {};
    for (const status of SUPPLIER_NCR_STATUSES) ncrStatusCounts[status] = 0;
    for (const row of ncrStatusRows) ncrStatusCounts[row.status] = Number(row.count) || 0;

    const scarStatusRows = await this.correctiveActions
      .createQueryBuilder('c')
      .select('c.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .where('c.organization_id = :organizationId', { organizationId })
      .groupBy('c.status')
      .getRawMany<{ status: CorrectiveActionStatus; count: string }>();
    const scarStatusCounts: Record<string, number> = {};
    for (const status of CORRECTIVE_ACTION_STATUSES) scarStatusCounts[status] = 0;
    for (const row of scarStatusRows) scarStatusCounts[row.status] = Number(row.count) || 0;

    const severityRows = await this.ncrs
      .createQueryBuilder('n')
      .select('n.severity', 'severity')
      .addSelect('COUNT(*)', 'count')
      .where('n.organization_id = :organizationId', { organizationId })
      .andWhere('n.status <> :cancelled', { cancelled: 'cancelled' })
      .groupBy('n.severity')
      .getRawMany<{ severity: NcrSeverity; count: string }>();
    const severityCounts: Record<string, number> = {};
    for (const severity of NCR_SEVERITIES) severityCounts[severity] = 0;
    for (const row of severityRows) severityCounts[row.severity] = Number(row.count) || 0;

    const [openNcrs, criticalNcrs, overdueResponses, verificationPending, containmentOpen] =
      await Promise.all([
        this.ncrs.count({
          where: {
            organization_id: organizationId,
            status: 'open' as SupplierNcrStatus,
          },
        }),
        this.ncrs.count({
          where: {
            organization_id: organizationId,
            severity: 'critical' as NcrSeverity,
            status: 'open' as SupplierNcrStatus,
          },
        }),
        this.correctiveActions
          .createQueryBuilder('c')
          .where('c.organization_id = :organizationId', { organizationId })
          .andWhere('c.status NOT IN (:...terminal)', {
            terminal: ['closed', 'escalated'] as CorrectiveActionStatus[],
          })
          .andWhere('c.due_date < :today', { today })
          .getCount(),
        this.correctiveActions.count({
          where: {
            organization_id: organizationId,
            status: 'verification' as CorrectiveActionStatus,
          },
        }),
        this.containments.count({
          where: {
            organization_id: organizationId,
            status: 'open' as ContainmentStatus,
          },
        }),
      ]);

    const agreements = await this.agreements.find({
      where: { organization_id: organizationId },
      take: MAX_ROWS,
    });
    const expiringAgreements = agreements.filter((row) => {
      const window = renewalWindow(row.expiry_date, row.renewal_notice_days, today);
      return window.expiring;
    });

    const scorecardRows = await this.scorecards.find({
      where: { organization_id: organizationId },
      order: { period_start: 'ASC' },
      take: MAX_ROWS,
    });
    const gradeRows = await this.scorecards
      .createQueryBuilder('s')
      .select('s.grade', 'grade')
      .addSelect('COUNT(*)', 'count')
      .where('s.organization_id = :organizationId', { organizationId })
      .groupBy('s.grade')
      .getRawMany<{ grade: string; count: string }>();
    const gradeDistribution: Record<string, number> = {};
    for (const grade of SCORECARD_GRADES) gradeDistribution[grade] = 0;
    for (const row of gradeRows) gradeDistribution[row.grade] = Number(row.count) || 0;

    const ppmTrend = scorecardRows
      .slice(-8)
      .map((row) => ({
        period_start: row.period_start,
        period_end: row.period_end,
        ppm: Number(row.ppm) || 0,
        composite_score: Number(row.composite_score) || 0,
        grade: row.grade,
        trend: row.trend,
      }));

    const scarRows = await this.correctiveActions.find({
      where: { organization_id: organizationId },
      take: MAX_ROWS,
    });
    const closedScars = scarRows.filter((row) => row.status === 'closed');
    const avgCycleTime = closedScars.length
      ? round2(
          closedScars.reduce(
            (sum, row) => sum + scarCycleTimeDays(row.issued_date, row.closed_date ?? ''),
            0,
          ) / closedScars.length,
        )
      : 0;

    return {
      as_of: today,
      ncr_status_counts: ncrStatusCounts,
      open_ncrs: openNcrs,
      critical_ncrs: criticalNcrs,
      severity_counts: severityCounts,
      scarring_status_counts: scarStatusCounts,
      overdue_responses: overdueResponses,
      verification_pending: verificationPending,
      containment_open: containmentOpen,
      agreements_expiring_90d: expiringAgreements.length,
      agreements: {
        total: agreements.length,
        by_status: QUALITY_AGREEMENT_STATUSES.map((status) => ({
          status,
          count: agreements.filter((row) => row.status === status).length,
        })),
        expiring: expiringAgreements.map((row) => ({
          id: row.id,
          agreement_number: row.agreement_number,
          supplier_name: row.supplier_name,
          expiry_date: row.expiry_date,
          days_remaining: renewalWindow(row.expiry_date, row.renewal_notice_days, today)
            .days_remaining,
          renewal_reminder: row.renewal_reminder,
        })),
      },
      grade_distribution: gradeDistribution,
      ppm_trend: ppmTrend,
      avg_scar_cycle_time_days: avgCycleTime,
    };
  }

  // ------------------------------------------------------------ supplier NCRs

  listNcrs(
    org: string,
    filters: {
      status?: SupplierNcrStatus;
      severity?: NcrSeverity;
      defectCategory?: DefectCategory;
      detectionStage?: DetectionStage;
      supplierId?: string;
      overdue?: string;
      q?: string;
    } = {},
  ) {
    const query = this.ncrs
      .createQueryBuilder('n')
      .where('n.organization_id = :organizationId', { organizationId: org });
    if (filters.status) query.andWhere('n.status = :status', { status: filters.status });
    if (filters.severity) {
      query.andWhere('n.severity = :severity', { severity: filters.severity });
    }
    if (filters.defectCategory) {
      query.andWhere('n.defect_category = :defectCategory', {
        defectCategory: filters.defectCategory,
      });
    }
    if (filters.detectionStage) {
      query.andWhere('n.detection_stage = :detectionStage', {
        detectionStage: filters.detectionStage,
      });
    }
    if (filters.supplierId) {
      requireUuid(filters.supplierId, 'supplier_id');
      query.andWhere('n.supplier_id = :supplierId', { supplierId: filters.supplierId });
    }
    if (filters.q) {
      const like = `%${filters.q.trim()}%`;
      query.andWhere(
        '(n.ncr_number ILIKE :like OR n.po_number ILIKE :like OR n.supplier_name ILIKE :like OR n.part_number ILIKE :like)',
        { like },
      );
    }
    if (filters.overdue !== undefined) {
      const wantOverdue = requireBoolean(filters.overdue, false);
      if (wantOverdue) {
        // An NCR is overdue while it still carries an open SCAR past its
        // supplier-response due date.
        query.andWhere(
          `EXISTS (SELECT 1 FROM sq_corrective_actions c WHERE c.ncr_id = n.id AND c.status <> 'closed' AND c.due_date < :today)`,
          { today: this.today() },
        );
      }
    }
    return query
      .orderBy('n.created_at', 'DESC')
      .addOrderBy('n.ncr_number', 'DESC')
      .take(MAX_ROWS)
      .getMany();
  }

  getNcr(org: string, id: string) {
    return this.ncrOrFail(org, id);
  }

  async createNcr(actor: ScaActor, body: LooseBody) {
    requireFields(body, ['supplier_id', 'defect_category', 'severity', 'detection_stage']);
    requireUuid(body.supplier_id, 'supplier_id');
    optionalUuid(body.receipt_id, 'receipt_id');
    optionalUuid(body.inspection_id, 'inspection_id');
    const defectCategory = requireEnum(
      body.defect_category,
      'defect_category',
      DEFECT_CATEGORIES,
    ) as DefectCategory;
    const severity = requireEnum(body.severity, 'severity', NCR_SEVERITIES) as NcrSeverity;
    const detectionStage = requireEnum(
      body.detection_stage,
      'detection_stage',
      DETECTION_STAGES,
    ) as DetectionStage;
    const quantityReceived = Math.trunc(
      requireNumber(body.quantity_received, 'quantity_received', {
        required: true,
        min: 0,
        max: 100_000_000,
      })!,
    );
    const quantityAffected = Math.trunc(
      requireNumber(body.quantity_affected, 'quantity_affected', {
        min: 0,
        max: quantityReceived,
      }) ?? 0,
    );
    const copq = requireNumber(body.cost_of_poor_quality, 'cost_of_poor_quality', {
      min: 0,
      max: 1_000_000_000,
    }) ?? 0;
    const detected = body.detected_date
      ? this.requireDateString(body.detected_date, 'detected_date')
      : this.today();

    const row = await this.dataSource.transaction(async (manager) => {
      const created = await manager.save(
        manager.create(SupplierNcr, {
          organization_id: actor.organization_id,
          ncr_number: await this.nextNumber(
            this.ncrs,
            actor.organization_id,
            'ncr_number',
            'NCR',
          ),
          supplier_id: body.supplier_id,
          supplier_name: requireString(body.supplier_name, 'supplier_name', { max: 240 }) ?? '',
          po_number: requireString(body.po_number, 'po_number', { max: 80 }) ?? '',
          receipt_id: body.receipt_id ?? null,
          receipt_number: requireString(body.receipt_number, 'receipt_number', { max: 80 }) ?? '',
          inspection_id: body.inspection_id ?? null,
          inspection_number:
            requireString(body.inspection_number, 'inspection_number', { max: 80 }) ?? '',
          part_number: requireString(body.part_number, 'part_number', { max: 120 }) ?? '',
          part_description:
            requireString(body.part_description, 'part_description', { max: 240 }) ?? '',
          defect_category: defectCategory,
          severity,
          detection_stage: detectionStage,
          quantity_affected: quantityAffected,
          quantity_received: quantityReceived,
          cost_of_poor_quality: round2(copq),
          status: 'open' as SupplierNcrStatus,
          detected_date: detected,
          description: requireString(body.description, 'description', { max: 2000 }) ?? '',
          supplier_contact:
            requireString(body.supplier_contact, 'supplier_contact', { max: 200 }) ?? '',
          supplier_contact_email:
            requireString(body.supplier_contact_email, 'supplier_contact_email', {
              max: 200,
            }) ?? '',
          assigned_to: null,
          assigned_name: '',
          closed_date: null,
          closure_notes: '',
          created_by: actor.id,
        }),
      );
      return created;
    });
    await this.log(actor, 'sca.ncr.create', 'supplier_ncr', row.id, {
      severity,
      defect_category: defectCategory,
      quantity_affected: quantityAffected,
    });
    await this.emit(actor.organization_id, 'supplier.ncr_opened', {
      id: row.id,
      ncr_number: row.ncr_number,
      supplier_id: row.supplier_id,
      severity,
      defect_category: defectCategory,
    });
    return row;
  }

  async updateNcr(actor: ScaActor, id: string, body: LooseBody) {
    const row = await this.ncrOrFail(actor.organization_id, id);
    const whitelist = [
      'supplier_name',
      'po_number',
      'receipt_id',
      'receipt_number',
      'inspection_id',
      'inspection_number',
      'part_number',
      'part_description',
      'defect_category',
      'severity',
      'detection_stage',
      'quantity_affected',
      'quantity_received',
      'cost_of_poor_quality',
      'detected_date',
      'description',
      'supplier_contact',
      'supplier_contact_email',
      'assigned_to',
      'assigned_name',
      'closure_notes',
      'status',
    ] as const;
    const patch = pickDefined<SupplierNcr>(body, whitelist);
    if (patch.defect_category !== undefined) {
      patch.defect_category = requireEnum(
        patch.defect_category,
        'defect_category',
        DEFECT_CATEGORIES,
      );
    }
    if (patch.severity !== undefined) {
      patch.severity = requireEnum(patch.severity, 'severity', NCR_SEVERITIES);
    }
    if (patch.detection_stage !== undefined) {
      patch.detection_stage = requireEnum(
        patch.detection_stage,
        'detection_stage',
        DETECTION_STAGES,
      );
    }
    if (patch.quantity_affected !== undefined || patch.quantity_received !== undefined) {
      const received = Math.trunc(
        requireNumber(patch.quantity_received ?? row.quantity_received, 'quantity_received', {
          min: 0,
          max: 100_000_000,
        })!,
      );
      const affected = Math.trunc(
        requireNumber(patch.quantity_affected ?? row.quantity_affected, 'quantity_affected', {
          min: 0,
          max: received,
        })!,
      );
      patch.quantity_received = received;
      patch.quantity_affected = affected;
    }
    if (patch.cost_of_poor_quality !== undefined) {
      patch.cost_of_poor_quality = round2(
        requireNumber(patch.cost_of_poor_quality, 'cost_of_poor_quality', {
          min: 0,
          max: 1_000_000_000,
        })!,
      );
    }
    if (patch.detected_date !== undefined && patch.detected_date !== null) {
      patch.detected_date = this.requireDateString(patch.detected_date, 'detected_date');
    }
    if (patch.receipt_id !== undefined && patch.receipt_id !== null) {
      optionalUuid(patch.receipt_id, 'receipt_id');
    }
    if (patch.inspection_id !== undefined && patch.inspection_id !== null) {
      optionalUuid(patch.inspection_id, 'inspection_id');
    }
    if (patch.assigned_to !== undefined && patch.assigned_to !== null) {
      optionalUuid(patch.assigned_to, 'assigned_to');
    }
    if (patch.status !== undefined) {
      patch.status = requireEnum(patch.status, 'status', SUPPLIER_NCR_STATUSES);
    }
    const previousStatus = row.status;
    Object.assign(row, patch);
    if (patch.status && patch.status !== previousStatus) {
      if (!NCR_TRANSITIONS[previousStatus].includes(patch.status)) {
        throw new BadRequestException(
          `Cannot move NCR from ${previousStatus} to ${patch.status}`,
        );
      }
      if (patch.status === 'closed' && !row.closed_date) row.closed_date = this.today();
      if (patch.status === 'cancelled') row.closed_date = row.closed_date ?? this.today();
    }
    await this.ncrs.save(row);
    if (patch.status && patch.status !== previousStatus) {
      await this.log(actor, 'sca.ncr.status', 'supplier_ncr', row.id, {
        from: previousStatus,
        to: patch.status,
      });
      await this.emit(actor.organization_id, 'supplier.ncr_status_changed', {
        id: row.id,
        ncr_number: row.ncr_number,
        from: previousStatus,
        to: patch.status,
      });
    }
    await this.log(actor, 'sca.ncr.update', 'supplier_ncr', row.id);
    return row;
  }

  async transitionNcr(
    actor: ScaActor,
    id: string,
    status: SupplierNcrStatus,
    body: LooseBody = {},
  ) {
    const row = await this.ncrOrFail(actor.organization_id, id);
    const previousStatus = row.status;
    const next = requireEnum(status, 'status', SUPPLIER_NCR_STATUSES);
    if (!NCR_TRANSITIONS[row.status].includes(next)) {
      throw new BadRequestException(`Cannot move NCR from ${row.status} to ${next}`);
    }
    if (next === 'closed') {
      await this.assertNcrClosable(actor.organization_id, row);
    }
    row.status = next;
    if (next === 'closed' || next === 'cancelled') {
      row.closed_date = this.today();
      const notes = requireString(body.notes, 'notes', { max: 2000 });
      if (notes) row.closure_notes = notes;
    }
    await this.ncrs.save(row);
    await this.log(actor, 'sca.ncr.status', 'supplier_ncr', row.id, {
      from: previousStatus,
      to: next,
    });
    await this.emit(actor.organization_id, 'supplier.ncr_status_changed', {
      id: row.id,
      ncr_number: row.ncr_number,
      to: next,
    });
    return row;
  }

  /**
   * An NCR can only close once every SCAR raised against it is closed and its
   * containment is verified; otherwise the defect could reappear downstream.
   */
  private async assertNcrClosable(org: string, ncr: SupplierNcr): Promise<void> {
    const openScars = await this.correctiveActions
      .createQueryBuilder('c')
      .where('c.organization_id = :organizationId', { organizationId: org })
      .andWhere('c.ncr_id = :ncrId', { ncrId: ncr.id })
      .andWhere('c.status NOT IN (:...terminal)', {
        terminal: ['closed'] as CorrectiveActionStatus[],
      })
      .getCount();
    if (openScars > 0) {
      throw new ConflictException(
        'Close every corrective action for this NCR before closing it',
      );
    }
    const containment = await this.containments.findOne({
      where: { organization_id: org, ncr_id: ncr.id },
    });
    if (containment && !['verified', 'cancelled'].includes(containment.status)) {
      throw new ConflictException(
        'Verify the containment action before closing the NCR',
      );
    }
  }

  async closeNcr(actor: ScaActor, id: string, body: LooseBody = {}) {
    const row = await this.ncrOrFail(actor.organization_id, id);
    if (row.status === 'closed') throw new BadRequestException('NCR is already closed');
    if (row.status === 'cancelled') {
      throw new BadRequestException('A cancelled NCR cannot be closed');
    }
    await this.assertNcrClosable(actor.organization_id, row);
    row.status = 'closed';
    row.closed_date = this.today();
    row.closure_notes = requireString(body.closure_notes, 'closure_notes', { max: 2000 }) ?? '';
    await this.ncrs.save(row);
    await this.log(actor, 'sca.ncr.close', 'supplier_ncr', row.id, {
      ncr_number: row.ncr_number,
    });
    await this.emit(actor.organization_id, 'supplier.ncr_closed', {
      id: row.id,
      ncr_number: row.ncr_number,
      supplier_id: row.supplier_id,
      severity: row.severity,
    });
    return row;
  }

  // ------------------------------------------------------------- containments

  listContainments(
    org: string,
    filters: {
      ncrId?: string;
      status?: ContainmentStatus;
      supplierId?: string;
    } = {},
  ) {
    const query = this.containments
      .createQueryBuilder('c')
      .where('c.organization_id = :organizationId', { organizationId: org });
    if (filters.ncrId) {
      requireUuid(filters.ncrId, 'ncr_id');
      query.andWhere('c.ncr_id = :ncrId', { ncrId: filters.ncrId });
    }
    if (filters.status) query.andWhere('c.status = :status', { status: filters.status });
    if (filters.supplierId) {
      requireUuid(filters.supplierId, 'supplier_id');
      query.andWhere('c.supplier_id = :supplierId', { supplierId: filters.supplierId });
    }
    return query
      .orderBy('c.due_date', 'ASC')
      .addOrderBy('c.created_at', 'DESC')
      .take(MAX_ROWS)
      .getMany();
  }

  async openContainment(actor: ScaActor, ncrId: string, body: LooseBody) {
    const ncr = await this.ncrOrFail(actor.organization_id, ncrId);
    if (['closed', 'cancelled'].includes(ncr.status)) {
      throw new BadRequestException(`Cannot contain a ${ncr.status} NCR`);
    }
    const existing = await this.containments.findOne({
      where: { organization_id: actor.organization_id, ncr_id: ncrId },
    });
    if (existing) {
      throw new ConflictException(
        'A containment action already exists for this NCR; update it instead',
      );
    }
    const hasAnyAction =
      body.sort_at_supplier === true ||
      body.sort_in_house === true ||
      body.hundred_percent_inspection === true ||
      body.certificate_of_conformance === true;
    if (!hasAnyAction) {
      throw new BadRequestException(
        'A containment needs at least one of sort_at_supplier, sort_in_house, hundred_percent_inspection or certificate_of_conformance',
      );
    }
    const dueDate = body.due_date
      ? this.requireDateString(body.due_date, 'due_date')
      : responseDueDate(
          ncr.detected_date ?? this.today(),
          DEFAULT_CONTAINMENT_DUE_DAYS,
        );

    const row = await this.dataSource.transaction(async (manager) => {
      const created = await manager.save(
        manager.create(ContainmentAction, {
          organization_id: actor.organization_id,
          containment_number: await this.nextNumber(
            this.containments,
            actor.organization_id,
            'containment_number',
            'CON',
          ),
          ncr_id: ncr.id,
          supplier_id: ncr.supplier_id,
          supplier_name: ncr.supplier_name,
          sort_at_supplier: body.sort_at_supplier === true,
          sort_in_house: body.sort_in_house === true,
          hundred_percent_inspection: body.hundred_percent_inspection === true,
          certificate_of_conformance: body.certificate_of_conformance === true,
          sorted_qty: Math.trunc(
            requireNumber(body.sorted_qty, 'sorted_qty', { min: 0, max: 100_000_000 }) ?? 0,
          ),
          defective_qty: Math.trunc(
            requireNumber(body.defective_qty, 'defective_qty', { min: 0, max: 100_000_000 }) ?? 0,
          ),
          due_date: dueDate,
          completed_date: null,
          status: 'open' as ContainmentStatus,
          notes: requireString(body.notes, 'notes', { max: 2000 }) ?? '',
          created_by: actor.id,
        }),
      );
      ncr.status = 'containment';
      await manager.save(ncr);
      return created;
    });
    await this.log(actor, 'sca.containment.create', 'sq_containment', row.id, {
      ncr_id: ncr.id,
    });
    await this.emit(actor.organization_id, 'supplier.containment_opened', {
      id: row.id,
      containment_number: row.containment_number,
      ncr_id: ncr.id,
    });
    return row;
  }

  async updateContainment(actor: ScaActor, id: string, body: LooseBody) {
    const row = await this.containmentOrFail(actor.organization_id, id);
    const whitelist = [
      'sort_at_supplier',
      'sort_in_house',
      'hundred_percent_inspection',
      'certificate_of_conformance',
      'sorted_qty',
      'defective_qty',
      'due_date',
      'completed_date',
      'notes',
      'status',
    ] as const;
    const patch = pickDefined<ContainmentAction>(body, whitelist);
    if (patch.due_date !== undefined && patch.due_date !== null) {
      patch.due_date = this.requireDateString(patch.due_date, 'due_date');
    }
    if (patch.completed_date !== undefined && patch.completed_date !== null) {
      patch.completed_date = this.requireDateString(patch.completed_date, 'completed_date');
    }
    const previousStatus = row.status;
    if (patch.status !== undefined) {
      patch.status = requireEnum(patch.status, 'status', CONTAINMENT_STATUSES);
      if (!CONTAINMENT_TRANSITIONS[previousStatus].includes(patch.status)) {
        throw new BadRequestException(
          `Cannot move containment from ${previousStatus} to ${patch.status}`,
        );
      }
      if (patch.status === 'complete' && !row.completed_date) {
        row.completed_date = this.today();
      }
    }
    const sorted =
      patch.sorted_qty !== undefined
        ? Math.trunc(requireNumber(patch.sorted_qty, 'sorted_qty', { min: 0 })!)
        : Math.trunc(Number(row.sorted_qty) || 0);
    const defective =
      patch.defective_qty !== undefined
        ? Math.trunc(requireNumber(patch.defective_qty, 'defective_qty', { min: 0 })!)
        : Math.trunc(Number(row.defective_qty) || 0);
    if (defective > sorted) {
      throw new BadRequestException('defective_qty cannot exceed sorted_qty');
    }
    Object.assign(row, patch);
    if (
      sorted > 0 &&
      !['complete', 'verified', 'cancelled'].includes(previousStatus) &&
      row.status === 'open'
    ) {
      row.status = 'in_progress';
    }
    await this.containments.save(row);
    await this.log(actor, 'sca.containment.update', 'sq_containment', row.id);
    if (row.status !== previousStatus) {
      await this.emit(actor.organization_id, 'supplier.containment_updated', {
        id: row.id,
        containment_number: row.containment_number,
        status: row.status,
      });
    }
    return row;
  }

  async completeContainment(actor: ScaActor, id: string, body: LooseBody = {}) {
    const row = await this.containmentOrFail(actor.organization_id, id);
    if (!CONTAINMENT_TRANSITIONS[row.status].includes('complete')) {
      throw new BadRequestException(`Cannot complete a ${row.status} containment`);
    }
    if (Math.trunc(Number(row.sorted_qty) || 0) <= 0) {
      throw new BadRequestException(
        'Record sorted_qty before completing the containment',
      );
    }
    const sortedQty = Math.trunc(Number(row.sorted_qty) || 0);
    row.defective_qty = Math.min(
      sortedQty,
      Math.trunc(
        requireNumber(body.defective_qty, 'defective_qty', {
          min: 0,
          max: sortedQty,
        }) ?? Number(row.defective_qty),
      ),
    );
    row.completed_date = this.today();
    row.status = 'complete';
    await this.containments.save(row);
    await this.log(actor, 'sca.containment.complete', 'sq_containment', row.id, {
      sorted_qty: sortedQty,
      defective_qty: row.defective_qty,
    });
    await this.emit(actor.organization_id, 'supplier.containment_completed', {
      id: row.id,
      containment_number: row.containment_number,
      ncr_id: row.ncr_id,
      effectiveness_pct: containmentEffectiveness(
        row.defective_qty,
        sortedQty,
      ),
    });
    return row;
  }

  async verifyContainment(actor: ScaActor, id: string, body: LooseBody = {}) {
    const row = await this.containmentOrFail(actor.organization_id, id);
    if (!CONTAINMENT_TRANSITIONS[row.status].includes('verified')) {
      throw new BadRequestException('Only a completed containment can be verified');
    }
    row.status = 'verified';
    const notes = requireString(body.notes, 'notes', { max: 2000 });
    if (notes) row.notes = notes;
    await this.containments.save(row);
    await this.log(actor, 'sca.containment.verify', 'sq_containment', row.id, {
      coverage_pct: containmentCoveragePct(
        row.sorted_qty,
        row.defective_qty + row.sorted_qty,
      ),
    });
    await this.emit(actor.organization_id, 'supplier.containment_verified', {
      id: row.id,
      containment_number: row.containment_number,
    });
    return row;
  }

  // ------------------------------------------------- corrective actions (SCAR)

  listCorrectiveActions(
    org: string,
    filters: {
      status?: CorrectiveActionStatus;
      supplierId?: string;
      ncrId?: string;
      overdue?: string;
      q?: string;
    } = {},
  ) {
    const query = this.correctiveActions
      .createQueryBuilder('c')
      .where('c.organization_id = :organizationId', { organizationId: org });
    if (filters.status) query.andWhere('c.status = :status', { status: filters.status });
    if (filters.supplierId) {
      requireUuid(filters.supplierId, 'supplier_id');
      query.andWhere('c.supplier_id = :supplierId', { supplierId: filters.supplierId });
    }
    if (filters.ncrId) {
      requireUuid(filters.ncrId, 'ncr_id');
      query.andWhere('c.ncr_id = :ncrId', { ncrId: filters.ncrId });
    }
    if (filters.q) {
      const like = `%${filters.q.trim()}%`;
      query.andWhere(
        '(c.scar_number ILIKE :like OR c.supplier_name ILIKE :like OR c.d2_problem_description ILIKE :like)',
        { like },
      );
    }
    if (filters.overdue !== undefined && requireBoolean(filters.overdue, false)) {
      query
        .andWhere('c.status NOT IN (:...terminal)', {
          terminal: ['closed'] as CorrectiveActionStatus[],
        })
        .andWhere('c.due_date < :today', { today: this.today() });
    }
    return query
      .orderBy('c.due_date', 'ASC')
      .addOrderBy('c.created_at', 'DESC')
      .take(MAX_ROWS)
      .getMany();
  }

  getCorrectiveAction(org: string, id: string) {
    return this.scarOrFail(org, id);
  }

  async issueScar(actor: ScaActor, ncrId: string, body: LooseBody) {
    const ncr = await this.ncrOrFail(actor.organization_id, ncrId);
    if (['closed', 'cancelled'].includes(ncr.status)) {
      throw new BadRequestException(`Cannot issue a SCAR against a ${ncr.status} NCR`);
    }
    const existing = await this.correctiveActions.findOne({
      where: { organization_id: actor.organization_id, ncr_id: ncrId },
    });
    if (existing) {
      throw new ConflictException('A corrective action already exists for this NCR');
    }
    const containment = await this.containments.findOne({
      where: { organization_id: actor.organization_id, ncr_id: ncrId },
    });
    if (!containment) {
      throw new ConflictException(
        'Open a containment action for the NCR before issuing a SCAR',
      );
    }
    const responseDueDays = Math.trunc(
      requireNumber(body.response_due_days, 'response_due_days', {
        min: 1,
        max: 90,
      }) ?? DEFAULT_RESPONSE_DUE_DAYS,
    );
    const issuedDate = this.today();
    const dueDate = body.due_date
      ? this.requireDateString(body.due_date, 'due_date')
      : responseDueDate(issuedDate, responseDueDays);

    const row = await this.dataSource.transaction(async (manager) => {
      const created = await manager.save(
        manager.create(CorrectiveAction, {
          organization_id: actor.organization_id,
          scar_number: await this.nextNumber(
            this.correctiveActions,
            actor.organization_id,
            'scar_number',
            'SCAR',
          ),
          ncr_id: ncr.id,
          supplier_id: ncr.supplier_id,
          supplier_name: ncr.supplier_name,
          d1_team: requireString(body.d1_team, 'd1_team', { max: 4000 }) ?? '',
          d2_problem_description:
            requireString(body.d2_problem_description, 'd2_problem_description', {
              max: 4000,
            }) ?? ncr.description,
          d3_containment_id: containment.id,
          d4_root_cause: '',
          d5_planned_corrective_action: '',
          d6_implemented_date: null,
          d7_prevention: '',
          d8_closure_validation: '',
          issued_date: issuedDate,
          due_date: dueDate,
          response_due_days: responseDueDays,
          status: 'issued' as CorrectiveActionStatus,
          responded_at: null,
          sqe_review_date: null,
          approved_date: null,
          verification_method: null,
          effectiveness_score: 0,
          verified_date: null,
          closed_date: null,
          escalated_date: null,
          escalation_reason: '',
          assigned_to: null,
          assigned_name: '',
          notes: requireString(body.notes, 'notes', { max: 4000 }) ?? '',
          created_by: actor.id,
        }),
      );
      ncr.status = 'scar_issued';
      await manager.save(ncr);
      return created;
    });
    await this.log(actor, 'sca.scar.create', 'sq_corrective_action', row.id, {
      ncr_id: ncr.id,
      due_date: row.due_date,
    });
    await this.emit(actor.organization_id, 'supplier.scar_issued', {
      id: row.id,
      scar_number: row.scar_number,
      ncr_id: ncr.id,
      supplier_id: row.supplier_id,
      due_date: row.due_date,
    });
    return row;
  }

  async updateCorrectiveAction(actor: ScaActor, id: string, body: LooseBody) {
    const row = await this.scarOrFail(actor.organization_id, id);
    const whitelist = [
      'd1_team',
      'd2_problem_description',
      'd3_containment_id',
      'd4_root_cause',
      'd5_planned_corrective_action',
      'd6_implemented_date',
      'd7_prevention',
      'd8_closure_validation',
      'due_date',
      'response_due_days',
      'assigned_to',
      'assigned_name',
      'notes',
      'status',
    ] as const;
    const patch = pickDefined<CorrectiveAction>(body, whitelist);
    if (patch.d3_containment_id !== undefined && patch.d3_containment_id !== null) {
      requireUuid(patch.d3_containment_id, 'd3_containment_id');
      const containment = await this.containmentOrFail(
        actor.organization_id,
        patch.d3_containment_id,
      );
      if (containment.ncr_id !== row.ncr_id) {
        throw new BadRequestException(
          'The containment action must belong to the same NCR as the SCAR',
        );
      }
    }
    if (patch.d6_implemented_date !== undefined && patch.d6_implemented_date !== null) {
      patch.d6_implemented_date = this.requireDateString(
        patch.d6_implemented_date,
        'd6_implemented_date',
      );
    }
    if (patch.due_date !== undefined && patch.due_date !== null) {
      patch.due_date = this.requireDateString(patch.due_date, 'due_date');
    }
    if (patch.response_due_days !== undefined) {
      patch.response_due_days = Math.trunc(
        requireNumber(patch.response_due_days, 'response_due_days', {
          min: 1,
          max: 90,
        })!,
      );
    }
    if (patch.assigned_to !== undefined && patch.assigned_to !== null) {
      optionalUuid(patch.assigned_to, 'assigned_to');
    }
    const previousStatus = row.status;
    if (patch.status !== undefined) {
      patch.status = requireEnum(patch.status, 'status', CORRECTIVE_ACTION_STATUSES);
      if (!CA_TRANSITIONS[previousStatus].includes(patch.status)) {
        throw new BadRequestException(
          `Cannot move corrective action from ${previousStatus} to ${patch.status}`,
        );
      }
      if (patch.status === 'approved' && !row.approved_date) row.approved_date = this.today();
      if (patch.status === 'closed') row.closed_date = this.today();
      if (patch.status === 'escalated') row.escalated_date = this.today();
    }
    Object.assign(row, patch);
    if (patch.status && patch.status !== previousStatus && patch.status === 'closed') {
      await this.syncNcrAfterScarClosure(actor, row);
    }
    await this.correctiveActions.save(row);
    if (patch.status && patch.status !== previousStatus) {
      await this.log(actor, 'sca.scar.status', 'sq_corrective_action', row.id, {
        from: previousStatus,
        to: patch.status,
      });
      await this.emit(actor.organization_id, 'supplier.scar_status_changed', {
        id: row.id,
        scar_number: row.scar_number,
        from: previousStatus,
        to: patch.status,
      });
    }
    await this.log(actor, 'sca.scar.update', 'sq_corrective_action', row.id);
    return row;
  }

  async respondScar(actor: ScaActor, id: string, body: LooseBody) {
    const row = await this.scarOrFail(actor.organization_id, id);
    if (!['issued', 'overdue'].includes(row.status)) {
      throw new BadRequestException(
        `A corrective action in ${row.status} cannot accept a supplier response`,
      );
    }
    requireFields(body, ['d4_root_cause', 'd5_planned_corrective_action', 'd7_prevention']);
    const respondedAt = new Date();
    const priorStatus = row.status;
    row.d4_root_cause = requireString(body.d4_root_cause, 'd4_root_cause', {
      required: true,
      max: 4000,
    })!;
    row.d5_planned_corrective_action = requireString(
      body.d5_planned_corrective_action,
      'd5_planned_corrective_action',
      { required: true, max: 4000 },
    )!;
    row.d7_prevention = requireString(body.d7_prevention, 'd7_prevention', {
      required: true,
      max: 4000,
    })!;
    if (body.d1_team !== undefined) {
      row.d1_team = requireString(body.d1_team, 'd1_team', { max: 4000 }) ?? row.d1_team;
    }
    if (body.d2_problem_description !== undefined) {
      row.d2_problem_description =
        requireString(body.d2_problem_description, 'd2_problem_description', {
          max: 4000,
        }) ?? row.d2_problem_description;
    }
    row.responded_at = respondedAt;
    const hours = responseTimeHours(
      `${row.issued_date}T00:00:00.000Z`,
      respondedAt.toISOString(),
    );
    const overdue = overdueFlag(row.due_date, this.today());
    row.status = overdue ? 'overdue' : 'supplier_response';
    if (overdue && priorStatus !== 'overdue') {
      row.escalation_reason = `Supplier responded ${round2(hours)}h after issue, past the ${row.due_date} due date`;
    }
    await this.correctiveActions.save(row);

    const ncr = await this.ncrs.findOne({
      where: { id: row.ncr_id, organization_id: actor.organization_id },
    });
    if (ncr && ncr.status === 'scar_issued') {
      ncr.status = 'supplier_response';
      await this.ncrs.save(ncr);
    }
    await this.log(actor, 'sca.scar.respond', 'sq_corrective_action', row.id, {
      response_hours: hours,
      overdue,
    });
    await this.emit(actor.organization_id, 'supplier.scar_responded', {
      id: row.id,
      scar_number: row.scar_number,
      response_hours: hours,
      overdue,
    });
    return row;
  }

  async reviewScar(actor: ScaActor, id: string, body: LooseBody = {}) {
    const row = await this.scarOrFail(actor.organization_id, id);
    if (row.status !== 'supplier_response' && row.status !== 'overdue') {
      throw new BadRequestException(
        `A corrective action in ${row.status} cannot be reviewed; the supplier response is required first`,
      );
    }
    row.status = 'sqe_review';
    row.sqe_review_date = this.today();
    const notes = requireString(body.notes, 'notes', { max: 4000 });
    if (notes) row.notes = notes;
    await this.correctiveActions.save(row);

    const ncr = await this.ncrs.findOne({
      where: { id: row.ncr_id, organization_id: actor.organization_id },
    });
    if (ncr && ncr.status === 'supplier_response') {
      ncr.status = 'verification';
      await this.ncrs.save(ncr);
    }
    await this.log(actor, 'sca.scar.review', 'sq_corrective_action', row.id, {
      response_hours: responseTimeHours(
        `${row.issued_date}T00:00:00.000Z`,
        row.responded_at ? new Date(row.responded_at).toISOString() : '',
      ),
    });
    await this.emit(actor.organization_id, 'supplier.scar_reviewed', {
      id: row.id,
      scar_number: row.scar_number,
    });
    return row;
  }

  async approveScar(actor: ScaActor, id: string, body: LooseBody = {}) {
    const row = await this.scarOrFail(actor.organization_id, id);
    if (row.status !== 'sqe_review') {
      throw new BadRequestException(
        `Only a corrective action under SQE review can be approved, not ${row.status}`,
      );
    }
    if (!row.d5_planned_corrective_action || !row.d5_planned_corrective_action.trim()) {
      throw new BadRequestException(
        'A planned corrective action (D5) must be recorded before approval',
      );
    }
    row.status = 'approved';
    row.approved_date = this.today();
    const notes = requireString(body.notes, 'notes', { max: 4000 });
    if (notes) row.notes = notes;
    await this.correctiveActions.save(row);
    await this.log(actor, 'sca.scar.approve', 'sq_corrective_action', row.id, {
      approved_date: row.approved_date,
    });
    await this.emit(actor.organization_id, 'supplier.scar_approved', {
      id: row.id,
      scar_number: row.scar_number,
    });
    return row;
  }

  async escalateScar(actor: ScaActor, id: string, body: LooseBody = {}) {
    const row = await this.scarOrFail(actor.organization_id, id);
    if (row.status === 'closed') {
      throw new BadRequestException('A closed corrective action cannot be escalated');
    }
    if (row.status === 'escalated') {
      throw new BadRequestException('Corrective action is already escalated');
    }
    const reason = requireString(body.reason, 'reason', { max: 4000 });
    if (!reason && !overdueFlag(row.due_date, this.today())) {
      throw new BadRequestException(
        'Provide an escalation reason, or wait until the response is overdue',
      );
    }
    row.status = 'escalated';
    row.escalated_date = this.today();
    row.escalation_reason =
      reason ??
      `Supplier response overdue since ${row.due_date} (${this.daysBetween(row.due_date, this.today())} days)`;
    await this.correctiveActions.save(row);
    await this.log(actor, 'sca.scar.escalate', 'sq_corrective_action', row.id, {
      reason: row.escalation_reason,
    });
    await this.emit(actor.organization_id, 'supplier.scar_escalated', {
      id: row.id,
      scar_number: row.scar_number,
      reason: row.escalation_reason,
    });
    return row;
  }

  async verifyScar(actor: ScaActor, id: string, body: LooseBody) {
    const row = await this.scarOrFail(actor.organization_id, id);
    if (row.status !== 'approved') {
      throw new BadRequestException(
        'Only an approved corrective action can be verified',
      );
    }
    const method = requireEnum(
      body.verification_method,
      'verification_method',
      VERIFICATION_METHODS,
    ) as VerificationMethod;
    const effectiveness = requireNumber(
      body.effectiveness_score,
      'effectiveness_score',
      { required: true, min: 0, max: 100 },
    )!;
    const containment = row.d3_containment_id
      ? await this.containmentOrFail(actor.organization_id, row.d3_containment_id)
      : null;
    row.verification_method = method;
    row.effectiveness_score = round2(effectiveness);
    row.verified_date = this.today();
    row.status = 'verification';
    if (body.d6_implemented_date !== undefined) {
      row.d6_implemented_date = this.requireDateString(
        body.d6_implemented_date,
        'd6_implemented_date',
      );
    }
    if (body.d8_closure_validation !== undefined) {
      row.d8_closure_validation =
        requireString(body.d8_closure_validation, 'd8_closure_validation', {
          max: 4000,
        }) ?? row.d8_closure_validation;
    }
    await this.dataSource.transaction(async (manager) => {
      await manager.save(row);
      if (containment && containment.status === 'complete') {
        containment.status = 'verified';
        await manager.save(containment);
      }
      const ncr = await manager.findOne(SupplierNcr, {
        where: { id: row.ncr_id, organization_id: actor.organization_id },
      });
      if (ncr && ncr.status !== 'closed' && ncr.status !== 'cancelled') {
        ncr.status = 'verification';
        await manager.save(ncr);
      }
    });
    await this.log(actor, 'sca.scar.verify', 'sq_corrective_action', row.id, {
      verification_method: method,
      effectiveness_score: row.effectiveness_score,
    });
    await this.emit(actor.organization_id, 'supplier.scar_verified', {
      id: row.id,
      scar_number: row.scar_number,
      verification_method: method,
      effectiveness_score: row.effectiveness_score,
    });
    return row;
  }

  async closeScar(actor: ScaActor, id: string, body: LooseBody = {}) {
    const row = await this.scarOrFail(actor.organization_id, id);
    if (row.status === 'closed') throw new BadRequestException('Corrective action is closed');
    if (row.status !== 'verification') {
      throw new BadRequestException(
        'Only a verified corrective action can be closed',
      );
    }
    row.d8_closure_validation = requireString(
      body.d8_closure_validation,
      'd8_closure_validation',
      { max: 4000 },
    ) ?? row.d8_closure_validation;
    row.status = 'closed';
    row.closed_date = this.today();
    const cycleTime = scarCycleTimeDays(row.issued_date, row.closed_date);
    await this.dataSource.transaction(async (manager) => {
      await manager.save(row);
      const ncr = await manager.findOne(SupplierNcr, {
        where: { id: row.ncr_id, organization_id: actor.organization_id },
      });
      if (ncr && !['closed', 'cancelled'].includes(ncr.status)) {
        await this.assertNcrClosable(actor.organization_id, ncr);
        ncr.status = 'closed';
        ncr.closed_date = this.today();
        const notes = requireString(body.closure_notes, 'closure_notes', { max: 2000 });
        if (notes) ncr.closure_notes = notes;
        await manager.save(ncr);
      }
    });
    await this.log(actor, 'sca.scar.close', 'sq_corrective_action', row.id, {
      cycle_time_days: cycleTime,
      effectiveness_score: Number(row.effectiveness_score) || 0,
    });
    await this.emit(actor.organization_id, 'supplier.scar_closed', {
      id: row.id,
      scar_number: row.scar_number,
      ncr_id: row.ncr_id,
      cycle_time_days: cycleTime,
      effectiveness_score: Number(row.effectiveness_score) || 0,
    });
    return row;
  }

  /**
   * Once a SCAR closes the linked NCR moves to verification or closed so the
   * supplier record never lags behind the corrective action.
   */
  private async syncNcrAfterScarClosure(
    actor: ScaActor,
    scar: CorrectiveAction,
  ): Promise<void> {
    try {
      const ncr = await this.ncrs.findOne({
        where: { id: scar.ncr_id, organization_id: actor.organization_id },
      });
      if (!ncr || ['closed', 'cancelled'].includes(ncr.status)) return;
      if (ncr.status === 'verification') {
        ncr.status = 'closed';
        ncr.closed_date = this.today();
      } else {
        ncr.status = 'verification';
      }
      await this.ncrs.save(ncr);
    } catch (error) {
      this.logger.warn(`SCA NCR sync failed: ${String(error)}`);
    }
  }

  // ------------------------------------------------------------------ tasks

  listTasks(org: string, scarId: string) {
    requireUuid(scarId, 'corrective_action_id');
    return this.tasks.find({
      where: { organization_id: org, scar_id: scarId },
      order: { sort_order: 'ASC', created_at: 'ASC' },
      take: MAX_ROWS,
    });
  }

  async createTask(actor: ScaActor, scarId: string, body: LooseBody) {
    const scar = await this.scarOrFail(actor.organization_id, scarId);
    requireFields(body, ['milestone', 'title', 'due_date']);
    const milestone = requireEnum(body.milestone, 'milestone', SCA_MILESTONES) as ScaMilestone;
    const dueDate = this.requireDateString(body.due_date, 'due_date');
    const row = await this.dataSource.transaction(async (manager) => {
      const existing = await manager.count(ScaTask, {
        where: {
          organization_id: actor.organization_id,
          scar_id: scar.id,
          milestone,
        },
      });
      const created = await manager.save(
        manager.create(ScaTask, {
          organization_id: actor.organization_id,
          task_number: await this.nextNumber(
            this.tasks,
            actor.organization_id,
            'task_number',
            'TSK',
          ),
          scar_id: scar.id,
          ncr_id: scar.ncr_id,
          milestone,
          title: requireString(body.title, 'title', { required: true, max: 240 })!,
          description: requireString(body.description, 'description', { max: 4000 }) ?? '',
          assigned_to: null,
          assigned_name: '',
          due_date: dueDate,
          status: 'pending' as ScaTaskStatus,
          sort_order: existing + 1,
          completed_date: null,
          completion_notes: '',
          created_by: actor.id,
        }),
      );
      return created;
    });
    await this.log(actor, 'sca.task.create', 'sq_sca_task', row.id, {
      milestone,
      scar_id: scar.id,
    });
    await this.emit(actor.organization_id, 'supplier.sca_task_created', {
      id: row.id,
      task_number: row.task_number,
      scar_number: scar.scar_number,
      milestone,
    });
    return row;
  }

  async updateTask(actor: ScaActor, id: string, body: LooseBody) {
    const row = await this.taskOrFail(actor.organization_id, id);
    const whitelist = [
      'milestone',
      'title',
      'description',
      'due_date',
      'assigned_to',
      'assigned_name',
      'sort_order',
      'status',
      'completion_notes',
    ] as const;
    const patch = pickDefined<ScaTask>(body, whitelist);
    if (patch.milestone !== undefined) {
      patch.milestone = requireEnum(patch.milestone, 'milestone', SCA_MILESTONES);
    }
    if (patch.due_date !== undefined && patch.due_date !== null) {
      patch.due_date = this.requireDateString(patch.due_date, 'due_date');
    }
    if (patch.assigned_to !== undefined && patch.assigned_to !== null) {
      optionalUuid(patch.assigned_to, 'assigned_to');
    }
    if (patch.sort_order !== undefined) {
      patch.sort_order = Math.trunc(
        requireNumber(patch.sort_order, 'sort_order', { min: 0, max: 999 })!,
      );
    }
    const previousStatus = row.status;
    if (patch.status !== undefined) {
      patch.status = requireEnum(patch.status, 'status', SCA_TASK_STATUSES);
      if (!TASK_TRANSITIONS[previousStatus].includes(patch.status)) {
        throw new BadRequestException(
          `Cannot move SCA task from ${previousStatus} to ${patch.status}`,
        );
      }
      if (patch.status === 'complete' && !row.completed_date) {
        row.completed_date = this.today();
      }
      if (patch.status !== 'complete') row.completed_date = null;
    }
    Object.assign(row, patch);
    if (patch.status === undefined && this.isTaskOverdue(row) && row.status !== 'late') {
      row.status = 'late';
    }
    await this.tasks.save(row);
    if (patch.status && patch.status !== previousStatus) {
      await this.log(actor, 'sca.task.status', 'sq_sca_task', row.id, {
        from: previousStatus,
        to: patch.status,
      });
    }
    await this.log(actor, 'sca.task.update', 'sq_sca_task', row.id);
    return row;
  }

  async completeTask(actor: ScaActor, id: string, body: LooseBody = {}) {
    const row = await this.taskOrFail(actor.organization_id, id);
    if (row.status === 'complete') throw new BadRequestException('Task is already complete');
    if (!TASK_TRANSITIONS[row.status].includes('complete')) {
      throw new BadRequestException(`Cannot move SCA task from ${row.status} to complete`);
    }
    row.status = 'complete';
    row.completed_date = this.today();
    row.completion_notes =
      requireString(body.completion_notes, 'completion_notes', { max: 4000 }) ??
      row.completion_notes;
    await this.tasks.save(row);
    await this.log(actor, 'sca.task.complete', 'sq_sca_task', row.id, {
      milestone: row.milestone,
    });
    await this.emit(actor.organization_id, 'supplier.sca_task_completed', {
      id: row.id,
      task_number: row.task_number,
      scar_id: row.scar_id,
      milestone: row.milestone,
    });
    return row;
  }

  // ------------------------------------------------------ quality agreements

  async listQualityAgreements(
    org: string,
    filters: {
      status?: QualityAgreementStatus;
      supplierId?: string;
      expiringWithinDays?: string;
      q?: string;
    } = {},
  ) {
    if (filters.supplierId) requireUuid(filters.supplierId, 'supplier_id');
    if (filters.expiringWithinDays !== undefined) {
      parseBoundedInt(filters.expiringWithinDays, 90, 0, 3650);
    }
    if (filters.status !== undefined) {
      requireEnum(filters.status, 'status', QUALITY_AGREEMENT_STATUSES);
    }
    const rows = await this.agreements.find({
      where: { organization_id: org },
      order: { expiry_date: 'ASC', created_at: 'DESC' },
      take: MAX_ROWS,
    });
    const needle = filters.q ? filters.q.trim().toLowerCase() : '';
    const window = filters.expiringWithinDays
      ? parseBoundedInt(filters.expiringWithinDays, 90, 0, 3650)
      : null;
    return rows
      .filter((row) =>
        filters.supplierId ? row.supplier_id === filters.supplierId : true,
      )
      .filter((row) =>
        needle
          ? row.agreement_number.toLowerCase().includes(needle) ||
            row.supplier_name.toLowerCase().includes(needle) ||
            row.scope_of_supply.toLowerCase().includes(needle)
          : true,
      )
      .filter((row) =>
        window !== null
          ? renewalWindow(row.expiry_date, window, this.today()).expiring
          : true,
      )
      .filter((row) => (filters.status ? row.status === filters.status : true))
      .map((row) => this.decorateAgreement(row));
  }

  private decorateAgreement(row: QualityAgreement) {
    const window = renewalWindow(row.expiry_date, row.renewal_notice_days, this.today());
    return {
      ...row,
      expiry_days_remaining: window.days_remaining,
      expiring: window.expiring,
      expired: window.expired,
      renewal_reminder: window.renewal_reminder,
    };
  }

  getQualityAgreement(org: string, id: string) {
    return this.agreementOrFail(org, id);
  }

  async createQualityAgreement(actor: ScaActor, body: LooseBody) {
    requireFields(body, ['supplier_id', 'effective_date']);
    requireUuid(body.supplier_id, 'supplier_id');
    const effectiveDate = this.requireDateString(body.effective_date, 'effective_date');
    const expiryDate = body.expiry_date
      ? this.requireDateString(body.expiry_date, 'expiry_date')
      : null;
    if (expiryDate && this.daysBetween(effectiveDate, expiryDate) < 0) {
      throw new BadRequestException('expiry_date must be on or after effective_date');
    }
    const ppapLevel = Math.trunc(
      requireNumber(body.ppap_level, 'ppap_level', { min: 0, max: 5 }) ?? 0,
    );
    const auditFrequency = Math.trunc(
      requireNumber(body.audit_frequency_months, 'audit_frequency_months', {
        min: 1,
        max: 60,
      }) ?? DEFAULT_AUDIT_FREQUENCY_MONTHS,
    );
    const renewalNoticeDays = Math.trunc(
      requireNumber(body.renewal_notice_days, 'renewal_notice_days', {
        min: 0,
        max: 365,
      }) ?? DEFAULT_RENEWAL_NOTICE_DAYS,
    );
    const requiresIso9001 = body.requires_iso_9001 === undefined
      ? true
      : body.requires_iso_9001 === true;
    const expiryWindow = expiryDate
      ? renewalWindow(expiryDate, renewalNoticeDays, this.today())
      : { expired: false, expiring: false, renewal_reminder: false };

    const row = await this.dataSource.transaction(async (manager) => {
      return manager.save(
        manager.create(QualityAgreement, {
          organization_id: actor.organization_id,
          agreement_number: await this.nextNumber(
            this.agreements,
            actor.organization_id,
            'agreement_number',
            'QA',
          ),
          supplier_id: body.supplier_id,
          supplier_name: requireString(body.supplier_name, 'supplier_name', { max: 240 }) ?? '',
          scope_of_supply:
            requireString(body.scope_of_supply, 'scope_of_supply', { max: 4000 }) ?? '',
          spec_revisions:
            requireString(body.spec_revisions, 'spec_revisions', { max: 4000 }) ?? '',
          ppap_level: ppapLevel,
          requires_iso_9001: requiresIso9001,
          requires_iatf_16949: body.requires_iatf_16949 === true,
          requires_iso_13485: body.requires_iso_13485 === true,
          certificate_requirements:
            requireString(body.certificate_requirements, 'certificate_requirements', {
              max: 4000,
            }) ?? '',
          audit_frequency_months: auditFrequency,
          effective_date: effectiveDate,
          expiry_date: expiryDate,
          renewal_notice_days: renewalNoticeDays,
          clauses: requireString(body.clauses, 'clauses', { max: 8000 }) ?? '',
          status: 'draft' as QualityAgreementStatus,
          renewal_reminder: expiryWindow.renewal_reminder,
          last_audit_date: body.last_audit_date
            ? this.requireDateString(body.last_audit_date, 'last_audit_date')
            : null,
          notes: requireString(body.notes, 'notes', { max: 4000 }) ?? '',
          created_by: actor.id,
        }),
      );
    });
    await this.log(actor, 'sca.agreement.create', 'sq_quality_agreement', row.id, {
      supplier_id: row.supplier_id,
    });
    await this.emit(actor.organization_id, 'supplier.quality_agreement_created', {
      id: row.id,
      agreement_number: row.agreement_number,
      supplier_id: row.supplier_id,
    });
    return row;
  }

  async updateQualityAgreement(actor: ScaActor, id: string, body: LooseBody) {
    const row = await this.agreementOrFail(actor.organization_id, id);
    const whitelist = [
      'supplier_name',
      'scope_of_supply',
      'spec_revisions',
      'ppap_level',
      'requires_iso_9001',
      'requires_iatf_16949',
      'requires_iso_13485',
      'certificate_requirements',
      'audit_frequency_months',
      'effective_date',
      'expiry_date',
      'renewal_notice_days',
      'clauses',
      'last_audit_date',
      'notes',
      'status',
    ] as const;
    const patch = pickDefined<QualityAgreement>(body, whitelist);
    if (patch.effective_date !== undefined && patch.effective_date !== null) {
      patch.effective_date = this.requireDateString(patch.effective_date, 'effective_date');
    }
    if (patch.expiry_date !== undefined && patch.expiry_date !== null) {
      patch.expiry_date = this.requireDateString(patch.expiry_date, 'expiry_date');
    }
    if (patch.last_audit_date !== undefined && patch.last_audit_date !== null) {
      patch.last_audit_date = this.requireDateString(patch.last_audit_date, 'last_audit_date');
    }
    if (patch.ppap_level !== undefined) {
      patch.ppap_level = Math.trunc(
        requireNumber(patch.ppap_level, 'ppap_level', { min: 0, max: 5 })!,
      );
    }
    if (patch.audit_frequency_months !== undefined) {
      patch.audit_frequency_months = Math.trunc(
        requireNumber(patch.audit_frequency_months, 'audit_frequency_months', {
          min: 1,
          max: 60,
        })!,
      );
    }
    if (patch.renewal_notice_days !== undefined) {
      patch.renewal_notice_days = Math.trunc(
        requireNumber(patch.renewal_notice_days, 'renewal_notice_days', {
          min: 0,
          max: 365,
        })!,
      );
    }
    if (patch.status !== undefined) {
      patch.status = requireEnum(patch.status, 'status', QUALITY_AGREEMENT_STATUSES);
    }
    const previousStatus = row.status;
    Object.assign(row, patch);
    const effectiveDate = row.effective_date;
    const expiryDate = row.expiry_date;
    if (expiryDate && this.daysBetween(effectiveDate, expiryDate) < 0) {
      throw new BadRequestException('expiry_date must be on or after effective_date');
    }
    if (patch.status && patch.status !== previousStatus) {
      if (!QA_TRANSITIONS[previousStatus].includes(patch.status)) {
        throw new BadRequestException(
          `Cannot move agreement from ${previousStatus} to ${patch.status}`,
        );
      }
      if (patch.status === 'active') row.renewal_reminder = false;
    }
    const window = renewalWindow(row.expiry_date, row.renewal_notice_days, this.today());
    row.renewal_reminder = window.renewal_reminder && row.status !== 'draft' && row.status !== 'terminated';
    if (row.status === 'active' && window.expired) row.status = 'expired';
    await this.agreements.save(row);
    await this.log(actor, 'sca.agreement.update', 'sq_quality_agreement', row.id, {
      status: row.status,
    });
    return row;
  }

  async activateQualityAgreement(actor: ScaActor, id: string, body: LooseBody = {}) {
    const row = await this.agreementOrFail(actor.organization_id, id);
    if (row.status === 'terminated') {
      throw new BadRequestException('A terminated agreement cannot be activated');
    }
    if (row.status === 'active') return row;
    if (!QA_TRANSITIONS[row.status].includes('active')) {
      throw new BadRequestException(
        `Cannot move agreement from ${row.status} to active`,
      );
    }
    if (row.expiry_date && overdueFlag(row.expiry_date, this.today())) {
      throw new BadRequestException(
        'Extend the expiry date before activating an expired agreement',
      );
    }
    row.status = 'active';
    row.renewal_reminder = false;
    const lastAudit = this.optionalDateString(body.last_audit_date, 'last_audit_date');
    if (lastAudit) row.last_audit_date = lastAudit;
    await this.agreements.save(row);
    await this.log(actor, 'sca.agreement.activate', 'sq_quality_agreement', row.id);
    await this.emit(actor.organization_id, 'supplier.quality_agreement_activated', {
      id: row.id,
      agreement_number: row.agreement_number,
    });
    return row;
  }

  async terminateQualityAgreement(actor: ScaActor, id: string, body: LooseBody = {}) {
    const row = await this.agreementOrFail(actor.organization_id, id);
    if (row.status === 'terminated') return row;
    if (row.status === 'draft') {
      throw new BadRequestException('A draft agreement can be deleted by cancelling it');
    }
    if (!QA_TRANSITIONS[row.status].includes('terminated')) {
      throw new BadRequestException(
        `Cannot move agreement from ${row.status} to terminated`,
      );
    }
    const reason = requireString(body.reason, 'reason', { max: 2000 });
    row.status = 'terminated';
    row.renewal_reminder = false;
    if (reason) row.notes = reason;
    await this.agreements.save(row);
    await this.log(actor, 'sca.agreement.terminate', 'sq_quality_agreement', row.id);
    await this.emit(actor.organization_id, 'supplier.quality_agreement_terminated', {
      id: row.id,
      agreement_number: row.agreement_number,
    });
    return row;
  }

  /**
   * Recompute the renewal reminder on every agreement whose notice window is
   * still open, expiring lapsed agreements. Returns only the rows that
   * actually changed so a scheduled run stays quiet on a clean book.
   */
  async refreshRenewalFlags(actor: ScaActor) {
    const rows = await this.agreements.find({
      where: { organization_id: actor.organization_id, status: 'active' as QualityAgreementStatus },
      take: MAX_ROWS,
    });
    const changed: Array<Record<string, unknown>> = [];
    await this.dataSource.transaction(async (manager) => {
      for (const row of rows) {
        const window = renewalWindow(row.expiry_date, row.renewal_notice_days, this.today());
        if (window.expired) {
          row.status = 'expired';
          row.renewal_reminder = false;
        } else {
          row.renewal_reminder = window.expiring;
          if (window.expiring && row.status !== 'expiring') row.status = 'expiring';
          if (!window.expiring && row.status === 'expiring') row.status = 'active';
        }
        await manager.save(row);
        changed.push({
          id: row.id,
          agreement_number: row.agreement_number,
          status: row.status,
          renewal_reminder: row.renewal_reminder,
          days_remaining: window.days_remaining,
        });
      }
    });
    await this.log(actor, 'sca.agreement.refresh_renewals', 'sq_quality_agreement', 'bulk', {
      reviewed: rows.length,
      changed: changed.length,
    });
    return {
      reviewed: rows.length,
      within_renewal_window: changed.filter((row) => row.renewal_reminder === true).length,
      expired: changed.filter((row) => row.status === 'expired').length,
      agreements: changed,
    };
  }

  // ------------------------------------------------------------- scorecards

  listScorecards(
    org: string,
    filters: { supplierId?: string; grade?: string; periodStart?: string } = {},
  ) {
    const query = this.scorecards
      .createQueryBuilder('s')
      .where('s.organization_id = :organizationId', { organizationId: org });
    if (filters.supplierId) {
      requireUuid(filters.supplierId, 'supplier_id');
      query.andWhere('s.supplier_id = :supplierId', { supplierId: filters.supplierId });
    }
    if (filters.grade) {
      const grade = requireEnum(filters.grade, 'grade', SCORECARD_GRADES);
      query.andWhere('s.grade = :grade', { grade });
    }
    if (filters.periodStart) {
      query.andWhere('s.period_start = :periodStart', {
        periodStart: this.requireDateString(filters.periodStart, 'period_start'),
      });
    }
    return query
      .orderBy('s.period_start', 'DESC')
      .addOrderBy('s.composite_score', 'DESC')
      .take(MAX_ROWS)
      .getMany();
  }

  getScorecard(org: string, id: string) {
    return this.scorecardOrFail(org, id);
  }

  /** Every scorecard for one supplier, oldest first, for trend rendering. */
  supplierScorecardTrend(org: string, supplierId: string) {
    requireUuid(supplierId, 'supplier_id');
    return this.scorecards.find({
      where: { organization_id: org, supplier_id: supplierId },
      order: { period_start: 'ASC' },
      take: MAX_ROWS,
    });
  }

  /**
   * Compute a scorecard for one supplier and period. Components the caller
   * does not supply are derived from the NCR / SCAR / agreement records for
   * the same window, so the scorecard reflects measured supplier behaviour
   * rather than a hand-typed number.
   */
  async createScorecard(actor: ScaActor, body: LooseBody) {
    requireFields(body, ['supplier_id', 'period_start', 'period_end']);
    requireUuid(body.supplier_id, 'supplier_id');
    const periodStart = this.requireDateString(body.period_start, 'period_start');
    const periodEnd = this.requireDateString(body.period_end, 'period_end');
    if (this.daysBetween(periodStart, periodEnd) < 0) {
      throw new BadRequestException('period_end must be on or after period_start');
    }
    const supplierName =
      requireString(body.supplier_name, 'supplier_name', { max: 240 }) ?? '';

    const ncrs = await this.ncrs
      .createQueryBuilder('n')
      .where('n.organization_id = :organizationId', {
        organizationId: actor.organization_id,
      })
      .andWhere('n.supplier_id = :supplierId', { supplierId: body.supplier_id })
      .andWhere('n.detected_date BETWEEN :start AND :end', {
        start: periodStart,
        end: periodEnd,
      })
      .take(MAX_ROWS)
      .getMany();
    const scars = await this.correctiveActions
      .createQueryBuilder('c')
      .where('c.organization_id = :organizationId', {
        organizationId: actor.organization_id,
      })
      .andWhere('c.supplier_id = :supplierId', { supplierId: body.supplier_id })
      .andWhere('c.issued_date BETWEEN :start AND :end', {
        start: periodStart,
        end: periodEnd,
      })
      .take(MAX_ROWS)
      .getMany();

    const partsReceived = Math.trunc(
      requireNumber(body.parts_received, 'parts_received', { min: 0 }) ??
        ncrs.reduce((sum, row) => sum + (Math.trunc(Number(row.quantity_received) || 0)), 0),
    );
    const partsDefective = Math.trunc(
      requireNumber(body.parts_defective, 'parts_defective', { min: 0 }) ??
        ncrs.reduce((sum, row) => sum + Math.trunc(Number(row.quantity_affected) || 0), 0),
    );
    if (partsDefective > partsReceived) {
      throw new BadRequestException('parts_defective cannot exceed parts_received');
    }
    const ppmValue = ppm(partsDefective, partsReceived);

    const responded = scars.filter((row) => row.responded_at);
    const responseHours = responded.map((row) =>
      responseTimeHours(
        `${row.issued_date}T00:00:00.000Z`,
        new Date(row.responded_at).toISOString(),
      ),
    );
    const avgResponseHours = responseHours.length
      ? round2(responseHours.reduce((sum, value) => sum + value, 0) / responseHours.length)
      : 0;
    const withinSla = responded.filter(
      (row) =>
        responseTimeHours(
          `${row.issued_date}T00:00:00.000Z`,
          new Date(row.responded_at).toISOString(),
        ) <= row.response_due_days * 24,
    ).length;
    const slaCompliance = responded.length
      ? round2((withinSla / responded.length) * 100)
      : slaCompliancePct(responseHours, 24);

    const agreements = await this.agreements.find({
      where: {
        organization_id: actor.organization_id,
        supplier_id: body.supplier_id,
      },
      take: MAX_ROWS,
    });
    const enforceable = agreements.filter((row) => row.status !== 'draft');
    const compliantAgreements = enforceable.filter(
      (row) => row.status === 'active' || row.status === 'expiring',
    ).length;
    const agreementCompliance = enforceable.length
      ? round2((compliantAgreements / enforceable.length) * 100)
      : 0;

    const otif = requireNumber(body.otif_pct, 'otif_pct', { min: 0, max: 100 }) ?? 0;
    const scarCount = Math.trunc(
      requireNumber(body.scar_count, 'scar_count', { min: 0 }) ?? scars.length,
    );
    const composite = scorecardComposite({
      ppm: ppmValue,
      otif_pct: otif,
      sla_compliance_pct: slaCompliance,
      agreement_compliance_pct: agreementCompliance,
    });
    const grade = scorecardGrade(composite);

    const previous = await this.scorecards
      .createQueryBuilder('s')
      .where('s.organization_id = :organizationId', {
        organizationId: actor.organization_id,
      })
      .andWhere('s.supplier_id = :supplierId', { supplierId: body.supplier_id })
      .andWhere('s.period_start < :periodStart', { periodStart })
      .orderBy('s.period_start', 'DESC')
      .getOne();
    const trend = previous
      ? scorecardTrend(Number(previous.composite_score) || 0, composite)
      : SCORECARD_TRENDS[1];

    const row = await this.dataSource.transaction(async (manager) => {
      const existing = await manager.findOne(SupplierScorecard, {
        where: {
          organization_id: actor.organization_id,
          supplier_id: body.supplier_id,
          period_start: periodStart,
        },
      });
      const payload: Partial<SupplierScorecard> = {
        supplier_id: body.supplier_id,
        supplier_name: supplierName || existing?.supplier_name || '',
        period_start: periodStart,
        period_end: periodEnd,
        parts_received: partsReceived,
        parts_defective: partsDefective,
        ppm: ppmValue,
        otif_pct: round2(otif),
        scar_count: scarCount,
        ncr_count: ncrs.length,
        avg_response_hours: avgResponseHours,
        sla_compliance_pct: slaCompliance,
        agreement_compliance_pct: agreementCompliance,
        composite_score: composite,
        grade,
        trend,
        notes: requireString(body.notes, 'notes', { max: 4000 }) ?? '',
        created_by: actor.id,
      };
      if (existing) {
        Object.assign(existing, payload);
        return manager.save(existing);
      }
      return manager.save(manager.create(SupplierScorecard, payload));
    });

    await this.log(actor, 'sca.scorecard.create', 'sq_scorecard', row.id, {
      supplier_id: row.supplier_id,
      period_start: row.period_start,
      composite_score: row.composite_score,
      grade: row.grade,
    });
    await this.emit(actor.organization_id, 'supplier.scorecard_updated', {
      id: row.id,
      supplier_id: row.supplier_id,
      period_start: row.period_start,
      grade: row.grade,
      composite_score: Number(row.composite_score) || 0,
    });
    return row;
  }

  /** Cost-of-poor-quality roll-up for one supplier's NCR history. */
  async supplierCopqSummary(org: string, supplierId: string) {
    requireUuid(supplierId, 'supplier_id');
    const rows = await this.ncrs.find({
      where: { organization_id: org, supplier_id: supplierId },
      order: { created_at: 'DESC' },
      take: MAX_ROWS,
    });
    const copqTotal = rows.reduce(
      (sum, row) => sum + (Number(row.cost_of_poor_quality) || 0),
      0,
    );
    const affected = rows.reduce(
      (sum, row) => sum + (Math.trunc(Number(row.quantity_affected) || 0)),
      0,
    );
    const received = rows.reduce(
      (sum, row) => sum + (Math.trunc(Number(row.quantity_received) || 0)),
      0,
    );
    return {
      supplier_id: supplierId,
      ncr_count: rows.length,
      quantity_affected: affected,
      quantity_received: received,
      ppm: ppm(affected, received),
      ncrs_per_100_receipts: ncrRatePerReceipt(rows.length, received),
      copq_total: round2(copqTotal),
      copq_share_pct: copqShare(copqTotal, copqTotal),
      by_severity: NCR_SEVERITIES.map((severity) => ({
        severity,
        count: rows.filter((row) => row.severity === severity).length,
        copq: round2(
          rows
            .filter((row) => row.severity === severity)
            .reduce((sum, row) => sum + (Number(row.cost_of_poor_quality) || 0), 0),
        ),
      })),
      otif_pct: otifPct(
        rows.filter((row) => row.status !== 'cancelled').length,
        rows.length,
      ),
    };
  }
}