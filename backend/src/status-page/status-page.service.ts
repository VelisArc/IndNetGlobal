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
import {
  StatusIncident,
  StatusComponent,
  INCIDENT_STATUS,
  INCIDENT_SEVERITY,
  COMPONENT_STATUS,
  IncidentUpdate,
  AffectedComponent,
} from './entities/status-incident.entity';
import {
  requireEnum,
  requireFields,
  requireNumber,
  requireString,
} from '../utils/validation.util';
import { ComponentStatus } from './entities/status-incident.entity';

@Injectable()
export class StatusPageService {
  private readonly logger = new Logger(StatusPageService.name);

  constructor(
    @InjectRepository(StatusIncident)
    private readonly incidentRepo: Repository<StatusIncident>,
    @InjectRepository(StatusComponent)
    private readonly componentRepo: Repository<StatusComponent>,
    private readonly auditService: AuditService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  // ==================== INCIDENTS ====================

  async listIncidents(
    orgId: string,
    filters: {
      status?: string;
      severity?: string;
      page: number;
      limit: number;
    },
  ) {
    const qb = this.incidentRepo
      .createQueryBuilder('i')
      .where('i.organization_id = :orgId', { orgId });
    if (filters.status)
      qb.andWhere('i.status = :status', { status: filters.status });
    if (filters.severity)
      qb.andWhere('i.severity = :sev', { sev: filters.severity });
    const [incidents, total] = await qb
      .orderBy('i.started_at', 'DESC')
      .skip((filters.page - 1) * filters.limit)
      .take(filters.limit)
      .getManyAndCount();
    return {
      incidents,
      total,
      page: filters.page,
      limit: filters.limit,
      totalPages: Math.max(Math.ceil(total / filters.limit), 1),
    };
  }

  async createIncident(
    actor: any,
    body: {
      name: string;
      description: string;
      severity: string;
      affected_components?: AffectedComponent[];
      started_at?: string;
    },
  ) {
    const orgId = actor.organization_id;
    requireFields(body, ['name', 'description', 'severity']);
    const severity = requireEnum(body.severity, 'severity', INCIDENT_SEVERITY);

    // Resolve component statuses to degraded/outage based on severity
    const components: AffectedComponent[] = [];
    if (Array.isArray(body.affected_components)) {
      for (const ac of body.affected_components) {
        const comp = await this.componentRepo.findOne({
          where: { id: ac.component_id, organization_id: orgId },
        });
        if (!comp) {
          throw new BadRequestException(
            `Component ${ac.component_id} not found`,
          );
        }
        const newStatus = severity === 'critical'
          ? 'major_outage'
          : severity === 'major'
          ? 'partial_outage'
          : 'degraded_performance';
        components.push({
          component_id: comp.id,
          component_name: comp.name,
          previous_status: comp.status,
          current_status: newStatus,
        });
        // Update component status
        comp.status = newStatus;
        comp.last_incident_at = new Date();
        await this.componentRepo.save(comp);
      }
    }

    const startedAt = body.started_at ? new Date(body.started_at) : new Date();
    const saved = await this.incidentRepo.save(
      this.incidentRepo.create({
        organization_id: orgId,
        incident_number: `INC-${Date.now().toString(36).toUpperCase()}`,
        name: requireString(body.name, 'name', { min: 2, max: 200 })!,
        description: requireString(body.description, 'description', {
          min: 10,
          max: 10000,
        })!,
        severity,
        status: 'investigating',
        affected_components: components,
        updates: [
          {
            timestamp: startedAt.toISOString(),
            status: 'investigating',
            message: 'Incident created',
            author: actor.id || 'system',
          },
        ],
        started_at: startedAt,
        created_by: actor.id || null,
      }),
    );

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'status.incident_create',
      resource_type: 'status_incident',
      resource_id: saved.id,
      metadata: { incident_number: saved.incident_number, severity },
    });
    await this.webhooks?.dispatchEvent(orgId, 'status.incident_created', {
      incident_id: saved.id,
      incident_number: saved.incident_number,
      severity,
    });
    return saved;
  }

  async getIncident(orgId: string, id: string) {
    const incident = await this.incidentRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!incident) throw new NotFoundException('Incident not found');
    return incident;
  }

  async addUpdate(
    orgId: string,
    id: string,
    actor: any,
    body: { status: string; message: string },
  ) {
    const incident = await this.getIncident(orgId, id);
    const status = requireEnum(body.status, 'status', INCIDENT_STATUS);
    requireFields(body as any, ['message']);

    const update: IncidentUpdate = {
      timestamp: new Date().toISOString(),
      status,
      message: requireString(body.message, 'message', { min: 2, max: 5000 })!,
      author: actor.id || 'system',
    };
    incident.updates = [...incident.updates, update];
    incident.status = status;
    if (status === 'resolved') {
      incident.resolved_at = new Date();
      // Restore components to operational
      for (const ac of incident.affected_components) {
        const comp = await this.componentRepo.findOne({
          where: { id: ac.component_id, organization_id: orgId },
        });
        if (comp) {
          comp.status = 'operational';
          await this.componentRepo.save(comp);
        }
      }
    }
    incident.version += 1;
    const saved = await this.incidentRepo.save(incident);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'status.incident_update',
      resource_type: 'status_incident',
      resource_id: saved.id,
      metadata: { status, message: update.message.slice(0, 100) },
    });
    await this.webhooks?.dispatchEvent(orgId, 'status.incident_updated', {
      incident_id: saved.id,
      incident_number: saved.incident_number,
      status,
    });
    return saved;
  }

  async addPostmortem(
    orgId: string,
    id: string,
    actor: any,
    body: { url?: string; summary?: string },
  ) {
    const incident = await this.getIncident(orgId, id);
    if (incident.status !== 'resolved' && incident.status !== 'postmortem') {
      throw new BadRequestException(
        'Postmortem can only be added to resolved incidents',
      );
    }
    incident.postmortem_url = body.url || null;
    incident.postmortem_summary = requireString(body.summary, 'summary', {
      max: 10000,
    }) || null;
    incident.status = 'postmortem';
    incident.version += 1;
    const saved = await this.incidentRepo.save(incident);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'status.incident_postmortem',
      resource_type: 'status_incident',
      resource_id: saved.id,
      metadata: {},
    });
    return saved;
  }

  // ==================== COMPONENTS ====================

  async listComponents(orgId: string) {
    return this.componentRepo.find({
      where: { organization_id: orgId },
      order: { group_name: 'ASC', sort_order: 'ASC', name: 'ASC' },
    });
  }

  async createComponent(
    actor: any,
    body: {
      name: string;
      description?: string;
      group_name?: string;
      sort_order?: number;
      visible_on_page?: boolean;
    },
  ) {
    const orgId = actor.organization_id;
    requireFields(body, ['name']);
    const saved = await this.componentRepo.save(
      this.componentRepo.create({
        organization_id: orgId,
        name: requireString(body.name, 'name', { min: 2, max: 80 })!,
        description: requireString(body.description, 'description', {
          max: 2000,
        }) || null,
        status: 'operational',
        group_name: body.group_name
          ? String(body.group_name).slice(0, 40)
          : null,
        sort_order: Math.trunc(body.sort_order ?? 0),
        visible_on_page: body.visible_on_page !== false,
        created_by: actor.id || null,
      }),
    );
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'status.component_create',
      resource_type: 'status_component',
      resource_id: saved.id,
      metadata: { name: saved.name },
    });
    return saved;
  }

  async updateComponent(
    orgId: string,
    id: string,
    actor: any,
    body: {
      name?: string;
      description?: string;
      group_name?: string;
      sort_order?: number;
      visible_on_page?: boolean;
      status?: string;
    },
  ) {
    const component = await this.componentRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!component) throw new NotFoundException('Component not found');
    if (body.name)
      component.name = requireString(body.name, 'name', { min: 2, max: 80 })!;
    if (body.description !== undefined)
      component.description = body.description
        ? String(body.description).slice(0, 2000)
        : null;
    if (body.group_name !== undefined)
      component.group_name = body.group_name
        ? String(body.group_name).slice(0, 40)
        : null;
    if (body.sort_order !== undefined)
      component.sort_order = Math.trunc(body.sort_order);
    if (body.visible_on_page !== undefined)
      component.visible_on_page = Boolean(body.visible_on_page);
    if (body.status)
      component.status = requireEnum(body.status, 'status', COMPONENT_STATUS);
    component.version += 1;
    const saved = await this.componentRepo.save(component);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'status.component_update',
      resource_type: 'status_component',
      resource_id: saved.id,
      metadata: {},
    });
    return saved;
  }

  async getPublicPage(orgId: string) {
    const [components, incidents] = await Promise.all([
      this.componentRepo.find({
        where: { organization_id: orgId, visible_on_page: true },
        order: { group_name: 'ASC', sort_order: 'ASC', name: 'ASC' },
      }),
      this.incidentRepo.find({
        where: { organization_id: orgId },
        order: { started_at: 'DESC' },
        take: 20,
      }),
    ]);
    const overallStatus = this.computeOverallStatus(components);
    return {
      generated_at: new Date().toISOString(),
      overall_status: overallStatus,
      components: components.map((c) => ({
        id: c.id,
        name: c.name,
        description: c.description,
        status: c.status,
        group_name: c.group_name,
      })),
      incidents: incidents.map((i) => ({
        id: i.id,
        incident_number: i.incident_number,
        name: i.name,
        severity: i.severity,
        status: i.status,
        started_at: i.started_at,
        resolved_at: i.resolved_at,
        updates: i.updates.slice(-3),
      })),
    };
  }

  private computeOverallStatus(
    components: StatusComponent[],
  ): ComponentStatus {
    if (components.some((c) => c.status === 'major_outage')) return 'major_outage';
    if (components.some((c) => c.status === 'partial_outage')) return 'partial_outage';
    if (components.some((c) => c.status === 'degraded_performance'))
      return 'degraded_performance';
    return 'operational';
  }

  async summary(orgId: string) {
    const [components, incidents] = await Promise.all([
      this.componentRepo.find({ where: { organization_id: orgId } }),
      this.incidentRepo.find({ where: { organization_id: orgId } }),
    ]);
    const openIncidents = incidents.filter((i) =>
      ['investigating', 'identified', 'monitoring'].includes(i.status),
    ).length;
    return {
      total_components: components.length,
      operational: components.filter((c) => c.status === 'operational').length,
      degraded: components.filter((c) => c.status === 'degraded_performance').length,
      partial_outage: components.filter((c) => c.status === 'partial_outage').length,
      major_outage: components.filter((c) => c.status === 'major_outage').length,
      total_incidents: incidents.length,
      open_incidents: openIncidents,
      resolved_this_month: incidents.filter((i) => {
        if (!i.resolved_at) return false;
        const d = new Date(i.resolved_at);
        const now = new Date();
        return (
          d.getFullYear() === now.getFullYear() &&
          d.getMonth() === now.getMonth()
        );
      }).length,
      overall_status: this.computeOverallStatus(components),
    };
  }
}
