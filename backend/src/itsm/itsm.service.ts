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
import { WebhooksService } from '../webhooks/webhooks.service';
import { Incident } from './entities/incident.entity';
import { Problem } from './entities/problem.entity';
import { Change } from './entities/change.entity';
import {
  requireEnum,
  requireFields,
  requireNumber,
  requireString,
} from '../utils/validation.util';

const round2 = (n: number): number => Math.round(n * 100) / 100;

@Injectable()
export class ItsmService {
  private readonly logger = new Logger(ItsmService.name);

  constructor(
    @InjectRepository(Incident)
    private readonly incidentRepo: Repository<Incident>,
    @InjectRepository(Problem)
    private readonly problemRepo: Repository<Problem>,
    @InjectRepository(Change)
    private readonly changeRepo: Repository<Change>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  async getSummary(orgId: string) {
    const [incidents, problems, changes] = await Promise.all([
      this.incidentRepo.find({ where: { organization_id: orgId } }),
      this.problemRepo.find({ where: { organization_id: orgId } }),
      this.changeRepo.find({ where: { organization_id: orgId } }),
    ]);

    const openIncidents = incidents.filter(
      (i) => i.status === 'open' || i.status === 'in_progress',
    ).length;
    const criticalIncidents = incidents.filter(
      (i) => i.priority === 'critical',
    ).length;
    const resolvedIncidents = incidents.filter(
      (i) => i.status === 'resolved' || i.status === 'closed',
    ).length;

    const openProblems = problems.filter(
      (p) => p.status !== 'resolved' && p.status !== 'closed',
    ).length;

    const approvedChanges = changes.filter(
      (c) => c.status === 'approved' || c.status === 'scheduled' || c.status === 'implementing',
    ).length;
    const implementedChanges = changes.filter(
      (c) => c.status === 'implemented' || c.status === 'reviewed' || c.status === 'closed',
    ).length;

    const byPriority: Record<string, number> = {};
    for (const i of incidents) {
      byPriority[i.priority] = (byPriority[i.priority] || 0) + 1;
    }

    const byStatus: Record<string, number> = {};
    for (const i of incidents) {
      byStatus[i.status] = (byStatus[i.status] || 0) + 1;
    }

    return {
      total_incidents: incidents.length,
      open_incidents: openIncidents,
      critical_incidents: criticalIncidents,
      resolved_incidents: resolvedIncidents,
      total_problems: problems.length,
      open_problems: openProblems,
      total_changes: changes.length,
      approved_changes: approvedChanges,
      implemented_changes: implementedChanges,
      incidents_by_priority: byPriority,
      incidents_by_status: byStatus,
    };
  }

  // ============ INCIDENTS ============

  async listIncidents(orgId: string, filters: { status?: string; priority?: string } = {}) {
    const qb = this.incidentRepo
      .createQueryBuilder('i')
      .where('i.organization_id = :orgId', { orgId });
    if (filters.status) {
      qb.andWhere('i.status = :status', { status: filters.status });
    }
    if (filters.priority) {
      qb.andWhere('i.priority = :priority', { priority: filters.priority });
    }
    return qb.orderBy('i.created_at', 'DESC').getMany();
  }

  async getIncident(orgId: string, id: string) {
    const incident = await this.incidentRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!incident) throw new NotFoundException('Incident not found');
    return incident;
  }

  async createIncident(
    actor: any,
    body: {
      incident_number: string;
      title: string;
      description?: string;
      category: string;
      priority: string;
      requester_id?: string | null;
      requester_name?: string | null;
      tags?: string[];
    },
  ) {
    const orgId = actor.organization_id;
    requireFields(body, ['incident_number', 'title', 'category', 'priority']);
    const incidentNumber = requireString(
      body.incident_number,
      'incident_number',
      { min: 1, max: 100 },
    );
    const title = requireString(body.title, 'title', { min: 2, max: 200 });
    const category = requireEnum(body.category, 'category', [
      'incident',
      'service_request',
      'problem',
      'change_request',
    ]);
    const priority = requireEnum(body.priority, 'priority', [
      'low',
      'medium',
      'high',
      'critical',
    ]);

    const existing = await this.incidentRepo.findOne({
      where: { organization_id: orgId, incident_number: incidentNumber },
    });
    if (existing) {
      throw new ConflictException(
        'An incident with this incident_number already exists',
      );
    }

    const saved = await this.incidentRepo.save(
      this.incidentRepo.create({
        organization_id: orgId,
        incident_number: incidentNumber,
        title,
        description: String(body.description || '').slice(0, 2000),
        category,
        status: 'open',
        priority,
        requester_id: body.requester_id || null,
        requester_name: body.requester_name || null,
        assignment: null,
        sla: null,
        tags: Array.isArray(body.tags) ? body.tags : [],
        related_links: [],
        resolution_summary: '',
        created_by: actor.id || null,
      }),
    );

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'itsm.incident_create',
      resource_type: 'itsm_incident',
      resource_id: saved.id,
      metadata: {
        incident_number: saved.incident_number,
        priority: saved.priority,
        category: saved.category,
      },
    });

    await this.webhooks?.dispatchEvent(orgId, 'itsm.incident_created', {
      incident_id: saved.id,
      incident_number: saved.incident_number,
      priority: saved.priority,
    });

    return saved;
  }

  async updateIncident(
    orgId: string,
    id: string,
    actor: any,
    body: {
      title?: string;
      description?: string;
      status?: string;
      priority?: string;
      assignment?: Record<string, unknown>;
      resolution_summary?: string;
    },
  ) {
    const incident = await this.incidentRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!incident) throw new NotFoundException('Incident not found');

    if (body.title !== undefined) {
      incident.title = requireString(body.title, 'title', { min: 2, max: 200 });
    }
    if (body.description !== undefined) {
      incident.description = String(body.description || '').slice(0, 2000);
    }
    if (body.status !== undefined) {
      incident.status = requireEnum(body.status, 'status', [
        'open',
        'in_progress',
        'pending_user',
        'resolved',
        'closed',
        'reopened',
      ]);
    }
    if (body.priority !== undefined) {
      incident.priority = requireEnum(body.priority, 'priority', [
        'low',
        'medium',
        'high',
        'critical',
      ]);
    }
    if (body.assignment !== undefined) {
      incident.assignment = body.assignment;
    }
    if (body.resolution_summary !== undefined) {
      incident.resolution_summary = String(body.resolution_summary || '').slice(0, 2000);
      if (body.resolution_summary && !incident.resolved_at) {
        incident.resolved_at = new Date();
      }
    }
    incident.version += 1;
    const saved = await this.incidentRepo.save(incident);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'itsm.incident_update',
      resource_type: 'itsm_incident',
      resource_id: saved.id,
      metadata: { fields: Object.keys(body) },
    });

    return saved;
  }

  async assignIncident(
    orgId: string,
    id: string,
    actor: any,
    body: { assignee_id: string; assignee_name: string; assignee_email?: string },
  ) {
    const incident = await this.incidentRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!incident) throw new NotFoundException('Incident not found');

    incident.assignment = {
      assignee_id: body.assignee_id,
      assignee_name: body.assignee_name,
      assignee_email: body.assignee_email || null,
      assigned_at: new Date().toISOString(),
      assigned_by: actor.id || null,
    };
    incident.status = 'in_progress';
    incident.version += 1;
    const saved = await this.incidentRepo.save(incident);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'itsm.incident_assign',
      resource_type: 'itsm_incident',
      resource_id: saved.id,
      metadata: { assignee_id: body.assignee_id },
    });

    return saved;
  }

  // ============ PROBLEMS ============

  async listProblems(orgId: string) {
    return this.problemRepo.find({
      where: { organization_id: orgId },
      order: { created_at: 'DESC' },
    });
  }

  async getProblem(orgId: string, id: string) {
    const problem = await this.problemRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!problem) throw new NotFoundException('Problem not found');
    return problem;
  }

  async createProblem(
    actor: any,
    body: {
      problem_number: string;
      title: string;
      description?: string;
      priority: string;
    },
  ) {
    const orgId = actor.organization_id;
    requireFields(body, ['problem_number', 'title', 'priority']);
    const problemNumber = requireString(
      body.problem_number,
      'problem_number',
      { min: 1, max: 100 },
    );
    const title = requireString(body.title, 'title', { min: 2, max: 200 });
    const priority = requireEnum(body.priority, 'priority', [
      'low',
      'medium',
      'high',
      'critical',
    ]);

    const existing = await this.problemRepo.findOne({
      where: { organization_id: orgId, problem_number: problemNumber },
    });
    if (existing) {
      throw new ConflictException(
        'A problem with this problem_number already exists',
      );
    }

    const saved = await this.problemRepo.save(
      this.problemRepo.create({
        organization_id: orgId,
        problem_number: problemNumber,
        title,
        description: String(body.description || '').slice(0, 2000),
        status: 'open',
        priority,
        root_causes: [],
        workarounds: [],
        related_incident_ids: [],
        related_change_ids: [],
        resolution_summary: '',
        created_by: actor.id || null,
      }),
    );

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'itsm.problem_create',
      resource_type: 'itsm_problem',
      resource_id: saved.id,
      metadata: {
        problem_number: saved.problem_number,
        priority: saved.priority,
      },
    });

    return saved;
  }

  // ============ CHANGES ============

  async listChanges(orgId: string) {
    return this.changeRepo.find({
      where: { organization_id: orgId },
      order: { created_at: 'DESC' },
    });
  }

  async getChange(orgId: string, id: string) {
    const change = await this.changeRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!change) throw new NotFoundException('Change not found');
    return change;
  }

  async createChange(
    actor: any,
    body: {
      change_number: string;
      title: string;
      description?: string;
      type: string;
    },
  ) {
    const orgId = actor.organization_id;
    requireFields(body, ['change_number', 'title', 'type']);
    const changeNumber = requireString(
      body.change_number,
      'change_number',
      { min: 1, max: 100 },
    );
    const title = requireString(body.title, 'title', { min: 2, max: 200 });
    const type = requireEnum(body.type, 'type', [
      'standard',
      'normal',
      'emergency',
    ]);

    const existing = await this.changeRepo.findOne({
      where: { organization_id: orgId, change_number: changeNumber },
    });
    if (existing) {
      throw new ConflictException(
        'A change with this change_number already exists',
      );
    }

    const saved = await this.changeRepo.save(
      this.changeRepo.create({
        organization_id: orgId,
        change_number: changeNumber,
        title,
        description: String(body.description || '').slice(0, 2000),
        type,
        status: 'draft',
        requester_id: null,
        requester_name: null,
        risk_assessment: null,
        approvals: [],
        related_incident_ids: [],
        related_problem_ids: [],
        implementation_summary: '',
        rollback_summary: '',
        created_by: actor.id || null,
      }),
    );

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'itsm.change_create',
      resource_type: 'itsm_change',
      resource_id: saved.id,
      metadata: {
        change_number: saved.change_number,
        type: saved.type,
      },
    });

    return saved;
  }
}
