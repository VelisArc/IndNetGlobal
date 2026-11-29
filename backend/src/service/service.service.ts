import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { AssetService } from '../asset/asset.service';
import {
  optionalUuid,
  requireDate,
  requireNumber,
  requireString,
} from '../utils/validation.util';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  SERVICE_PRIORITIES,
  SERVICE_TICKET_TRANSITIONS,
  SERVICE_ISSUE_TYPES,
  WARRANTY_TYPES,
  type ServiceIssueType,
  type ServiceTicketStatus,
  type WarrantyStatus,
  type WarrantyType,
  ServiceTicket,
  ServiceTicketEvent,
  WarrantyRegistration,
} from './entities/service.entity';

interface Actor {
  id: string;
  organization_id: string;
  first_name?: string;
  last_name?: string;
}

const round2 = (value: number) =>
  Math.round((Number(value) || 0) * 100) / 100;

/**
 * Warranty / AMC registration and after-sales service desk.
 *
 * Coverage rules are evaluated from data, not assumptions: a claim is accepted
 * only while a linked registration is active and inside its window, AMC visits
 * are decremented on use, and anything outside cover becomes a billed repair
 * with an explicit resolution cost.
 */
@Injectable()
export class ServiceDeskService {
  private readonly logger = new Logger(ServiceDeskService.name);

  constructor(
    @InjectRepository(WarrantyRegistration)
    private readonly warrantyRepo: Repository<WarrantyRegistration>,
    @InjectRepository(ServiceTicket)
    private readonly ticketRepo: Repository<ServiceTicket>,
    @InjectRepository(ServiceTicketEvent)
    private readonly eventRepo: Repository<ServiceTicketEvent>,
    private readonly auditService: AuditService,
    @Optional() private readonly assets?: AssetService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  private actorName(actor: Actor): string {
    return (
      [actor?.first_name, actor?.last_name].filter(Boolean).join(' ').trim() ||
      actor?.id ||
      'Workspace member'
    );
  }

  private org(actor: Actor): string {
    if (!actor?.organization_id) {
      throw new BadRequestException('Workspace context required');
    }
    return actor.organization_id;
  }

  private async nextNumber(
    actor: Actor,
    repo: Repository<any>,
    column: string,
    prefix: string,
  ): Promise<string> {
    const day = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const like = `${prefix}-${day}-%`;
    const last = await repo
      .createQueryBuilder('row')
      .select(`row.${column}`, 'value')
      .where('row.organization_id = :org', { org: this.org(actor) })
      .andWhere(`row.${column} LIKE :like`, { like })
      .orderBy(`row.${column}`, 'DESC')
      .getRawOne();
    const seq = last?.value ? Number(String(last.value).split('-').pop()) + 1 : 1;
    return `${prefix}-${day}-${String(seq).padStart(4, '0')}`;
  }

  private event(
    actor: Actor,
    orgId: string,
    ticketId: string,
    kind: string,
    message: string,
    from = '',
    to = '',
    metadata?: Record<string, unknown>,
  ) {
    return {
      organization_id: orgId,
      ticket_id: ticketId,
      kind,
      message,
      from_status: from,
      to_status: to,
      actor_id: actor.id,
      actor_name: this.actorName(actor),
      metadata: metadata || null,
    };
  }

  // ------------------------------------------------------------------ warranties

  async registerWarranty(actor: Actor, body: any): Promise<WarrantyRegistration> {
    const orgId = this.org(actor);
    requireString(body?.item_name, 'item_name', { min: 1, max: 300 });
    requireString(body?.customer_name, 'customer_name', { min: 1, max: 300 });
    const startDate = requireDate(body?.start_date, 'start_date');
    const coverageMonths = requireNumber(body?.coverage_months, 'coverage_months', {
      min: 1,
      max: 120,
    });
    const warrantyType: WarrantyType = (WARRANTY_TYPES as readonly string[]).includes(
      String(body?.warranty_type),
    )
      ? body.warranty_type
      : 'standard';
    if (!coverageMonths) throw new BadRequestException('coverage_months is required');
    optionalUuid(body?.serial_id, 'serial_id');
    optionalUuid(body?.product_id, 'product_id');
    optionalUuid(body?.marketplace_order_id, 'marketplace_order_id');

    const endDate = new Date(startDate);
    endDate.setMonth(endDate.getMonth() + Math.trunc(coverageMonths));

    let serialNumber = String(body?.serial_number ?? '').trim();
    if (body?.serial_id && this.assets) {
      // The registration is only as trustworthy as the serial it names.
      const serial = await this.assets.findOne(actor, String(body.serial_id));
      serialNumber = serial.serial_number;
      if (!String(body?.item_name).trim()) {
        throw new BadRequestException('item_name is required');
      }
    }

    const registration = this.warrantyRepo.create({
      organization_id: orgId,
      registration_number: await this.nextNumber(
        actor,
        this.warrantyRepo as any,
        'registration_number',
        'WAR',
      ),
      warranty_type: warrantyType,
      status: 'active',
      serial_id: body?.serial_id ? String(body.serial_id) : null,
      serial_number: serialNumber.slice(0, 120),
      sku: String(body?.sku ?? '').trim().slice(0, 120),
      item_name: String(body.item_name).trim(),
      product_id: body?.product_id ? String(body.product_id) : null,
      marketplace_order_id: body?.marketplace_order_id
        ? String(body.marketplace_order_id)
        : null,
      order_reference: String(body?.order_reference ?? '').slice(0, 80),
      customer_name: String(body.customer_name).trim(),
      customer_email: String(body?.customer_email ?? '').slice(0, 255),
      customer_phone: String(body?.customer_phone ?? '').slice(0, 40),
      start_date: startDate.toISOString().slice(0, 10),
      end_date: endDate.toISOString().slice(0, 10),
      sla_hours: Math.max(1, Math.trunc(Number(body?.sla_hours ?? 48))),
      visits_included: Math.max(
        0,
        Math.trunc(Number(body?.visits_included ?? 0)),
      ),
      visits_used: 0,
      contract_value: round2(Number(body?.contract_value ?? 0)),
      currency: String(body?.currency ?? 'INR').slice(0, 10),
      coverage:
        body?.coverage && typeof body.coverage === 'object' ? body.coverage : null,
      coverage_notes: String(body?.coverage_notes ?? '').slice(0, 2000),
      terms: String(body?.terms ?? '').slice(0, 4000),
      created_by: actor.id,
      created_by_name: this.actorName(actor),
    });
    const saved = await this.warrantyRepo.save(registration);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'warranty.registered',
      resource_type: 'warranty_registration',
      resource_id: saved.id,
      metadata: {
        registration_number: saved.registration_number,
        serial_number: saved.serial_number,
        end_date: saved.end_date,
      },
    });
    await this.webhooks?.dispatchEvent?.(orgId, 'warranty.registered', {
      registration_number: saved.registration_number,
      serial_number: saved.serial_number,
      item_name: saved.item_name,
      end_date: saved.end_date,
    });
    return saved;
  }

  async listWarranties(
    actor: Actor,
    query: { status?: string; q?: string; page?: number; limit?: number } = {},
  ) {
    const orgId = this.org(actor);
    const page = Math.max(1, Math.trunc(Number(query.page ?? 1)));
    const limit = Math.min(Math.max(1, Math.trunc(Number(query.limit ?? 50))), 200);
    const qb = this.warrantyRepo
      .createQueryBuilder('w')
      .where('w.organization_id = :org', { org: orgId });
    if (
      query.status &&
      (['active', 'expired', 'void'] as string[]).includes(query.status)
    ) {
      qb.andWhere('w.status = :status', { status: query.status });
    }
    if (query.q) {
      qb.andWhere(
        '(w.registration_number ILIKE :q OR w.serial_number ILIKE :q OR w.item_name ILIKE :q OR w.customer_name ILIKE :q)',
        { q: `%${query.q}%` },
      );
    }
    qb.orderBy('w.created_at', 'DESC');
    const [warranties, total] = await qb
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { warranties, total, page, limit };
  }

  async warrantyDetail(actor: Actor, id: string) {
    const orgId = this.org(actor);
    const warranty = await this.warrantyRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!warranty) throw new NotFoundException('Warranty registration not found');
    const tickets = await this.ticketRepo.find({
      where: { organization_id: orgId, warranty_id: id },
      order: { created_at: 'DESC' },
    });
    return { warranty, tickets };
  }

  async voidWarranty(actor: Actor, id: string, reason: string) {
    const orgId = this.org(actor);
    const warranty = await this.warrantyRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!warranty) throw new NotFoundException('Warranty registration not found');
    if (warranty.status !== 'active') {
      throw new ConflictException(
        `Only an active registration can be voided (currently ${warranty.status})`,
      );
    }
    const updated = await this.warrantyRepo.save({
      ...warranty,
      status: 'void' as WarrantyStatus,
      voided_at: new Date(),
      void_reason: String(reason ?? '').slice(0, 300),
    });
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'warranty.voided',
      resource_type: 'warranty_registration',
      resource_id: id,
      metadata: { reason: String(reason ?? '').slice(0, 200) },
    });
    await this.webhooks?.dispatchEvent?.(orgId, 'warranty.voided', {
      registration_number: updated.registration_number,
      reason: updated.void_reason,
    });
    return updated;
  }

  // --------------------------------------------------------------------- tickets

  /** True when the linked registration is active on the ticket's open date. */
  private coverageFor(warranty: WarrantyRegistration, onDate: Date): boolean {
    if (warranty.status !== 'active') return false;
    const day = onDate.toISOString().slice(0, 10);
    if (day < warranty.start_date) return false;
    if (day > warranty.end_date) return false;
    if (warranty.visits_included > 0 && warranty.visits_used >= warranty.visits_included) {
      return false;
    }
    return true;
  }

  async createTicket(actor: Actor, body: any): Promise<ServiceTicket> {
    const orgId = this.org(actor);
    requireString(body?.title, 'title', { min: 1, max: 300 });
    optionalUuid(body?.warranty_id, 'warranty_id');
    optionalUuid(body?.serial_id, 'serial_id');
    const issueType: ServiceIssueType = (SERVICE_ISSUE_TYPES as readonly string[]).includes(
      String(body?.issue_type),
    )
      ? body.issue_type
      : 'repair';
    const priority = (SERVICE_PRIORITIES as readonly string[]).includes(
      String(body?.priority),
    )
      ? body.priority
      : 'normal';
    requireNumber(body?.sla_hours, 'sla_hours', { min: 1, max: 720, required: true });

    let covered = false;
    let slaHours = Math.trunc(Number(body.sla_hours));
    let warranty: WarrantyRegistration | null = null;
    if (body?.warranty_id) {
      warranty = await this.warrantyRepo.findOne({
        where: { id: String(body.warranty_id), organization_id: orgId },
      });
      if (!warranty) throw new NotFoundException('Warranty registration not found');
      covered = this.coverageFor(warranty, new Date());
      if (issueType === 'warranty_claim' && !covered) {
        throw new ConflictException(
          'The linked warranty is not currently open for a claim',
        );
      }
      if (covered) slaHours = warranty.sla_hours;
    }

    const now = new Date();
    const slaDue = new Date(now.getTime() + slaHours * 3600000);
    const ticket = this.ticketRepo.create({
      organization_id: orgId,
      ticket_number: await this.nextNumber(
        actor,
        this.ticketRepo as any,
        'ticket_number',
        'SVC',
      ),
      warranty_id: body?.warranty_id ? String(body.warranty_id) : null,
      serial_id: body?.serial_id ? String(body.serial_id) : null,
      serial_number: String(body?.serial_number ?? '').slice(0, 120),
      sku: String(body?.sku ?? '').slice(0, 120),
      item_name: String(body?.item_name ?? '').slice(0, 300),
      issue_type: issueType,
      status: 'open',
      priority,
      title: String(body.title).trim(),
      description: String(body?.description ?? '').slice(0, 4000),
      customer_name: String(body?.customer_name ?? '').slice(0, 300),
      customer_contact: String(body?.customer_contact ?? '').slice(0, 255),
      service_location: String(body?.service_location ?? '').slice(0, 500),
      sla_due_at: slaDue,
      resolution_cost: 0,
      covered_by_warranty: covered,
      created_by: actor.id,
      created_by_name: this.actorName(actor),
    });
    const saved = await this.ticketRepo.save(ticket);
    await this.eventRepo.save(
      this.event(
        actor,
        orgId,
        saved.id,
        'created',
        `${saved.ticket_number} opened (${issueType.replace('_', ' ')}, ${
          covered ? 'covered by warranty' : 'billed service'
        })`,
        '',
        'open',
        { covered_by_warranty: covered, sla_due_at: saved.sla_due_at },
      ),
    );
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'service.ticket_created',
      resource_type: 'service_ticket',
      resource_id: saved.id,
      metadata: {
        ticket_number: saved.ticket_number,
        covered_by_warranty: covered,
      },
    });
    await this.webhooks?.dispatchEvent?.(orgId, 'service.ticket_created', {
      ticket_number: saved.ticket_number,
      item_name: saved.item_name,
      covered_by_warranty: covered,
    });
    return saved;
  }

  async listTickets(
    actor: Actor,
    query: {
      status?: string;
      issue_type?: string;
      breach?: string;
      q?: string;
      page?: number;
      limit?: number;
    } = {},
  ) {
    const orgId = this.org(actor);
    const page = Math.max(1, Math.trunc(Number(query.page ?? 1)));
    const limit = Math.min(Math.max(1, Math.trunc(Number(query.limit ?? 50))), 200);
    const qb = this.ticketRepo
      .createQueryBuilder('t')
      .where('t.organization_id = :org', { org: orgId });
    if (
      query.status &&
      (Object.keys(SERVICE_TICKET_TRANSITIONS) as string[]).includes(query.status)
    ) {
      qb.andWhere('t.status = :status', { status: query.status });
    }
    if (
      query.issue_type &&
      (SERVICE_ISSUE_TYPES as readonly string[]).includes(query.issue_type)
    ) {
      qb.andWhere('t.issue_type = :issue', { issue: query.issue_type });
    }
    if (query.breach === 'open') {
      qb.andWhere(
        "t.status NOT IN ('closed','cancelled') AND t.sla_due_at IS NOT NULL AND t.sla_due_at < now()",
      );
    }
    if (query.q) {
      qb.andWhere(
        '(t.ticket_number ILIKE :q OR t.title ILIKE :q OR t.item_name ILIKE :q OR t.customer_name ILIKE :q OR t.serial_number ILIKE :q)',
        { q: `%${query.q}%` },
      );
    }
    qb.orderBy('t.sla_due_at', 'ASC', 'NULLS LAST');
    const [tickets, total] = await qb
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { tickets, total, page, limit };
  }

  async ticketDetail(actor: Actor, id: string) {
    const orgId = this.org(actor);
    const ticket = await this.ticketRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!ticket) throw new NotFoundException('Service ticket not found');
    const events = await this.eventRepo.find({
      where: { organization_id: orgId, ticket_id: id },
      order: { created_at: 'DESC' },
      take: 200,
    });
    const warranty = ticket.warranty_id
      ? await this.warrantyRepo.findOne({
          where: { id: ticket.warranty_id, organization_id: orgId },
        })
      : null;
    return { ticket, events, warranty };
  }

  async updateTicket(actor: Actor, id: string, body: any) {
    const orgId = this.org(actor);
    const ticket = await this.ticketRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!ticket) throw new NotFoundException('Service ticket not found');
    if (ticket.status === 'closed' || ticket.status === 'cancelled') {
      throw new ConflictException(`This ticket is already ${ticket.status}`);
    }
    requireString(body?.status, 'status', { min: 1, max: 40 });
    const status = body.status as ServiceTicketStatus;
    if (!(SERVICE_TICKET_TRANSITIONS[ticket.status] as readonly string[]).includes(status)) {
      throw new ConflictException(
        `A ${ticket.status} ticket cannot move to ${status}`,
      );
    }
    if (body?.priority && !(SERVICE_PRIORITIES as readonly string[]).includes(body.priority)) {
      throw new BadRequestException('priority must be low|normal|high|urgent');
    }
    requireNumber(body?.resolution_cost, 'resolution_cost', { min: 0 });

    // A resolution must name the work done and can consume warranty cover.
    if (status === 'resolved' || status === 'closed') {
      if (!String(body?.resolution ?? '').trim()) {
        throw new BadRequestException('A resolution summary is required to close work');
      }
    }

    const patch: Partial<ServiceTicket> = { status };
    if (body?.assignee_id !== undefined) {
      optionalUuid(body.assignee_id, 'assignee_id');
      patch.assignee_id = body.assignee_id || null;
    }
    if (body?.assignee_name !== undefined) {
      patch.assignee_name = String(body.assignee_name).slice(0, 200);
    }
    if (body?.resolution !== undefined) {
      patch.resolution = String(body.resolution).slice(0, 4000);
    }
    if (body?.resolution_cost !== undefined) {
      patch.resolution_cost = round2(Number(body.resolution_cost));
    }
    if (body?.priority) patch.priority = body.priority;
    if (status === 'resolved' || status === 'closed') {
      patch.resolved_at = ticket.resolved_at ?? new Date();
      patch.resolved_by = actor.id;
      patch.resolved_by_name = this.actorName(actor);
      if (ticket.covered_by_warranty && ticket.warranty_id && !ticket.resolved_at) {
        const warranty = await this.warrantyRepo.findOne({
          where: { id: ticket.warranty_id, organization_id: orgId },
        });
        if (warranty) {
          await this.warrantyRepo.save({
            ...warranty,
            visits_used: Math.min(
              warranty.visits_included || 0,
              warranty.visits_used + 1,
            ),
          });
        }
      }
    }
    if (status === 'closed') patch.closed_at = new Date();

    const updated = await this.ticketRepo.save({ ...ticket, ...patch });
    await this.eventRepo.save(
      this.event(
        actor,
        orgId,
        id,
        status === 'closed' || status === 'resolved' ? 'resolved' : 'status',
        `${ticket.ticket_number} → ${status}${
          body?.resolution ? `: ${String(body.resolution).slice(0, 200)}` : ''
        }`,
        ticket.status,
        status,
        {
          resolution_cost: updated.resolution_cost,
          covered_by_warranty: updated.covered_by_warranty,
        },
      ),
    );
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'service.ticket_updated',
      resource_type: 'service_ticket',
      resource_id: id,
      metadata: { from: ticket.status, to: status },
    });
    await this.webhooks?.dispatchEvent?.(orgId, 'service.ticket_resolved', {
      ticket_number: updated.ticket_number,
      item_name: updated.item_name,
      resolution_cost: updated.resolution_cost,
    });
    return updated;
  }

  async summary(actor: Actor) {
    const orgId = this.org(actor);
    const [tickets, warranties] = await Promise.all([
      this.ticketRepo.find({ where: { organization_id: orgId } }),
      this.warrantyRepo.find({ where: { organization_id: orgId } }),
    ]);
    const now = Date.now();
    const open = tickets.filter(
      (t) => !['closed', 'cancelled'].includes(t.status),
    );
    const breached = open.filter(
      (t) => t.sla_due_at && new Date(t.sla_due_at).getTime() < now,
    );
    const resolved = tickets.filter((t) => t.resolved_at);
    const resolutionHours = resolved.map(
      (t) =>
        (new Date(t.resolved_at as Date).getTime() -
          new Date(t.created_at).getTime()) /
        3600000,
    );
    const today = new Date().toISOString().slice(0, 10);
    const soon = new Date(Date.now() + 60 * 86400000).toISOString().slice(0, 10);

    const byStatus: Record<string, number> = {};
    for (const t of tickets) byStatus[t.status] = (byStatus[t.status] || 0) + 1;

    return {
      tickets: {
        total: tickets.length,
        open: open.length,
        assigned: byStatus.assigned || 0,
        in_progress: byStatus.in_progress || 0,
        on_hold: byStatus.on_hold || 0,
        resolved: byStatus.resolved || 0,
        closed: byStatus.closed || 0,
        sla_breached: breached.length,
        sla_breach_pct: open.length
          ? Number(((breached.length / open.length) * 100).toFixed(1))
          : 0,
        avg_resolution_hours: resolutionHours.length
          ? Number(
              (
                resolutionHours.reduce((s, h) => s + h, 0) /
                resolutionHours.length
              ).toFixed(1),
            )
          : null,
        billed_value: Number(
          tickets
            .reduce((s, t) => s + Number(t.resolution_cost || 0), 0)
            .toFixed(2),
        ),
      },
      warranties: {
        total: warranties.length,
        active: warranties.filter((w) => w.status === 'active').length,
        expiring_60d: warranties.filter(
          (w) => w.status === 'active' && w.end_date >= today && w.end_date <= soon,
        ).length,
        expired: warranties.filter((w) => w.end_date < today).length,
      },
      by_issue_type: Object.entries(
        tickets.reduce<Record<string, number>>((acc, t) => {
          acc[t.issue_type] = (acc[t.issue_type] || 0) + 1;
          return acc;
        }, {}),
      ).map(([issue_type, count]) => ({ issue_type, count })),
    };
  }
}