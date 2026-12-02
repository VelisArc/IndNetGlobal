import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { randomBytes } from 'crypto';
import { DataSource, In, Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import {
  optionalUuid,
  requireEnum,
  requireFields,
  requireNumber,
  requireString,
} from '../utils/validation.util';
import { WebhooksService } from '../webhooks/webhooks.service';
import { ACTION_PRIORITIES, ACTION_SOURCES, ACTION_STATUSES, EhsCorrectiveAction, EhsHazard, EhsIncident, EhsInspection, EhsPermit, HAZARD_CATEGORIES, HAZARD_STATUSES, INCIDENT_SEVERITIES, INCIDENT_STATUSES, INCIDENT_TYPES, INSPECTION_TYPES, INVESTIGATION_STATUSES, PERMIT_STATUSES, PERMIT_TYPES, RISK_LEVELS, ActionPriority, ActionSource, ActionStatus, GasTestReading, HazardCategory, HazardStatus, IncidentSeverity, IncidentStatus, IncidentType, InspectionStatus, InspectionType, InvestigationStatus, PermitStatus, PermitType, RiskLevel } from './entities/ehs.entity';
import {
  actionDueState,
  addDays,
  addMonths,
  assessRisk,
  daysBetween,
  daysSinceLatest,
  evaluateGasTest,
  inspectionScore,
  isIsoDate,
  isIsoDateTime,
  normaliseChecklist,
  permitConflictReason,
  permitOverlaps,
  permitRemainingHours,
  permitTimeState,
  reviewState,
  riskLevel,
  riskScore,
  round2,
  sameLocation,
  safetyRates,
  todayIso,
  trendSeries,
} from './ehs-math.util';

const ACTIVE_HAZARD_STATUSES: HazardStatus[] = [
  'identified',
  'assessed',
  'mitigating',
  'controlled',
  'monitored',
];

const PERMIT_TRANSITIONS: Record<PermitStatus, PermitStatus[]> = {
  draft: ['requested', 'closed'],
  requested: ['approved', 'rejected', 'closed'],
  approved: ['active', 'closed', 'expired'],
  active: ['suspended', 'closed', 'expired'],
  suspended: ['active', 'closed', 'expired'],
  closed: [],
  rejected: [],
  expired: [],
};

const OPEN_ACTION_STATUSES: ActionStatus[] = ['open', 'in_progress'];

function objectBody(value: unknown): Record<string, any> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new BadRequestException('request body must be an object');
  }
  return value as Record<string, any>;
}

function isoField(value: unknown, field: string, required: boolean): string | null {
  if (value === undefined || value === null || value === '') {
    if (required) throw new BadRequestException(`${field} is required`);
    return null;
  }
  if (!isIsoDate(value)) throw new BadRequestException(`${field} must be a valid YYYY-MM-DD date`);
  return value as string;
}

function dateTimeField(value: unknown, field: string, required: boolean): Date | null {
  if (value === undefined || value === null || value === '') {
    if (required) throw new BadRequestException(`${field} is required`);
    return null;
  }
  if (!isIsoDateTime(value)) throw new BadRequestException(`${field} must be a valid ISO date-time`);
  return new Date(value as string);
}

function optionalUuidValue(value: unknown, field: string): string | null {
  if (value === undefined || value === null || value === '') return null;
  optionalUuid(value, field);
  return String(value);
}

function stringList(value: unknown, field: string): string[] {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) throw new BadRequestException(`${field} must be an array`);
  const seen = new Set<string>();
  const out: string[] = [];
  for (const entry of value) {
    if (typeof entry !== 'string') {
      throw new BadRequestException(`${field} entries must be strings`);
    }
    const trimmed = entry.trim();
    if (!trimmed || seen.has(trimmed.toLowerCase())) continue;
    seen.add(trimmed.toLowerCase());
    out.push(trimmed.slice(0, 200));
  }
  if (out.length > 100) throw new BadRequestException(`${field} cannot contain more than 100 entries`);
  return out;
}

function integerField(
  value: unknown,
  field: string,
  opts: { min?: number; max?: number; required?: boolean; fallback?: number } = {},
): number {
  const parsed = requireNumber(value, field, {
    min: opts.min ?? 0,
    max: opts.max,
    required: opts.required,
  });
  if (parsed === undefined) return opts.fallback ?? 0;
  return Math.trunc(parsed);
}

function documentNumber(prefix: string): string {
  const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  return `${prefix}-${stamp}-${randomBytes(3).toString('hex').toUpperCase()}`;
}

function escapeCsv(value: unknown): string {
  const text = value === null || value === undefined ? '' : String(value);
  return `"${text.replace(/"/g, '""')}"`;
}

@Injectable()
export class EhsService {
  private readonly logger = new Logger(EhsService.name);

  constructor(
    @InjectRepository(EhsHazard)
    private readonly hazardRepo: Repository<EhsHazard>,
    @InjectRepository(EhsIncident)
    private readonly incidentRepo: Repository<EhsIncident>,
    @InjectRepository(EhsCorrectiveAction)
    private readonly actionRepo: Repository<EhsCorrectiveAction>,
    @InjectRepository(EhsInspection)
    private readonly inspectionRepo: Repository<EhsInspection>,
    @InjectRepository(EhsPermit)
    private readonly permitRepo: Repository<EhsPermit>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  private async emit(orgId: string, topic: string, data: Record<string, unknown>): Promise<void> {
    try {
      await this.webhooks?.dispatchEvent(orgId, topic, data);
    } catch (error) {
      this.logger.warn(`Event ${topic} could not be dispatched: ${String(error)}`);
    }
  }

  private async audit(
    orgId: string,
    actorId: string | undefined,
    action: string,
    resourceType: string,
    resourceId: string,
    metadata: Record<string, unknown> = {},
  ): Promise<void> {
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action,
      resource_type: resourceType,
      resource_id: resourceId,
      metadata,
    });
  }

  private async findHazard(orgId: string, id: string): Promise<EhsHazard> {
    const hazard = await this.hazardRepo.findOne({ where: { id, organization_id: orgId } });
    if (!hazard) throw new NotFoundException('Hazard not found');
    return hazard;
  }

  private async findIncident(orgId: string, id: string): Promise<EhsIncident> {
    const incident = await this.incidentRepo.findOne({ where: { id, organization_id: orgId } });
    if (!incident) throw new NotFoundException('Incident not found');
    return incident;
  }

  private async findAction(orgId: string, id: string): Promise<EhsCorrectiveAction> {
    const action = await this.actionRepo.findOne({ where: { id, organization_id: orgId } });
    if (!action) throw new NotFoundException('Corrective action not found');
    return action;
  }

  private async findInspection(orgId: string, id: string): Promise<EhsInspection> {
    const inspection = await this.inspectionRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!inspection) throw new NotFoundException('Inspection not found');
    return inspection;
  }

  private async findPermit(orgId: string, id: string): Promise<EhsPermit> {
    const permit = await this.permitRepo.findOne({ where: { id, organization_id: orgId } });
    if (!permit) throw new NotFoundException('Permit not found');
    return permit;
  }

  // ---------------------------------------------------------------------------
  // Dashboard and summary
  // ---------------------------------------------------------------------------

  async getSummary(orgId: string, hoursWorked = 0) {
    const [hazards, incidents, actions, permits, inspections] = await Promise.all([
      this.hazardRepo.find({ where: { organization_id: orgId }, take: 5000 }),
      this.incidentRepo.find({ where: { organization_id: orgId }, take: 10000 }),
      this.actionRepo.find({ where: { organization_id: orgId }, take: 10000 }),
      this.permitRepo.find({ where: { organization_id: orgId }, take: 5000 }),
      this.inspectionRepo.find({ where: { organization_id: orgId }, take: 5000 }),
    ]);

    const today = todayIso();
    const yearAgo = new Date(Date.now() - 365 * 86_400_000);
    const activeHazards = hazards.filter((hazard) => ACTIVE_HAZARD_STATUSES.includes(hazard.status));
    const yearIncidents = incidents.filter(
      (incident) => new Date(incident.occurred_at).getTime() >= yearAgo.getTime(),
    );
    const recordable = yearIncidents.filter((incident) => incident.recordable);
    const lostTime = yearIncidents.filter(
      (incident) => incident.incident_type !== 'near_miss' && Number(incident.lost_time_days) > 0,
    );
    const openActions = actions.filter((action) => OPEN_ACTION_STATUSES.includes(action.status));
    const overdueActions = openActions.filter((action) => actionDueState(action.status, action.due_date, today).state === 'overdue');
    const activePermits = permits.filter((permit) => permit.status === 'active');
    const nextDay = Date.now() + 86_400_000;
    const expiringPermits = activePermits.filter((permit) => {
      const expiry = new Date(permit.valid_to).getTime();
      return expiry >= Date.now() && expiry <= nextDay;
    });
    const dueInspections = inspections.filter(
      (inspection) =>
        ['scheduled', 'in_progress'].includes(inspection.status) &&
        daysBetween(today, inspection.scheduled_date) <= 7,
    );
    const rates = safetyRates({
      hoursWorked,
      lostTimeIncidents: lostTime.length,
      recordableIncidents: recordable.length,
      lostDays: yearIncidents.reduce((acc, incident) => acc + Number(incident.lost_time_days || 0), 0),
      dartCases: yearIncidents.filter(
        (incident) => Number(incident.lost_time_days) > 0 || Number(incident.restricted_days) > 0,
      ).length,
    });

    return {
      open_hazards: activeHazards.length,
      hazards_by_level: RISK_LEVELS.reduce<Record<string, number>>((acc, level) => {
        acc[level] = activeHazards.filter((hazard) => hazard.risk_level === level).length;
        return acc;
      }, {}),
      hazards_review_due: activeHazards.filter(
        (hazard) => reviewState(hazard.next_review_date, today).overdue,
      ).length,
      incidents_total: incidents.length,
      incidents_last_30_days: incidents.filter(
        (incident) => daysBetween(incident.occurred_at, today) <= 30,
      ).length,
      incidents_last_365_days: yearIncidents.length,
      recordable_incidents: recordable.length,
      lost_time_incidents: lostTime.length,
      lost_time_days: yearIncidents.reduce(
        (acc, incident) => acc + Number(incident.lost_time_days || 0),
        0,
      ),
      open_investigations: incidents.filter(
        (incident) => incident.investigation_status !== 'completed' && incident.status !== 'closed',
      ).length,
      reportable_incidents: incidents.filter((incident) => incident.reportable).length,
      unreported_reportable: incidents.filter(
        (incident) => incident.reportable && !incident.regulatory_reported_at,
      ).length,
      days_since_last_lost_time: daysSinceLatest(
        lostTime.map((incident) => incident.occurred_at),
        today,
      ),
      open_actions: openActions.length,
      overdue_actions: overdueActions.length,
      due_soon_actions: openActions.filter(
        (action) => actionDueState(action.status, action.due_date, today).state === 'due_soon',
      ).length,
      actions_awaiting_verification: actions.filter((action) => action.status === 'completed').length,
      active_permits: activePermits.length,
      permits_expiring_24h: expiringPermits.length,
      suspended_permits: permits.filter((permit) => permit.status === 'suspended').length,
      expired_permits: permits.filter((permit) => permit.status === 'expired').length,
      inspections_due_7d: dueInspections.length,
      inspections_overdue: inspections.filter(
        (inspection) =>
          ['scheduled', 'in_progress'].includes(inspection.status) &&
          inspection.scheduled_date < today,
      ).length,
      average_inspection_score: round2(
        (() => {
          const scored = inspections.filter((inspection) => inspection.score !== null);
          if (!scored.length) return 0;
          return scored.reduce((acc, inspection) => acc + Number(inspection.score), 0) / scored.length;
        })(),
      ),
      safety_rates: rates,
      generated_at: new Date().toISOString(),
    };
  }

  async getDashboard(orgId: string, hoursWorked = 0) {
    const [summary, hazards, incidents, actions, permits, inspections] = await Promise.all([
      this.getSummary(orgId, hoursWorked),
      this.hazardRepo.find({ where: { organization_id: orgId }, take: 5000 }),
      this.incidentRepo.find({
        where: { organization_id: orgId },
        order: { occurred_at: 'DESC' },
        take: 5000,
      }),
      this.actionRepo.find({ where: { organization_id: orgId }, take: 5000 }),
      this.permitRepo.find({ where: { organization_id: orgId }, take: 5000 }),
      this.inspectionRepo.find({ where: { organization_id: orgId }, take: 5000 }),
    ]);
    const today = todayIso();
    const activeHazards = hazards.filter((hazard) => ACTIVE_HAZARD_STATUSES.includes(hazard.status));

    const matrix: Array<{ likelihood: number; severity: number; count: number; risk_score: number; risk_level: string }> = [];
    for (let likelihood = 5; likelihood >= 1; likelihood -= 1) {
      for (let severity = 1; severity <= 5; severity += 1) {
        const score = riskScore(likelihood, severity);
        matrix.push({
          likelihood,
          severity,
          count: activeHazards.filter(
            (hazard) => hazard.likelihood === likelihood && hazard.severity === severity,
          ).length,
          risk_score: score,
          risk_level: riskLevel(score),
        });
      }
    }

    const byType = INCIDENT_TYPES.map((type) => ({
      type,
      count: incidents.filter((incident) => incident.incident_type === type).length,
    })).filter((entry) => entry.count > 0);
    const bySeverity = INCIDENT_SEVERITIES.map((severity) => ({
      severity,
      count: incidents.filter((incident) => incident.severity === severity).length,
    }));
    const openActions = actions.filter((action) => OPEN_ACTION_STATUSES.includes(action.status));

    const permitConflicts: Array<{ first: string; second: string; reason: string }> = [];
    const schedulable = permits.filter((permit) =>
      ['approved', 'active'].includes(permit.status),
    );
    for (let i = 0; i < schedulable.length; i += 1) {
      for (let j = i + 1; j < schedulable.length; j += 1) {
        const first = schedulable[i];
        const second = schedulable[j];
        if (!sameLocation(first.location, second.location)) continue;
        if (!permitOverlaps(first, second)) continue;
        const reason = permitConflictReason(first.permit_type, second.permit_type);
        if (!reason) continue;
        if (permitConflicts.length >= 20) break;
        permitConflicts.push({
          first: first.permit_number,
          second: second.permit_number,
          reason,
        });
      }
    }

    return {
      summary,
      risk_matrix: matrix,
      incidents_by_type: byType,
      incidents_by_severity: bySeverity,
      incident_trend: trendSeries(
        incidents.map((incident) => incident.occurred_at),
        12,
        today,
      ),
      hazards_due_review: activeHazards
        .filter((hazard) => reviewState(hazard.next_review_date, today).due)
        .sort((a, b) => String(a.next_review_date).localeCompare(String(b.next_review_date)))
        .slice(0, 10)
        .map((hazard) => ({
          id: hazard.id,
          hazard_code: hazard.hazard_code,
          title: hazard.title,
          risk_level: hazard.risk_level,
          next_review_date: hazard.next_review_date,
          ...reviewState(hazard.next_review_date, today),
        })),
      overdue_actions: openActions
        .map((action) => ({
          id: action.id,
          action_number: action.action_number,
          title: action.title,
          priority: action.priority,
          due_date: action.due_date,
          source_type: action.source_type,
          ...actionDueState(action.status, action.due_date, today),
        }))
        .filter((action) => action.state === 'overdue')
        .sort((a, b) => b.days_overdue - a.days_overdue)
        .slice(0, 15),
      expiring_permits: permits
        .filter((permit) => ['active', 'approved'].includes(permit.status))
        .filter((permit) => new Date(permit.valid_to).getTime() >= Date.now())
        .sort((a, b) => new Date(a.valid_to).getTime() - new Date(b.valid_to).getTime())
        .slice(0, 10)
        .map((permit) => ({
          id: permit.id,
          permit_number: permit.permit_number,
          permit_type: permit.permit_type,
          location: permit.location,
          valid_to: permit.valid_to,
          status: permit.status,
          remaining_hours: permitRemainingHours(permit.valid_to, new Date()),
        })),
      upcoming_inspections: inspections
        .filter((inspection) => ['scheduled', 'in_progress'].includes(inspection.status))
        .sort((a, b) => a.scheduled_date.localeCompare(b.scheduled_date))
        .slice(0, 10)
        .map((inspection) => ({
          id: inspection.id,
          inspection_number: inspection.inspection_number,
          inspection_type: inspection.inspection_type,
          area: inspection.area,
          scheduled_date: inspection.scheduled_date,
          status: inspection.status,
          days_until: daysBetween(today, inspection.scheduled_date),
        })),
      permit_coordination_warnings: permitConflicts,
      generated_at: new Date().toISOString(),
    };
  }

  // ---------------------------------------------------------------------------
  // Hazards
  // ---------------------------------------------------------------------------

  async listHazards(
    orgId: string,
    filters: { status?: string; category?: string; risk_level?: string; q?: string } = {},
  ) {
    const qb = this.hazardRepo
      .createQueryBuilder('h')
      .where('h.organization_id = :orgId', { orgId });
    if (filters.status) qb.andWhere('h.status = :status', { status: filters.status });
    if (filters.category) qb.andWhere('h.category = :category', { category: filters.category });
    if (filters.risk_level) qb.andWhere('h.risk_level = :riskLevel', { risk_level: filters.risk_level });
    if (filters.q) {
      qb.andWhere(
        '(LOWER(h.title) LIKE :q OR LOWER(h.hazard_code) LIKE :q OR LOWER(h.location) LIKE :q OR LOWER(h.process_area) LIKE :q)',
        { q: `%${filters.q.trim().toLowerCase()}%` },
      );
    }
    const hazards = await qb.orderBy('h.created_at', 'DESC').take(1000).getMany();
    const today = todayIso();
    return hazards.map((hazard) => ({
      ...hazard,
      review: reviewState(hazard.next_review_date, today),
    }));
  }

  async getHazard(orgId: string, id: string) {
    const hazard = await this.findHazard(orgId, id);
    const [linkedIncidents, linkedActions] = await Promise.all([
      this.incidentRepo.find({
        where: { organization_id: orgId, hazard_id: id },
        order: { occurred_at: 'DESC' },
        take: 20,
      }),
      this.actionRepo.find({
        where: { organization_id: orgId, source_type: 'hazard', source_id: id },
        order: { created_at: 'DESC' },
        take: 20,
      }),
    ]);
    return {
      ...hazard,
      review: reviewState(hazard.next_review_date, todayIso()),
      incidents: linkedIncidents,
      corrective_actions: linkedActions,
    };
  }

  async createHazard(user: any, body: any) {
    const orgId = user.organization_id as string;
    const source = objectBody(body);
    requireFields(source, ['title'], 'hazard');
    const title = requireString(source.title, 'title', { required: true, min: 3, max: 200 });
    const likelihood = integerField(source.likelihood ?? 3, 'likelihood', {
      required: true,
      min: 1,
      max: 5,
    });
    const severity = integerField(source.severity ?? 3, 'severity', {
      required: true,
      min: 1,
      max: 5,
    });
    const residualLikelihood =
      source.residual_likelihood === undefined || source.residual_likelihood === null
        ? null
        : integerField(source.residual_likelihood, 'residual_likelihood', { min: 1, max: 5 });
    const residualSeverity =
      source.residual_severity === undefined || source.residual_severity === null
        ? null
        : integerField(source.residual_severity, 'residual_severity', { min: 1, max: 5 });
    if ((residualLikelihood === null) !== (residualSeverity === null)) {
      throw new BadRequestException('residual_likelihood and residual_severity must be supplied together');
    }
    const assessment = assessRisk({
      likelihood,
      severity,
      residualLikelihood,
      residualSeverity,
    });
    let hazardCode = String(source.hazard_code || '').trim().toUpperCase();
    if (hazardCode) {
      if (!/^[A-Z0-9-]{3,40}$/.test(hazardCode)) {
        throw new BadRequestException('hazard_code may contain A-Z, 0-9 and dashes only');
      }
      const duplicate = await this.hazardRepo.findOne({
        where: { organization_id: orgId, hazard_code: hazardCode },
      });
      if (duplicate) throw new ConflictException('hazard_code already exists');
    } else {
      hazardCode = documentNumber('HZD');
    }
    const status = requireEnum(
      source.status ?? 'identified',
      'status',
      HAZARD_STATUSES,
    ) as HazardStatus;
    if (status === 'closed') {
      throw new BadRequestException('A hazard cannot be created already closed');
    }
    const hazard = this.hazardRepo.create({
      organization_id: orgId,
      hazard_code: hazardCode,
      title: title as string,
      description: String(source.description || '').slice(0, 4000),
      category: requireEnum(
        source.category ?? 'physical',
        'category',
        HAZARD_CATEGORIES,
      ) as HazardCategory,
      location: String(source.location || '').trim().slice(0, 200),
      process_area: String(source.process_area || '').trim().slice(0, 200),
      likelihood,
      severity,
      risk_score: assessment.risk_score,
      risk_level: assessment.risk_level,
      controls: String(source.controls || '').slice(0, 4000),
      ppe_required: stringList(source.ppe_required, 'ppe_required'),
      residual_likelihood: residualLikelihood,
      residual_severity: residualSeverity,
      residual_score: assessment.residual_score,
      residual_level: assessment.residual_level,
      status,
      owner_id: optionalUuidValue(source.owner_id, 'owner_id'),
      identified_on: isoField(source.identified_on, 'identified_on', false) || todayIso(),
      review_date: isoField(source.review_date, 'review_date', false),
      next_review_date:
        isoField(source.next_review_date, 'next_review_date', false) ||
        addMonths(todayIso(), 3),
      created_by: user.id || null,
    });
    await this.hazardRepo.save(hazard);
    await this.audit(orgId, user.id, 'ehs_hazard.created', 'ehs_hazard', hazard.id, {
      hazard_code: hazard.hazard_code,
      risk_score: hazard.risk_score,
      risk_level: hazard.risk_level,
    });
    if (['high', 'critical'].includes(hazard.risk_level)) {
      await this.emit(orgId, 'ehs.hazard.high_risk_identified', {
        hazard_id: hazard.id,
        hazard_code: hazard.hazard_code,
        risk_level: hazard.risk_level,
      });
    }
    return hazard;
  }

  async updateHazard(user: any, id: string, body: any) {
    const orgId = user.organization_id as string;
    const source = objectBody(body);
    const hazard = await this.findHazard(orgId, id);
    if (hazard.status === 'closed') {
      throw new ConflictException('A closed hazard cannot be edited; reopen it first');
    }
    if (source.title !== undefined) {
      hazard.title = requireString(source.title, 'title', { required: true, min: 3, max: 200 }) as string;
    }
    for (const field of ['description', 'location', 'process_area', 'controls']) {
      if (source[field] !== undefined) (hazard as any)[field] = String(source[field]).slice(0, 4000);
    }
    if (source.category !== undefined) {
      hazard.category = requireEnum(source.category, 'category', HAZARD_CATEGORIES) as HazardCategory;
    }
    if (source.ppe_required !== undefined) {
      hazard.ppe_required = stringList(source.ppe_required, 'ppe_required');
    }
    if (source.owner_id !== undefined) {
      hazard.owner_id = optionalUuidValue(source.owner_id, 'owner_id');
    }
    const riskTouched =
      source.likelihood !== undefined ||
      source.severity !== undefined ||
      source.residual_likelihood !== undefined ||
      source.residual_severity !== undefined;
    if (riskTouched) {
      const likelihood =
        source.likelihood !== undefined
          ? integerField(source.likelihood, 'likelihood', { required: true, min: 1, max: 5 })
          : hazard.likelihood;
      const severity =
        source.severity !== undefined
          ? integerField(source.severity, 'severity', { required: true, min: 1, max: 5 })
          : hazard.severity;
      const residualLikelihood =
        source.residual_likelihood === null
          ? null
          : source.residual_likelihood !== undefined
            ? integerField(source.residual_likelihood, 'residual_likelihood', { min: 1, max: 5 })
            : hazard.residual_likelihood;
      const residualSeverity =
        source.residual_severity === null
          ? null
          : source.residual_severity !== undefined
            ? integerField(source.residual_severity, 'residual_severity', { min: 1, max: 5 })
            : hazard.residual_severity;
      if ((residualLikelihood === null) !== (residualSeverity === null)) {
        throw new BadRequestException('residual_likelihood and residual_severity must be supplied together');
      }
      const assessment = assessRisk({
        likelihood,
        severity,
        residualLikelihood,
        residualSeverity,
      });
      hazard.likelihood = likelihood;
      hazard.severity = severity;
      hazard.residual_likelihood = residualLikelihood;
      hazard.residual_severity = residualSeverity;
      hazard.risk_score = assessment.risk_score;
      hazard.risk_level = assessment.risk_level;
      hazard.residual_score = assessment.residual_score;
      hazard.residual_level = assessment.residual_level;
      if (hazard.status === 'identified') hazard.status = 'assessed';
    }
    if (source.status !== undefined) {
      const status = requireEnum(source.status, 'status', HAZARD_STATUSES) as HazardStatus;
      if (status === 'closed') {
        throw new BadRequestException('Use the close endpoint to close a hazard');
      }
      hazard.status = status;
    }
    if (source.next_review_date !== undefined) {
      hazard.next_review_date = isoField(source.next_review_date, 'next_review_date', false);
    }
    await this.hazardRepo.save(hazard);
    await this.audit(orgId, user.id, 'ehs_hazard.updated', 'ehs_hazard', id, {
      risk_level: hazard.risk_level,
    });
    return hazard;
  }

  async reviewHazard(user: any, id: string, body: any) {
    const orgId = user.organization_id as string;
    const source = objectBody(body || {});
    const hazard = await this.findHazard(orgId, id);
    if (hazard.status === 'closed') throw new ConflictException('A closed hazard cannot be reviewed');
    const months = integerField(source.months ?? 3, 'months', { min: 1, max: 24, fallback: 3 });
    const today = todayIso();
    hazard.last_reviewed_at = new Date();
    hazard.review_date = today;
    hazard.next_review_date = addMonths(today, months);
    if (source.controls !== undefined) hazard.controls = String(source.controls).slice(0, 4000);
    if (source.status !== undefined) {
      const status = requireEnum(source.status, 'status', HAZARD_STATUSES) as HazardStatus;
      if (status === 'closed') throw new BadRequestException('Use the close endpoint to close a hazard');
      hazard.status = status;
    }
    await this.hazardRepo.save(hazard);
    await this.audit(orgId, user.id, 'ehs_hazard.reviewed', 'ehs_hazard', id, {
      next_review_date: hazard.next_review_date,
    });
    return hazard;
  }

  async closeHazard(user: any, id: string, body: any) {
    const orgId = user.organization_id as string;
    const source = objectBody(body || {});
    const hazard = await this.findHazard(orgId, id);
    if (hazard.status === 'closed') return hazard;
    if (!hazard.controls.trim()) {
      throw new BadRequestException('Record the controls in place before closing the hazard');
    }
    if (hazard.residual_likelihood === null || hazard.residual_severity === null) {
      throw new BadRequestException('Record a residual risk assessment before closing the hazard');
    }
    if (!['low', 'medium'].includes(String(hazard.residual_level))) {
      throw new BadRequestException(
        `Residual risk is ${hazard.residual_level}; reduce it to low or medium before closure`,
      );
    }
    hazard.status = 'closed';
    hazard.closed_at = new Date();
    if (source.notes !== undefined) hazard.description = `${hazard.description}\n\nClosure: ${String(source.notes)}`.trim();
    await this.hazardRepo.save(hazard);
    await this.audit(orgId, user.id, 'ehs_hazard.closed', 'ehs_hazard', id, {
      residual_level: hazard.residual_level,
    });
    return hazard;
  }

  async exportHazardsCsv(orgId: string) {
    const hazards = await this.hazardRepo.find({
      where: { organization_id: orgId },
      order: { created_at: 'DESC' },
      take: 5000,
    });
    const header = [
      'hazard_code',
      'title',
      'category',
      'location',
      'likelihood',
      'severity',
      'risk_score',
      'risk_level',
      'residual_score',
      'residual_level',
      'status',
      'next_review_date',
    ];
    const rows = hazards.map((hazard) =>
      [
        hazard.hazard_code,
        hazard.title,
        hazard.category,
        hazard.location,
        hazard.likelihood,
        hazard.severity,
        hazard.risk_score,
        hazard.risk_level,
        hazard.residual_score,
        hazard.residual_level,
        hazard.status,
        hazard.next_review_date,
      ]
        .map(escapeCsv)
        .join(','),
    );
    return [header.join(','), ...rows].join('\n');
  }

  // ---------------------------------------------------------------------------
  // Incidents
  // ---------------------------------------------------------------------------

  async listIncidents(
    orgId: string,
    filters: {
      status?: string;
      type?: string;
      severity?: string;
      from?: string;
      to?: string;
      q?: string;
    } = {},
  ) {
    const qb = this.incidentRepo
      .createQueryBuilder('i')
      .where('i.organization_id = :orgId', { orgId });
    if (filters.status) qb.andWhere('i.status = :status', { status: filters.status });
    if (filters.type) qb.andWhere('i.incident_type = :type', { type: filters.type });
    if (filters.severity) qb.andWhere('i.severity = :severity', { severity: filters.severity });
    if (filters.from) qb.andWhere('i.occurred_at >= :from', { from: `${filters.from} 00:00:00` });
    if (filters.to) qb.andWhere('i.occurred_at <= :to', { to: `${filters.to} 23:59:59` });
    if (filters.q) {
      qb.andWhere(
        '(LOWER(i.incident_number) LIKE :q OR LOWER(i.description) LIKE :q OR LOWER(i.location) LIKE :q)',
        { q: `%${filters.q.trim().toLowerCase()}%` },
      );
    }
    return qb.orderBy('i.occurred_at', 'DESC').take(1000).getMany();
  }

  async getIncident(orgId: string, id: string) {
    const incident = await this.findIncident(orgId, id);
    const actions = await this.actionRepo.find({
      where: { organization_id: orgId, source_type: 'incident', source_id: id },
      order: { created_at: 'DESC' },
      take: 50,
    });
    return { ...incident, corrective_actions: actions };
  }

  async createIncident(user: any, body: any) {
    const orgId = user.organization_id as string;
    const source = objectBody(body);
    requireFields(source, ['incident_type', 'severity', 'occurred_at', 'description'], 'incident');
    const incidentType = requireEnum(
      source.incident_type,
      'incident_type',
      INCIDENT_TYPES,
    ) as IncidentType;
    const severity = requireEnum(
      source.severity,
      'severity',
      INCIDENT_SEVERITIES,
    ) as IncidentSeverity;
    const occurredAt = dateTimeField(source.occurred_at, 'occurred_at', true) as Date;
    if (occurredAt.getTime() > Date.now() + 3_600_000) {
      throw new BadRequestException('occurred_at cannot be in the future');
    }
    const lostTimeDays = integerField(source.lost_time_days ?? 0, 'lost_time_days', {
      min: 0,
      max: 10_000,
    });
    const restrictedDays = integerField(source.restricted_days ?? 0, 'restricted_days', {
      min: 0,
      max: 10_000,
    });
    const medicalTreatment = source.medical_treatment === true;
    const recordable = isRecordableValue({
      incident_type: incidentType,
      severity,
      medical_treatment: medicalTreatment,
      lost_time_days: lostTimeDays,
      restricted_days: restrictedDays,
    });
    const automaticReportable =
      ['major', 'critical', 'fatality'].includes(severity) ||
      (['environmental', 'chemical_spill'].includes(incidentType) && severity !== 'minor');
    const reportable = source.reportable === true || automaticReportable;
    const regulatoryBody = String(source.regulatory_body || '').trim().slice(0, 160);
    if (reportable && !regulatoryBody) {
      throw new BadRequestException(
        'regulatory_body is required for a reportable incident (for example the local safety authority)',
      );
    }
    if (source.hazard_id) optionalUuid(source.hazard_id, 'hazard_id');
    if (source.permit_id) optionalUuid(source.permit_id, 'permit_id');
    const incident = this.incidentRepo.create({
      organization_id: orgId,
      incident_number: documentNumber('INC'),
      incident_type: incidentType,
      severity,
      occurred_at: occurredAt,
      reported_at: new Date(),
      location: String(source.location || '').trim().slice(0, 200),
      description: requireString(source.description, 'description', {
        required: true,
        min: 10,
        max: 8000,
      }) as string,
      persons_affected: integerField(source.persons_affected ?? 0, 'persons_affected', {
        min: 0,
        max: 100_000,
      }),
      injuries: integerField(source.injuries ?? 0, 'injuries', { min: 0, max: 100_000 }),
      lost_time_days: lostTimeDays,
      restricted_days: restrictedDays,
      medical_treatment: medicalTreatment,
      recordable,
      reportable,
      regulatory_body: reportable ? regulatoryBody : '',
      regulatory_reference: reportable
        ? String(source.regulatory_reference || '').trim().slice(0, 120)
        : '',
      investigation_status: 'pending',
      status: 'open',
      immediate_actions: String(source.immediate_actions || '').slice(0, 8000),
      witnesses: stringList(source.witnesses, 'witnesses'),
      hazard_id: source.hazard_id ? String(source.hazard_id) : null,
      permit_id: source.permit_id ? String(source.permit_id) : null,
      reported_by: user.id || null,
      created_by: user.id || null,
    });
    await this.incidentRepo.save(incident);
    await this.audit(orgId, user.id, 'ehs_incident.reported', 'ehs_incident', incident.id, {
      severity,
      incident_type: incidentType,
      recordable,
      reportable,
    });
    await this.emit(orgId, 'ehs.incident.reported', {
      incidentId: incident.id,
      incident_number: incident.incident_number,
      severity,
      reportable,
    });
    return incident;
  }

  async updateIncident(user: any, id: string, body: any) {
    const orgId = user.organization_id as string;
    const source = objectBody(body);
    const incident = await this.findIncident(orgId, id);
    if (incident.status === 'closed') throw new ConflictException('A closed incident cannot be edited');
    const structural = ['incident_type', 'occurred_at', 'severity', 'lost_time_days', 'restricted_days'];
    if (incident.status !== 'open') {
      const attempted = structural.filter((field) => source[field] !== undefined);
      if (attempted.length) {
        throw new ConflictException(
          `Cannot change ${attempted.join(', ')} after the investigation starts`,
        );
      }
    }
    if (source.description !== undefined) {
      incident.description = requireString(source.description, 'description', {
        required: true,
        min: 10,
        max: 8000,
      }) as string;
    }
    for (const field of ['location', 'immediate_actions']) {
      if (source[field] !== undefined) (incident as any)[field] = String(source[field]).slice(0, 8000);
    }
    if (source.witnesses !== undefined) incident.witnesses = stringList(source.witnesses, 'witnesses');
    if (source.medical_treatment !== undefined) incident.medical_treatment = source.medical_treatment === true;
    if (incident.status === 'open') {
      if (source.incident_type !== undefined) {
        incident.incident_type = requireEnum(
          source.incident_type,
          'incident_type',
          INCIDENT_TYPES,
        ) as IncidentType;
      }
      if (source.severity !== undefined) {
        incident.severity = requireEnum(
          source.severity,
          'severity',
          INCIDENT_SEVERITIES,
        ) as IncidentSeverity;
      }
      if (source.occurred_at !== undefined) {
        const occurredAt = dateTimeField(source.occurred_at, 'occurred_at', true) as Date;
        if (occurredAt.getTime() > Date.now() + 3_600_000) {
          throw new BadRequestException('occurred_at cannot be in the future');
        }
        incident.occurred_at = occurredAt;
      }
      if (source.lost_time_days !== undefined) {
        incident.lost_time_days = integerField(source.lost_time_days, 'lost_time_days', {
          min: 0,
          max: 10_000,
        });
      }
      if (source.restricted_days !== undefined) {
        incident.restricted_days = integerField(source.restricted_days, 'restricted_days', {
          min: 0,
          max: 10_000,
        });
      }
      incident.recordable = isRecordableValue({
        incident_type: incident.incident_type,
        severity: incident.severity,
        medical_treatment: incident.medical_treatment,
        lost_time_days: incident.lost_time_days,
        restricted_days: incident.restricted_days,
      });
    }
    if (source.reportable !== undefined) {
      incident.reportable = source.reportable === true;
      if (incident.reportable && !incident.regulatory_body) {
        const body = String(source.regulatory_body || '').trim().slice(0, 160);
        if (!body) throw new BadRequestException('regulatory_body is required for a reportable incident');
        incident.regulatory_body = body;
      }
    }
    if (source.regulatory_body !== undefined) {
      incident.regulatory_body = String(source.regulatory_body).trim().slice(0, 160);
    }
    await this.incidentRepo.save(incident);
    await this.audit(orgId, user.id, 'ehs_incident.updated', 'ehs_incident', id);
    return incident;
  }

  async startInvestigation(user: any, id: string) {
    const orgId = user.organization_id as string;
    const incident = await this.findIncident(orgId, id);
    if (incident.status !== 'open') {
      throw new BadRequestException(`Only an open incident can enter investigation (current: ${incident.status})`);
    }
    incident.status = 'investigating';
    incident.investigation_status = 'in_progress';
    await this.incidentRepo.save(incident);
    await this.audit(orgId, user.id, 'ehs_incident.investigation_started', 'ehs_incident', id);
    return incident;
  }

  async updateInvestigation(user: any, id: string, body: any) {
    const orgId = user.organization_id as string;
    const source = objectBody(body);
    const incident = await this.findIncident(orgId, id);
    if (incident.status === 'closed') throw new ConflictException('A closed incident cannot be investigated');
    if (incident.status === 'open') {
      throw new BadRequestException('Start the investigation before recording findings');
    }
    if (source.root_cause !== undefined) {
      incident.root_cause = String(source.root_cause).slice(0, 8000);
    }
    if (source.investigation_notes !== undefined) {
      incident.investigation_notes = String(source.investigation_notes).slice(0, 8000);
    }
    if (source.immediate_actions !== undefined) {
      incident.immediate_actions = String(source.immediate_actions).slice(0, 8000);
    }
    if (source.investigation_status !== undefined) {
      const status = requireEnum(
        source.investigation_status,
        'investigation_status',
        INVESTIGATION_STATUSES,
      ) as InvestigationStatus;
      if (status === 'completed' && !incident.root_cause.trim()) {
        throw new BadRequestException('A root cause is required before completing the investigation');
      }
      incident.investigation_status = status;
      if (status === 'completed') incident.status = 'action_pending';
    }
    await this.incidentRepo.save(incident);
    await this.audit(orgId, user.id, 'ehs_incident.investigation_updated', 'ehs_incident', id, {
      investigation_status: incident.investigation_status,
    });
    return incident;
  }

  async reportIncident(user: any, id: string, body: any) {
    const orgId = user.organization_id as string;
    const source = objectBody(body);
    requireFields(source, ['regulatory_body'], 'regulatory report');
    const incident = await this.findIncident(orgId, id);
    if (incident.status === 'closed') throw new ConflictException('A closed incident cannot be reported');
    const reference = requireString(source.regulatory_reference, 'regulatory_reference', {
      required: true,
      max: 120,
    }) as string;
    incident.reportable = true;
    incident.regulatory_body = requireString(source.regulatory_body, 'regulatory_body', {
      required: true,
      max: 160,
    }) as string;
    incident.regulatory_reference = reference;
    incident.regulatory_reported_at =
      dateTimeField(source.regulatory_reported_at, 'regulatory_reported_at', false) || new Date();
    await this.incidentRepo.save(incident);
    await this.audit(orgId, user.id, 'ehs_incident.regulator_notified', 'ehs_incident', id, {
      regulatory_body: incident.regulatory_body,
      regulatory_reference: reference,
    });
    await this.emit(orgId, 'ehs.incident.regulator_notified', {
      incidentId: id,
      regulatory_body: incident.regulatory_body,
    });
    return incident;
  }

  async closeIncident(user: any, id: string, body: any) {
    const orgId = user.organization_id as string;
    const source = objectBody(body || {});
    const incident = await this.findIncident(orgId, id);
    if (incident.status === 'closed') return incident;
    if (incident.investigation_status !== 'completed') {
      throw new BadRequestException('Complete the investigation before closing the incident');
    }
    const openActions = await this.actionRepo.count({
      where: {
        organization_id: orgId,
        source_type: 'incident',
        source_id: id,
        status: In(OPEN_ACTION_STATUSES),
      },
    });
    if (openActions > 0) {
      throw new ConflictException(
        `${openActions} corrective action(s) must be completed and verified before closing the incident`,
      );
    }
    if (incident.reportable && !incident.regulatory_reported_at) {
      throw new BadRequestException('This incident is reportable; record the regulator notification first');
    }
    incident.status = 'closed';
    incident.closed_by = user.id || null;
    incident.closed_at = new Date();
    if (source.notes !== undefined) {
      incident.investigation_notes = `${incident.investigation_notes}\n\nClosure: ${String(source.notes)}`.trim();
    }
    await this.incidentRepo.save(incident);
    await this.audit(orgId, user.id, 'ehs_incident.closed', 'ehs_incident', id);
    await this.emit(orgId, 'ehs.incident.closed', { incidentId: id });
    return incident;
  }

  async exportIncidentsCsv(orgId: string) {
    const incidents = await this.incidentRepo.find({
      where: { organization_id: orgId },
      order: { occurred_at: 'DESC' },
      take: 10_000,
    });
    const header = [
      'incident_number',
      'incident_type',
      'severity',
      'occurred_at',
      'location',
      'persons_affected',
      'injuries',
      'lost_time_days',
      'restricted_days',
      'recordable',
      'reportable',
      'regulatory_reference',
      'investigation_status',
      'status',
    ];
    const rows = incidents.map((incident) =>
      [
        incident.incident_number,
        incident.incident_type,
        incident.severity,
        new Date(incident.occurred_at).toISOString(),
        incident.location,
        incident.persons_affected,
        incident.injuries,
        incident.lost_time_days,
        incident.restricted_days,
        incident.recordable,
        incident.reportable,
        incident.regulatory_reference,
        incident.investigation_status,
        incident.status,
      ]
        .map(escapeCsv)
        .join(','),
    );
    return [header.join(','), ...rows].join('\n');
  }

  // ---------------------------------------------------------------------------
  // Corrective actions
  // ---------------------------------------------------------------------------

  async listActions(
    orgId: string,
    filters: {
      status?: string;
      priority?: string;
      source_type?: string;
      overdue?: string;
      q?: string;
    } = {},
  ) {
    const qb = this.actionRepo
      .createQueryBuilder('a')
      .where('a.organization_id = :orgId', { orgId });
    if (filters.status) qb.andWhere('a.status = :status', { status: filters.status });
    if (filters.priority) qb.andWhere('a.priority = :priority', { priority: filters.priority });
    if (filters.source_type) qb.andWhere('a.source_type = :sourceType', { source_type: filters.source_type });
    if (filters.q) {
      qb.andWhere('(LOWER(a.title) LIKE :q OR LOWER(a.action_number) LIKE :q)', {
        q: `%${filters.q.trim().toLowerCase()}%`,
      });
    }
    const actions = await qb.orderBy('a.due_date', 'ASC').take(2000).getMany();
    const today = todayIso();
    const enriched = actions.map((action) => ({
      ...action,
      due: actionDueState(action.status, action.due_date, today),
    }));
    if (filters.overdue === 'true') return enriched.filter((action) => action.due.state === 'overdue');
    return enriched;
  }

  async createAction(user: any, body: any) {
    const orgId = user.organization_id as string;
    const source = objectBody(body);
    requireFields(source, ['title', 'due_date'], 'corrective action');
    const sourceType = requireEnum(
      source.source_type ?? 'manual',
      'source_type',
      ACTION_SOURCES,
    ) as ActionSource;
    const sourceId = optionalUuidValue(source.source_id, 'source_id');
    if (sourceType !== 'manual' && !sourceId) {
      throw new BadRequestException('source_id is required when the action is linked to a record');
    }
    const dueDate = isoField(source.due_date, 'due_date', true) as string;
    if (dueDate < addMonths(todayIso(), -120)) {
      throw new BadRequestException('due_date is unrealistically far in the past');
    }
    const action = this.actionRepo.create({
      organization_id: orgId,
      action_number: documentNumber('CAPA'),
      source_type: sourceType,
      source_id: sourceId,
      title: requireString(source.title, 'title', { required: true, min: 3, max: 200 }) as string,
      description: String(source.description || '').slice(0, 8000),
      priority: requireEnum(
        source.priority ?? 'medium',
        'priority',
        ACTION_PRIORITIES,
      ) as ActionPriority,
      assigned_to: optionalUuidValue(source.assigned_to, 'assigned_to'),
      due_date: dueDate,
      status: 'open',
      created_by: user.id || null,
    });
    await this.actionRepo.save(action);
    await this.audit(orgId, user.id, 'ehs_action.created', 'ehs_action', action.id, {
      source_type: sourceType,
      priority: action.priority,
    });
    if (action.priority === 'critical') {
      await this.emit(orgId, 'ehs.action.critical_created', {
        actionId: action.id,
        action_number: action.action_number,
      });
    }
    return action;
  }

  async updateAction(user: any, id: string, body: any) {
    const orgId = user.organization_id as string;
    const source = objectBody(body);
    const action = await this.findAction(orgId, id);
    if (['verified', 'cancelled'].includes(action.status)) {
      throw new ConflictException(`A ${action.status} action cannot be edited`);
    }
    if (source.title !== undefined) {
      action.title = requireString(source.title, 'title', { required: true, min: 3, max: 200 }) as string;
    }
    if (source.description !== undefined) action.description = String(source.description).slice(0, 8000);
    if (source.priority !== undefined) {
      action.priority = requireEnum(source.priority, 'priority', ACTION_PRIORITIES) as ActionPriority;
    }
    if (source.assigned_to !== undefined) {
      action.assigned_to = optionalUuidValue(source.assigned_to, 'assigned_to');
    }
    if (source.due_date !== undefined) {
      action.due_date = isoField(source.due_date, 'due_date', true) as string;
    }
    if (source.status !== undefined) {
      const status = requireEnum(source.status, 'status', ACTION_STATUSES) as ActionStatus;
      if (['completed', 'verified'].includes(status)) {
        throw new BadRequestException('Use the complete and verify endpoints for those transitions');
      }
      action.status = status;
    } else if (action.status === 'open' && source.assigned_to !== undefined) {
      action.status = 'in_progress';
    }
    await this.actionRepo.save(action);
    await this.audit(orgId, user.id, 'ehs_action.updated', 'ehs_action', id);
    return action;
  }

  async completeAction(user: any, id: string, body: any) {
    const orgId = user.organization_id as string;
    const source = objectBody(body);
    requireFields(source, ['completion_notes'], 'corrective action completion');
    const action = await this.findAction(orgId, id);
    if (!OPEN_ACTION_STATUSES.includes(action.status)) {
      throw new BadRequestException(`Only an open action can be completed (current: ${action.status})`);
    }
    action.status = 'completed';
    action.completed_at = new Date();
    action.completed_by = user.id || null;
    action.completion_notes = requireString(source.completion_notes, 'completion_notes', {
      required: true,
      min: 5,
      max: 8000,
    }) as string;
    await this.actionRepo.save(action);
    await this.audit(orgId, user.id, 'ehs_action.completed', 'ehs_action', id);
    await this.emit(orgId, 'ehs.action.completed', { actionId: id, source_type: action.source_type });
    return action;
  }

  async verifyAction(user: any, id: string, body: any) {
    const orgId = user.organization_id as string;
    const source = objectBody(body);
    requireFields(source, ['effectiveness_notes'], 'action verification');
    const action = await this.findAction(orgId, id);
    if (action.status !== 'completed') {
      throw new BadRequestException(`Only a completed action can be verified (current: ${action.status})`);
    }
    if (action.completed_by && action.completed_by === user.id) {
      throw new ConflictException('The person who completed the action cannot verify its effectiveness');
    }
    action.status = 'verified';
    action.verified_by = user.id || null;
    action.verified_at = new Date();
    action.effectiveness_notes = requireString(source.effectiveness_notes, 'effectiveness_notes', {
      required: true,
      min: 5,
      max: 8000,
    }) as string;
    await this.actionRepo.save(action);
    await this.audit(orgId, user.id, 'ehs_action.verified', 'ehs_action', id);
    return action;
  }

  async cancelAction(user: any, id: string, body: any) {
    const orgId = user.organization_id as string;
    const source = objectBody(body || {});
    const action = await this.findAction(orgId, id);
    if (['verified', 'cancelled'].includes(action.status)) {
      throw new BadRequestException(`A ${action.status} action cannot be cancelled`);
    }
    const reason = requireString(source.reason, 'reason', { required: true, min: 5, max: 2000 });
    action.status = 'cancelled';
    action.completion_notes = `Cancelled: ${reason}`;
    await this.actionRepo.save(action);
    await this.audit(orgId, user.id, 'ehs_action.cancelled', 'ehs_action', id, { reason });
    return action;
  }

  // ---------------------------------------------------------------------------
  // Inspections
  // ---------------------------------------------------------------------------

  async listInspections(
    orgId: string,
    filters: {
      status?: string;
      type?: string;
      from?: string;
      to?: string;
      area?: string;
      q?: string;
    } = {},
  ) {
    const qb = this.inspectionRepo
      .createQueryBuilder('i')
      .where('i.organization_id = :orgId', { orgId });
    if (filters.status) qb.andWhere('i.status = :status', { status: filters.status });
    if (filters.type) qb.andWhere('i.inspection_type = :type', { type: filters.type });
    if (filters.area) qb.andWhere('LOWER(i.area) LIKE :area', { area: `%${filters.area.toLowerCase()}%` });
    if (filters.from) qb.andWhere('i.scheduled_date >= :from', { from: filters.from });
    if (filters.to) qb.andWhere('i.scheduled_date <= :to', { to: filters.to });
    if (filters.q) {
      qb.andWhere('(LOWER(i.inspection_number) LIKE :q OR LOWER(i.area) LIKE :q)', {
        q: `%${filters.q.trim().toLowerCase()}%`,
      });
    }
    const inspections = await qb.orderBy('i.scheduled_date', 'DESC').take(1000).getMany();
    const today = todayIso();
    return inspections.map((inspection) => ({
      ...inspection,
      days_until: daysBetween(today, inspection.scheduled_date),
      overdue:
        ['scheduled', 'in_progress'].includes(inspection.status) &&
        inspection.scheduled_date < today,
    }));
  }

  async getInspection(orgId: string, id: string) {
    const inspection = await this.findInspection(orgId, id);
    const actions = await this.actionRepo.find({
      where: { organization_id: orgId, source_type: 'inspection', source_id: id },
      order: { created_at: 'DESC' },
      take: 100,
    });
    return { ...inspection, corrective_actions: actions };
  }

  async createInspection(user: any, body: any) {
    const orgId = user.organization_id as string;
    const source = objectBody(body);
    requireFields(source, ['scheduled_date'], 'inspection');
    const scheduledDate = isoField(source.scheduled_date, 'scheduled_date', true) as string;
    const checklist = normaliseChecklist(source.checklist);
    const inspection = this.inspectionRepo.create({
      organization_id: orgId,
      inspection_number: documentNumber('INS'),
      inspection_type: requireEnum(
        source.inspection_type ?? 'routine',
        'inspection_type',
        INSPECTION_TYPES,
      ) as InspectionType,
      area: String(source.area || '').trim().slice(0, 200),
      inspector_id: optionalUuidValue(source.inspector_id, 'inspector_id') || user.id || null,
      scheduled_date: scheduledDate,
      status: 'scheduled',
      checklist,
      summary: String(source.summary || '').slice(0, 4000),
      next_inspection_date: isoField(source.next_inspection_date, 'next_inspection_date', false),
      created_by: user.id || null,
    });
    await this.inspectionRepo.save(inspection);
    await this.audit(orgId, user.id, 'ehs_inspection.scheduled', 'ehs_inspection', inspection.id, {
      scheduled_date: scheduledDate,
      inspection_type: inspection.inspection_type,
    });
    return inspection;
  }

  async startInspection(user: any, id: string) {
    const orgId = user.organization_id as string;
    const inspection = await this.findInspection(orgId, id);
    if (inspection.status !== 'scheduled') {
      throw new BadRequestException(`Only a scheduled inspection can start (current: ${inspection.status})`);
    }
    inspection.status = 'in_progress';
    await this.inspectionRepo.save(inspection);
    await this.audit(orgId, user.id, 'ehs_inspection.started', 'ehs_inspection', id);
    return inspection;
  }

  async completeInspection(user: any, id: string, body: any) {
    const orgId = user.organization_id as string;
    const source = objectBody(body);
    const inspection = await this.findInspection(orgId, id);
    if (!['scheduled', 'in_progress'].includes(inspection.status)) {
      throw new BadRequestException(`A ${inspection.status} inspection cannot be completed`);
    }
    const checklist = normaliseChecklist(source.checklist ?? inspection.checklist);
    if (checklist.length === 0) {
      throw new BadRequestException('At least one checklist item is required to complete an inspection');
    }
    const scoring = inspectionScore(checklist);
    const summary = String(source.summary ?? inspection.summary ?? '').slice(0, 4000);
    const today = todayIso();
    const nextDate = isoField(source.next_inspection_date, 'next_inspection_date', false) ||
      inspection.next_inspection_date ||
      addMonths(today, 1);
    const createdActions: EhsCorrectiveAction[] = [];

    await this.dataSource.transaction(async (manager) => {
      inspection.checklist = checklist;
      inspection.score = scoring.score;
      inspection.findings_count = scoring.findings_count;
      inspection.critical_findings = scoring.critical_findings;
      inspection.summary = summary;
      inspection.status = 'completed';
      inspection.completed_date = today;
      inspection.next_inspection_date = nextDate;
      await manager.getRepository(EhsInspection).save(inspection);

      const failures = checklist.filter((item) => !item.compliant);
      for (const item of failures) {
        const priority: ActionPriority = item.critical ? 'critical' : 'medium';
        const action = manager.getRepository(EhsCorrectiveAction).create({
          organization_id: orgId,
          action_number: documentNumber('CAPA'),
          source_type: 'inspection',
          source_id: inspection.id,
          title: `Inspection finding: ${item.label}`.slice(0, 200),
          description: item.notes || `Raised from inspection ${inspection.inspection_number} (${inspection.area || 'area not set'}).`,
          priority,
          due_date: addDays(today, item.critical ? 7 : 30),
          status: 'open',
          created_by: user.id || null,
        });
        await manager.getRepository(EhsCorrectiveAction).save(action);
        createdActions.push(action);
      }
    });
    await this.audit(orgId, user.id, 'ehs_inspection.completed', 'ehs_inspection', id, {
      score: scoring.score,
      findings: scoring.findings_count,
      critical_findings: scoring.critical_findings,
      actions_created: createdActions.length,
    });
    await this.emit(orgId, 'ehs.inspection.completed', {
      inspectionId: id,
      score: scoring.score,
      findings: scoring.findings_count,
      critical_findings: scoring.critical_findings,
    });
    return { ...inspection, created_actions: createdActions };
  }

  async closeInspection(user: any, id: string, body: any) {
    const orgId = user.organization_id as string;
    const source = objectBody(body || {});
    const inspection = await this.findInspection(orgId, id);
    if (inspection.status !== 'completed') {
      throw new BadRequestException(`Only a completed inspection can be closed (current: ${inspection.status})`);
    }
    const openActions = await this.actionRepo.count({
      where: {
        organization_id: orgId,
        source_type: 'inspection',
        source_id: id,
        status: In(OPEN_ACTION_STATUSES),
      },
    });
    if (openActions > 0 && source.force !== true) {
      throw new ConflictException(
        `${openActions} inspection finding(s) remain open; complete them or pass force=true with a note`,
      );
    }
    if (source.force === true) {
      const note = requireString(source.closure_note, 'closure_note', { required: true, min: 5, max: 2000 });
      inspection.summary = `${inspection.summary}\n\nClosed with open findings: ${note}`.trim();
    }
    inspection.status = 'closed';
    await this.inspectionRepo.save(inspection);
    await this.audit(orgId, user.id, 'ehs_inspection.closed', 'ehs_inspection', id, {
      forced: source.force === true,
    });
    return inspection;
  }

  // ---------------------------------------------------------------------------
  // Permits to work
  // ---------------------------------------------------------------------------

  private async overlappingPermits(
    orgId: string,
    permit: Pick<EhsPermit, 'id' | 'location' | 'valid_from' | 'valid_to'>,
    statuses: PermitStatus[],
  ): Promise<EhsPermit[]> {
    const rows = await this.permitRepo.find({
      where: { organization_id: orgId, status: In(statuses) },
      take: 2000,
    });
    return rows.filter(
      (row) =>
        row.id !== permit.id &&
        sameLocation(row.location, permit.location) &&
        permitOverlaps(row, permit),
    );
  }

  private async assertNoDuplicatePermit(
    orgId: string,
    permit: Pick<EhsPermit, 'id' | 'permit_type' | 'location' | 'valid_from' | 'valid_to'>,
  ): Promise<void> {
    const overlapping = await this.overlappingPermits(orgId, permit, ['requested', 'approved', 'active']);
    const duplicate = overlapping.find((row) => row.permit_type === permit.permit_type);
    if (duplicate) {
      throw new ConflictException(
        `Permit ${duplicate.permit_number} already covers ${permit.permit_type.replace(/_/g, ' ')} at this location for the same window`,
      );
    }
  }

  private coordinationWarnings(permit: EhsPermit, others: EhsPermit[]): string[] {
    const warnings: string[] = [];
    for (const other of others) {
      const reason = permitConflictReason(permit.permit_type, other.permit_type);
      if (reason) warnings.push(`${other.permit_number}: ${reason}`);
    }
    return warnings;
  }

  async listPermits(
    orgId: string,
    filters: {
      status?: string;
      type?: string;
      location?: string;
      active?: string;
      q?: string;
    } = {},
  ) {
    const qb = this.permitRepo
      .createQueryBuilder('p')
      .where('p.organization_id = :orgId', { orgId });
    if (filters.status) qb.andWhere('p.status = :status', { status: filters.status });
    if (filters.type) qb.andWhere('p.permit_type = :type', { type: filters.type });
    if (filters.location) {
      qb.andWhere('LOWER(p.location) LIKE :location', {
        location: `%${filters.location.trim().toLowerCase()}%`,
      });
    }
    if (filters.q) {
      qb.andWhere(
        '(LOWER(p.permit_number) LIKE :q OR LOWER(p.title) LIKE :q OR LOWER(p.location) LIKE :q OR LOWER(p.contractor_name) LIKE :q)',
        { q: `%${filters.q.trim().toLowerCase()}%` },
      );
    }
    const permits = await qb.orderBy('p.valid_from', 'DESC').take(1000).getMany();
    const rows = permits.map((permit) => ({
      ...permit,
      time_state: permitTimeState(permit.valid_from, permit.valid_to, new Date()),
      remaining_hours: permitRemainingHours(permit.valid_to, new Date()),
      gas_test: permit.gas_test_required
        ? evaluateGasTest(permit.gas_test_result, new Date())
        : null,
    }));
    if (filters.active === 'true') {
      return rows.filter((permit) => permit.time_state === 'active' && permit.status === 'active');
    }
    return rows;
  }

  async getPermit(orgId: string, id: string) {
    const permit = await this.findPermit(orgId, id);
    const others = await this.overlappingPermits(
      orgId,
      permit,
      ['requested', 'approved', 'active', 'suspended'],
    );
    return {
      ...permit,
      time_state: permitTimeState(permit.valid_from, permit.valid_to, new Date()),
      remaining_hours: permitRemainingHours(permit.valid_to, new Date()),
      gas_test: permit.gas_test_required ? evaluateGasTest(permit.gas_test_result, new Date()) : null,
      coordination_warnings: this.coordinationWarnings(permit, others),
      overlapping_permits: others.map((row) => ({
        id: row.id,
        permit_number: row.permit_number,
        permit_type: row.permit_type,
        status: row.status,
        valid_from: row.valid_from,
        valid_to: row.valid_to,
      })),
    };
  }

  async createPermit(user: any, body: any) {
    const orgId = user.organization_id as string;
    const source = objectBody(body);
    requireFields(source, ['title', 'permit_type', 'valid_from', 'valid_to'], 'permit');
    const permitType = requireEnum(source.permit_type, 'permit_type', PERMIT_TYPES) as PermitType;
    const validFrom = dateTimeField(source.valid_from, 'valid_from', true) as Date;
    const validTo = dateTimeField(source.valid_to, 'valid_to', true) as Date;
    if (validTo.getTime() <= validFrom.getTime()) {
      throw new BadRequestException('valid_to must be after valid_from');
    }
    if (validTo.getTime() - validFrom.getTime() > 30 * 86_400_000) {
      throw new BadRequestException('A permit window cannot exceed 30 days; issue a new permit instead');
    }
    const gasRequired =
      source.gas_test_required === true ||
      ['hot_work', 'confined_space'].includes(permitType);
    const isolationRequired =
      source.isolation_required === true ||
      ['electrical', 'lockout_tagout', 'confined_space'].includes(permitType);
    const permit = this.permitRepo.create({
      organization_id: orgId,
      permit_number: documentNumber('PTW'),
      permit_type: permitType,
      title: requireString(source.title, 'title', { required: true, min: 3, max: 200 }) as string,
      description: String(source.description || '').slice(0, 8000),
      location: String(source.location || '').trim().slice(0, 200),
      requested_by: user.id || null,
      valid_from: validFrom,
      valid_to: validTo,
      status: 'draft',
      hazards: stringList(source.hazards, 'hazards'),
      precautions: stringList(source.precautions, 'precautions'),
      ppe_required: stringList(source.ppe_required, 'ppe_required'),
      workers: stringList(source.workers, 'workers'),
      contractor_name: String(source.contractor_name || '').trim().slice(0, 200),
      isolation_required: isolationRequired,
      gas_test_required: gasRequired,
      created_by: user.id || null,
    });
    if (!permit.location) {
      throw new BadRequestException('location is required so concurrent permits can be checked');
    }
    await this.permitRepo.save(permit);
    await this.audit(orgId, user.id, 'ehs_permit.created', 'ehs_permit', permit.id, {
      permit_type: permitType,
      valid_from: validFrom.toISOString(),
      valid_to: validTo.toISOString(),
    });
    return permit;
  }

  async updatePermit(user: any, id: string, body: any) {
    const orgId = user.organization_id as string;
    const source = objectBody(body);
    const permit = await this.findPermit(orgId, id);
    if (!['draft', 'requested'].includes(permit.status)) {
      throw new ConflictException(`A ${permit.status} permit cannot be edited`);
    }
    if (source.title !== undefined) {
      permit.title = requireString(source.title, 'title', { required: true, min: 3, max: 200 }) as string;
    }
    if (source.description !== undefined) permit.description = String(source.description).slice(0, 8000);
    if (source.location !== undefined) {
      const location = String(source.location).trim().slice(0, 200);
      if (!location) throw new BadRequestException('location cannot be empty');
      permit.location = location;
    }
    if (source.permit_type !== undefined) {
      permit.permit_type = requireEnum(source.permit_type, 'permit_type', PERMIT_TYPES) as PermitType;
    }
    if (source.valid_from !== undefined) {
      permit.valid_from = dateTimeField(source.valid_from, 'valid_from', true) as Date;
    }
    if (source.valid_to !== undefined) {
      permit.valid_to = dateTimeField(source.valid_to, 'valid_to', true) as Date;
    }
    if (new Date(permit.valid_to).getTime() <= new Date(permit.valid_from).getTime()) {
      throw new BadRequestException('valid_to must be after valid_from');
    }
    if (new Date(permit.valid_to).getTime() - new Date(permit.valid_from).getTime() > 30 * 86_400_000) {
      throw new BadRequestException('A permit window cannot exceed 30 days');
    }
    for (const field of ['hazards', 'precautions', 'ppe_required', 'workers'] as const) {
      if (source[field] !== undefined) permit[field] = stringList(source[field], field);
    }
    if (source.contractor_name !== undefined) {
      permit.contractor_name = String(source.contractor_name).trim().slice(0, 200);
    }
    if (source.isolation_required !== undefined) {
      permit.isolation_required = source.isolation_required === true;
    }
    if (source.gas_test_required !== undefined) {
      permit.gas_test_required = source.gas_test_required === true;
    }
    if (['hot_work', 'confined_space'].includes(permit.permit_type)) permit.gas_test_required = true;
    if (['electrical', 'lockout_tagout', 'confined_space'].includes(permit.permit_type)) {
      permit.isolation_required = true;
    }
    await this.permitRepo.save(permit);
    await this.audit(orgId, user.id, 'ehs_permit.updated', 'ehs_permit', id);
    return permit;
  }

  async requestPermit(user: any, id: string) {
    const orgId = user.organization_id as string;
    const permit = await this.findPermit(orgId, id);
    if (!PERMIT_TRANSITIONS[permit.status].includes('requested')) {
      throw new BadRequestException(`A ${permit.status} permit cannot be submitted`);
    }
    if (permit.hazards.length === 0) {
      throw new BadRequestException('At least one hazard must be listed before requesting the permit');
    }
    if (permit.precautions.length === 0) {
      throw new BadRequestException('At least one precaution must be listed before requesting the permit');
    }
    if (['hot_work', 'confined_space'].includes(permit.permit_type) && !permit.gas_test_required) {
      permit.gas_test_required = true;
    }
    permit.status = 'requested';
    permit.requested_by = permit.requested_by || user.id || null;
    await this.permitRepo.save(permit);
    await this.audit(orgId, user.id, 'ehs_permit.requested', 'ehs_permit', id);
    await this.emit(orgId, 'ehs.permit.requested', { permit_id: id, permit_number: permit.permit_number });
    return permit;
  }

  async approvePermit(user: any, id: string, body: any) {
    const orgId = user.organization_id as string;
    const source = objectBody(body || {});
    const permit = await this.findPermit(orgId, id);
    if (!PERMIT_TRANSITIONS[permit.status].includes('approved')) {
      throw new BadRequestException(`A ${permit.status} permit cannot be approved`);
    }
    if (permit.requested_by && permit.requested_by === user.id) {
      throw new ConflictException('The requester cannot approve their own permit');
    }
    if (new Date(permit.valid_to).getTime() < Date.now()) {
      throw new BadRequestException('The permit window has already expired');
    }
    await this.assertNoDuplicatePermit(orgId, permit);
    permit.status = 'approved';
    permit.approved_by = user.id || null;
    permit.approved_at = new Date();
    if (source.notes !== undefined) permit.description = `${permit.description}\n\nApproval: ${String(source.notes)}`.trim();
    await this.permitRepo.save(permit);
    const others = await this.overlappingPermits(orgId, permit, ['requested', 'approved', 'active']);
    const warnings = this.coordinationWarnings(permit, others);
    await this.audit(orgId, user.id, 'ehs_permit.approved', 'ehs_permit', id);
    await this.emit(orgId, 'ehs.permit.approved', { permit_id: id, permit_number: permit.permit_number });
    return { ...permit, coordination_warnings: warnings };
  }

  async rejectPermit(user: any, id: string, body: any) {
    const orgId = user.organization_id as string;
    const source = objectBody(body);
    const reason = requireString(source.reason, 'reason', { required: true, min: 5, max: 4000 });
    const permit = await this.findPermit(orgId, id);
    if (!PERMIT_TRANSITIONS[permit.status].includes('rejected')) {
      throw new BadRequestException(`A ${permit.status} permit cannot be rejected`);
    }
    permit.status = 'rejected';
    permit.rejection_reason = reason as string;
    await this.permitRepo.save(permit);
    await this.audit(orgId, user.id, 'ehs_permit.rejected', 'ehs_permit', id, { reason });
    await this.emit(orgId, 'ehs.permit.rejected', { permit_id: id, reason });
    return permit;
  }

  async recordGasTest(user: any, id: string, body: any) {
    const orgId = user.organization_id as string;
    const source = objectBody(body);
    requireFields(
      source,
      ['oxygen_percent', 'lel_percent', 'h2s_ppm', 'co_ppm'],
      'gas test',
    );
    const permit = await this.findPermit(orgId, id);
    if (['closed', 'rejected', 'expired'].includes(permit.status)) {
      throw new ConflictException(`A ${permit.status} permit cannot receive a gas test`);
    }
    const testedAt =
      dateTimeField(source.tested_at, 'tested_at', false) || new Date();
    const reading: GasTestReading = {
      oxygen_percent: requireNumber(source.oxygen_percent, 'oxygen_percent', { required: true }) as number,
      lel_percent: requireNumber(source.lel_percent, 'lel_percent', { required: true }) as number,
      h2s_ppm: requireNumber(source.h2s_ppm, 'h2s_ppm', { required: true }) as number,
      co_ppm: requireNumber(source.co_ppm, 'co_ppm', { required: true }) as number,
      tested_at: testedAt.toISOString(),
      tested_by: user.id || undefined,
      notes: String(source.notes || '').slice(0, 2000),
    };
    const verdict = evaluateGasTest(reading, new Date());
    reading.passed = verdict.passed;
    permit.gas_test_result = reading;
    let suspended = false;
    if (permit.status === 'active' && !verdict.passed) {
      permit.status = 'suspended';
      permit.suspension_reason = `Gas test failed: ${verdict.failures.join('; ')}`.slice(0, 4000);
      suspended = true;
    }
    await this.permitRepo.save(permit);
    await this.audit(orgId, user.id, 'ehs_permit.gas_test', 'ehs_permit', id, {
      passed: verdict.passed,
      failures: verdict.failures,
      suspended,
    });
    if (suspended) {
      await this.emit(orgId, 'ehs.permit.suspended', {
        permit_id: id,
        reason: permit.suspension_reason,
      });
    }
    return { permit, verdict };
  }

  async activatePermit(user: any, id: string) {
    const orgId = user.organization_id as string;
    const permit = await this.findPermit(orgId, id);
    if (!PERMIT_TRANSITIONS[permit.status].includes('active')) {
      throw new BadRequestException(`A ${permit.status} permit cannot be activated`);
    }
    const now = Date.now();
    const start = new Date(permit.valid_from).getTime();
    const end = new Date(permit.valid_to).getTime();
    if (now > end) throw new BadRequestException('The permit window has expired');
    if (start - now > 12 * 3_600_000) {
      throw new BadRequestException('The permit cannot be activated more than 12 hours before its valid window');
    }
    await this.assertNoDuplicatePermit(orgId, permit);
    if (permit.gas_test_required) {
      const verdict = evaluateGasTest(permit.gas_test_result, new Date());
      if (!verdict.passed) {
        throw new BadRequestException(
          `A valid gas test is required before activation: ${verdict.failures.join('; ')}`,
        );
      }
    }
    permit.status = 'active';
    permit.activated_at = new Date();
    await this.permitRepo.save(permit);
    await this.audit(orgId, user.id, 'ehs_permit.activated', 'ehs_permit', id);
    await this.emit(orgId, 'ehs.permit.activated', { permit_id: id, permit_number: permit.permit_number });
    return permit;
  }

  async suspendPermit(user: any, id: string, body: any) {
    const orgId = user.organization_id as string;
    const source = objectBody(body);
    const reason = requireString(source.reason, 'reason', { required: true, min: 5, max: 4000 });
    const permit = await this.findPermit(orgId, id);
    if (!PERMIT_TRANSITIONS[permit.status].includes('suspended')) {
      throw new BadRequestException(`A ${permit.status} permit cannot be suspended`);
    }
    permit.status = 'suspended';
    permit.suspension_reason = reason as string;
    await this.permitRepo.save(permit);
    await this.audit(orgId, user.id, 'ehs_permit.suspended', 'ehs_permit', id, { reason });
    await this.emit(orgId, 'ehs.permit.suspended', { permit_id: id, reason });
    return permit;
  }

  async resumePermit(user: any, id: string) {
    const orgId = user.organization_id as string;
    const permit = await this.findPermit(orgId, id);
    if (permit.status !== 'suspended') {
      throw new BadRequestException(`Only a suspended permit can resume (current: ${permit.status})`);
    }
    if (new Date(permit.valid_to).getTime() < Date.now()) {
      throw new BadRequestException('The permit window has expired; issue a new permit');
    }
    if (permit.gas_test_required) {
      const verdict = evaluateGasTest(permit.gas_test_result, new Date());
      if (!verdict.passed) {
        throw new BadRequestException(
          `A fresh gas test is required before resuming: ${verdict.failures.join('; ')}`,
        );
      }
    }
    await this.assertNoDuplicatePermit(orgId, permit);
    permit.status = 'active';
    permit.suspension_reason = '';
    await this.permitRepo.save(permit);
    await this.audit(orgId, user.id, 'ehs_permit.resumed', 'ehs_permit', id);
    await this.emit(orgId, 'ehs.permit.resumed', { permit_id: id });
    return permit;
  }

  async closePermit(user: any, id: string, body: any) {
    const orgId = user.organization_id as string;
    const source = objectBody(body || {});
    const permit = await this.findPermit(orgId, id);
    if (!PERMIT_TRANSITIONS[permit.status].includes('closed')) {
      throw new BadRequestException(`A ${permit.status} permit cannot be closed`);
    }
    const notes = String(source.closure_notes || '').trim();
    if (['active', 'suspended', 'approved'].includes(permit.status) && !notes) {
      throw new BadRequestException('Closure notes are required for an issued permit');
    }
    permit.status = 'closed';
    permit.closure_notes = notes.slice(0, 8000) || permit.closure_notes;
    permit.closed_by = user.id || null;
    permit.closed_at = new Date();
    await this.permitRepo.save(permit);
    await this.audit(orgId, user.id, 'ehs_permit.closed', 'ehs_permit', id, {
      had_notes: notes.length > 0,
    });
    await this.emit(orgId, 'ehs.permit.closed', { permit_id: id });
    return permit;
  }

  async checkConflicts(orgId: string, id: string) {
    const permit = await this.findPermit(orgId, id);
    const others = await this.overlappingPermits(
      orgId,
      permit,
      ['requested', 'approved', 'active', 'suspended'],
    );
    return {
      permit_id: permit.id,
      permit_number: permit.permit_number,
      time_state: permitTimeState(permit.valid_from, permit.valid_to, new Date()),
      conflicts: others
        .map((other) => ({
          id: other.id,
          permit_number: other.permit_number,
          permit_type: other.permit_type,
          status: other.status,
          reason: permitConflictReason(permit.permit_type, other.permit_type),
        }))
        .filter((entry) => entry.reason !== null),
    };
  }

  async exportPermitsCsv(orgId: string) {
    const permits = await this.permitRepo.find({
      where: { organization_id: orgId },
      order: { valid_from: 'DESC' },
      take: 5000,
    });
    const header = [
      'permit_number',
      'permit_type',
      'title',
      'location',
      'contractor_name',
      'valid_from',
      'valid_to',
      'status',
      'gas_test_required',
      'gas_test_passed',
      'isolation_required',
      'approved_at',
      'activated_at',
      'closed_at',
    ];
    const rows = permits.map((permit) =>
      [
        permit.permit_number,
        permit.permit_type,
        permit.title,
        permit.location,
        permit.contractor_name,
        new Date(permit.valid_from).toISOString(),
        new Date(permit.valid_to).toISOString(),
        permit.status,
        permit.gas_test_required,
        permit.gas_test_result?.passed ?? '',
        permit.isolation_required,
        permit.approved_at ? new Date(permit.approved_at).toISOString() : '',
        permit.activated_at ? new Date(permit.activated_at).toISOString() : '',
        permit.closed_at ? new Date(permit.closed_at).toISOString() : '',
      ]
        .map(escapeCsv)
        .join(','),
    );
    return [header.join(','), ...rows].join('\n');
  }

  // ---------------------------------------------------------------------------
  // Scheduled housekeeping
  // ---------------------------------------------------------------------------

  /**
   * Expire issued permits whose window has passed. Permits are never silently
   * deleted: closure status and an audit record remain.
   */
  @Cron(CronExpression.EVERY_10_MINUTES)
  async expirePermits(): Promise<void> {
    try {
      const now = new Date();
      const stale = await this.permitRepo
        .createQueryBuilder('p')
        .where('p.status IN (:...statuses)', { statuses: ['approved', 'active', 'suspended'] })
        .andWhere('p.valid_to < :now', { now })
        .take(500)
        .getMany();
      for (const permit of stale) {
        permit.status = 'expired';
        await this.permitRepo.save(permit);
        await this.audit(permit.organization_id, undefined, 'ehs_permit.expired', 'ehs_permit', permit.id, {
          automatic: true,
          valid_to: permit.valid_to,
        });
        await this.emit(permit.organization_id, 'ehs.permit.expired', { permit_id: permit.id });
      }
      if (stale.length) {
        this.logger.log(`Expired ${stale.length} permit(s)`);
      }
    } catch (error) {
      this.logger.warn(`Permit expiry sweep failed: ${String(error)}`);
    }
  }
}

/** Local wrapper keeps the incident/update call sites readable. */
function isRecordableValue(input: {
  incident_type: IncidentType;
  severity: IncidentSeverity;
  medical_treatment?: boolean;
  lost_time_days?: number;
  restricted_days?: number;
}): boolean {
  if (input.incident_type === 'near_miss') return false;
  if (input.severity === 'fatality' || input.severity === 'critical') return true;
  if (input.medical_treatment === true) return true;
  if ((Number(input.lost_time_days) || 0) > 0) return true;
  if ((Number(input.restricted_days) || 0) > 0) return true;
  return false;
}
