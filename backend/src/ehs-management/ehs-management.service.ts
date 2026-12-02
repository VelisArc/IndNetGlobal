import {
  BadRequestException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import { DataSource, Repository } from 'typeorm';
import {
  EhsIncident,
  EHS_INCIDENT_TYPES,
  EHS_INCIDENT_SEVERITIES,
  EHS_INCIDENT_STATUSES,
} from './entities/ehs-incident.entity';
import { EhsInspection, EHS_INSPECTION_TYPES, EHS_INSPECTION_STATUSES } from './entities/ehs-inspection.entity';
import { EhsFinding, EHS_FINDING_SEVERITIES, EHS_FINDING_STATUSES } from './entities/ehs-finding.entity';
import { EhsTraining, EHS_TRAINING_TYPES, EHS_TRAINING_STATUSES } from './entities/ehs-training.entity';
import { CreateEhsIncidentDto, UpdateEhsIncidentDto, EhsQueryDto } from './dto';
import { CreateEhsInspectionDto, UpdateEhsInspectionDto } from './dto';
import { CreateEhsTrainingDto, UpdateEhsTrainingDto } from './dto';

type Actor = { id?: string; user_id?: string; organization_id: string };

@Injectable()
export class EhsManagementService {
  constructor(
    @InjectRepository(EhsIncident) private readonly incidents: Repository<EhsIncident>,
    @InjectRepository(EhsInspection) private readonly inspections: Repository<EhsInspection>,
    @InjectRepository(EhsFinding) private readonly findings: Repository<EhsFinding>,
    @InjectRepository(EhsTraining) private readonly trainings: Repository<EhsTraining>,
    private readonly dataSource: DataSource,
    private readonly audit: AuditService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  async getSummary(organizationId: string) {
    const [totalIncidents, bySeverity, byType, byStatus] = await Promise.all([
      this.incidents.count({ where: { organization_id: organizationId } }),
      this.incidents
        .createQueryBuilder('i')
        .select('i.severity', 'severity')
        .addSelect('COUNT(*)', 'count')
        .where('i.organization_id = :org', { org: organizationId })
        .groupBy('i.severity')
        .getRawMany(),
      this.incidents
        .createQueryBuilder('i')
        .select('i.incident_type', 'type')
        .addSelect('COUNT(*)', 'count')
        .where('i.organization_id = :org', { org: organizationId })
        .groupBy('i.incident_type')
        .getRawMany(),
      this.incidents
        .createQueryBuilder('i')
        .select('i.status', 'status')
        .addSelect('COUNT(*)', 'count')
        .where('i.organization_id = :org', { org: organizationId })
        .groupBy('i.status')
        .getRawMany(),
    ]);

    const [totalInspections, totalFindings, totalTrainings] = await Promise.all([
      this.inspections.count({ where: { organization_id: organizationId } }),
      this.findings
        .createQueryBuilder('f')
        .innerJoin('ehs_inspections', 'ins', 'ins.id = f.inspection_id')
        .where('ins.organization_id = :org', { org: organizationId })
        .getCount(),
      this.trainings.count({ where: { organization_id: organizationId } }),
    ]);

    const openCriticalFindings = await this.findings
      .createQueryBuilder('f')
      .innerJoin('ehs_inspections', 'ins', 'ins.id = f.inspection_id')
      .where('ins.organization_id = :org AND f.severity = :sev AND f.status = :st', {
        org: organizationId,
        sev: 'critical',
        st: 'open',
      })
      .getCount();

    return {
      total_incidents: totalIncidents,
      total_inspections: totalInspections,
      total_findings: totalFindings,
      total_trainings: totalTrainings,
      open_critical_findings: openCriticalFindings,
      by_severity: bySeverity,
      by_type: byType,
      by_status: byStatus,
    };
  }

  async listIncidents(organizationId: string, query: EhsQueryDto) {
    const page = Math.max(query.page ?? 1, 1);
    const limit = Math.min(Math.max(query.limit ?? 20, 1), 100);
    const skip = (page - 1) * limit;

    const qb = this.incidents.createQueryBuilder('i').where('i.organization_id = :org', { org: organizationId });

    if (query.q) {
      qb.andWhere('(i.title ILIKE :q OR i.description ILIKE :q)', { q: `%${query.q}%` });
    }

    const sortBy = query.sort_by ?? 'created_at';
    const sortOrder = query.sort_order ?? 'DESC';
    qb.orderBy(`i.${sortBy}`, sortOrder as 'ASC' | 'DESC');

    qb.skip(skip).take(limit);

    const [items, total] = await qb.getManyAndCount();

    return { items, total, page, limit, total_pages: Math.ceil(total / limit) };
  }

  async getIncidentById(organizationId: string, id: string) {
    const incident = await this.incidents.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!incident) throw new NotFoundException('Incident not found');
    return incident;
  }

  async createIncident(organizationId: string, actor: Actor, dto: CreateEhsIncidentDto) {
    if (dto.incident_type !== undefined && !EHS_INCIDENT_TYPES.includes(dto.incident_type)) {
      throw new BadRequestException('Invalid incident type');
    }
    if (dto.severity !== undefined && !EHS_INCIDENT_SEVERITIES.includes(dto.severity)) {
      throw new BadRequestException('Invalid severity');
    }

    const incidentNumber = await this.generateNumber(organizationId, 'EHSINC');

    const incident = this.incidents.create({
      organization_id: organizationId,
      incident_number: incidentNumber,
      title: dto.title,
      description: dto.description ?? '',
      incident_type: dto.incident_type ?? 'other',
      severity: dto.severity ?? 'minor',
      status: 'reported',
      incident_date: dto.incident_date ? new Date(dto.incident_date) : new Date(),
      reported_by: dto.reported_by ?? null,
      location: dto.location ?? null,
      department: dto.department ?? '',
      injured_party: dto.injured_party ?? '',
      nature_of_injury: dto.nature_of_injury ?? '',
      root_cause: dto.root_cause ?? '',
      corrective_action: dto.corrective_action ?? '',
      preventive_action: dto.preventive_action ?? '',
      lost_work_days: dto.lost_work_days ?? 0,
      restricted_work_days: dto.restricted_work_days ?? 0,
      created_by: actor.id ?? actor.user_id ?? null,
      updated_by: actor.id ?? actor.user_id ?? null,
    });

    const saved = await this.incidents.save(incident);

    const findingEntities = (dto.findings ?? []).map((f) =>
      this.findings.create({
        inspection_id: saved.id,
        title: f.title,
        description: f.description ?? '',
        severity: f.severity ?? 'medium',
        status: 'open',
        regulation_reference: f.regulation_reference ?? '',
        corrective_action: f.corrective_action ?? '',
        due_date: f.due_date ? new Date(f.due_date) : null,
        assigned_to: f.assigned_to ?? null,
        evidence_url: f.evidence_url ?? '',
        notes: f.notes ?? '',
      }),
    );

    if (findingEntities.length > 0) {
      await this.findings.save(findingEntities);
    }

    await this.audit.log({
      organization_id: organizationId,
      actor_user_id: actor.id,
      resource_type: 'ehs_incident',
      resource_id: saved.id,
      action: 'create',
      metadata: { incident_number: incidentNumber, title: dto.title },
    });

    await this.webhooks?.dispatchEvent?.(
      organizationId,
      'ehs_incident.created',
    {
      organization_id: organizationId,
      incident_id: saved.id,
      incident_number: incidentNumber,
      actor_user_id: actor.id,
    });

    return this.getIncidentById(organizationId, saved.id);
  }

  async updateIncident(organizationId: string, actor: Actor, id: string, dto: UpdateEhsIncidentDto) {
    const incident = await this.incidents.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!incident) throw new NotFoundException('Incident not found');

    if (dto.incident_type !== undefined && !EHS_INCIDENT_TYPES.includes(dto.incident_type)) {
      throw new BadRequestException('Invalid incident type');
    }
    if (dto.severity !== undefined && !EHS_INCIDENT_SEVERITIES.includes(dto.severity)) {
      throw new BadRequestException('Invalid severity');
    }
    if (dto.status !== undefined && !EHS_INCIDENT_STATUSES.includes(dto.status)) {
      throw new BadRequestException('Invalid status');
    }

    Object.assign(incident, {
      ...(dto.title !== undefined && { title: dto.title }),
      ...(dto.description !== undefined && { description: dto.description }),
      ...(dto.incident_type !== undefined && { incident_type: dto.incident_type }),
      ...(dto.severity !== undefined && { severity: dto.severity }),
      ...(dto.status !== undefined && { status: dto.status }),
      ...(dto.root_cause !== undefined && { root_cause: dto.root_cause }),
      ...(dto.corrective_action !== undefined && { corrective_action: dto.corrective_action }),
      ...(dto.preventive_action !== undefined && { preventive_action: dto.preventive_action }),
      ...(dto.notes !== undefined && { notes: dto.notes }),
      updated_by: actor.id ?? actor.user_id ?? null,
    });

    const saved = await this.incidents.save(incident);

    await this.audit.log({
      organization_id: organizationId,
      actor_user_id: actor.id,
      resource_type: 'ehs_incident',
      resource_id: id,
      action: 'update',
      metadata: { changed_fields: Object.keys(dto) },
    });

    return this.getIncidentById(organizationId, id);
  }

  async removeIncident(organizationId: string, actor: Actor, id: string) {
    const incident = await this.incidents.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!incident) throw new NotFoundException('Incident not found');

    await this.incidents.remove(incident);

    await this.audit.log({
      organization_id: organizationId,
      actor_user_id: actor.id,
      resource_type: 'ehs_incident',
      resource_id: id,
      action: 'delete',
      metadata: { incident_number: incident.incident_number, title: incident.title },
    });

    await this.webhooks?.dispatchEvent?.(
      organizationId,
      'ehs_incident.deleted',
    {
      organization_id: organizationId,
      incident_id: id,
      actor_user_id: actor.id,
    });

    return { deleted: true, id };
  }

  async listInspections(organizationId: string, query: EhsQueryDto) {
    const page = Math.max(query.page ?? 1, 1);
    const limit = Math.min(Math.max(query.limit ?? 20, 1), 100);
    const skip = (page - 1) * limit;

    const qb = this.inspections.createQueryBuilder('ins').where('ins.organization_id = :org', { org: organizationId });

    if (query.q) {
      qb.andWhere('(ins.title ILIKE :q OR ins.description ILIKE :q)', { q: `%${query.q}%` });
    }

    const sortBy = query.sort_by ?? 'created_at';
    const sortOrder = query.sort_order ?? 'DESC';
    qb.orderBy(`ins.${sortBy}`, sortOrder as 'ASC' | 'DESC');

    qb.skip(skip).take(limit);

    const [items, total] = await qb.getManyAndCount();

    return { items, total, page, limit, total_pages: Math.ceil(total / limit) };
  }

  async createInspection(organizationId: string, actor: Actor, dto: CreateEhsInspectionDto) {
    if (dto.inspection_type !== undefined && !EHS_INSPECTION_TYPES.includes(dto.inspection_type)) {
      throw new BadRequestException('Invalid inspection type');
    }

    const inspectionNumber = await this.generateNumber(organizationId, 'EHSINS');

    const inspection = this.inspections.create({
      organization_id: organizationId,
      inspection_number: inspectionNumber,
      title: dto.title,
      description: dto.description ?? '',
      inspection_type: dto.inspection_type ?? 'routine',
      status: 'scheduled',
      inspection_date: dto.inspection_date ? new Date(dto.inspection_date) : new Date(),
      inspector: dto.inspector ?? null,
      location: dto.location ?? null,
      department: dto.department ?? '',
      findings_count: 0,
      critical_findings: 0,
      major_findings: 0,
      minor_findings: 0,
      summary: dto.summary ?? '',
      recommendations: dto.recommendations ?? '',
      compliance_status: 'pending',
      created_by: actor.id ?? actor.user_id ?? null,
      updated_by: actor.id ?? actor.user_id ?? null,
    });

    const saved = await this.inspections.save(inspection);

    const findingEntities = (dto.findings ?? []).map((f) =>
      this.findings.create({
        inspection_id: saved.id,
        title: f.title,
        description: f.description ?? '',
        severity: f.severity ?? 'medium',
        status: 'open',
        regulation_reference: f.regulation_reference ?? '',
        corrective_action: f.corrective_action ?? '',
        due_date: f.due_date ? new Date(f.due_date) : null,
        assigned_to: f.assigned_to ?? null,
        evidence_url: f.evidence_url ?? '',
        notes: f.notes ?? '',
      }),
    );

    if (findingEntities.length > 0) {
      await this.findings.save(findingEntities);

      const critical = findingEntities.filter((f) => f.severity === 'critical').length;
      const major = findingEntities.filter((f) => f.severity === 'high').length;
      const minor = findingEntities.filter((f) => f.severity === 'medium' || f.severity === 'low').length;

      saved.findings_count = findingEntities.length;
      saved.critical_findings = critical;
      saved.major_findings = major;
      saved.minor_findings = minor;
      saved.compliance_status = critical > 0 ? 'non_compliant' : major > 0 ? 'partial' : 'compliant';
      await this.inspections.save(saved);
    }

    await this.audit.log({
      organization_id: organizationId,
      actor_user_id: actor.id,
      resource_type: 'ehs_inspection',
      resource_id: saved.id,
      action: 'create',
      metadata: { inspection_number: inspectionNumber, title: dto.title },
    });

    return saved;
  }

  async listTrainings(organizationId: string, query: EhsQueryDto) {
    const page = Math.max(query.page ?? 1, 1);
    const limit = Math.min(Math.max(query.limit ?? 20, 1), 100);
    const skip = (page - 1) * limit;

    const qb = this.trainings.createQueryBuilder('t').where('t.organization_id = :org', { org: organizationId });

    if (query.q) {
      qb.andWhere('(t.title ILIKE :q OR t.description ILIKE :q)', { q: `%${query.q}%` });
    }

    const sortBy = query.sort_by ?? 'created_at';
    const sortOrder = query.sort_order ?? 'DESC';
    qb.orderBy(`t.${sortBy}`, sortOrder as 'ASC' | 'DESC');

    qb.skip(skip).take(limit);

    const [items, total] = await qb.getManyAndCount();

    return { items, total, page, limit, total_pages: Math.ceil(total / limit) };
  }

  async createTraining(organizationId: string, actor: Actor, dto: CreateEhsTrainingDto) {
    if (dto.training_type !== undefined && !EHS_TRAINING_TYPES.includes(dto.training_type)) {
      throw new BadRequestException('Invalid training type');
    }

    const trainingNumber = await this.generateNumber(organizationId, 'EHSTRN');

    const training = this.trainings.create({
      organization_id: organizationId,
      training_number: trainingNumber,
      title: dto.title,
      description: dto.description ?? '',
      training_type: dto.training_type ?? 'general_safety',
      status: 'scheduled',
      training_date: dto.training_date ? new Date(dto.training_date) : new Date(),
      expiry_date: dto.expiry_date ? new Date(dto.expiry_date) : null,
      trainer: dto.trainer ?? null,
      location: dto.location ?? '',
      attendee_count: dto.attendee_count ?? 0,
      passed_count: dto.passed_count ?? 0,
      curriculum: dto.curriculum ?? '',
      materials_url: '',
      certification_body: dto.certification_body ?? '',
      is_mandatory: dto.is_mandatory ?? false,
      validity_period_days: dto.validity_period_days ?? 365,
      created_by: actor.id ?? actor.user_id ?? null,
      updated_by: actor.id ?? actor.user_id ?? null,
    });

    const saved = await this.trainings.save(training);

    await this.audit.log({
      organization_id: organizationId,
      actor_user_id: actor.id,
      resource_type: 'ehs_training',
      resource_id: saved.id,
      action: 'create',
      metadata: { training_number: trainingNumber, title: dto.title },
    });

    return saved;
  }

  private async generateNumber(organizationId: string, prefix: string): Promise<string> {
    const count = await this.incidents.count({ where: { organization_id: organizationId } }) +
      await this.inspections.count({ where: { organization_id: organizationId } }) +
      await this.trainings.count({ where: { organization_id: organizationId } });
    return `${prefix}-${String(count + 1).padStart(6, '0')}`;
  }
}
