import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { AuditService } from '../audit/audit.service';
import {
  optionalDate,
  optionalUuid,
  requireDate,
  requireEnum,
  requireFields,
  requireNumber,
  requireString,
  requireUuid,
} from '../utils/validation.util';
import { WebhooksService } from '../webhooks/webhooks.service';
import { DataSource, In, Repository } from 'typeorm';
import {
  Complaint,
  ComplaintEscalation,
  ComplaintFeedback,
  ComplaintSLAPolicy,
  COMPLAINT_CATEGORY,
  COMPLAINT_CHANNEL,
  COMPLAINT_PRIORITY,
  COMPLAINT_STATUS,
} from './entities/index';
import type {
  ComplaintCategory,
  ComplaintInteraction,
  ComplaintPriority,
  ComplaintSLA,
  ComplaintStatus,
} from './entities/index';

type Actor = { id?: string; user_id?: string; organization_id: string };

const COMPLAINT_TRANSITIONS: Record<string, string[]> = {
  open: ['acknowledged', 'rejected', 'reopened', 'closed'],
  acknowledged: ['investigating', 'escalated', 'rejected', 'closed'],
  investigating: ['escalated', 'resolved', 'rejected', 'closed'],
  escalated: ['investigating', 'resolved', 'rejected', 'closed'],
  resolved: ['closed', 'reopened'],
  closed: ['reopened'],
  rejected: ['reopened'],
  reopened: ['investigating', 'escalated', 'rejected', 'closed'],
};

@Injectable()
export class ComplaintManagementService {
  constructor(
    @InjectRepository(Complaint) private readonly complaints: Repository<Complaint>,
    @InjectRepository(ComplaintEscalation)
    private readonly escalations: Repository<ComplaintEscalation>,
    @InjectRepository(ComplaintFeedback)
    private readonly feedback: Repository<ComplaintFeedback>,
    @InjectRepository(ComplaintSLAPolicy)
    private readonly slaPolicies: Repository<ComplaintSLAPolicy>,
    private readonly dataSource: DataSource,
    private readonly audit: AuditService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  private async writeAudit(
    actor: Actor,
    action: string,
    resourceType: string,
    resourceId: string,
    metadata: Record<string, unknown> = {},
  ): Promise<void> {
    await this.audit.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id || actor.user_id,
      action,
      resource_type: resourceType,
      resource_id: resourceId,
      metadata,
    });
  }

  private emit(orgId: string, topic: string, data: Record<string, unknown>): void {
    try {
      this.webhooks?.dispatchEvent(orgId, topic, data);
    } catch {
      // Event delivery must never roll back a complaint operation.
    }
  }

  private async nextNumber(
    prefix: string,
    orgId: string,
    repo: Repository<any>,
    field: string,
  ): Promise<string> {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const stamp = `${start.getFullYear()}${String(start.getMonth() + 1).padStart(2, '0')}${String(start.getDate()).padStart(2, '0')}`;
    let sequence = (await repo.count({ where: { organization_id: orgId } })) + 1;
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const number = `${prefix}-${stamp}-${String(sequence).padStart(4, '0')}`;
      const existing = await repo
        .createQueryBuilder('doc')
        .where('doc.organization_id = :orgId', { orgId })
        .andWhere(`doc.${field} = :number`, { number })
        .getOne();
      if (!existing) return number;
      sequence += 1;
    }
    throw new ConflictException('Unable to allocate a unique document number');
  }

  private async getComplaint(orgId: string, id: string): Promise<Complaint> {
    const complaint = await this.complaints.findOne({ where: { id, organization_id: orgId } });
    if (!complaint) throw new NotFoundException('Complaint not found');
    return complaint;
  }

  private ensureSla(complaint: Complaint): ComplaintSLA {
    const defaults = this.computeSLA(complaint.category, complaint.priority, []);
    complaint.sla = {
      ...defaults,
      ...(complaint.sla && typeof complaint.sla === 'object' ? complaint.sla : {}),
    };
    return complaint.sla;
  }

  private computeSLA(
    category: ComplaintCategory,
    priority: ComplaintPriority,
    policies: ComplaintSLAPolicy[],
  ): ComplaintSLA {
    const now = new Date();
    const policy = policies.find(
      (p) => p.category === category && p.priority === priority && p.is_active,
    );
    const firstResponseHours = policy?.first_response_hours ?? (priority === 'critical' ? 1 : priority === 'high' ? 4 : 24);
    const resolutionHours = policy?.resolution_hours ?? (priority === 'critical' ? 4 : priority === 'high' ? 24 : 72);

    const firstResponseDue = new Date(now.getTime() + firstResponseHours * 3600 * 1000);
    const resolutionDue = new Date(now.getTime() + resolutionHours * 3600 * 1000);

    return {
      first_response_due: firstResponseDue.toISOString(),
      resolution_due: resolutionDue.toISOString(),
      first_response_at: null,
      resolved_at: null,
      breached: false,
    };
  }

  private round2(value: number): number {
    return Math.round(value * 100) / 100;
  }

  private providedUuid(value: unknown, field: string): boolean {
    if (value === undefined || value === null || value === '') return false;
    try {
      optionalUuid(value, field);
      return true;
    } catch {
      return false;
    }
  }

  // ---------------------------------------------------------------------
  // Complaints
  // ---------------------------------------------------------------------

  async createComplaint(actor: Actor, body: any): Promise<Complaint> {
    requireFields(body, ['customer_name', 'category', 'subject', 'description', 'channel']);
    const policies = await this.slaPolicies.find({
      where: { organization_id: actor.organization_id, is_active: true },
    });

    const complaint = this.complaints.create({
      organization_id: actor.organization_id,
      complaint_number: await this.nextNumber('CMP', actor.organization_id, this.complaints, 'complaint_number'),
      customer_id: this.providedUuid(body.customer_id, 'customer_id') ? body.customer_id : null,
      customer_name: requireString(body.customer_name, 'customer_name', { required: true, max: 160 }),
      customer_email: requireString(body.customer_email ?? '', 'customer_email', { max: 240 }),
      customer_phone: requireString(body.customer_phone ?? '', 'customer_phone', { max: 40 }),
      category: requireEnum(body.category, 'category', COMPLAINT_CATEGORY),
      priority: requireEnum(body.priority ?? 'medium', 'priority', COMPLAINT_PRIORITY),
      status: 'open',
      channel: requireEnum(body.channel, 'channel', COMPLAINT_CHANNEL),
      subject: requireString(body.subject, 'subject', { required: true, max: 300 }),
      description: requireString(body.description, 'description', { required: true, max: 4000 }),
      interactions: [],
      root_cause: '',
      resolution: '',
      sla: this.computeSLA(body.category, body.priority ?? 'medium', policies),
      assigned_to: this.providedUuid(body.assigned_to, 'assigned_to') ? body.assigned_to : null,
      assigned_to_team: requireString(body.assigned_to_team ?? '', 'assigned_to_team', { max: 160 }),
      escalated_to: this.providedUuid(body.escalated_to, 'escalated_to') ? body.escalated_to : null,
      tags: Array.isArray(body.tags) ? body.tags.map((t: unknown) => requireString(t, 'tag', { max: 80 })) : [],
      customer_satisfaction_score: 0,
      satisfaction_feedback: '',
      is_escalated: false,
      is_sla_breached: false,
      created_by: actor.id || actor.user_id || null,
    });
    let saved = await this.complaints.save(complaint);

    if (body.initial_interaction) {
      saved = await this.appendInteraction(actor, saved, {
        channel: complaint.channel,
        direction: 'inbound',
        subject: complaint.subject,
        message: body.initial_interaction,
      });
    }

    await this.writeAudit(actor, 'complaint.created', 'complaint', saved.id, {
      complaint_number: saved.complaint_number,
      category: saved.category,
      priority: saved.priority,
    });
    this.emit(actor.organization_id, 'complaint.created', { id: saved.id, complaint_number: saved.complaint_number });
    return saved;
  }

  async listComplaints(orgId: string, filters: {
    status?: string;
    priority?: string;
    category?: string;
    channel?: string;
    customer_name?: string;
    assigned_to?: string;
    from?: string;
    to?: string;
    q?: string;
  } = {}): Promise<Complaint[]> {
    const qb = this.complaints.createQueryBuilder('cmp').where('cmp.organization_id = :orgId', { orgId });
    if (filters.status) qb.andWhere('cmp.status = :status', { status: filters.status });
    if (filters.priority) qb.andWhere('cmp.priority = :priority', { priority: filters.priority });
    if (filters.category) qb.andWhere('cmp.category = :category', { category: filters.category });
    if (filters.channel) qb.andWhere('cmp.channel = :channel', { channel: filters.channel });
    if (filters.customer_name) qb.andWhere('cmp.customer_name ILIKE :customerName', { customerName: `%${filters.customer_name}%` });
    if (filters.assigned_to) qb.andWhere('cmp.assigned_to = :assignedTo', { assignedTo: filters.assigned_to });
    if (filters.from) qb.andWhere('cmp.created_at >= :from', { from: optionalDate(filters.from, 'from') });
    if (filters.to) qb.andWhere('cmp.created_at <= :to', { to: optionalDate(filters.to, 'to') });
    if (filters.q) qb.andWhere('(cmp.complaint_number ILIKE :q OR cmp.customer_name ILIKE :q OR cmp.subject ILIKE :q)', { q: `%${filters.q}%` });
    return qb.orderBy('cmp.created_at', 'DESC').getMany();
  }

  async getComplaintDetail(orgId: string, id: string): Promise<{
    complaint: Complaint;
    escalations: ComplaintEscalation[];
    feedback: ComplaintFeedback[];
  }> {
    const complaint = await this.getComplaint(orgId, id);
    const [escalations, feedback] = await Promise.all([
      this.escalations.find({ where: { organization_id: orgId, complaint_id: id }, order: { created_at: 'ASC' } }),
      this.feedback.find({ where: { organization_id: orgId, complaint_id: id }, order: { created_at: 'DESC' } }),
    ]);
    return { complaint, escalations, feedback };
  }

  async acknowledgeComplaint(actor: Actor, id: string, body: any): Promise<Complaint> {
    const complaint = await this.getComplaint(actor.organization_id, id);
    if (complaint.status !== 'open') throw new ConflictException('Only an open complaint can be acknowledged');

    complaint.status = 'acknowledged';
    complaint.acknowledged_at = new Date();
    complaint.acknowledged_by = actor.id || actor.user_id || null;
    this.ensureSla(complaint).first_response_at = new Date().toISOString();
    const saved = await this.complaints.save(complaint);

    await this.writeAudit(actor, 'complaint.acknowledged', 'complaint', saved.id, {});
    this.emit(actor.organization_id, 'complaint.acknowledged', { id: saved.id });
    return saved;
  }

  async assignComplaint(actor: Actor, id: string, body: any): Promise<Complaint> {
    const complaint = await this.getComplaint(actor.organization_id, id);
    requireFields(body, ['assigned_to']);
    requireUuid(body.assigned_to, 'assigned_to');
    complaint.assigned_to = body.assigned_to;
    complaint.assigned_to_team =
      requireString(body.assigned_to_team ?? '', 'assigned_to_team', { max: 160 }) ?? null;
    const saved = await this.complaints.save(complaint);
    await this.writeAudit(actor, 'complaint.assigned', 'complaint', saved.id, {
      assigned_to: saved.assigned_to,
    });
    this.emit(actor.organization_id, 'complaint.assigned', { id: saved.id, assigned_to: saved.assigned_to });
    return saved;
  }

  async escalateComplaint(actor: Actor, id: string, body: any): Promise<{ complaint: Complaint; escalation: ComplaintEscalation }> {
    const complaint = await this.getComplaint(actor.organization_id, id);
    requireFields(body, ['reason', 'escalated_to']);
    const allowedNext = COMPLAINT_TRANSITIONS[complaint.status];
    if (!allowedNext.includes('escalated')) {
      throw new ConflictException(`Cannot escalate complaint in status ${complaint.status}`);
    }

    complaint.status = 'escalated';
    complaint.is_escalated = true;
    requireUuid(body.escalated_to, 'escalated_to');
    complaint.escalated_to = body.escalated_to;
    const savedComplaint = await this.complaints.save(complaint);

    const escalation = this.escalations.create({
      organization_id: actor.organization_id,
      complaint_id: complaint.id,
      reason: requireString(body.reason, 'reason', { required: true, max: 500 }),
      notes: requireString(body.notes ?? '', 'notes', { max: 2000 }),
      escalated_from: actor.id || actor.user_id || null,
      escalated_to: complaint.escalated_to,
      priority: complaint.priority,
    });
    const savedEscalation = await this.escalations.save(escalation);

    await this.writeAudit(actor, 'complaint.escalated', 'complaint_escalation', savedEscalation.id, {
      complaint_id: complaint.id,
      reason: savedEscalation.reason,
    });
    this.emit(actor.organization_id, 'complaint.escalated', { id: savedComplaint.id, escalation_id: savedEscalation.id });
    return { complaint: savedComplaint, escalation: savedEscalation };
  }

  async addInteraction(actor: Actor, id: string, body: any): Promise<Complaint> {
    const complaint = await this.getComplaint(actor.organization_id, id);
    return this.appendInteraction(actor, complaint, body);
  }

  private async appendInteraction(
    actor: Actor,
    complaint: Complaint,
    body: any,
  ): Promise<Complaint> {
    requireFields(body, ['channel', 'direction', 'subject', 'message']);
    const interaction: ComplaintInteraction = {
      id: requireString(body.id ?? `int-${Date.now()}`, 'interaction.id', { max: 100 }),
      channel: requireEnum(body.channel, 'interaction.channel', COMPLAINT_CHANNEL),
      direction: requireEnum(body.direction, 'interaction.direction', ['inbound', 'outbound'] as const),
      subject: requireString(body.subject, 'interaction.subject', { required: true, max: 300 }),
      message: requireString(body.message, 'interaction.message', { required: true, max: 4000 }),
      created_at: new Date().toISOString(),
      created_by: actor.id || actor.user_id || 'system',
      attachments: Array.isArray(body.attachments)
        ? body.attachments.map((a: unknown) => requireString(a, 'attachment', { max: 500 }))
        : [],
    };
    complaint.interactions = [
      ...(Array.isArray(complaint.interactions) ? complaint.interactions : []),
      interaction,
    ];
    const saved = await this.complaints.save(complaint);
    await this.writeAudit(actor, 'complaint.interaction.added', 'complaint', saved.id, {
      interaction_id: interaction.id,
      channel: interaction.channel,
    });
    this.emit(actor.organization_id, 'complaint.interaction.added', { id: saved.id, interaction_id: interaction.id });
    return saved;
  }

  async resolveComplaint(actor: Actor, id: string, body: any): Promise<Complaint> {
    const complaint = await this.getComplaint(actor.organization_id, id);
    if (!['investigating', 'escalated', 'acknowledged'].includes(complaint.status)) {
      throw new ConflictException('Only an investigating, escalated, or acknowledged complaint can be resolved');
    }
    requireFields(body, ['resolution']);
    complaint.status = 'resolved';
    complaint.resolution = requireString(body.resolution, 'resolution', { required: true, max: 4000 });
    complaint.resolved_at = new Date();
    complaint.resolved_by = actor.id || actor.user_id || null;
    this.ensureSla(complaint).resolved_at = new Date().toISOString();
    const rootCause = requireString(body.root_cause ?? '', 'root_cause', { max: 2000 });
    if (rootCause) complaint.root_cause = rootCause;
    const saved = await this.complaints.save(complaint);
    await this.writeAudit(actor, 'complaint.resolved', 'complaint', saved.id, {
      resolution: saved.resolution,
      root_cause: saved.root_cause,
    });
    this.emit(actor.organization_id, 'complaint.resolved', { id: saved.id });
    return saved;
  }

  async closeComplaint(actor: Actor, id: string): Promise<Complaint> {
    const complaint = await this.getComplaint(actor.organization_id, id);
    if (complaint.status !== 'resolved' && complaint.status !== 'reopened') {
      throw new ConflictException('Only a resolved or reopened complaint can be closed');
    }
    complaint.status = 'closed';
    complaint.closed_at = new Date();
    complaint.closed_by = actor.id || actor.user_id || null;
    const saved = await this.complaints.save(complaint);
    await this.writeAudit(actor, 'complaint.closed', 'complaint', saved.id, {});
    this.emit(actor.organization_id, 'complaint.closed', { id: saved.id });
    return saved;
  }

  async reopenComplaint(actor: Actor, id: string, body: any): Promise<Complaint> {
    const complaint = await this.getComplaint(actor.organization_id, id);
    if (!['closed', 'rejected'].includes(complaint.status)) {
      throw new ConflictException('Only a closed or rejected complaint can be reopened');
    }
    complaint.status = 'reopened';
    complaint.reopened_at = new Date();
    if (body?.root_cause) complaint.root_cause = requireString(body.root_cause, 'root_cause', { max: 2000 });
    const saved = await this.complaints.save(complaint);
    await this.writeAudit(actor, 'complaint.reopened', 'complaint', saved.id, {});
    this.emit(actor.organization_id, 'complaint.reopened', { id: saved.id });
    return saved;
  }

  async submitFeedback(actor: Actor, id: string, body: any): Promise<ComplaintFeedback> {
    const complaint = await this.getComplaint(actor.organization_id, id);
    requireFields(body, ['rating']);
    const rating = requireNumber(body.rating, 'rating', { required: true, min: 1, max: 5 });

    const existing = await this.feedback.findOne({
      where: { organization_id: actor.organization_id, complaint_id: id },
    });
    if (existing) throw new ConflictException('Feedback already submitted for this complaint');

    const fb = this.feedback.create({
      organization_id: actor.organization_id,
      complaint_id: complaint.id,
      rating,
      comment: requireString(body.comment ?? '', 'comment', { max: 2000 }),
      submitted_by: this.providedUuid(body.submitted_by, 'submitted_by') ? body.submitted_by : null,
    });
    const saved = await this.feedback.save(fb);

    complaint.customer_satisfaction_score = this.round2(rating);
    complaint.satisfaction_feedback = requireString(body.comment ?? '', 'comment', { max: 2000 });
    await this.complaints.save(complaint);

    await this.writeAudit(actor, 'complaint.feedback.submitted', 'complaint_feedback', saved.id, {
      complaint_id: complaint.id,
      rating,
    });
    this.emit(actor.organization_id, 'complaint.feedback.submitted', { id: saved.id, rating });
    return saved;
  }

  async createSLAPolicy(actor: Actor, body: any): Promise<ComplaintSLAPolicy> {
    requireFields(body, ['category', 'priority', 'first_response_hours', 'resolution_hours']);
    const existing = await this.slaPolicies.findOne({
      where: {
        organization_id: actor.organization_id,
        category: body.category,
        priority: body.priority,
      },
    });
    if (existing) throw new ConflictException('An SLA policy already exists for this category and priority');

    const policy = this.slaPolicies.create({
      organization_id: actor.organization_id,
      category: requireEnum(body.category, 'category', COMPLAINT_CATEGORY),
      priority: requireEnum(body.priority, 'priority', COMPLAINT_PRIORITY),
      first_response_hours: requireNumber(body.first_response_hours, 'first_response_hours', { required: true, min: 1, max: 720 }),
      resolution_hours: requireNumber(body.resolution_hours, 'resolution_hours', { required: true, min: 1, max: 720 }),
      is_active: body.is_active === undefined ? true : Boolean(body.is_active),
    });
    const saved = await this.slaPolicies.save(policy);
    await this.writeAudit(actor, 'complaint.sla_policy.created', 'complaint_sla_policy', saved.id, {
      category: saved.category,
      priority: saved.priority,
    });
    this.emit(actor.organization_id, 'complaint.sla_policy.created', { id: saved.id });
    return saved;
  }

  async listSLAPolicies(orgId: string): Promise<ComplaintSLAPolicy[]> {
    return this.slaPolicies.find({
      where: { organization_id: orgId },
      order: { category: 'ASC', priority: 'ASC' },
    });
  }

  async checkSLABreaches(orgId: string): Promise<{ breached: number; updated: Complaint[] }> {
    const now = new Date();
    const open = await this.complaints.find({
      where: {
        organization_id: orgId,
        status: In<ComplaintStatus>(['open', 'acknowledged', 'investigating', 'escalated']),
      },
    });
    const updated: Complaint[] = [];
    let breached = 0;

    for (const complaint of open) {
      const sla = complaint.sla as ComplaintSLA;
      let newlyBreached = false;
      if (!sla.first_response_at && sla.first_response_due && new Date(sla.first_response_due) < now) {
        sla.breached = true;
        newlyBreached = true;
      }
      if (!sla.resolved_at && sla.resolution_due && new Date(sla.resolution_due) < now) {
        sla.breached = true;
        newlyBreached = true;
      }
      if (newlyBreached) {
        complaint.is_sla_breached = true;
        const saved = await this.complaints.save(complaint);
        updated.push(saved);
        breached += 1;
        this.emit(orgId, 'complaint.sla_breached', { complaint_id: complaint.id, complaint_number: complaint.complaint_number });
      }
    }

    return { breached, updated };
  }

  async getSummary(orgId: string): Promise<Record<string, unknown>> {
    const all = await this.complaints.find({ where: { organization_id: orgId } });
    const byStatus = all.reduce<Record<string, number>>((acc, c) => {
      acc[c.status] = (acc[c.status] || 0) + 1;
      return acc;
    }, {});
    const byPriority = all.reduce<Record<string, number>>((acc, c) => {
      acc[c.priority] = (acc[c.priority] || 0) + 1;
      return acc;
    }, {});
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today.getTime() + 86_400_000);
    const withFeedback = all.filter((c) => c.customer_satisfaction_score > 0);
    const avgCsat = withFeedback.length
      ? this.round2(withFeedback.reduce((sum, c) => sum + Number(c.customer_satisfaction_score), 0) / withFeedback.length)
      : 0;
    return {
      total_complaints: all.length,
      by_status: byStatus,
      by_priority: byPriority,
      open_complaints: all.filter((c) => c.status === 'open').length,
      acknowledged_today: all.filter((c) => c.acknowledged_at && c.acknowledged_at >= today && c.acknowledged_at < tomorrow).length,
      resolved_today: all.filter((c) => c.resolved_at && c.resolved_at >= today && c.resolved_at < tomorrow).length,
      closed_today: all.filter((c) => c.closed_at && c.closed_at >= today && c.closed_at < tomorrow).length,
      escalated_complaints: all.filter((c) => c.is_escalated).length,
      sla_breached: all.filter((c) => c.is_sla_breached).length,
      average_csat: avgCsat,
      complaints_with_feedback: withFeedback.length,
    };
  }
}
