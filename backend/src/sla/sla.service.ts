import {
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Not, Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { NotificationService } from '../notifications/services/notification.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import { SlaPolicy } from './entities/sla-policy.entity';
import { SlaTicket } from './entities/sla-ticket.entity';

export type SlaPriority = 'low' | 'medium' | 'high' | 'critical';

@Injectable()
export class SlaService {
  private readonly logger = new Logger(SlaService.name);

  constructor(
    @InjectRepository(SlaPolicy)
    private readonly policyRepo: Repository<SlaPolicy>,
    @InjectRepository(SlaTicket)
    private readonly ticketRepo: Repository<SlaTicket>,
    private readonly auditService: AuditService,
    @Optional() private readonly notifications?: NotificationService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  async listPolicies(organizationId: string) {
    const items = await this.policyRepo.find({
      where: { organization_id: organizationId },
      order: { priority: 'ASC', created_at: 'DESC' },
    });
    return { items, total: items.length };
  }

  async createPolicy(actor: { id: string; organization_id: string }, body: any) {
    const orgId = actor.organization_id;
    const policy = this.policyRepo.create({
      organization_id: orgId,
      name: String(body.name || 'Default Policy').trim().slice(0, 200),
      description: body.description || null,
      priority: body.priority || 'medium',
      metric: body.metric || 'first_response',
      target_minutes: Number(body.target_minutes) || 60,
      is_active: body.is_active !== false,
      is_default: Boolean(body.is_default),
      applies_to: body.applies_to || {},
    });
    const saved = await this.policyRepo.save(policy);
    if (saved.is_default) {
      await this.policyRepo.update(
        { organization_id: orgId, id: Not(saved.id) },
        { is_default: false },
      );
    }
    await this.auditService
      .log({
        organization_id: orgId,
        actor_user_id: actor.id,
        action: 'sla.policy_create',
        resource_type: 'sla_policy',
        resource_id: saved.id,
        metadata: { name: saved.name, priority: saved.priority },
      })
      .catch(() => undefined);
    return saved;
  }

  async getPolicy(organizationId: string, policyId: string) {
    const policy = await this.policyRepo.findOne({
      where: { id: policyId, organization_id: organizationId },
    });
    if (!policy) throw new NotFoundException('SLA policy not found');
    return policy;
  }

  async deletePolicy(organizationId: string, policyId: string) {
    const policy = await this.policyRepo.findOne({
      where: { id: policyId, organization_id: organizationId },
    });
    if (!policy) throw new NotFoundException('SLA policy not found');
    await this.policyRepo.remove(policy);
    return { deleted: true };
  }

  async listTickets(organizationId: string, status?: string, priority?: string) {
    const where: any = { organization_id: organizationId };
    if (status) where.status = status;
    if (priority) where.priority = priority;
    const items = await this.ticketRepo.find({
      where,
      order: { priority: 'ASC', created_at: 'DESC' },
      take: 100,
    });
    return { items, total: items.length };
  }

  async createTicket(actor: { id: string; organization_id: string }, body: any) {
    const orgId = actor.organization_id;
    const priority = body.priority || 'medium';
    const policy = await this.policyRepo.findOne({
      where: { organization_id: orgId, priority, is_active: true },
      order: { target_minutes: 'ASC' },
    });
    const targetMinutes = policy?.target_minutes || 60;
    const startedAt = new Date();
    const breachAt = new Date(startedAt.getTime() + targetMinutes * 60 * 1000);
    const ticket = this.ticketRepo.create({
      organization_id: orgId,
      assignee_id: body.assignee_id || null,
      title: String(body.title || 'SLA Ticket').trim().slice(0, 300),
      description: body.description || null,
      priority,
      status: 'open',
      source_type: body.source_type || null,
      source_id: body.source_id || null,
      started_at: startedAt,
      target_minutes: targetMinutes,
      breach_at: breachAt,
      meta: body.meta || {},
    });
    const saved = await this.ticketRepo.save(ticket);
    await this.auditService
      .log({
        organization_id: orgId,
        actor_user_id: actor.id,
        action: 'sla.ticket_create',
        resource_type: 'sla_ticket',
        resource_id: saved.id,
        metadata: { title: saved.title, priority: saved.priority },
      })
      .catch(() => undefined);
    return saved;
  }

  async getTicket(organizationId: string, ticketId: string) {
    const ticket = await this.ticketRepo.findOne({
      where: { id: ticketId, organization_id: organizationId },
    });
    if (!ticket) throw new NotFoundException('SLA ticket not found');
    return ticket;
  }

  async updateTicket(organizationId: string, ticketId: string, body: any) {
    const ticket = await this.ticketRepo.findOne({
      where: { id: ticketId, organization_id: organizationId },
    });
    if (!ticket) throw new NotFoundException('SLA ticket not found');
    if (body.status) ticket.status = body.status;
    if (body.priority) ticket.priority = body.priority;
    if (body.assignee_id !== undefined) ticket.assignee_id = body.assignee_id || null;
    if (body.title) ticket.title = body.title;
    if (body.description !== undefined) ticket.description = body.description;
    if (body.status === 'resolved' && !ticket.resolved_at) {
      ticket.resolved_at = new Date();
      if (ticket.started_at) {
        ticket.elapsed_minutes = Math.max(
          0,
          Math.round(
            (ticket.resolved_at.getTime() - new Date(ticket.started_at).getTime()) /
              60000,
          ),
        );
      }
    }
    if (body.status === 'breached') ticket.is_breached = true;
    return this.ticketRepo.save(ticket);
  }

  async deleteTicket(organizationId: string, ticketId: string) {
    const ticket = await this.ticketRepo.findOne({
      where: { id: ticketId, organization_id: organizationId },
    });
    if (!ticket) throw new NotFoundException('SLA ticket not found');
    await this.ticketRepo.remove(ticket);
    return { deleted: true };
  }

  async scanBreachesForOrg(orgId: string): Promise<{
    scanned: number;
    breached: number;
    at_risk: number;
  }> {
    const activeTickets = await this.ticketRepo.find({
      where: {
        organization_id: orgId,
        status: In(['open', 'in_progress']),
      },
    });
    const now = new Date();
    let breached = 0;
    let atRisk = 0;

    for (const ticket of activeTickets) {
      if (!ticket.breach_at) continue;
      const breachMs = new Date(ticket.breach_at).getTime();
      const remainingMs = breachMs - now.getTime();
      if (remainingMs <= 0 && !ticket.is_breached) {
        ticket.status = 'breached';
        ticket.is_breached = true;
        ticket.elapsed_minutes = Math.max(
          0,
          Math.round((now.getTime() - new Date(ticket.started_at).getTime()) / 60000),
        );
        await this.ticketRepo.save(ticket);
        breached += 1;

        await this.auditService
          .log({
            organization_id: orgId,
            action: 'sla.ticket_breached',
            resource_type: 'sla_ticket',
            resource_id: ticket.id,
            metadata: {
              title: ticket.title,
              priority: ticket.priority,
              target_minutes: ticket.target_minutes,
              elapsed_minutes: ticket.elapsed_minutes,
            },
          })
          .catch(() => undefined);

        await this.notifications
          ?.broadcast(orgId, {
            type: 'sla.ticket_breached',
            title: `SLA Breached: ${ticket.title}`,
            body: `${ticket.priority.toUpperCase()} ticket exceeded ${ticket.target_minutes}m SLA target.`,
            priority: ticket.priority === 'critical' ? 'urgent' : 'high',
            metadata: { ticket_id: ticket.id, priority: ticket.priority },
          })
          .catch(() => undefined);

        await this.webhooks
          ?.dispatchEvent(orgId, 'sla.ticket_breached', {
            ticket_id: ticket.id,
            title: ticket.title,
            priority: ticket.priority,
            target_minutes: ticket.target_minutes,
            elapsed_minutes: ticket.elapsed_minutes,
          })
          .catch(() => undefined);
      } else if (remainingMs > 0) {
        const warnWindowMs = Math.max(
          15 * 60 * 1000,
          Math.round((ticket.target_minutes || 60) * 60 * 1000 * 0.25),
        );
        if (remainingMs <= warnWindowMs) {
          atRisk += 1;
        }
      }
    }

    return {
      scanned: activeTickets.length,
      breached,
      at_risk: atRisk,
    };
  }

  async summarize(organizationId: string) {
    const tickets = await this.ticketRepo.find({
      where: { organization_id: organizationId },
    });
    const now = new Date();
    return {
      total: tickets.length,
      open: tickets.filter((t) => t.status === 'open').length,
      in_progress: tickets.filter((t) => t.status === 'in_progress').length,
      resolved: tickets.filter((t) => t.status === 'resolved').length,
      breached: tickets.filter((t) => t.status === 'breached').length,
      closed: tickets.filter((t) => t.status === 'closed').length,
      at_risk: tickets.filter(
        (t) =>
          t.status !== 'resolved' &&
          t.status !== 'closed' &&
          t.breach_at &&
          new Date(t.breach_at) < now,
      ).length,
      avg_resolution_minutes: this.avgMinutes(tickets, 'resolved'),
    };
  }

  private avgMinutes(tickets: SlaTicket[], status: SlaTicket['status']) {
    const resolved = tickets.filter(
      (t) => t.status === status && t.resolved_at && t.started_at,
    );
    if (!resolved.length) return 0;
    const total = resolved.reduce(
      (sum, t) =>
        sum +
        (new Date(t.resolved_at!).getTime() - new Date(t.started_at).getTime()) /
          60000,
      0,
    );
    return Math.round(total / resolved.length);
  }
}
