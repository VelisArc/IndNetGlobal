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
  ChangeRequest,
  CHANGE_TYPE,
  CHANGE_STATUS,
  CHANGE_RISK,
  ChangeApproval,
} from './entities/change-request.entity';
import {
  requireEnum,
  requireFields,
  requireNumber,
  requireString,
} from '../utils/validation.util';

const round2 = (n: number): number => Math.round(n * 100) / 100;

@Injectable()
export class ChangeManagementService {
  private readonly logger = new Logger(ChangeManagementService.name);

  constructor(
    @InjectRepository(ChangeRequest)
    private readonly repo: Repository<ChangeRequest>,
    private readonly auditService: AuditService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  async list(
    orgId: string,
    filters: {
      status?: string;
      changeType?: string;
      riskLevel?: string;
      assignedTo?: string;
      page: number;
      limit: number;
    },
  ) {
    const qb = this.repo
      .createQueryBuilder('c')
      .where('c.organization_id = :orgId', { orgId });
    if (filters.status) qb.andWhere('c.status = :status', { status: filters.status });
    if (filters.changeType)
      qb.andWhere('c.change_type = :type', { type: filters.changeType });
    if (filters.riskLevel)
      qb.andWhere('c.risk_level = :risk', { risk: filters.riskLevel });
    if (filters.assignedTo)
      qb.andWhere('c.assigned_to = :assigned', { assigned: filters.assignedTo });
    const [changes, total] = await qb
      .orderBy('c.created_at', 'DESC')
      .skip((filters.page - 1) * filters.limit)
      .take(filters.limit)
      .getManyAndCount();
    return {
      changes,
      total,
      page: filters.page,
      limit: filters.limit,
      totalPages: Math.max(Math.ceil(total / filters.limit), 1),
    };
  }

  async create(
    actor: any,
    body: {
      title: string;
      description: string;
      change_type?: string;
      category?: string;
      risk_level?: string;
      impact_score?: number;
      likelihood_score?: number;
      affected_systems?: string[];
      rollback_plan?: string;
      implementation_plan?: string;
      test_plan?: string;
      cab_meeting_at?: string | null;
      implementation_start?: string | null;
      implementation_end?: string | null;
      required_approvals?: number;
      assigned_to?: string;
    },
  ) {
    const orgId = actor.organization_id;
    requireFields(body, ['title', 'description']);
    const changeType = requireEnum(
      body.change_type ?? 'normal',
      'change_type',
      CHANGE_TYPE,
    );
    const riskLevel = requireEnum(
      body.risk_level ?? 'medium',
      'risk_level',
      CHANGE_RISK,
    );
    const impact = requireNumber(body.impact_score ?? 3, 'impact_score', {
      min: 1,
      max: 5,
    })!;
    const likelihood = requireNumber(body.likelihood_score ?? 3, 'likelihood_score', {
      min: 1,
      max: 5,
    })!;

    const saved = await this.repo.save(
      this.repo.create({
        organization_id: orgId,
        change_number: `CHG-${Date.now().toString(36).toUpperCase()}`,
        title: requireString(body.title, 'title', { min: 2, max: 200 })!,
        description: requireString(body.description, 'description', {
          min: 10,
          max: 10000,
        })!,
        change_type: changeType,
        category: requireString(body.category ?? 'general', 'category', {
          min: 2,
          max: 80,
        })!,
        risk_level: riskLevel,
        impact_score: impact,
        likelihood_score: likelihood,
        risk_score: impact * likelihood,
        status: 'draft',
        affected_systems: Array.isArray(body.affected_systems)
          ? body.affected_systems
          : [],
        rollback_plan: requireString(body.rollback_plan, 'rollback_plan', {
          max: 10000,
        }) || null,
        implementation_plan: requireString(body.implementation_plan, 'implementation_plan', {
          max: 10000,
        }) || null,
        test_plan: requireString(body.test_plan, 'test_plan', { max: 10000 }) || null,
        cab_meeting_at: body.cab_meeting_at ? new Date(body.cab_meeting_at) : null,
        implementation_start: body.implementation_start
          ? new Date(body.implementation_start)
          : null,
        implementation_end: body.implementation_end
          ? new Date(body.implementation_end)
          : null,
        required_approvals: Math.trunc(
          requireNumber(body.required_approvals ?? 1, 'required_approvals', {
            min: 1,
            max: 10,
          })!,
        ),
        assigned_to: body.assigned_to ? String(body.assigned_to).slice(0, 60) : null,
        requested_by: actor.id || null,
        emergency_override: changeType === 'emergency',
      }),
    );

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'change.request_create',
      resource_type: 'change_request',
      resource_id: saved.id,
      metadata: {
        change_number: saved.change_number,
        type: saved.change_type,
        risk: saved.risk_level,
      },
    });
    await this.webhooks?.dispatchEvent(orgId, 'change.request_created', {
      change_id: saved.id,
      change_number: saved.change_number,
      type: saved.change_type,
    });

    return saved;
  }

  async get(orgId: string, id: string) {
    const change = await this.repo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!change) throw new NotFoundException('Change request not found');
    return change;
  }

  async submit(orgId: string, id: string, actor: any) {
    const change = await this.get(orgId, id);
    if (change.status !== 'draft') {
      throw new BadRequestException('Only draft changes can be submitted');
    }
    if (change.change_type === 'emergency') {
      change.status = 'scheduled';
    } else {
      change.status = 'submitted';
    }
    change.version += 1;
    const saved = await this.repo.save(change);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'change.request_submit',
      resource_type: 'change_request',
      resource_id: saved.id,
      metadata: { status: saved.status },
    });
    await this.webhooks?.dispatchEvent(orgId, 'change.request_submitted', {
      change_id: saved.id,
      change_number: saved.change_number,
    });
    return saved;
  }

  async approve(
    orgId: string,
    id: string,
    actor: any,
    body: { comment?: string },
  ) {
    const change = await this.get(orgId, id);
    if (!['submitted', 'approved'].includes(change.status)) {
      throw new BadRequestException(
        `Change must be in submitted or approved state (current: ${change.status})`,
      );
    }
    const approval: ChangeApproval = {
      approver_id: actor.id || '',
      approver_name: actor.name || actor.email || 'Unknown',
      decision: 'approved',
      comment: body.comment ? String(body.comment).slice(0, 2000) : undefined,
      decided_at: new Date().toISOString(),
    };
    change.approvals = [...(change.approvals || []), approval];
    const approvedCount = change.approvals.filter((a) => a.decision === 'approved').length;
    if (approvedCount >= change.required_approvals) {
      change.status = 'approved';
    }
    change.version += 1;
    const saved = await this.repo.save(change);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'change.request_approve',
      resource_type: 'change_request',
      resource_id: saved.id,
      metadata: { approved_count: approvedCount, required: change.required_approvals },
    });
    if (saved.status === 'approved') {
      await this.webhooks?.dispatchEvent(orgId, 'change.request_approved', {
        change_id: saved.id,
        change_number: saved.change_number,
      });
    }
    return saved;
  }

  async reject(
    orgId: string,
    id: string,
    actor: any,
    body: { reason: string },
  ) {
    const change = await this.get(orgId, id);
    if (!['submitted', 'approved'].includes(change.status)) {
      throw new BadRequestException(
        `Change must be in submitted or approved state (current: ${change.status})`,
      );
    }
    requireFields(body as any, ['reason']);
    const approval: ChangeApproval = {
      approver_id: actor.id || '',
      approver_name: actor.name || actor.email || 'Unknown',
      decision: 'rejected',
      comment: requireString(body.reason, 'reason', { min: 2, max: 2000 })!,
      decided_at: new Date().toISOString(),
    };
    change.approvals = [...(change.approvals || []), approval];
    change.status = 'rejected';
    change.rejection_reason = requireString(body.reason, 'reason', { max: 2000 })!;
    change.version += 1;
    const saved = await this.repo.save(change);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'change.request_reject',
      resource_type: 'change_request',
      resource_id: saved.id,
      metadata: { reason: saved.rejection_reason },
    });
    await this.webhooks?.dispatchEvent(orgId, 'change.request_rejected', {
      change_id: saved.id,
      change_number: saved.change_number,
    });
    return saved;
  }

  async schedule(orgId: string, id: string, actor: any, body: { start: string; end: string }) {
    const change = await this.get(orgId, id);
    if (change.status !== 'approved') {
      throw new BadRequestException('Only approved changes can be scheduled');
    }
    requireFields(body as any, ['start', 'end']);
    change.implementation_start = new Date(body.start);
    change.implementation_end = new Date(body.end);
    if (change.implementation_end <= change.implementation_start) {
      throw new BadRequestException('End must be after start');
    }
    change.status = 'scheduled';
    change.version += 1;
    const saved = await this.repo.save(change);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'change.request_schedule',
      resource_type: 'change_request',
      resource_id: saved.id,
      metadata: {
        start: saved.implementation_start,
        end: saved.implementation_end,
      },
    });
    await this.webhooks?.dispatchEvent(orgId, 'change.request_scheduled', {
      change_id: saved.id,
      change_number: saved.change_number,
      start: saved.implementation_start,
      end: saved.implementation_end,
    });
    return saved;
  }

  async startImplementation(orgId: string, id: string, actor: any) {
    const change = await this.get(orgId, id);
    if (change.status !== 'scheduled') {
      throw new BadRequestException('Only scheduled changes can start implementation');
    }
    change.status = 'implementing';
    change.version += 1;
    const saved = await this.repo.save(change);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'change.request_implement_start',
      resource_type: 'change_request',
      resource_id: saved.id,
      metadata: {},
    });
    await this.webhooks?.dispatchEvent(orgId, 'change.implementation_started', {
      change_id: saved.id,
      change_number: saved.change_number,
    });
    return saved;
  }

  async completeImplementation(
    orgId: string,
    id: string,
    actor: any,
    body: { rollback?: boolean },
  ) {
    const change = await this.get(orgId, id);
    if (change.status !== 'implementing') {
      throw new BadRequestException('Only implementing changes can be completed');
    }
    if (body.rollback) {
      change.status = 'rolled_back';
    } else {
      change.status = 'implemented';
    }
    change.version += 1;
    const saved = await this.repo.save(change);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'change.request_implement_complete',
      resource_type: 'change_request',
      resource_id: saved.id,
      metadata: { rolled_back: body.rollback === true },
    });
    await this.webhooks?.dispatchEvent(orgId, 'change.implementation_completed', {
      change_id: saved.id,
      change_number: saved.change_number,
      rolled_back: body.rollback === true,
    });
    return saved;
  }

  async close(orgId: string, id: string, actor: any) {
    const change = await this.get(orgId, id);
    if (!['implemented', 'rolled_back'].includes(change.status)) {
      throw new BadRequestException(
        `Change must be implemented or rolled back to close (current: ${change.status})`,
      );
    }
    change.status = 'closed';
    change.version += 1;
    const saved = await this.repo.save(change);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'change.request_close',
      resource_type: 'change_request',
      resource_id: saved.id,
      metadata: {},
    });
    await this.webhooks?.dispatchEvent(orgId, 'change.request_closed', {
      change_id: saved.id,
      change_number: saved.change_number,
    });
    return saved;
  }

  async summary(orgId: string) {
    const rows = await this.repo.find({ where: { organization_id: orgId } });
    const byStatus: Record<string, number> = {};
    const byType: Record<string, number> = {};
    const byRisk: Record<string, number> = {};
    let open = 0;
    let overdue = 0;
    const now = new Date();
    for (const c of rows) {
      byStatus[c.status] = (byStatus[c.status] || 0) + 1;
      byType[c.change_type] = (byType[c.change_type] || 0) + 1;
      byRisk[c.risk_level] = (byRisk[c.risk_level] || 0) + 1;
      if (!['closed', 'rejected', 'implemented', 'rolled_back'].includes(c.status)) {
        open += 1;
      }
      if (
        c.implementation_start &&
        new Date(c.implementation_start) < now &&
        c.status === 'scheduled'
      ) {
        overdue += 1;
      }
    }
    return {
      total_changes: rows.length,
      open_changes: open,
      overdue_scheduled: overdue,
      by_status: byStatus,
      by_type: byType,
      by_risk: byRisk,
      emergency_changes: rows.filter((r) => r.change_type === 'emergency').length,
      avg_risk_score:
        rows.length > 0
          ? round2(rows.reduce((a, b) => a + b.risk_score, 0) / rows.length)
          : 0,
    };
  }

  async cabAgenda(orgId: string, from?: string, to?: string) {
    const qb = this.repo
      .createQueryBuilder('c')
      .where('c.organization_id = :orgId', { orgId })
      .andWhere('c.cab_meeting_at IS NOT NULL');
    if (from) qb.andWhere('c.cab_meeting_at >= :from', { from: new Date(from) });
    if (to) qb.andWhere('c.cab_meeting_at <= :to', { to: new Date(to) });
    const rows = await qb
      .orderBy('c.cab_meeting_at', 'ASC')
      .getMany();
    return {
      generated_at: new Date().toISOString(),
      from,
      to,
      items: rows.map((c) => ({
        change_id: c.id,
        change_number: c.change_number,
        title: c.title,
        type: c.change_type,
        risk: c.risk_level,
        risk_score: c.risk_score,
        meeting_at: c.cab_meeting_at,
        status: c.status,
        approvals_count: c.approvals.filter((a) => a.decision === 'approved').length,
        required_approvals: c.required_approvals,
      })),
    };
  }
}
