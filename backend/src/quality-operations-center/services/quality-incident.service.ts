import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { QualityIncident } from '../entities/quality-incident.entity';
import { CreateIncidentDto } from '../dto/create-incident.dto';
import { AuditService } from '../../audit/audit.service';
import { WebhooksService } from '../../webhooks/webhooks.service';
import { requireString } from '../../utils/validation.util';

@Injectable()
export class QualityIncidentService {
  private readonly logger = new Logger(QualityIncidentService.name);

  constructor(
    @InjectRepository(QualityIncident)
    private readonly incidentRepo: Repository<QualityIncident>,
    private readonly auditService: AuditService,
    private readonly webhooks: WebhooksService,
  ) {}

  async create(
    organizationId: string,
    user: any,
    dto: CreateIncidentDto,
  ): Promise<QualityIncident> {
    const title = requireString(dto.title, 'title', { min: 1, max: 300 });

    const incidentNumber = `INC-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Date.now().toString().slice(-5)}`;

    const incident = this.incidentRepo.create({
      organization_id: organizationId,
      incident_number: incidentNumber,
      title,
      description: dto.description || '',
      severity: dto.severity || 'medium',
      category: dto.category || 'quality',
      incident_location: dto.incident_location || {},
      affected_products: dto.affected_products || [],
      estimated_loss: dto.estimated_loss || 0,
      currency: dto.currency || 'USD',
      reported_by: user.id,
      reported_by_name: `${user.first_name || ''} ${user.last_name || ''}`.trim() || user.email,
      status: 'reported',
    });

    const saved = await this.incidentRepo.save(incident);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: user.id,
      action: 'quality.incident_create',
      resource_type: 'quality_incident',
      resource_id: saved.id,
      metadata: { incident_number: saved.incident_number, severity: saved.severity },
    });

    await this.webhooks.dispatchEvent(organizationId, 'quality.incident_created', {
      incident_id: saved.id,
      incident_number: saved.incident_number,
      title: saved.title,
      severity: saved.severity,
    });

    return saved;
  }

  async findAll(
    organizationId: string,
    filters: { status?: string; severity?: string; category?: string } = {},
  ): Promise<QualityIncident[]> {
    const qb = this.incidentRepo
      .createQueryBuilder('qi')
      .where('qi.organization_id = :orgId', { orgId: organizationId });

    if (filters.status) {
      qb.andWhere('qi.status = :status', { status: filters.status });
    }
    if (filters.severity) {
      qb.andWhere('qi.severity = :severity', { severity: filters.severity });
    }
    if (filters.category) {
      qb.andWhere('qi.category = :category', { category: filters.category });
    }

    return qb.orderBy('qi.created_at', 'DESC').take(100).getMany();
  }

  async findOne(organizationId: string, id: string): Promise<QualityIncident> {
    const incident = await this.incidentRepo.findOne({
      where: { id, organization_id: organizationId },
    });

    if (!incident) {
      throw new NotFoundException('Incident not found');
    }

    return incident;
  }

  async update(
    organizationId: string,
    user: any,
    id: string,
    dto: Partial<CreateIncidentDto>,
  ): Promise<QualityIncident> {
    const incident = await this.incidentRepo.findOne({
      where: { id, organization_id: organizationId },
    });

    if (!incident) {
      throw new NotFoundException('Incident not found');
    }

    if (dto.title) incident.title = dto.title;
    if (dto.description !== undefined) incident.description = dto.description;
    if (dto.severity) incident.severity = dto.severity;
    if (dto.category) incident.category = dto.category;
    if (dto.incident_location) incident.incident_location = dto.incident_location;
    if (dto.affected_products) incident.affected_products = dto.affected_products;
    if (dto.estimated_loss !== undefined) incident.estimated_loss = dto.estimated_loss;
    if (dto.currency) incident.currency = dto.currency;

    const saved = await this.incidentRepo.save(incident);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: user.id,
      action: 'quality.incident_update',
      resource_type: 'quality_incident',
      resource_id: saved.id,
    });

    return saved;
  }

  async updateStatus(
    organizationId: string,
    id: string,
    user: any,
    status: string,
    notes?: string,
  ): Promise<QualityIncident> {
    const incident = await this.incidentRepo.findOne({
      where: { id, organization_id: organizationId },
    });

    if (!incident) {
      throw new NotFoundException('Incident not found');
    }

    const validStatuses = ['reported', 'investigating', 'containment', 'resolved', 'closed', 'archived'];
    if (!validStatuses.includes(status)) {
      throw new BadRequestException(`Invalid status. Must be one of: ${validStatuses.join(', ')}`);
    }

    const oldStatus = incident.status;
    incident.status = status as any;

    if (status === 'closed') {
      incident.closed_at = new Date();
    }

    const saved = await this.incidentRepo.save(incident);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: user.id,
      action: 'quality.incident_status_change',
      resource_type: 'quality_incident',
      resource_id: saved.id,
      metadata: { old_status: oldStatus, new_status: status, notes: notes || '' },
    });

    await this.webhooks.dispatchEvent(organizationId, 'quality.incident_status_changed', {
      incident_id: saved.id,
      incident_number: saved.incident_number,
      old_status: oldStatus,
      new_status: status,
    });

    return saved;
  }

  async getSummary(organizationId: string): Promise<{
    total_incidents: number;
    by_status: Record<string, number>;
    by_severity: Record<string, number>;
    total_estimated_loss: number;
    recent_incidents: QualityIncident[];
  }> {
    const incidents = await this.incidentRepo.find({
      where: { organization_id: organizationId },
      order: { created_at: 'DESC' },
    });

    const byStatus: Record<string, number> = {};
    const bySeverity: Record<string, number> = {};
    let totalLoss = 0;

    for (const inc of incidents) {
      byStatus[inc.status] = (byStatus[inc.status] || 0) + 1;
      bySeverity[inc.severity] = (bySeverity[inc.severity] || 0) + 1;
      totalLoss += Number(inc.estimated_loss || 0);
    }

    return {
      total_incidents: incidents.length,
      by_status: byStatus,
      by_severity: bySeverity,
      total_estimated_loss: totalLoss,
      recent_incidents: incidents.slice(0, 10),
    };
  }

  async delete(organizationId: string, id: string): Promise<void> {
    const incident = await this.incidentRepo.findOne({
      where: { id, organization_id: organizationId },
    });

    if (!incident) {
      throw new NotFoundException('Incident not found');
    }

    await this.incidentRepo.remove(incident);

    await this.auditService.log({
      organization_id: organizationId,
      action: 'quality.incident_delete',
      resource_type: 'quality_incident',
      resource_id: id,
    });
  }
}