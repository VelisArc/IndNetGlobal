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
import { OperationsService } from '../operations/operations.service';
import { User } from '../iam/entities/user.entity';
import {
  requireDate,
  requireFields,
  requireNumber,
  requireString,
  requireUuid,
  pickDefined,
} from '../utils/validation.util';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  SERVICE_PRIORITIES,
  SERVICE_TYPES,
  TICKET_STATUSES,
  TICKET_TRANSITIONS,
  WARRANTY_STATUSES,
  type ServicePriority,
  type ServiceType,
  type TicketStatus,
  type WarrantyStatus,
  WarrantyPlan,
  WarrantyRegistration,
  WarrantyServiceTicket,
} from './entities/warranty.entity';
import {
  computeWarrantyEnd,
  nextRegistrationNumber,
  nextTicketNumber,
  shouldEscalate,
  slaDue,
  ticketSlaState,
  validTransition,
} from './warranty.util';

interface Actor {
  id: string;
  organization_id: string;
  role: string;
  first_name?: string;
  last_name?: string;
}

const PLAN_WRITE_FIELDS = [
  'name',
  'description',
  'coverage_months',
  'response_hours',
  'resolution_hours',
  'visits_per_year',
  'parts_covered',
  'is_active',
] as const;

const TICKET_WRITE_FIELDS = [
  'title',
  'description',
  'customer_name',
  'customer_contact',
  'service_type',
  'priority',
  'scheduled_at',
] as const;

function actorName(actor: any): string {
  return (
    [actor?.first_name, actor?.last_name].filter(Boolean).join(' ').trim() ||
    'Workspace member'
  );
}

function validateEnum<T extends string>(
  value: unknown,
  field: string,
  allowed: readonly T[],
  fallback: T,
): T {
  if (value === undefined || value === null || value === '') return fallback;
  if (typeof value !== 'string' || !allowed.includes(value as T)) {
    throw new BadRequestException(`${field} must be one of: ${allowed.join(', ')}`);
  }
  return value as T;
}

@Injectable()
export class WarrantyService {
  private readonly logger = new Logger(WarrantyService.name);

  constructor(
    @InjectRepository(WarrantyPlan)
    private readonly planRepo: Repository<WarrantyPlan>,
    @InjectRepository(WarrantyRegistration)
    private readonly registrationRepo: Repository<WarrantyRegistration>,
    @InjectRepository(WarrantyServiceTicket)
    private readonly ticketRepo: Repository<WarrantyServiceTicket>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly auditService: AuditService,
    @Optional() private readonly operations?: OperationsService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  // ------------------------------------------------------------------- plans

  async listPlans(actor: Actor, includeInactive = false) {
    const qb = this.planRepo
      .createQueryBuilder('plan')
      .where('plan.organization_id = :orgId', { orgId: actor.organization_id });
    if (!includeInactive) qb.andWhere('plan.is_active = true');
    return qb.orderBy('plan.name', 'ASC').getMany();
  }

  async createPlan(actor: Actor, body: any) {
    requireFields(body, ['name'], 'plan');
    const name = requireString(body.name, 'name', { min: 2, max: 160 })!;
    const coverageMonths = requireNumber(body.coverage_months, 'coverage_months', {
      required: true,
      min: 1,
      max: 120,
    })!;
    const responseHours = requireNumber(body.response_hours, 'response_hours', {
      required: true,
      min: 1,
      max: 8760,
    })!;
    const resolutionHours = requireNumber(body.resolution_hours, 'resolution_hours', {
      required: true,
      min: 1,
      max: 8760,
    })!;

    const duplicate = await this.planRepo.findOne({
      where: { organization_id: actor.organization_id, name },
    });
    if (duplicate) {
      throw new ConflictException(`A plan named "${name}" already exists`);
    }

    const plan = this.planRepo.create({
      organization_id: actor.organization_id,
      name,
      description: requireString(body.description, 'description', { max: 2000 }) || '',
      coverage_months: coverageMonths,
      response_hours: responseHours,
      resolution_hours: resolutionHours,
      visits_per_year: requireNumber(body.visits_per_year, 'visits_per_year', { min: 0, max: 52 }) ?? 0,
      parts_covered: body.parts_covered !== false,
      is_active: body.is_active !== false,
    });
    const saved = await this.planRepo.save(plan);
    await this.auditService.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'warranty.plan_created',
      resource_type: 'warranty_plan',
      resource_id: saved.id,
      metadata: { name, coverage_months: coverageMonths },
    });
    return saved;
  }

  async updatePlan(actor: Actor, id: string, body: any) {
    const plan = await this.planRepo.findOne({ where: { id } });
    if (!plan || plan.organization_id !== actor.organization_id) {
      throw new NotFoundException('Warranty plan not found');
    }
    const patch = pickDefined(body, PLAN_WRITE_FIELDS);
    if (patch.name !== undefined) {
      patch.name = requireString(patch.name, 'name', { min: 2, max: 160 })!;
    }
    for (const key of ['coverage_months', 'response_hours', 'resolution_hours'] as const) {
      if (patch[key] !== undefined) {
        patch[key] = requireNumber(patch[key], key, { min: 1 })!;
      }
    }
    Object.assign(plan, patch);
    const saved = await this.planRepo.save(plan);
    await this.auditService.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'warranty.plan_updated',
      resource_type: 'warranty_plan',
      resource_id: saved.id,
      metadata: { fields: Object.keys(patch) },
    });
    return saved;
  }

  private async resolvePlan(actor: Actor, planId: unknown) {
    const id = planId ? String(planId) : null;
    let plan: WarrantyPlan | null = null;
    if (id) {
      requireUuid(id, 'warranty_plan_id');
      plan = await this.planRepo.findOne({ where: { id } });
      if (!plan || plan.organization_id !== actor.organization_id) {
        throw new NotFoundException('Warranty plan not found');
      }
    }
    return plan;
  }

  // ----------------------------------------------------------- registrations

  async listRegistrations(
    actor: Actor,
    query: { status?: string; expiring_days?: string; q?: string } = {},
  ) {
    const qb = this.registrationRepo
      .createQueryBuilder('reg')
      .where('reg.organization_id = :orgId', { orgId: actor.organization_id });
    if (query.status) {
      const status = validateEnum(query.status, 'status', WARRANTY_STATUSES, 'active');
      qb.andWhere('reg.status = :status', { status });
    }
    if (query.q) {
      const q = String(query.q).trim().slice(0, 120);
      qb.andWhere(
        '(reg.product_name ILIKE :q OR reg.customer_name ILIKE :q OR reg.serial_number ILIKE :q OR reg.registration_number ILIKE :q)',
        { q: `%${q}%` },
      );
    }
    qb.orderBy('reg.created_at', 'DESC');
    const rows = await qb.getMany();
    const expiringDays = Number(query.expiring_days);
    if (!query.expiring_days || !Number.isInteger(expiringDays) || expiringDays <= 0) {
      return rows;
    }
    const horizon = new Date();
    horizon.setDate(horizon.getDate() + expiringDays);
    return rows.filter((r) => this.effectiveStatus(r) === 'active' && new Date(r.warranty_end_date).getTime() <= horizon.getTime());
  }

  /** Display status: an active registration past its end date is expired. */
  private effectiveStatus(registration: WarrantyRegistration): WarrantyStatus {
    if (registration.status !== 'active') return registration.status;
    return new Date(registration.warranty_end_date).getTime() < Date.now() ? 'expired' : 'active';
  }

  async registerWarranty(actor: Actor, body: any) {
    requireFields(body, ['product_name', 'customer_name', 'sold_date'], 'registration');
    const productName = requireString(body.product_name, 'product_name', {
      min: 2,
      max: 300,
    })!;
    const customerName = requireString(body.customer_name, 'customer_name', {
      min: 2,
      max: 200,
    })!;
    const soldDate = requireDate(body.sold_date, 'sold_date');
    if (soldDate.getTime() > Date.now() + 24 * 60 * 60 * 1000) {
      throw new BadRequestException('sold_date cannot be in the future');
    }
    const plan = await this.resolvePlan(actor, body.warranty_plan_id);
    const coverageMonths = plan
      ? plan.coverage_months
      : requireNumber(body.coverage_months, 'coverage_months', { min: 1, max: 120 }) ?? 12;
    const responseHours = plan
      ? plan.response_hours
      : requireNumber(body.response_hours, 'response_hours', { min: 1, max: 8760 }) ?? 24;
    const resolutionHours = plan
      ? plan.resolution_hours
      : requireNumber(body.resolution_hours, 'resolution_hours', { min: 1, max: 8760 }) ?? 120;

    const quantity = requireNumber(body.quantity, 'quantity', { min: 1, max: 100000 }) ?? 1;
    const warrantyEndDate = computeWarrantyEnd(soldDate, coverageMonths);

    const registration = this.registrationRepo.create({
      organization_id: actor.organization_id,
      registration_number: await this.nextRegistrationNumber(actor.organization_id),
      product_name: productName,
      serial_number: requireString(body.serial_number, 'serial_number', { max: 120 }) || '',
      supplier_name: requireString(body.supplier_name, 'supplier_name', { max: 200 }) || '',
      supplier_id: body.supplier_id ? String(body.supplier_id).slice(0, 100) : null,
      purchase_order_id: body.purchase_order_id ? String(body.purchase_order_id).slice(0, 100) : null,
      po_number: requireString(body.po_number, 'po_number', { max: 100 }) || '',
      invoice_reference: requireString(body.invoice_reference, 'invoice_reference', {
        max: 120,
      }) || '',
      customer_name: customerName,
      customer_contact: requireString(body.customer_contact, 'customer_contact', {
        max: 180,
      }) || '',
      quantity,
      warranty_plan_id: plan?.id ?? null,
      amc_plan_id: body.amc_plan_id ? String(body.amc_plan_id).slice(0, 100) : null,
      coverage_months: coverageMonths,
      response_hours: responseHours,
      resolution_hours: resolutionHours,
      sold_date: soldDate,
      warranty_end_date: warrantyEndDate,
      status: 'active',
      notes: requireString(body.notes, 'notes', { max: 4000 }) || '',
      created_by: actor.id,
      created_by_name: actorName(actor),
    });
    const saved = await this.registrationRepo.save(registration);
    await this.auditService.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'warranty.registered',
      resource_type: 'warranty_registration',
      resource_id: saved.id,
      metadata: {
        registration_number: saved.registration_number,
        product_name: saved.product_name,
        warranty_end: saved.warranty_end_date,
      },
    });
    await this.webhooks?.dispatchEvent(actor.organization_id, 'warranty.registered', {
      registration_id: saved.id,
      registration_number: saved.registration_number,
      product_name: saved.product_name,
      serial_number: saved.serial_number,
      warranty_end_date: saved.warranty_end_date,
    });
    return saved;
  }

  private async nextRegistrationNumber(orgId: string): Promise<string> {
    const rows = await this.registrationRepo
      .createQueryBuilder('reg')
      .where('reg.organization_id = :orgId', { orgId })
      .orderBy('reg.registration_number', 'DESC')
      .take(50)
      .getMany();
    const year = new Date().getFullYear();
    const pattern = new RegExp(`^WR-${year}-(\\d{5})$`);
    const max = rows.reduce(
      (acc, r) => {
        const match = pattern.exec(r.registration_number);
        return match ? Math.max(acc, Number(match[1])) : acc;
      },
      0,
    );
    return nextRegistrationNumber(max, year);
  }

  async voidRegistration(actor: Actor, id: string, reason?: string) {
    const registration = await this.registrationRepo.findOne({ where: { id } });
    if (!registration || registration.organization_id !== actor.organization_id) {
      throw new NotFoundException('Warranty registration not found');
    }
    if (registration.status !== 'active') {
      throw new ConflictException('Only an active registration can be voided');
    }
    registration.status = 'void';
    const saved = await this.registrationRepo.save(registration);
    await this.auditService.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'warranty.voided',
      resource_type: 'warranty_registration',
      resource_id: saved.id,
      metadata: { reason: reason || null },
    });
    return saved;
  }

  // ----------------------------------------------------------------- tickets

  async listTickets(
    actor: Actor,
    query: { status?: string; priority?: string; q?: string; breached?: string } = {},
  ) {
    const qb = this.ticketRepo
      .createQueryBuilder('ticket')
      .where('ticket.organization_id = :orgId', { orgId: actor.organization_id });
    if (query.status) {
      const status = validateEnum(query.status, 'status', TICKET_STATUSES, 'open');
      qb.andWhere('ticket.status = :status', { status });
    }
    if (query.priority) {
      const priority = validateEnum(query.priority, 'priority', SERVICE_PRIORITIES, 'normal');
      qb.andWhere('ticket.priority = :priority', { priority });
    }
    if (query.q) {
      const q = String(query.q).trim().slice(0, 120);
      qb.andWhere(
        '(ticket.title ILIKE :q OR ticket.ticket_number ILIKE :q OR ticket.customer_name ILIKE :q)',
        { q: `%${q}%` },
      );
    }
    qb.orderBy('ticket.created_at', 'DESC');
    const rows = await qb.getMany();
    const annotated = rows.map((ticket) => ({
      ...ticket,
      sla: ticketSlaState(ticket),
    }));
    if (query.breached !== 'true') return annotated;
    return annotated.filter(
      (t) => t.sla.response === 'breached' || t.sla.resolution === 'breached',
    );
  }

  async createTicket(actor: Actor, body: any) {
    requireFields(body, ['title'], 'ticket');
    const title = requireString(body.title, 'title', { min: 3, max: 300 })!;
    const serviceType = validateEnum(body.service_type, 'service_type', SERVICE_TYPES, 'warranty_claim');
    const priority: ServicePriority = validateEnum(body.priority, 'priority', SERVICE_PRIORITIES, 'normal');

    let registration: WarrantyRegistration | null = null;
    if (body.registration_id) {
      const registrationId = String(body.registration_id);
      requireUuid(registrationId, 'registration_id');
      registration = await this.registrationRepo.findOne({ where: { id: registrationId } });
      if (!registration || registration.organization_id !== actor.organization_id) {
        throw new NotFoundException('Warranty registration not found');
      }
      if (registration.status !== 'active' && serviceType === 'warranty_claim') {
        throw new ConflictException('That registration is not active');
      }
    }

    const now = new Date();
    const responseHours = registration?.response_hours ?? 24;
    const resolutionHours = registration?.resolution_hours ?? 120;

    let assigneeId: string | null = null;
    let assigneeName = '';
    if (body.assigned_to) {
      const userId = String(body.assigned_to);
      requireUuid(userId, 'assigned_to');
      const user = await this.userRepo.findOne({ where: { id: userId } });
      if (!user || user.organization_id !== actor.organization_id) {
        throw new BadRequestException('assigned_to must reference a workspace member');
      }
      assigneeId = user.id;
      assigneeName = [user.first_name, user.last_name].filter(Boolean).join(' ').trim();
    }

    const ticket = this.ticketRepo.create({
      organization_id: actor.organization_id,
      ticket_number: await this.nextTicketNumber(actor.organization_id),
      registration_id: registration?.id ?? null,
      customer_name:
        requireString(body.customer_name, 'customer_name', { max: 200 }) ||
        registration?.customer_name ||
        '',
      customer_contact:
        requireString(body.customer_contact, 'customer_contact', { max: 180 }) ||
        registration?.customer_contact ||
        '',
      title,
      description: requireString(body.description, 'description', { max: 8000 }) || '',
      service_type: serviceType,
      priority,
      status: assigneeId ? ('assigned' as TicketStatus) : ('open' as TicketStatus),
      response_due_at: slaDue(now, responseHours),
      resolution_due_at: slaDue(now, resolutionHours),
      assigned_to: assigneeId,
      assigned_to_name: assigneeName,
      scheduled_at: body.scheduled_at ? new Date(String(body.scheduled_at)) : null,
      currency: requireString(body.currency, 'currency', { max: 10 }) || 'INR',
      created_by: actor.id,
      created_by_name: actorName(actor),
    });
    const saved = await this.ticketRepo.save(ticket);

    let operationsTaskId: string | null = null;
    if (this.operations && shouldEscalate(priority)) {
      try {
        const task = await this.operations.create(actor, {
          title: `Service ticket ${saved.ticket_number} — ${title}`,
          description: `Warranty/field service ticket (${serviceType}, ${priority}). ${saved.description}`.slice(0, 10000),
          priority: priority === 'critical' ? 'critical' : priority === 'high' ? 'high' : 'normal',
          due_at: (body.scheduled_at as string) ?? saved.resolution_due_at?.toISOString(),
          assignee_id: assigneeId,
        } as any);
        operationsTaskId = (task as any)?.id ?? null;
      } catch (err: any) {
        this.logger.warn(`Operations escalation for ${saved.ticket_number} failed: ${err?.message || err}`);
      }
    }
    if (operationsTaskId) {
      saved.operations_task_id = operationsTaskId;
      await this.ticketRepo.save(saved);
    }

    await this.auditService.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'warranty.ticket_created',
      resource_type: 'warranty_service_ticket',
      resource_id: saved.id,
      metadata: {
        ticket_number: saved.ticket_number,
        service_type: serviceType,
        priority,
        escalated: shouldEscalate(priority),
      },
    });
    await this.webhooks?.dispatchEvent(actor.organization_id, 'warranty.ticket_created', {
      ticket_id: saved.id,
      ticket_number: saved.ticket_number,
      title,
      service_type: serviceType,
      priority,
      customer_name: saved.customer_name,
    });
    return { ...saved, sla: ticketSlaState(saved) };
  }

  private async nextTicketNumber(orgId: string): Promise<string> {
    const rows = await this.ticketRepo
      .createQueryBuilder('ticket')
      .where('ticket.organization_id = :orgId', { orgId })
      .orderBy('ticket.ticket_number', 'DESC')
      .take(50)
      .getMany();
    const year = new Date().getFullYear();
    const sameYear = rows.filter((r) => r.ticket_number.startsWith(`ST-${year}-`));
    const max = sameYear.reduce((acc, r) => Math.max(acc, Number(r.ticket_number.slice(-5)) || 0), 0);
    return nextTicketNumber(max, year);
  }

  async updateTicket(actor: Actor, id: string, body: any) {
    const ticket = await this.ticketRepo.findOne({ where: { id } });
    if (!ticket || ticket.organization_id !== actor.organization_id) {
      throw new NotFoundException('Service ticket not found');
    }
    if (ticket.status === 'closed' || ticket.status === 'cancelled') {
      throw new ConflictException('A terminal ticket cannot be edited');
    }
    const patch = pickDefined(body, TICKET_WRITE_FIELDS);
    if (patch.title !== undefined) {
      patch.title = requireString(patch.title, 'title', { min: 3, max: 300 })!;
    }
    if (patch.service_type !== undefined) {
      patch.service_type = validateEnum(patch.service_type, 'service_type', SERVICE_TYPES, ticket.service_type);
    }
    if (patch.priority !== undefined) {
      patch.priority = validateEnum(patch.priority, 'priority', SERVICE_PRIORITIES, ticket.priority);
    }
    if (patch.scheduled_at !== undefined) {
      patch.scheduled_at = patch.scheduled_at ? new Date(String(patch.scheduled_at)) : null;
    }
    if (patch.registration_id !== undefined) {
      throw new BadRequestException('registration_id cannot be changed on a ticket');
    }
    Object.assign(ticket, patch);
    const saved = await this.ticketRepo.save(ticket);
    return { ...saved, sla: ticketSlaState(saved) };
  }

  async assignTicket(actor: Actor, id: string, assigneeId: unknown) {
    const ticket = await this.ticketRepo.findOne({ where: { id } });
    if (!ticket || ticket.organization_id !== actor.organization_id) {
      throw new NotFoundException('Service ticket not found');
    }
    if (ticket.status === 'closed' || ticket.status === 'cancelled') {
      throw new ConflictException('A terminal ticket cannot be reassigned');
    }
    const userId = String(assigneeId || '');
    requireUuid(userId, 'assigned_to');
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user || user.organization_id !== actor.organization_id) {
      throw new BadRequestException('assigned_to must reference a workspace member');
    }
    ticket.assigned_to = user.id;
    ticket.assigned_to_name = [user.first_name, user.last_name].filter(Boolean).join(' ').trim();
    if (ticket.status === 'open') ticket.status = 'assigned';
    const saved = await this.ticketRepo.save(ticket);
    await this.auditService.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'warranty.ticket_assigned',
      resource_type: 'warranty_service_ticket',
      resource_id: saved.id,
      metadata: { assigned_to: user.id, assigned_to_name: ticket.assigned_to_name },
    });
    return { ...saved, sla: ticketSlaState(saved) };
  }

  async transitionTicket(actor: Actor, id: string, body: any) {
    requireFields(body, ['status'], 'transition');
    const next = validateEnum(body.status, 'status', TICKET_STATUSES, 'open');
    const ticket = await this.ticketRepo.findOne({ where: { id } });
    if (!ticket || ticket.organization_id !== actor.organization_id) {
      throw new NotFoundException('Service ticket not found');
    }
    if (ticket.status === next) {
      throw new ConflictException(`Ticket is already ${next}`);
    }
    if (!validTransition(ticket.status, next)) {
      throw new ConflictException(
        `${ticket.status} cannot move to ${next}; allowed: ${TICKET_TRANSITIONS[ticket.status].join(', ')}`,
      );
    }
    if (next === 'resolved') {
      const resolutionNotes = requireString(body.resolution_notes, 'resolution_notes', {
        min: 3,
        max: 8000,
      });
      if (!resolutionNotes) {
        throw new BadRequestException('resolution_notes are required to resolve a ticket');
      }
      ticket.resolution_notes = resolutionNotes;
      ticket.resolution_cost = requireNumber(body.resolution_cost, 'resolution_cost', { min: 0 }) ?? 0;
      ticket.resolved_at = new Date();
    }
    if (next === 'in_progress' && !ticket.first_response_at) {
      ticket.first_response_at = new Date();
    }
    if (next === 'assigned' && !ticket.first_response_at) {
      ticket.first_response_at = new Date();
    }
    const previous = ticket.status;
    if (next === 'closed') ticket.closed_at = new Date();
    ticket.status = next;
    const saved = await this.ticketRepo.save(ticket);
    if (next === 'closed') {
      await this.webhooks?.dispatchEvent(actor.organization_id, 'warranty.ticket_closed', {
        ticket_id: saved.id,
        ticket_number: saved.ticket_number,
        resolution_cost: saved.resolution_cost,
      });
    } else if (next === 'resolved') {
      await this.webhooks?.dispatchEvent(actor.organization_id, 'warranty.ticket_updated', {
        ticket_id: saved.id,
        ticket_number: saved.ticket_number,
        status: saved.status,
      });
    }
    const sla = ticketSlaState(saved);
    await this.auditService.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'warranty.ticket_status_changed',
      resource_type: 'warranty_service_ticket',
      resource_id: saved.id,
      metadata: { from: previous, to: next, breached: sla.response === 'breached' || sla.resolution === 'breached' },
    });
    return { ...saved, sla };
  }

  // ----------------------------------------------------------------- reading

  async getSummary(actor: Actor) {
    const orgId = actor.organization_id;
    const now = new Date();
    const [tickets, registrations, plans] = await Promise.all([
      this.ticketRepo.find({ where: { organization_id: orgId } }),
      this.registrationRepo.find({ where: { organization_id: orgId } }),
      this.planRepo.find({ where: { organization_id: orgId } }),
    ]);
    const openTickets = tickets.filter(
      (t) => t.status !== 'closed' && t.status !== 'cancelled',
    );
    const breached = openTickets.filter((t) => {
      const sla = ticketSlaState(t, now);
      return sla.response === 'breached' || sla.resolution === 'breached';
    });
    const expiringHorizon = new Date(now.getTime() + 90 * 24 * 60 * 60 * 1000);
    const activeWarranties = registrations.filter((r) => this.effectiveStatus(r) === 'active');
    const expiring = activeWarranties.filter(
      (r) => new Date(r.warranty_end_date).getTime() <= expiringHorizon.getTime(),
    );
    const expiredWarranties = registrations.filter((r) => this.effectiveStatus(r) === 'expired');
    return {
      tickets: {
        open: openTickets.length,
        breached_sla: breached.length,
        resolved: tickets.filter((t) => t.status === 'resolved').length,
        closed: tickets.filter((t) => t.status === 'closed').length,
      },
      warranties: {
        active: activeWarranties.length,
        expired: expiredWarranties.length,
        void: registrations.filter((r) => r.status === 'void').length,
        expiring_90d: expiring.length,
      },
      plans: plans.filter((p) => p.is_active).length,
    };
  }
}