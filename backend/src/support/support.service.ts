import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { randomUUID } from 'crypto';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  optionalUuid,
  parsePagination,
  pickDefined,
  requireEnum,
  requireNumber,
  requireString,
} from '../utils/validation.util';
import { SupportMessage } from './entities/support-message.entity';
import {
  DEFAULT_SLA_TARGETS,
  type SupportPriority,
  SUPPORT_PRIORITIES,
  SupportSlaPolicy,
} from './entities/support-sla-policy.entity';
import {
  type SupportCategory,
  type SupportChannel,
  type SupportTicketStatus,
  SUPPORT_CATEGORIES,
  SUPPORT_CHANNELS,
  SUPPORT_TICKET_STATUSES,
  UNRESOLVED_STATUSES,
  SupportTicket,
} from './entities/support-ticket.entity';

/** Roles that act on behalf of the platform rather than a single tenant. */
const PLATFORM_ROLES = [
  'platform_support',
  'platform_admin',
  'platform_operations',
  'super_admin',
  'owner',
] as const;

/** Escalation roles are stored on a SLA policy and bounded for column safety. */
const MAX_ESCALATION_ROLE_LENGTH = 60;

export interface SupportActor {
  id: string;
  organization_id: string;
  role?: string;
  first_name?: string;
  last_name?: string;
  email?: string;
}

export interface SupportScope {
  /** Omitted = every organization (platform console only). */
  organizationId?: string;
}

interface SlaOutcome {
  first_response_due_at: Date;
  resolution_due_at: Date;
  sla_policy_id: string | null;
  source: 'organization' | 'platform' | 'builtin';
}

@Injectable()
export class SupportService {
  constructor(
    @InjectRepository(SupportTicket)
    private readonly ticketRepo: Repository<SupportTicket>,
    @InjectRepository(SupportMessage)
    private readonly messageRepo: Repository<SupportMessage>,
    @InjectRepository(SupportSlaPolicy)
    private readonly slaPolicyRepo: Repository<SupportSlaPolicy>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  // ------------------------------------------------------------------ helpers

  private isPlatformRole(role?: string): boolean {
    return !!role && PLATFORM_ROLES.includes(role as any);
  }

  /** Platform roles operate across tenants; org roles stay inside their org. */
  private resolveOrgScope(actor: SupportActor, requestedOrgId?: string): string {
    if (this.isPlatformRole(actor?.role)) {
      if (!requestedOrgId) {
        // A platform actor must always be scoped to a concrete organization on
        // tenant endpoints; only the admin console passes it explicitly.
        throw new BadRequestException(
          'organization_id is required for platform actors',
        );
      }
      optionalUuid(requestedOrgId, 'organization_id');
      return requestedOrgId;
    }
    if (requestedOrgId && requestedOrgId !== actor.organization_id) {
      throw new ForbiddenException(
        'Cannot act on another organization\'s support tickets',
      );
    }
    return actor.organization_id;
  }

  private formatTicketNumber(now: Date): string {
    const stamp = now.toISOString().slice(0, 10).replace(/-/g, '');
    return `SUP-${stamp}-${Math.floor(1000 + Math.random() * 9000)}`;
  }

  /**
   * Allocates `SUP-YYYYMMDD-####`, retrying on collision against the
   * per-organization unique index. Raises rather than returning a duplicate.
   */
  private async uniqueTicketNumber(orgId: string): Promise<string> {
    const now = new Date();
    for (let attempt = 0; attempt < 6; attempt += 1) {
      const candidate = this.formatTicketNumber(now);
      const existing = await this.ticketRepo.findOne({
        where: { organization_id: orgId, ticket_number: candidate },
      });
      if (!existing) return candidate;
    }
    throw new ConflictException(
      'Could not allocate a unique ticket number, please retry',
    );
  }

  /**
   * Resolves the SLA targets for a priority.
   *
   * Preference order: active organization-specific policy, then active
   * platform-wide policy (organization_id IS NULL), then built-in defaults.
   */
  async resolvePolicy(
    orgId: string,
    priority: SupportPriority,
  ): Promise<{
    first_response_minutes: number;
    resolution_minutes: number;
    policy: SupportSlaPolicy | null;
    source: SlaOutcome['source'];
  }> {
    if (!SUPPORT_PRIORITIES.includes(priority)) {
      throw new BadRequestException(
        `priority must be one of: ${SUPPORT_PRIORITIES.join(', ')}`,
      );
    }

    const candidates = await this.slaPolicyRepo.find({
      where: [
        { organization_id: orgId, priority, is_active: true },
        { organization_id: null, priority, is_active: true },
      ],
      order: { created_at: 'ASC' },
    });

    const orgPolicy = candidates.find((p) => p.organization_id === orgId);
    const platformPolicy = candidates.find((p) => p.organization_id === null);
    const chosen = orgPolicy || platformPolicy;

    if (chosen) {
      return {
        first_response_minutes: Number(chosen.first_response_minutes),
        resolution_minutes: Number(chosen.resolution_minutes),
        policy: chosen,
        source: orgPolicy ? 'organization' : 'platform',
      };
    }

    const fallback = DEFAULT_SLA_TARGETS[priority];
    return {
      first_response_minutes: fallback.first_response_minutes,
      resolution_minutes: fallback.resolution_minutes,
      policy: null,
      source: 'builtin',
    };
  }

  private computeSla(
    orgPolicy: { first_response_minutes: number; resolution_minutes: number },
    policyId: string | null,
    source: SlaOutcome['source'],
    from: Date = new Date(),
  ): SlaOutcome {
    return {
      first_response_due_at: new Date(
        from.getTime() + orgPolicy.first_response_minutes * 60_000,
      ),
      resolution_due_at: new Date(
        from.getTime() + orgPolicy.resolution_minutes * 60_000,
      ),
      sla_policy_id: policyId,
      source,
    };
  }

  private decorateBreachFlags(ticket: SupportTicket): {
    first_response_breached: boolean;
    resolution_breached: boolean;
  } {
    const now = Date.now();
    const unresolved = UNRESOLVED_STATUSES.includes(
      ticket.status as (typeof UNRESOLVED_STATUSES)[number],
    );
    return {
      first_response_breached:
        !ticket.first_response_at &&
        !!ticket.first_response_due_at &&
        new Date(ticket.first_response_due_at).getTime() < now,
      resolution_breached:
        unresolved &&
        !!ticket.resolution_due_at &&
        new Date(ticket.resolution_due_at).getTime() < now,
    };
  }

  // ----------------------------------------------------------------- numbering
  // defined above (uniqueTicketNumber)

  // ------------------------------------------------------------------- summary

  /** Support KPIs. `scope.organizationId` omitted = all orgs (platform). */
  async getSummary(scope: SupportScope = {}) {
    const orgId = scope.organizationId;
    const tickets = await this.ticketRepo.find({
      where: orgId ? { organization_id: orgId } : {},
    });

    const now = Date.now();
    const window30d = now - 30 * 86_400_000;

    const byStatus: Record<string, number> = {};
    for (const status of SUPPORT_TICKET_STATUSES) byStatus[status] = 0;
    const byPriority: Record<string, number> = {};
    for (const priority of SUPPORT_PRIORITIES) byPriority[priority] = 0;

    let overdueFirstResponse = 0;
    let overdueResolution = 0;
    let unassigned = 0;
    let tickets7d = 0;
    const firstResponseSamples: number[] = [];
    const resolutionSamples: number[] = [];
    const csatSamples: number[] = [];

    for (const ticket of tickets) {
      byStatus[ticket.status] = (byStatus[ticket.status] || 0) + 1;
      if (UNRESOLVED_STATUSES.includes(ticket.status as any)) {
        byPriority[ticket.priority] = (byPriority[ticket.priority] || 0) + 1;
        if (!ticket.assigned_to_user_id) unassigned += 1;
      }

      const unresolved = UNRESOLVED_STATUSES.includes(ticket.status as any);
      if (
        !ticket.first_response_at &&
        ticket.first_response_due_at &&
        new Date(ticket.first_response_due_at).getTime() < now
      ) {
        overdueFirstResponse += 1;
      }
      if (
        unresolved &&
        ticket.resolution_due_at &&
        new Date(ticket.resolution_due_at).getTime() < now
      ) {
        overdueResolution += 1;
      }
      if (new Date(ticket.created_at).getTime() >= now - 7 * 86_400_000) {
        tickets7d += 1;
      }
      if (ticket.first_response_at) {
        const minutes =
          (new Date(ticket.first_response_at).getTime() -
            new Date(ticket.created_at).getTime()) /
          60_000;
        if (
          new Date(ticket.first_response_at).getTime() >= window30d
        ) {
          firstResponseSamples.push(minutes);
        }
      }
      if (ticket.resolved_at) {
        const minutes =
          (new Date(ticket.resolved_at).getTime() -
            new Date(ticket.created_at).getTime()) /
          60_000;
        if (new Date(ticket.resolved_at).getTime() >= window30d) {
          resolutionSamples.push(minutes);
        }
      }
      if (ticket.csat_score != null) {
        const at = ticket.updated_at || ticket.created_at;
        if (new Date(at).getTime() >= window30d) {
          csatSamples.push(Number(ticket.csat_score));
        }
      }
    }

    const avg = (values: number[]): number | null =>
      values.length
        ? Math.round(
            (values.reduce((sum, v) => sum + v, 0) / values.length) * 100,
          ) / 100
        : null;

    const openCount =
      byStatus.open + byStatus.pending + byStatus.awaiting_customer;

    return {
      total: tickets.length,
      open: openCount,
      by_status: SUPPORT_TICKET_STATUSES.map((status) => ({
        status,
        count: byStatus[status] || 0,
      })),
      by_priority: SUPPORT_PRIORITIES.map((priority) => ({
        priority,
        open: byPriority[priority] || 0,
      })),
      overdue_first_response: overdueFirstResponse,
      overdue_resolution: overdueResolution,
      avg_first_response_minutes: avg(firstResponseSamples),
      avg_resolution_minutes: avg(resolutionSamples),
      csat_average: avg(csatSamples),
      tickets_7d: tickets7d,
      unassigned_count: unassigned,
    };
  }

  // ---------------------------------------------------------------- list/get

  async listTickets(
    scope: SupportScope = {},
    filters: {
      status?: string;
      priority?: string;
      category?: string;
      q?: string;
      assigned_to?: string;
      /** 'mine' = assigned to the calling actor. */
      mine?: boolean;
      overdue?: boolean;
      page?: unknown;
      limit?: unknown;
    } = {},
  ) {
    const window = parsePagination(filters, { defaultLimit: 25, maxLimit: 100 });
    const qb = this.ticketRepo.createQueryBuilder('t');

    if (scope.organizationId) {
      qb.where('t.organization_id = :orgId', { orgId: scope.organizationId });
    }
    if (filters.status) {
      const status = requireEnum(
        filters.status,
        'status',
        SUPPORT_TICKET_STATUSES,
      );
      qb.andWhere('t.status = :status', { status });
    }
    if (filters.priority) {
      const priority = requireEnum(filters.priority, 'priority', SUPPORT_PRIORITIES);
      qb.andWhere('t.priority = :priority', { priority });
    }
    if (filters.category) {
      const category = requireEnum(filters.category, 'category', SUPPORT_CATEGORIES);
      qb.andWhere('t.category = :category', { category });
    }
    if (filters.assigned_to) {
      optionalUuid(filters.assigned_to, 'assigned_to');
      qb.andWhere('t.assigned_to_user_id = :assignedTo', {
        assignedTo: filters.assigned_to,
      });
    }
    if (filters.mine && filters.assigned_to) {
      throw new BadRequestException(
        'Combine either assigned_to or mine, not both',
      );
    }
    if (filters.overdue) {
      const now = new Date();
      qb.andWhere(
        `((t.first_response_at IS NULL AND t.first_response_due_at IS NOT NULL AND t.first_response_due_at < :now)
          OR (t.status IN (:...unresolved) AND t.resolution_due_at IS NOT NULL AND t.resolution_due_at < :now))`,
        { now, unresolved: UNRESOLVED_STATUSES as unknown as string[] },
      );
    }
    if (filters.q?.trim()) {
      const term = `%${filters.q.trim().toLowerCase()}%`;
      qb.andWhere(
        '(LOWER(t.subject) LIKE :term OR LOWER(t.ticket_number) LIKE :term)',
        { term },
      );
    }

    qb.orderBy('t.created_at', 'DESC').skip(window.skip).take(window.take);
    const [data, total] = await qb.getManyAndCount();

    return {
      data: data.map((ticket) => ({
        ...ticket,
        ...this.decorateBreachFlags(ticket),
      })),
      total,
      page: window.page,
      limit: window.take,
    };
  }

  /**
   * Ticket detail plus its thread. Internal notes are only visible when
   * `includeInternal` is true (platform console callers).
   */
  async getTicket(
    orgId: string,
    id: string,
    options: { includeInternal?: boolean; anyOrganization?: boolean } = {},
  ) {
    optionalUuid(id, 'id');
    const where: Record<string, unknown> = { id };
    if (!options.anyOrganization) where.organization_id = orgId;

    const ticket = await this.ticketRepo.findOne({ where });
    if (!ticket) throw new NotFoundException('Support ticket not found');

    const messageWhere: Record<string, unknown> = { ticket_id: id };
    if (!options.anyOrganization) messageWhere.organization_id = orgId;
    if (!options.includeInternal) {
      messageWhere.is_internal_note = false;
    }

    const messages = await this.messageRepo.find({
      where: messageWhere,
      order: { created_at: 'ASC' },
    });

    return {
      ticket: {
        ...ticket,
        ...this.decorateBreachFlags(ticket),
      },
      messages,
    };
  }

  // ------------------------------------------------------------------ writes

  async createTicket(
    actor: SupportActor,
    body: {
      organization_id?: string;
      subject: string;
      description: string;
      category?: string;
      priority?: string;
      channel?: string;
    },
  ) {
    const orgId = this.resolveOrgScope(actor, body?.organization_id);
    const subject = requireString(body.subject, 'subject', {
      min: 3,
      max: 240,
      required: true,
    })!;
    const description = requireString(body.description, 'description', {
      min: 3,
      max: 8000,
      required: true,
    })!;
    const category = requireEnum(
      body.category || 'other',
      'category',
      SUPPORT_CATEGORIES,
    );
    const priority = requireEnum(
      body.priority || 'normal',
      'priority',
      SUPPORT_PRIORITIES,
    );
    const channel = requireEnum(
      body.channel || 'workspace',
      'channel',
      SUPPORT_CHANNELS,
    );

    const resolved = await this.resolvePolicy(orgId, priority);
    const sla = this.computeSla(
      resolved,
      resolved.policy?.id ?? null,
      resolved.source,
    );

    const ticketNumber = await this.uniqueTicketNumber(orgId);

    const ticket = await this.ticketRepo.save(
      this.ticketRepo.create({
        organization_id: orgId,
        ticket_number: ticketNumber,
        subject,
        description,
        category,
        priority,
        status: 'open',
        requester_user_id: actor.id,
        channel,
        sla_policy_id: sla.sla_policy_id,
        first_response_due_at: sla.first_response_due_at,
        resolution_due_at: sla.resolution_due_at,
        created_by: actor.id || null,
        version: 1,
      }),
    );

    // The opening description is persisted as the first thread message so the
    // conversation is complete even when a customer emails and then calls.
    await this.messageRepo.save(
      this.messageRepo.create({
        ticket_id: ticket.id,
        organization_id: orgId,
        author_user_id: actor.id || null,
        author_type: 'customer',
        body: description,
        is_internal_note: false,
      }),
    );

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'support.ticket_created',
      resource_type: 'support_ticket',
      resource_id: ticket.id,
      metadata: {
        ticket_number: ticket.ticket_number,
        category,
        priority,
        channel,
        sla_source: sla.source,
        first_response_due_at: sla.first_response_due_at,
        resolution_due_at: sla.resolution_due_at,
      },
    });

    await this.webhooks?.dispatchEvent(orgId, 'support.ticket_created', {
      ticket_id: ticket.id,
      ticket_number: ticket.ticket_number,
      subject,
      category,
      priority,
      channel,
      sla_source: sla.source,
    });

    return { ...ticket, ...this.decorateBreachFlags(ticket) };
  }

  private async loadTicketForActor(
    actor: SupportActor,
    ticketId: string,
  ): Promise<SupportTicket> {
    optionalUuid(ticketId, 'id');
    const isPlatform = this.isPlatformRole(actor?.role);
    const where: Record<string, unknown> = { id: ticketId };
    if (!isPlatform) where.organization_id = actor.organization_id;
    const ticket = await this.ticketRepo.findOne({ where });
    if (!ticket) throw new NotFoundException('Support ticket not found');
    return ticket;
  }

  async addMessage(
    actor: SupportActor,
    ticketId: string,
    body: { body: string; is_internal_note?: boolean },
  ) {
    const ticket = await this.loadTicketForActor(actor, ticketId);
    const text = requireString(body?.body, 'body', {
      min: 1,
      max: 8000,
      required: true,
    })!;
    const wantsInternal = body?.is_internal_note === true;
    const isPlatform = this.isPlatformRole(actor?.role);

    // Internal notes are agent-only. Organization members cannot tag a public
    // reply as internal, and cannot read them back either.
    if (wantsInternal && !isPlatform) {
      throw new ForbiddenException(
        'Internal notes are restricted to platform support agents',
      );
    }

    const authorType = isPlatform ? 'agent' : 'customer';
    const message = await this.messageRepo.save(
      this.messageRepo.create({
        ticket_id: ticket.id,
        organization_id: ticket.organization_id,
        author_user_id: actor.id || null,
        author_type: authorType,
        body: text,
        is_internal_note: wantsInternal,
      }),
    );

    // A reply on a closed ticket reopens it as pending; the SLA clock keeps
    // running from the original due dates (documented rule).
    const updates: Partial<SupportTicket> = { version: ticket.version + 1 };
    if (ticket.status === 'closed') {
      updates.status = 'pending';
    } else if (authorType === 'agent') {
      // Agent reply moves the ball back to the customer.
      if (ticket.status === 'open' || ticket.status === 'awaiting_customer') {
        updates.status = 'pending';
      }
    } else if (ticket.status === 'pending') {
      updates.status = 'awaiting_customer';
    }

    if (
      isPlatform &&
      !ticket.first_response_at &&
      !wantsInternal &&
      authorType === 'agent'
    ) {
      updates.first_response_at = new Date();
    }

    if (updates.status && updates.status !== ticket.status) {
      await this.ticketRepo.update(
        { id: ticket.id },
        { ...updates, organization_id: ticket.organization_id },
      );
    }

    await this.auditService.log({
      organization_id: ticket.organization_id,
      actor_user_id: actor.id,
      action: 'support.ticket_replied',
      resource_type: 'support_ticket',
      resource_id: ticket.id,
      metadata: {
        ticket_number: ticket.ticket_number,
        message_id: message.id,
        author_type: authorType,
        is_internal_note: wantsInternal,
        status_after: updates.status || ticket.status,
        first_response_captured: Boolean(updates.first_response_at),
      },
    });

    await this.webhooks?.dispatchEvent(
      ticket.organization_id,
      'support.ticket_replied',
      {
        ticket_id: ticket.id,
        ticket_number: ticket.ticket_number,
        message_id: message.id,
        author_type: authorType,
        is_internal_note: wantsInternal,
        status_after: updates.status || ticket.status,
      },
    );

    return { message, ticket: { ...ticket, ...updates } };
  }

  async updateTicket(
    actor: SupportActor,
    ticketId: string,
    body: {
      status?: string;
      priority?: string;
      assigned_to_user_id?: string | null;
    },
  ) {
    const ticket = await this.loadTicketForActor(actor, ticketId);
    const isPlatform = this.isPlatformRole(actor?.role);
    const updates: Partial<SupportTicket> = {};
    let nextPriority: SupportPriority | undefined;
    let reopen = false;

    // ---- priority (platform only) -------------------------------------
    if (body?.priority !== undefined) {
      if (!isPlatform) {
        throw new ForbiddenException(
          'Only platform support agents may change ticket priority',
        );
      }
      nextPriority = requireEnum(
        body.priority,
        'priority',
        SUPPORT_PRIORITIES,
      );
      updates.priority = nextPriority;
    }

    // ---- assignment (platform only) -----------------------------------
    if (body?.assigned_to_user_id !== undefined) {
      if (!isPlatform) {
        throw new ForbiddenException(
          'Only platform support agents may reassign tickets',
        );
      }
      if (body.assigned_to_user_id === null || body.assigned_to_user_id === '') {
        updates.assigned_to_user_id = null;
      } else {
        optionalUuid(body.assigned_to_user_id, 'assigned_to_user_id');
        updates.assigned_to_user_id = body.assigned_to_user_id;
      }
    }

    // ---- status -------------------------------------------------------
    if (body?.status !== undefined) {
      const nextStatus = requireEnum(
        body.status,
        'status',
        SUPPORT_TICKET_STATUSES,
      );
      const isOrgAdmin = ['owner', 'org_admin', 'super_admin'].includes(
        String(actor?.role || ''),
      ) || isPlatform;

      if (!isOrgAdmin) {
        throw new ForbiddenException(
          'Only organization admins and platform agents may change ticket status',
        );
      }
      // Organization admins may only park or close their own tickets.
      if (!isPlatform && !['awaiting_customer', 'closed'].includes(nextStatus)) {
        throw new ForbiddenException(
          'Organization admins may only set status to awaiting_customer or closed',
        );
      }
      if (!isPlatform && ticket.organization_id !== actor.organization_id) {
        throw new ForbiddenException('Cannot modify another organization\'s ticket');
      }

      if (nextStatus === 'solved') {
        if (updates.resolved_at === undefined && !ticket.resolved_at) {
          updates.resolved_at = new Date();
        }
        updates.closed_at = updates.closed_at ?? ticket.closed_at;
      } else if (nextStatus === 'closed') {
        // Closing requires the ticket to be solved first, unless a platform
        // agent closes it directly (documented exception).
        if (ticket.status !== 'solved' && !isPlatform) {
          throw new ConflictException(
            'Close a ticket only after it has been solved',
          );
        }
        updates.closed_at = new Date();
        if (!ticket.resolved_at) updates.resolved_at = new Date();
      } else if (nextStatus === 'pending' && ticket.status === 'closed') {
        // Reopen: clears the resolution/closure stamps and re-arms both SLA
        // clocks from now using the policy in force for the current priority.
        reopen = true;
        updates.resolved_at = null;
        updates.closed_at = null;
      }
      updates.status = nextStatus;
    }

    if (
      nextPriority !== undefined &&
      nextPriority !== ticket.priority &&
      UNRESOLVED_STATUSES.includes(ticket.status as any)
    ) {
      // A priority change re-arms the SLA clocks for unresolved tickets.
      const resolved = await this.resolvePolicy(ticket.organization_id, nextPriority);
      const sla = this.computeSla(
        resolved,
        resolved.policy?.id ?? null,
        resolved.source,
      );
      updates.sla_policy_id = sla.sla_policy_id;
      updates.first_response_due_at = ticket.first_response_at
        ? sla.first_response_due_at
        : sla.first_response_due_at;
      updates.resolution_due_at = sla.resolution_due_at;
    }

    if (reopen) {
      const resolved = await this.resolvePolicy(
        ticket.organization_id,
        (updates.priority as SupportPriority) || ticket.priority,
      );
      const sla = this.computeSla(
        resolved,
        resolved.policy?.id ?? null,
        resolved.source,
      );
      updates.sla_policy_id = sla.sla_policy_id;
      updates.first_response_due_at = sla.first_response_due_at;
      updates.resolution_due_at = sla.resolution_due_at;
    }

    const changed = Object.keys(updates).some(
      (key) => (updates as Record<string, unknown>)[key] !== (ticket as Record<string, unknown>)[key],
    );

    if (!changed) {
      return { ticket: { ...ticket, ...this.decorateBreachFlags(ticket) }, changes: {} };
    }

    updates.version = ticket.version + 1;

    const saved = await this.ticketRepo.save(
      this.ticketRepo.create({ ...ticket, ...updates }),
    );

    await this.auditService.log({
      organization_id: ticket.organization_id,
      actor_user_id: actor.id,
      action: 'support.ticket_updated',
      resource_type: 'support_ticket',
      resource_id: ticket.id,
      metadata: {
        ticket_number: ticket.ticket_number,
        status_from: ticket.status,
        status_to: saved.status,
        priority_from: ticket.priority,
        priority_to: saved.priority,
        assigned_to: saved.assigned_to_user_id,
        reassigned: Boolean(
          body?.assigned_to_user_id !== undefined &&
            body.assigned_to_user_id !== ticket.assigned_to_user_id,
        ),
        sla_rearmed: reopen,
      },
    });

    await this.webhooks?.dispatchEvent(
      ticket.organization_id,
      'support.ticket_updated',
      {
        ticket_id: ticket.id,
        ticket_number: ticket.ticket_number,
        status: saved.status,
        priority: saved.priority,
        assigned_to_user_id: saved.assigned_to_user_id,
      },
    );

    return {
      ticket: { ...saved, ...this.decorateBreachFlags(saved) },
      changes: updates,
    };
  }

  async submitCsat(
    actor: SupportActor,
    ticketId: string,
    body: { score: number; comment?: string },
  ) {
    const ticket = await this.loadTicketForActor(actor, ticketId);
    if (!['solved', 'closed'].includes(ticket.status)) {
      throw new ConflictException(
        'CSAT can only be submitted for solved or closed tickets',
      );
    }
    if (ticket.requester_user_id !== actor.id) {
      throw new ForbiddenException(
        'Only the requesting user may rate this ticket',
      );
    }

    const score = requireNumber(body?.score, 'score', {
      min: 1,
      max: 5,
      required: true,
    })!;
    const comment = requireString(body?.comment, 'comment', { max: 500 });

    const saved = await this.ticketRepo.save(
      this.ticketRepo.create({
        ...ticket,
        csat_score: Math.round(score),
        csat_comment: comment || null,
        version: ticket.version + 1,
      }),
    );

    await this.auditService.log({
      organization_id: ticket.organization_id,
      actor_user_id: actor.id,
      action: 'support.ticket_csat',
      resource_type: 'support_ticket',
      resource_id: ticket.id,
      metadata: {
        ticket_number: ticket.ticket_number,
        score: saved.csat_score,
      },
    });

    return saved;
  }

  // ------------------------------------------------------------ SLA policies

  /**
   * Organization SLA policies plus the platform-wide defaults. Internal
   * helper used by both the tenant and admin list endpoints.
   */
  private async loadPolicies(orgId?: string) {
    if (orgId) {
      return this.slaPolicyRepo.find({
        where: [
          { organization_id: orgId },
          { organization_id: null },
        ],
        order: { priority: 'ASC', created_at: 'ASC' },
      });
    }
    return this.slaPolicyRepo.find({
      where: { organization_id: null },
      order: { priority: 'ASC', created_at: 'ASC' },
    });
  }

  async listSlaPolicies(actor: SupportActor, orgId?: string) {
    const scope = this.resolveOrgScope(actor, orgId);
    return this.loadPolicies(scope);
  }

  /** Platform console: platform-wide policies only. */
  async listPlatformSlaPolicies() {
    return this.loadPolicies();
  }

  private async assertPolicySlotFree(
    organizationId: string | null,
    priority: SupportPriority,
    exceptId?: string,
  ): Promise<void> {
    const existing = await this.slaPolicyRepo.find({
      where: [
        { organization_id: organizationId, priority },
        ...(organizationId === null ? [{ organization_id: null, priority }] : []),
      ],
    });
    if (exceptId) {
      const clash = existing.find(
        (p) => p.id !== exceptId && p.is_active && p.priority === priority,
      );
      if (clash) {
        throw new ConflictException(
          `An active ${priority} policy already exists for this scope`,
        );
      }
      return;
    }
    const clash = existing.find((p) => p.is_active);
    if (clash) {
      throw new ConflictException(
        `An active ${priority} policy already exists for this scope`,
      );
    }
  }

  async createSlaPolicy(
    actor: SupportActor,
    body: {
      organization_id?: string | null;
      name: string;
      priority: string;
      first_response_minutes: number;
      resolution_minutes: number;
      escalation_role?: string;
    },
  ) {
    const isPlatform = this.isPlatformRole(actor?.role);
    let organizationId: string | null;
    if (isPlatform) {
      organizationId = body?.organization_id ?? null;
      if (organizationId) optionalUuid(organizationId, 'organization_id');
    } else {
      organizationId = actor.organization_id;
    }

    const name = requireString(body?.name, 'name', {
      min: 2,
      max: 120,
      required: true,
    })!;
    const priority = requireEnum(body?.priority, 'priority', SUPPORT_PRIORITIES);
    const firstResponse = requireNumber(body?.first_response_minutes, 'first_response_minutes', {
      min: 1,
      required: true,
    })!;
    const resolution = requireNumber(body?.resolution_minutes, 'resolution_minutes', {
      min: 1,
      required: true,
    })!;

    await this.assertPolicySlotFree(organizationId, priority);

    const escalationRole = requireString(
      body?.escalation_role,
      'escalation_role',
      { max: MAX_ESCALATION_ROLE_LENGTH },
    );
    if (escalationRole && !PLATFORM_ROLES.includes(escalationRole as any)) {
      throw new BadRequestException(
        `escalation_role must be one of: ${PLATFORM_ROLES.join(', ')}`,
      );
    }

    const saved = await this.slaPolicyRepo.save(
      this.slaPolicyRepo.create({
        organization_id: organizationId,
        name,
        priority,
        first_response_minutes: Math.round(firstResponse),
        resolution_minutes: Math.round(resolution),
        escalation_role: escalationRole || null,
        is_active: true,
        created_by: actor.id || null,
      }),
    );

    await this.auditService.log({
      organization_id: organizationId || actor.organization_id,
      actor_user_id: actor.id,
      action: 'support.sla_policy_created',
      resource_type: 'support_sla_policy',
      resource_id: saved.id,
      metadata: {
        name,
        priority,
        organization_id: organizationId,
      },
    });

    return saved;
  }

  async updateSlaPolicy(
    actor: SupportActor,
    id: string,
    body: Record<string, unknown>,
  ) {
    optionalUuid(id, 'id');
    const isPlatform = this.isPlatformRole(actor?.role);
    const policy = await this.slaPolicyRepo.findOne({ where: { id } });
    if (!policy) throw new NotFoundException('SLA policy not found');

    if (!isPlatform) {
      if (policy.organization_id !== actor.organization_id) {
        throw new ForbiddenException('Cannot edit another organization\'s SLA policy');
      }
      if (policy.organization_id === null) {
        throw new ForbiddenException(
          'Platform-wide policies can only be edited by platform agents',
        );
      }
    }

    const allowed = pickDefined<SupportSlaPolicy>(body, [
      'name',
      'priority',
      'first_response_minutes',
      'resolution_minutes',
      'escalation_role',
      'is_active',
    ]);

    if (allowed.name !== undefined) {
      allowed.name = requireString(allowed.name, 'name', {
        min: 2,
        max: 120,
        required: true,
      })!;
    }
    if (allowed.priority !== undefined) {
      allowed.priority = requireEnum(
        allowed.priority,
        'priority',
        SUPPORT_PRIORITIES,
      );
    }
    if (allowed.first_response_minutes !== undefined) {
      allowed.first_response_minutes = Math.round(
        requireNumber(allowed.first_response_minutes, 'first_response_minutes', {
          min: 1,
          required: true,
        })!,
      );
    }
    if (allowed.resolution_minutes !== undefined) {
      allowed.resolution_minutes = Math.round(
        requireNumber(allowed.resolution_minutes, 'resolution_minutes', {
          min: 1,
          required: true,
        })!,
      );
    }
    if (allowed.escalation_role !== undefined) {
      const role = requireString(allowed.escalation_role, 'escalation_role', {
        max: MAX_ESCALATION_ROLE_LENGTH,
      });
      if (role && !PLATFORM_ROLES.includes(role as any)) {
        throw new BadRequestException(
          `escalation_role must be one of: ${PLATFORM_ROLES.join(', ')}`,
        );
      }
      allowed.escalation_role = role || null;
    }

    const nextPriority = (allowed.priority ?? policy.priority) as SupportPriority;
    const nextActive = allowed.is_active ?? policy.is_active;
    const nextOrg = policy.organization_id;
    if (nextActive) {
      await this.assertPolicySlotFree(nextOrg, nextPriority, policy.id);
    }

    const saved = await this.slaPolicyRepo.save(
      this.slaPolicyRepo.create({ ...policy, ...allowed }),
    );

    await this.auditService.log({
      organization_id: policy.organization_id || actor.organization_id,
      actor_user_id: actor.id,
      action: 'support.sla_policy_updated',
      resource_type: 'support_sla_policy',
      resource_id: saved.id,
      metadata: {
        name: saved.name,
        priority: saved.priority,
        is_active: saved.is_active,
      },
    });

    return saved;
  }

  async setSlaPolicyActive(
    actor: SupportActor,
    id: string,
    isActive: boolean,
  ) {
    optionalUuid(id, 'id');
    const policy = await this.slaPolicyRepo.findOne({ where: { id } });
    if (!policy) throw new NotFoundException('SLA policy not found');

    const isPlatform = this.isPlatformRole(actor?.role);
    if (!isPlatform) {
      if (policy.organization_id !== actor.organization_id) {
        throw new ForbiddenException('Cannot edit another organization\'s SLA policy');
      }
    }
    if (typeof isActive !== 'boolean') {
      throw new BadRequestException('is_active must be a boolean');
    }

    if (isActive) {
      await this.assertPolicySlotFree(policy.organization_id, policy.priority, policy.id);
    }

    const saved = await this.slaPolicyRepo.save(
      this.slaPolicyRepo.create({ ...policy, is_active: isActive }),
    );

    await this.auditService.log({
      organization_id: policy.organization_id || actor.organization_id,
      actor_user_id: actor.id,
      action: isActive
        ? 'support.sla_policy_activated'
        : 'support.sla_policy_paused',
      resource_type: 'support_sla_policy',
      resource_id: saved.id,
      metadata: { priority: saved.priority, is_active: isActive },
    });

    return saved;
  }
}