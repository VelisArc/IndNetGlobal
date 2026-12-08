import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  SecurityIncident,
  SecurityAlert,
  IncidentSeverity,
  IncidentStatus,
  IncidentType,
} from '../entities';
import {
  CreateIncidentDto,
  UpdateIncidentDto,
  ListIncidentsDto,
  IncidentResponseDto,
} from '../dto';

@Injectable()
export class SecurityOperationsCenterService {
  private readonly logger = new Logger(SecurityOperationsCenterService.name);

  constructor(
    @InjectRepository(SecurityIncident)
    private readonly incidentRepository: Repository<SecurityIncident>,
    @InjectRepository(SecurityAlert)
    private readonly alertRepository: Repository<SecurityAlert>,
  ) {}

  async createIncident(
    dto: CreateIncidentDto,
    organizationId: string,
    userId: string,
  ): Promise<IncidentResponseDto> {
    const incident = this.incidentRepository.create({
      ...dto,
      organization_id: organizationId,
      created_by_id: userId,
      severity: dto.severity ?? IncidentSeverity.MEDIUM,
      status: dto.status ?? IncidentStatus.OPEN,
      indicators_of_compromise: dto.indicators_of_compromise ?? {},
      attack_vector: dto.attack_vector ?? {},
      response_actions: dto.response_actions ?? [],
      evidence: dto.evidence ?? [],
      risk_score: dto.risk_score ?? 0,
      impact_scope: dto.impact_scope ?? 0,
    });
    const saved = await this.incidentRepository.save(incident);
    return this.toResponse(saved);
  }

  async listIncidents(
    dto: ListIncidentsDto,
    organizationId: string,
  ): Promise<{ data: IncidentResponseDto[]; total: number }> {
    const page = dto.page ?? 1;
    const limit = dto.limit ?? 20;
    const skip = (page - 1) * limit;

    const qb = this.incidentRepository
      .createQueryBuilder('i')
      .where('i.organization_id = :orgId', { orgId: organizationId });

    if (dto.search) {
      qb.andWhere('(i.incident_title ILIKE :search OR i.description ILIKE :search)', {
        search: `%${dto.search}%`,
      });
    }
    if (dto.incident_type) {
      qb.andWhere('i.incident_type = :type', { type: dto.incident_type });
    }
    if (dto.severity) {
      qb.andWhere('i.severity = :severity', { severity: dto.severity });
    }
    if (dto.status) {
      qb.andWhere('i.status = :status', { status: dto.status });
    }

    qb.orderBy('i.created_at', 'DESC').skip(skip).take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { data: items.map((i) => this.toResponse(i)), total };
  }

  async getIncident(
    id: string,
    organizationId: string,
  ): Promise<IncidentResponseDto> {
    const incident = await this.incidentRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!incident) {
      throw new NotFoundException('Security incident not found');
    }
    return this.toResponse(incident);
  }

  async updateIncident(
    id: string,
    dto: UpdateIncidentDto,
    organizationId: string,
  ): Promise<IncidentResponseDto> {
    const incident = await this.incidentRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!incident) {
      throw new NotFoundException('Security incident not found');
    }
    Object.assign(incident, dto);
    const saved = await this.incidentRepository.save(incident);
    return this.toResponse(saved);
  }

  async deleteIncident(
    id: string,
    organizationId: string,
  ): Promise<void> {
    const incident = await this.incidentRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!incident) {
      throw new NotFoundException('Security incident not found');
    }
    await this.incidentRepository.remove(incident);
  }

  async createAlert(
    organizationId: string,
    title: string,
    severity: IncidentSeverity,
    sourceSystem: string,
    alertData: any,
    triggerRule: string,
    incidentId?: string,
  ): Promise<any> {
    const alert = this.alertRepository.create({
      organization_id: organizationId,
      incident_id: incidentId,
      alert_title: title,
      description: '',
      severity,
      status: 'new',
      source_system: sourceSystem,
      alert_data: alertData,
      trigger_rule: triggerRule,
      is_false_positive: false,
    });
    const saved = await this.alertRepository.save(alert);
    return saved;
  }

  async resolveIncident(
    id: string,
    organizationId: string,
    userId: string,
    resolutionSummary: string,
  ): Promise<IncidentResponseDto> {
    const incident = await this.incidentRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!incident) {
      throw new NotFoundException('Security incident not found');
    }
    incident.status = IncidentStatus.RESOLVED;
    incident.resolved_at = new Date();
    incident.resolution_summary = resolutionSummary;
    const saved = await this.incidentRepository.save(incident);
    return this.toResponse(saved);
  }

  async closeIncident(
    id: string,
    organizationId: string,
    userId: string,
  ): Promise<IncidentResponseDto> {
    const incident = await this.incidentRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!incident) {
      throw new NotFoundException('Security incident not found');
    }
    incident.status = IncidentStatus.CLOSED;
    incident.closed_at = new Date();
    const saved = await this.incidentRepository.save(incident);
    return this.toResponse(saved);
  }

  async getStats(organizationId: string): Promise<any> {
    const incidents = await this.incidentRepository.find({
      where: { organization_id: organizationId },
    });
    const alerts = await this.alertRepository.find({
      where: { organization_id: organizationId },
    });
    return {
      total_incidents: incidents.length,
      open_incidents: incidents.filter((i) => i.status === IncidentStatus.OPEN).length,
      in_progress_incidents: incidents.filter(
        (i) => i.status === IncidentStatus.IN_PROGRESS,
      ).length,
      resolved_incidents: incidents.filter(
        (i) => i.status === IncidentStatus.RESOLVED,
      ).length,
      closed_incidents: incidents.filter((i) => i.status === IncidentStatus.CLOSED).length,
      critical_incidents: incidents.filter(
        (i) => i.severity === IncidentSeverity.CRITICAL,
      ).length,
      high_incidents: incidents.filter(
        (i) => i.severity === IncidentSeverity.HIGH,
      ).length,
      by_type: incidents.reduce((acc, i) => {
        acc[i.incident_type] = (acc[i.incident_type] ?? 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      by_status: incidents.reduce((acc, i) => {
        acc[i.status] = (acc[i.status] ?? 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      by_severity: incidents.reduce((acc, i) => {
        acc[i.severity] = (acc[i.severity] ?? 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      avg_risk_score:
        incidents.length > 0
          ? Math.round(
              (incidents.reduce((s, i) => s + Number(i.risk_score || 0), 0) /
                incidents.length) *
                100,
            ) / 100
          : 0,
      total_alerts: alerts.length,
      open_alerts: alerts.filter((a) => a.status === 'new').length,
      false_positive_alerts: alerts.filter((a) => a.is_false_positive).length,
    };
  }

  private toResponse(incident: SecurityIncident): IncidentResponseDto {
    return {
      id: incident.id,
      organization_id: incident.organization_id,
      created_by_id: incident.created_by_id,
      incident_title: incident.incident_title,
      description: incident.description,
      incident_type: incident.incident_type,
      severity: incident.severity,
      status: incident.status,
      source: incident.source,
      source_ip: incident.source_ip,
      destination_ip: incident.destination_ip,
      affected_assets: incident.affected_assets,
      indicators_of_compromise: incident.indicators_of_compromise,
      attack_vector: incident.attack_vector,
      response_actions: incident.response_actions,
      evidence: incident.evidence,
      assigned_to: incident.assigned_to,
      assigned_team: incident.assigned_team,
      risk_score: incident.risk_score,
      impact_scope: incident.impact_scope,
      root_cause: incident.root_cause,
      resolution_summary: incident.resolution_summary,
      detected_at: incident.detected_at,
      resolved_at: incident.resolved_at,
      closed_at: incident.closed_at,
      created_at: incident.created_at,
      updated_at: incident.updated_at,
    };
  }
}
