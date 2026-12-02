import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between, MoreThanOrEqual, LessThanOrEqual } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { OperationsService } from '../operations/operations.service';
import {
  optionalDate,
  optionalUuid,
  requireFields,
  requireNumber,
  requireString,
} from '../utils/validation.util';
import { WebhooksService } from '../webhooks/webhooks.service';
import { INSPECTION_DISPOSITIONS, InspectionCheckItem, InspectionDisposition, QualityInspection } from './entities/quality-inspection.entity';
import { NCR_DEFECT_CATEGORIES, NCR_SEVERITIES, NCR_STATUSES, NcrSeverity, NcrStatus, QualityNcr } from './entities/quality-ncr.entity';
import { QualityAuditTrail, AUDIT_ACTIONS, type AuditAction } from './entities/quality-audit.entity';
import { QualityAlert, ALERT_SEVERITIES, AlertSeverity, ALERT_STATUSES } from './entities/quality-alert.entity';
import { QualityMetric, METRIC_TYPES, MetricType } from './entities/quality-metrics.entity';

const NCR_TRANSITIONS: Record<NcrStatus, NcrStatus[]> = {
  open: ['containment', 'root_cause', 'capa_verified', 'closed'],
  containment: ['root_cause', 'capa_verified', 'closed'],
  root_cause: ['capa_verified', 'closed', 'containment'],
  capa_verified: ['closed', 'root_cause'],
  closed: [],
};

@Injectable()
export class QualityService {
  private readonly logger = new Logger(QualityService.name);

  constructor(
    @InjectRepository(QualityInspection)
    private readonly inspectionRepo: Repository<QualityInspection>,
    @InjectRepository(QualityNcr)
    private readonly ncrRepo: Repository<QualityNcr>,
    @InjectRepository(QualityAuditTrail)
    private readonly auditRepo: Repository<QualityAuditTrail>,
    @InjectRepository(QualityAlert)
    private readonly alertsRepo: Repository<QualityAlert>,
    @InjectRepository(QualityMetric)
    private readonly metricsRepo: Repository<QualityMetric>,
    private readonly auditService: AuditService,
    @Optional() private readonly operations?: OperationsService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  private actorName(actor: any): string {
    return (
      [actor?.first_name, actor?.last_name].filter(Boolean).join(' ').trim() ||
      actor?.email ||
      'Workspace member'
    );
  }

  private sanitizeChecklist(raw: unknown): InspectionCheckItem[] {
    if (!Array.isArray(raw)) return [];
    return raw.slice(0, 50).map((item, idx) => ({
      parameter: requireString(
        item?.parameter || `Parameter ${idx + 1}`,
        `checklist[${idx}].parameter`,
        { min: 1, max: 160 },
      ),
      specification: String(item?.specification || '').trim().slice(0, 160),
      measured: String(item?.measured || '').trim().slice(0, 160),
      passed: item?.passed !== false,
    }));
  }

  async getSummary(orgId: string) {
    const [inspections, ncrs] = await Promise.all([
      this.inspectionRepo.find({ where: { organization_id: orgId } }),
      this.ncrRepo.find({ where: { organization_id: orgId } }),
    ]);

    const totalInspections = inspections.length;
    const passedCount = inspections.filter(
      (i) => i.disposition === 'passed' || i.disposition === 'conditional_accept',
    ).length;
    const rejectedCount = inspections.filter(
      (i) => i.disposition === 'rejected',
    ).length;
    const totalSamples = inspections.reduce(
      (s, i) => s + Number(i.sample_size || 0),
      0,
    );
    const totalDefects = inspections.reduce(
      (s, i) => s + Number(i.defects_found || 0),
      0,
    );
    const passRatePct = totalInspections
      ? Number(((passedCount / totalInspections) * 100).toFixed(1))
      : 100;
    const defectRatePct = totalSamples
      ? Number(((totalDefects / totalSamples) * 100).toFixed(2))
      : 0;

    const openNcrs = ncrs.filter((n) => n.status !== 'closed');
    const criticalOpenNcrs = openNcrs.filter((n) => n.severity === 'critical');
    const totalCopq = Number(
      ncrs
        .reduce((s, n) => s + Number(n.cost_of_poor_quality || 0), 0)
        .toFixed(2),
    );

    const bySupplier = new Map<
      string,
      {
        supplier_name: string;
        inspections: number;
        rejected: number;
        open_ncrs: number;
        copq: number;
      }
    >();
    for (const insp of inspections) {
      const key = insp.supplier_name || 'Unspecified supplier';
      const cur = bySupplier.get(key) || {
        supplier_name: key,
        inspections: 0,
        rejected: 0,
        open_ncrs: 0,
        copq: 0,
      };
      cur.inspections += 1;
      if (insp.disposition === 'rejected') cur.rejected += 1;
      bySupplier.set(key, cur);
    }
    for (const ncr of ncrs) {
      const key = ncr.supplier_name || 'Unspecified supplier';
      const cur = bySupplier.get(key) || {
        supplier_name: key,
        inspections: 0,
        rejected: 0,
        open_ncrs: 0,
        copq: 0,
      };
      if (ncr.status !== 'closed') cur.open_ncrs += 1;
      cur.copq = Number((cur.copq + Number(ncr.cost_of_poor_quality || 0)).toFixed(2));
      bySupplier.set(key, cur);
    }

    return {
      inspections: {
        total: totalInspections,
        passed: passedCount,
        rejected: rejectedCount,
        pending: inspections.filter((i) => i.disposition === 'pending').length,
        pass_rate_pct: passRatePct,
        defect_rate_pct: defectRatePct,
      },
      ncrs: {
        total: ncrs.length,
        open: openNcrs.length,
        critical_open: criticalOpenNcrs.length,
        closed: ncrs.length - openNcrs.length,
        total_copq: totalCopq,
      },
      supplier_quality: Array.from(bySupplier.values())
        .sort((a, b) => b.open_ncrs - a.open_ncrs || b.rejected - a.rejected)
        .slice(0, 10),
    };
  }

  async listInspections(
    orgId: string,
    filters: { disposition?: string; q?: string } = {},
  ): Promise<QualityInspection[]> {
    const qb = this.inspectionRepo
      .createQueryBuilder('qi')
      .where('qi.organization_id = :orgId', { orgId });
    if (
      filters.disposition &&
      INSPECTION_DISPOSITIONS.includes(filters.disposition as InspectionDisposition)
    ) {
      qb.andWhere('qi.disposition = :disposition', {
        disposition: filters.disposition,
      });
    }
    if (filters.q?.trim()) {
      const term = `%${filters.q.trim().toLowerCase()}%`;
      qb.andWhere(
        '(LOWER(qi.inspection_number) LIKE :term OR LOWER(qi.sku) LIKE :term OR LOWER(qi.item_name) LIKE :term OR LOWER(qi.supplier_name) LIKE :term)',
        { term },
      );
    }
    return qb.orderBy('qi.created_at', 'DESC').take(100).getMany();
  }

  async recordInspection(
    actor: any,
    body: {
      inbound_plan_id?: string;
      inbound_receipt_id?: string;
      purchase_order_id?: string;
      supplier_id?: string;
      supplier_name?: string;
      sku: string;
      item_name: string;
      lot_number?: string;
      sample_size: number;
      defects_found?: number;
      disposition: InspectionDisposition;
      checklist?: InspectionCheckItem[];
      notes?: string;
      auto_open_ncr?: boolean;
      cost_of_poor_quality?: number;
    },
  ): Promise<{ inspection: QualityInspection; ncr: QualityNcr | null }> {
    const orgId = actor.organization_id;
    requireFields(body, ['sku', 'item_name', 'sample_size', 'disposition']);
    optionalUuid(body.inbound_plan_id, 'inbound_plan_id');
    optionalUuid(body.inbound_receipt_id, 'inbound_receipt_id');
    optionalUuid(body.purchase_order_id, 'purchase_order_id');
    optionalUuid(body.supplier_id, 'supplier_id');

    const sku = requireString(body.sku, 'sku', { min: 1, max: 120 });
    const itemName = requireString(body.item_name, 'item_name', {
      min: 1,
      max: 300,
    });
    const sampleSize = Math.round(
      requireNumber(body.sample_size, 'sample_size', {
        required: true,
        min: 1,
        max: 1_000_000,
      })!,
    );
    const defectsFound = Math.round(
      requireNumber(body.defects_found ?? 0, 'defects_found', {
        min: 0,
        max: sampleSize,
      })!,
    );
    if (!INSPECTION_DISPOSITIONS.includes(body.disposition)) {
      throw new BadRequestException(
        `disposition must be one of: ${INSPECTION_DISPOSITIONS.join(', ')}`,
      );
    }
    const checklist = this.sanitizeChecklist(body.checklist);
    const inspectionNumber = `IQC-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Date.now().toString().slice(-5)}`;

    const saved = await this.inspectionRepo.save(
      this.inspectionRepo.create({
        organization_id: orgId,
        inspection_number: inspectionNumber,
        inbound_plan_id: body.inbound_plan_id || null,
        inbound_receipt_id: body.inbound_receipt_id || null,
        purchase_order_id: body.purchase_order_id || null,
        supplier_id: body.supplier_id || null,
        supplier_name: String(body.supplier_name || '').trim().slice(0, 300),
        sku,
        item_name: itemName,
        lot_number: body.lot_number?.trim()?.slice(0, 120) || null,
        sample_size: sampleSize,
        defects_found: defectsFound,
        disposition: body.disposition,
        checklist,
        notes: String(body.notes || '').trim(),
        inspector_id: actor.id || null,
        inspector_name: this.actorName(actor),
        inspected_at: new Date(),
      }),
    );

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'quality.inspection_record',
      resource_type: 'quality_inspection',
      resource_id: saved.id,
      metadata: {
        inspection_number: saved.inspection_number,
        sku: saved.sku,
        disposition: saved.disposition,
        sample_size: sampleSize,
        defects_found: defectsFound,
      },
    });

    let autoNcr: QualityNcr | null = null;
    if (body.disposition === 'rejected' && body.auto_open_ncr !== false) {
      const defectRatio = defectsFound / sampleSize;
      autoNcr = await this.createNcr(actor, {
        inspection_id: saved.id,
        inbound_plan_id: saved.inbound_plan_id || undefined,
        purchase_order_id: saved.purchase_order_id || undefined,
        supplier_id: saved.supplier_id || undefined,
        supplier_name: saved.supplier_name,
        sku: saved.sku,
        title: `IQC Rejection: ${saved.sku} (${defectsFound}/${sampleSize} defective)`.slice(
          0,
          250,
        ),
        severity: defectRatio >= 0.5 ? 'critical' : 'major',
        defect_category: 'material',
        description:
          saved.notes ||
          `Automatic NCR opened from failed inspection ${saved.inspection_number}.`,
        cost_of_poor_quality: body.cost_of_poor_quality ?? 0,
      });
    }

    await this.webhooks?.dispatchEvent(orgId, 'quality.inspection_recorded', {
      inspection_id: saved.id,
      inspection_number: saved.inspection_number,
      sku: saved.sku,
      disposition: saved.disposition,
      sample_size: saved.sample_size,
      defects_found: saved.defects_found,
      ncr_id: autoNcr?.id || null,
    });

    return { inspection: saved, ncr: autoNcr };
  }

  async listNcrs(
    orgId: string,
    filters: { status?: string; severity?: string; q?: string } = {},
  ): Promise<QualityNcr[]> {
    const qb = this.ncrRepo
      .createQueryBuilder('n')
      .where('n.organization_id = :orgId', { orgId });
    if (filters.status && NCR_STATUSES.includes(filters.status as NcrStatus)) {
      qb.andWhere('n.status = :status', { status: filters.status });
    }
    if (
      filters.severity &&
      NCR_SEVERITIES.includes(filters.severity as NcrSeverity)
    ) {
      qb.andWhere('n.severity = :severity', { severity: filters.severity });
    }
    if (filters.q?.trim()) {
      const term = `%${filters.q.trim().toLowerCase()}%`;
      qb.andWhere(
        '(LOWER(n.ncr_number) LIKE :term OR LOWER(n.title) LIKE :term OR LOWER(n.sku) LIKE :term OR LOWER(n.supplier_name) LIKE :term)',
        { term },
      );
    }
    return qb.orderBy('n.created_at', 'DESC').take(100).getMany();
  }

  async createNcr(
    actor: any,
    body: {
      inspection_id?: string;
      inbound_plan_id?: string;
      inbound_return_id?: string;
      purchase_order_id?: string;
      supplier_id?: string;
      supplier_name?: string;
      sku?: string;
      title: string;
      severity?: NcrSeverity;
      defect_category?: string;
      description?: string;
      containment_action?: string;
      cost_of_poor_quality?: number;
      currency?: string;
      due_date?: string;
    },
  ): Promise<QualityNcr> {
    const orgId = actor.organization_id;
    requireFields(body, ['title']);
    optionalUuid(body.inspection_id, 'inspection_id');
    optionalUuid(body.inbound_plan_id, 'inbound_plan_id');
    optionalUuid(body.inbound_return_id, 'inbound_return_id');
    optionalUuid(body.purchase_order_id, 'purchase_order_id');
    optionalUuid(body.supplier_id, 'supplier_id');

    const title = requireString(body.title, 'title', { min: 3, max: 250 });
    const severity: NcrSeverity =
      body.severity && NCR_SEVERITIES.includes(body.severity)
        ? body.severity
        : 'major';
    const category =
      body.defect_category &&
      NCR_DEFECT_CATEGORIES.includes(body.defect_category as any)
        ? body.defect_category
        : 'other';
    const copq = requireNumber(
      body.cost_of_poor_quality ?? 0,
      'cost_of_poor_quality',
      { min: 0, max: 1_000_000_000 },
    )!;
    const dueDate = optionalDate(body.due_date, 'due_date');
    const ncrNumber = `NCR-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Date.now().toString().slice(-5)}`;

    const saved = await this.ncrRepo.save(
      this.ncrRepo.create({
        organization_id: orgId,
        ncr_number: ncrNumber,
        inspection_id: body.inspection_id || null,
        inbound_plan_id: body.inbound_plan_id || null,
        inbound_return_id: body.inbound_return_id || null,
        purchase_order_id: body.purchase_order_id || null,
        supplier_id: body.supplier_id || null,
        supplier_name: String(body.supplier_name || '').trim().slice(0, 300),
        sku: String(body.sku || '').trim().slice(0, 120),
        title,
        severity,
        status: 'open',
        defect_category: category,
        description: String(body.description || '').trim(),
        containment_action: String(body.containment_action || '').trim(),
        cost_of_poor_quality: Number(copq.toFixed(2)),
        currency: String(body.currency || 'INR').trim().toUpperCase().slice(0, 10),
        due_date: dueDate ? dueDate.toISOString().slice(0, 10) : null,
        owner_id: actor.id || null,
        owner_name: this.actorName(actor),
      }),
    );

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'quality.ncr_create',
      resource_type: 'quality_ncr',
      resource_id: saved.id,
      metadata: {
        ncr_number: saved.ncr_number,
        severity: saved.severity,
        sku: saved.sku,
      },
    });

    if (this.operations && (severity === 'critical' || severity === 'major')) {
      try {
        await this.operations.create(
          actor,
          {
            title: `CAPA ${saved.ncr_number}: ${saved.title}`.slice(0, 200),
            description: `${saved.description || 'Quality non-conformance requires containment and root-cause verification.'} (Severity: ${saved.severity})`,
            priority: severity === 'critical' ? 'critical' : 'high',
            resource_type: saved.inbound_plan_id
              ? 'inbound_plan'
              : saved.purchase_order_id
                ? 'purchase_order'
                : undefined,
            resource_id:
              saved.inbound_plan_id || saved.purchase_order_id || undefined,
          },
          `quality_ncr:${saved.id}`,
        );
      } catch (err: any) {
        this.logger.warn(
          `Operations task creation failed for NCR ${saved.id}: ${err?.message || err}`,
        );
      }
    }

    await this.webhooks?.dispatchEvent(orgId, 'quality.ncr_opened', {
      ncr_id: saved.id,
      ncr_number: saved.ncr_number,
      severity: saved.severity,
      sku: saved.sku,
      supplier_name: saved.supplier_name,
      cost_of_poor_quality: saved.cost_of_poor_quality,
    });

    return saved;
  }

  async updateNcr(
    actor: any,
    id: string,
    body: {
      version?: number;
      status?: NcrStatus;
      severity?: NcrSeverity;
      containment_action?: string;
      root_cause_analysis?: string;
      corrective_action?: string;
      preventive_action?: string;
      cost_of_poor_quality?: number;
      due_date?: string;
    },
  ): Promise<QualityNcr> {
    const orgId = actor.organization_id;
    const ncr = await this.ncrRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!ncr) throw new NotFoundException('NCR not found');

    if (body.version !== undefined && Number(body.version) !== ncr.version) {
      throw new ConflictException(
        'NCR was updated by another member; refresh and retry',
      );
    }

    if (body.status && body.status !== ncr.status) {
      if (!NCR_STATUSES.includes(body.status)) {
        throw new BadRequestException(`Invalid NCR status: ${body.status}`);
      }
      if (!NCR_TRANSITIONS[ncr.status].includes(body.status)) {
        throw new ConflictException(
          `Cannot transition NCR from ${ncr.status} to ${body.status}`,
        );
      }
      if (body.status === 'closed') {
        const hasCapa = Boolean(
          (body.root_cause_analysis ?? ncr.root_cause_analysis).trim() &&
            (body.corrective_action ?? ncr.corrective_action).trim(),
        );
        if (!hasCapa) {
          throw new BadRequestException(
            'Closing an NCR requires both root_cause_analysis and corrective_action',
          );
        }
        ncr.closed_at = new Date();
      }
      ncr.status = body.status;
    }

    if (body.severity && NCR_SEVERITIES.includes(body.severity)) {
      ncr.severity = body.severity;
    }
    if (body.containment_action !== undefined) {
      ncr.containment_action = String(body.containment_action || '').trim();
    }
    if (body.root_cause_analysis !== undefined) {
      ncr.root_cause_analysis = String(body.root_cause_analysis || '').trim();
    }
    if (body.corrective_action !== undefined) {
      ncr.corrective_action = String(body.corrective_action || '').trim();
    }
    if (body.preventive_action !== undefined) {
      ncr.preventive_action = String(body.preventive_action || '').trim();
    }
    if (body.cost_of_poor_quality !== undefined) {
      ncr.cost_of_poor_quality = Number(
        requireNumber(body.cost_of_poor_quality, 'cost_of_poor_quality', {
          min: 0,
          max: 1_000_000_000,
        })!.toFixed(2),
      );
    }
    if (body.due_date !== undefined) {
      const dt = optionalDate(body.due_date, 'due_date');
      ncr.due_date = dt ? dt.toISOString().slice(0, 10) : null;
    }

    ncr.version += 1;
    const saved = await this.ncrRepo.save(ncr);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action:
        saved.status === 'closed' ? 'quality.ncr_close' : 'quality.ncr_update',
      resource_type: 'quality_ncr',
      resource_id: saved.id,
      metadata: { status: saved.status, version: saved.version },
    });

    await this.webhooks?.dispatchEvent(
      orgId,
      saved.status === 'closed' ? 'quality.ncr_closed' : 'quality.ncr_updated',
      {
        ncr_id: saved.id,
        ncr_number: saved.ncr_number,
        status: saved.status,
        severity: saved.severity,
        cost_of_poor_quality: saved.cost_of_poor_quality,
      },
    );

    return saved;
  }

  // ============================================================
  // QUALITY AUDIT TRAIL
  // ============================================================

  async createAuditTrail(
    organizationId: string,
    action: AuditAction,
    resourceType: string,
    resourceId: string,
    actor: { id: string; name?: string; email?: string } | null,
    details?: string,
    metadata?: Record<string, any>,
    relatedInspectionId?: string,
    relatedNcrId?: string,
  ): Promise<QualityAuditTrail> {
    const audit = this.auditRepo.create({
      organization_id: organizationId,
      action,
      resource_type: resourceType,
      resource_id: resourceId,
      actor_user_id: actor?.id || null,
      actor_name: actor?.name || actor?.email || null,
      details,
      metadata,
      related_inspection_id: relatedInspectionId || null,
      related_ncr_id: relatedNcrId || null,
    });

    return this.auditRepo.save(audit);
  }

  async listAuditTrail(
    organizationId: string,
    filters: {
      action?: AuditAction;
      resource_type?: string;
      resource_id?: string;
      user_id?: string;
      date_from?: Date;
      date_to?: Date;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{ data: QualityAuditTrail[]; total: number; page: number; limit: number }> {
    const { page = 1, limit = 50 } = filters;
    const skip = (page - 1) * limit;

    const qb = this.auditRepo
      .createQueryBuilder('audit')
      .where('audit.organization_id = :organizationId', { organizationId });

    if (filters.action) qb.andWhere('audit.action = :action', { action: filters.action });
    if (filters.resource_type) qb.andWhere('audit.resource_type = :resource_type', { resource_type: filters.resource_type });
    if (filters.resource_id) qb.andWhere('audit.resource_id = :resource_id', { resource_id: filters.resource_id });
    if (filters.user_id) qb.andWhere('audit.actor_user_id = :user_id', { user_id: filters.user_id });
    if (filters.date_from) qb.andWhere('audit.created_at >= :date_from', { date_from: filters.date_from });
    if (filters.date_to) qb.andWhere('audit.created_at <= :date_to', { date_to: filters.date_to });

    qb.orderBy('audit.created_at', 'DESC').skip(skip).take(limit);

    const [data, total] = await qb.getManyAndCount();
    return { data, total, page, limit };
  }

  // ============================================================
  // QUALITY METRICS & KPIs
  // ============================================================

  async recordMetric(
    organizationId: string,
    data: {
      metric_type: MetricType;
      metric_name: string;
      value: number;
      date?: Date;
      product_id?: string;
      product_sku?: string;
      product_name?: string;
      supplier_id?: string;
      supplier_name?: string;
      location_id?: string;
      location_name?: string;
      sample_size?: number;
      upper_spec_limit?: number;
      lower_spec_limit?: number;
      target_value?: number;
      tolerance?: number;
      units?: string;
      dimensions?: Record<string, any>;
      is_anomaly?: boolean;
      anomaly_score?: number;
      tags?: string[];
      created_by_user_id?: string;
    },
  ): Promise<QualityMetric> {
    const metric = this.metricsRepo.create({
      organization_id: organizationId,
      metric_type: data.metric_type,
      metric_name: data.metric_name,
      value: data.value,
      date: (data.date ? new Date(data.date) : new Date()).toISOString().slice(0, 10),
      product_id: data.product_id || null,
      product_sku: data.product_sku || null,
      product_name: data.product_name || null,
      supplier_id: data.supplier_id || null,
      supplier_name: data.supplier_name || null,
      location_id: data.location_id || null,
      location_name: data.location_name || null,
      sample_size: data.sample_size || null,
      upper_spec_limit: data.upper_spec_limit !== undefined ? data.upper_spec_limit : null,
      lower_spec_limit: data.lower_spec_limit !== undefined ? data.lower_spec_limit : null,
      target_value: data.target_value !== undefined ? data.target_value : null,
      tolerance: data.tolerance !== undefined ? data.tolerance : null,
      units: data.units || null,
      dimensions: data.dimensions || null,
      is_anomaly: data.is_anomaly ?? false,
      anomaly_score: data.anomaly_score || null,
      tags: data.tags || null,
      created_by_user_id: data.created_by_user_id || null,
    });

    const saved = await this.metricsRepo.save(metric);

    await this.auditService.log({
      organization_id: organizationId,
      action: 'quality.metric_recorded',
      resource_type: 'quality_metric',
      resource_id: saved.id,
      metadata: {
        metric_type: saved.metric_type,
        metric_name: saved.metric_name,
        value: saved.value,
        date: saved.date,
      },
    });

    return saved;
  }

  async getMetrics(
    organizationId: string,
    filters: {
      metric_type?: MetricType;
      date_from?: Date;
      date_to?: Date;
      product_id?: string;
      supplier_id?: string;
      location_id?: string;
      is_anomaly?: boolean;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{ data: QualityMetric[]; total: number; page: number; limit: number }> {
    const { page = 1, limit = 100 } = filters;
    const skip = (page - 1) * limit;

    const qb = this.metricsRepo
      .createQueryBuilder('metric')
      .where('metric.organization_id = :organizationId', { organizationId });

    if (filters.metric_type) qb.andWhere('metric.metric_type = :metric_type', { metric_type: filters.metric_type });
    if (filters.date_from) qb.andWhere('metric.date >= :date_from', { date_from: filters.date_from });
    if (filters.date_to) qb.andWhere('metric.date <= :date_to', { date_to: filters.date_to });
    if (filters.product_id) qb.andWhere('metric.product_id = :product_id', { product_id: filters.product_id });
    if (filters.supplier_id) qb.andWhere('metric.supplier_id = :supplier_id', { supplier_id: filters.supplier_id });
    if (filters.location_id) qb.andWhere('metric.location_id = :location_id', { location_id: filters.location_id });
    if (filters.is_anomaly !== undefined) qb.andWhere('metric.is_anomaly = :is_anomaly', { is_anomaly: filters.is_anomaly });

    qb.orderBy('metric.date', 'DESC').addOrderBy('metric.created_at', 'DESC').skip(skip).take(limit);

    const [data, total] = await qb.getManyAndCount();
    return { data, total, page, limit };
  }

  async getMetricsAggregation(
    organizationId: string,
    options: {
      metric_types?: MetricType[];
      period: 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'yearly';
      date_from: Date;
      date_to: Date;
      group_by?: string[];
    },
  ): Promise<Record<string, any[]>> {
    const result: Record<string, any[]> = {};
    const metricTypes = options.metric_types || (Object.keys(METRIC_TYPES) as MetricType[]);

    const fmtDate = (d: Date | string) =>
      (d instanceof Date ? d : new Date(d)).toISOString().slice(0, 10);

    for (const metricType of metricTypes) {
      const metrics = await this.metricsRepo.find({
        where: {
          organization_id: organizationId,
          metric_type: metricType,
          date: Between(fmtDate(options.date_from), fmtDate(options.date_to)),
        },
        order: { date: 'ASC' },
      });

      result[metricType] = metrics.map((m) => ({
        date: m.date,
        value: m.value,
        metric_name: m.metric_name,
        product_id: m.product_id,
        product_sku: m.product_sku,
        product_name: m.product_name,
        supplier_id: m.supplier_id,
        supplier_name: m.supplier_name,
      }));
    }

    return result;
  }

  // ============================================================
  // QUALITY ALERTS & NOTIFICATIONS
  // ============================================================

  async createAlert(
    organizationId: string,
    actor: { id: string; name?: string; email?: string },
    data: {
      type: 'defect_threshold' | 'ncr_spike' | 'supplier_degradation' | 'process_capability' | 'inspection_failure' | 'trend_analysis' | 'custom_rule';
      severity: AlertSeverity;
      title: string;
      description: string;
      threshold_value?: number;
      actual_value?: number;
      product_id?: string;
      product_name?: string;
      supplier_id?: string;
      supplier_name?: string;
      inspection_id?: string;
      ncr_id?: string;
      rule_criteria?: Record<string, any>;
      notification_targets?: Record<string, any>;
      expires_at?: Date;
      requires_manual_acknowledgment?: boolean;
    },
  ): Promise<QualityAlert> {
    const variancePercent = data.threshold_value && data.actual_value
      ? Math.abs((data.actual_value - data.threshold_value) / data.threshold_value * 100)
      : null;

    const alert = this.alertsRepo.create({
      organization_id: organizationId,
      type: data.type,
      severity: data.severity,
      status: 'triggered',
      title: data.title,
      description: data.description,
      threshold_value: data.threshold_value || null,
      actual_value: data.actual_value || null,
      variance_percent: variancePercent,
      product_id: data.product_id || null,
      product_name: data.product_name || null,
      supplier_id: data.supplier_id || null,
      supplier_name: data.supplier_name || null,
      inspection_id: data.inspection_id || null,
      ncr_id: data.ncr_id || null,
      triggered_by_user_id: actor.id,
      triggered_by_user_name: actor.name || actor.email || null,
      rule_criteria: data.rule_criteria || null,
      notification_targets: data.notification_targets || null,
      expires_at: data.expires_at || null,
      requires_manual_acknowledgment: data.requires_manual_acknowledgment ?? true,
    });

    const saved = await this.alertsRepo.save(alert);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: actor.id,
      action: 'quality.alert_created',
      resource_type: 'quality_alert',
      resource_id: saved.id,
      metadata: {
        type: saved.type,
        severity: saved.severity,
      },
    });

    return saved;
  }

  async acknowledgeAlert(
    organizationId: string,
    actor: { id: string; name?: string; email?: string },
    alertId: string,
    notes?: string,
  ): Promise<QualityAlert> {
    const alert = await this.alertsRepo.findOne({
      where: { id: alertId, organization_id: organizationId },
    });
    if (!alert) throw new NotFoundException('Alert not found');

    alert.status = 'acknowledged';
    alert.acknowledged_by_user_id = actor.id;
    alert.acknowledged_by_user_name = actor.name || actor.email || null;
    alert.acknowledged_at = new Date();
    alert.acknowledgment_count += 1;

    const saved = await this.alertsRepo.save(alert);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: actor.id,
      action: 'quality.alert_acknowledged',
      resource_type: 'quality_alert',
      resource_id: saved.id,
      metadata: { notes },
    });

    return saved;
  }

  async resolveAlert(
    organizationId: string,
    actor: { id: string; name?: string; email?: string },
    alertId: string,
    resolutionNotes?: string,
  ): Promise<QualityAlert> {
    const alert = await this.alertsRepo.findOne({
      where: { id: alertId, organization_id: organizationId },
    });
    if (!alert) throw new NotFoundException('Alert not found');

    alert.status = 'resolved';
    alert.resolved_by_user_id = actor.id;
    alert.resolved_by_user_name = actor.name || actor.email || null;
    alert.resolved_at = new Date();

    const saved = await this.alertsRepo.save(alert);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: actor.id,
      action: 'quality.alert_resolved',
      resource_type: 'quality_alert',
      resource_id: saved.id,
      metadata: { resolution_notes: resolutionNotes },
    });

    return saved;
  }

  async listAlerts(
    organizationId: string,
    filters: {
      status?: 'triggered' | 'acknowledged' | 'in_progress' | 'resolved' | 'cancelled';
      severity?: AlertSeverity;
      type?: string;
      is_anomaly?: boolean;
      expires_before?: Date;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{ data: QualityAlert[]; total: number; page: number; limit: number }> {
    const { page = 1, limit = 50 } = filters;
    const skip = (page - 1) * limit;

    const qb = this.alertsRepo
      .createQueryBuilder('alert')
      .where('alert.organization_id = :organizationId', { organizationId });

    if (filters.status) qb.andWhere('alert.status = :status', { status: filters.status });
    if (filters.severity) qb.andWhere('alert.severity = :severity', { severity: filters.severity });
    if (filters.type) qb.andWhere('alert.type = :type', { type: filters.type });
    if (filters.is_anomaly !== undefined) qb.andWhere('alert.is_anomaly = :is_anomaly', { is_anomaly: filters.is_anomaly });
    if (filters.expires_before) qb.andWhere('alert.expires_at <= :expires_before', { expires_before: filters.expires_before });

    qb.orderBy('alert.severity', 'DESC').addOrderBy('alert.created_at', 'DESC').skip(skip).take(limit);

    const [data, total] = await qb.getManyAndCount();
    return { data, total, page, limit };
  }

  // ============================================================
  // QUALITY INTEGRATION METHODS
  // ============================================================

  async linkNcrToInspection(
    organizationId: string,
    ncrId: string,
    inspectionId: string,
  ): Promise<{ ncr: QualityNcr; inspection: QualityInspection }> {
    const [ncr, inspection] = await Promise.all([
      this.ncrRepo.findOne({ where: { id: ncrId, organization_id: organizationId } }),
      this.inspectionRepo.findOne({ where: { id: inspectionId, organization_id: organizationId } }),
    ]);

    if (!ncr) throw new NotFoundException('NCR not found');
    if (!inspection) throw new NotFoundException('Inspection not found');

    if (ncr.inspection_id !== inspectionId) {
      ncr.inspection_id = inspectionId;
      await this.ncrRepo.save(ncr);
    }

    return { ncr, inspection };
  }

  async updateInspectionDisposition(
    organizationId: string,
    inspectionId: string,
    actor: any,
    disposition: InspectionDisposition,
    notes?: string,
    checklist?: InspectionCheckItem[],
  ): Promise<QualityInspection> {
    const inspection = await this.inspectionRepo.findOne({
      where: { id: inspectionId, organization_id: organizationId },
    });
    if (!inspection) throw new NotFoundException('Inspection not found');

    inspection.disposition = disposition;
    inspection.notes = notes || inspection.notes;
    if (checklist) inspection.checklist = checklist;

    const saved = await this.inspectionRepo.save(inspection);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: actor.id,
      action: 'quality.inspection_updated',
      resource_type: 'quality_inspection',
      resource_id: saved.id,
      metadata: { disposition: saved.disposition },
    });

    return saved;
  }

  async closeNcr(
    organizationId: string,
    actor: any,
    ncrId: string,
    closureData: {
      root_cause_analysis: string;
      corrective_action: string;
      preventive_action?: string;
    },
  ): Promise<QualityNcr> {
    return this.updateNcr({ ...(actor || {}), organization_id: organizationId }, ncrId, {
      status: 'closed',
      root_cause_analysis: closureData.root_cause_analysis,
      corrective_action: closureData.corrective_action,
      preventive_action: closureData.preventive_action,
    });
  }

  async bulkCreateInspections(
    organizationId: string,
    actor: any,
    inspections: Array<{
      sku: string;
      item_name: string;
      sample_size: number;
      defects_found?: number;
      disposition: InspectionDisposition;
      supplier_name?: string;
      lot_number?: string;
      inbound_plan_id?: string;
      checklists?: InspectionCheckItem[];
      notes?: string;
    }>,
  ): Promise<{ inspections: QualityInspection[]; ncrs: (QualityNcr | null)[] }> {
    const results: QualityInspection[] = [];
    const ncrs: (QualityNcr | null)[] = [];

    for (const inspData of inspections) {
      const result = await this.recordInspection(actor, inspData);
      results.push(result.inspection);
      ncrs.push(result.ncr);
    }

    return { inspections: results, ncrs };
  }

  // ============================================================
  // DASHBOARD & REPORTING
  // ============================================================

  async getQualityDashboardData(
    organizationId: string,
    dateRange: { from: Date; to: Date },
  ): Promise<{
    kpis: {
      total_inspections: number;
      pass_rate: number;
      avg_defect_rate: number;
      open_ncrs: number;
      critical_ncrs: number;
      copq: number;
    };
    trends: Array<{
      date: string;
      inspections: number;
      defects: number;
      ncrs: number;
      pass_rate: number;
    }>;
    top_suppliers: Array<{
      supplier_name: string;
      inspections: number;
      rejected: number;
      open_ncrs: number;
      copq: number;
    }>;
    defect_breakdown: Array<{
      category: string;
      count: number;
      percentage: number;
    }>;
  }> {
    const inspections = await this.inspectionRepo.find({
      where: {
        organization_id: organizationId,
        inspected_at: Between(dateRange.from, dateRange.to),
      },
    });

    const ncrs = await this.ncrRepo.find({
      where: {
        organization_id: organizationId,
        created_at: Between(dateRange.from, dateRange.to),
      },
    });

    const totalInspections = inspections.length;
    const passedCount = inspections.filter((i) => i.disposition === 'passed').length;
    const rejectedCount = inspections.filter((i) => i.disposition === 'rejected').length;
    const totalDefects = inspections.reduce((sum, i) => sum + (Number(i.defects_found) || 0), 0);
    const totalSamples = inspections.reduce((sum, i) => sum + (Number(i.sample_size) || 0), 0);

    const openNcrs = ncrs.filter((n) => n.status !== 'closed');
    const criticalNcrs = openNcrs.filter((n) => n.severity === 'critical');
    const totalCopq = ncrs.reduce((sum, n) => sum + (Number(n.cost_of_poor_quality) || 0), 0);

    // Build trends
    const trendMap = new Map<string, any>();
    for (const insp of inspections) {
      const date = insp.inspected_at.toISOString().split('T')[0];
      if (!trendMap.has(date)) {
        trendMap.set(date, { date, inspections: 0, defects: 0, ncrs: 0, passed: 0 });
      }
      const trend = trendMap.get(date)!;
      trend.inspections += 1;
      trend.defects += Number(insp.defects_found) || 0;
      if (insp.disposition === 'passed') trend.passed += 1;
    }

    for (const ncr of openNcrs) {
      const date = new Date(ncr.created_at).toISOString().split('T')[0];
      if (trendMap.has(date)) {
        trendMap.get(date)!.ncrs += 1;
      }
    }

    const trends = Array.from(trendMap.values())
      .map(t => ({
        date: t.date,
        inspections: t.inspections,
        defects: t.defects,
        ncrs: t.ncrs,
        pass_rate: t.inspections > 0 ? Math.round((t.passed / t.inspections) * 100) : 0,
      }))
      .sort((a, b) => a.date.localeCompare(b.date));

    // Top suppliers
    const supplierMap = new Map<string, any>();
    for (const insp of inspections) {
      const name = insp.supplier_name || 'Unknown';
      if (!supplierMap.has(name)) {
        supplierMap.set(name, { supplier_name: name, inspections: 0, rejected: 0, open_ncrs: 0, copq: 0 });
      }
      const sup = supplierMap.get(name)!;
      sup.inspections += 1;
      if (insp.disposition === 'rejected') sup.rejected += 1;
    }

    for (const ncr of openNcrs) {
      const name = ncr.supplier_name || 'Unknown';
      if (supplierMap.has(name)) {
        supplierMap.get(name)!.open_ncrs += 1;
        supplierMap.get(name)!.copq += Number(ncr.cost_of_poor_quality) || 0;
      }
    }

    const topSuppliers = Array.from(supplierMap.values())
      .sort((a, b) => b.open_ncrs - a.open_ncrs || b.rejected - a.rejected)
      .slice(0, 10);

    // Defect breakdown
    const defectCategories = new Map<string, number>();
    for (const insp of inspections) {
      for (const item of (insp.checklist || [])) {
        if (!item.passed) {
          const cat = item.parameter.split(':')[0] || 'Other';
          defectCategories.set(cat, (defectCategories.get(cat) || 0) + 1);
        }
      }
    }

    const defectBreakdown = Array.from(defectCategories.entries())
      .map(([category, count]) => ({
        category,
        count,
        percentage: totalDefects > 0 ? Math.round((count / totalDefects) * 100) : 0,
      }))
      .sort((a, b) => b.count - a.count);

    return {
      kpis: {
        total_inspections: totalInspections,
        pass_rate: totalInspections > 0 ? Math.round((passedCount / totalInspections) * 100) : 0,
        avg_defect_rate: totalSamples > 0 ? Math.round((totalDefects / totalSamples) * 100) : 0,
        open_ncrs: openNcrs.length,
        critical_ncrs: criticalNcrs.length,
        copq: Math.round(totalCopq),
      },
      trends,
      top_suppliers: topSuppliers,
      defect_breakdown: defectBreakdown,
    };
  }
}
