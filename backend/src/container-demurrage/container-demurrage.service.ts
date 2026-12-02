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

import { Container, ContainerEvent, DemurrageAccrual } from './entities';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  accrue,
  billableDays,
  demurrageRisk,
  freeTimeRemaining,
  portfolioExposure,
  round2,
} from './demurrage-math.util';

export interface DemurrageActor {
  id: string;
  organization_id: string;
}

const MAX_ROWS = 500;

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

function validDate(value: string): boolean {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(Date.parse(`${value}T00:00:00.000Z`)) &&
    new Date(`${value}T00:00:00.000Z`).toISOString().slice(0, 10) === value
  );
}

/**
 * Container demurrage & detention engine. Each container carries its free-time
 * and per-diem terms; terminal events move the free-time clock; accruals are
 * computed per charge type (flat or tiered) and never double-counted for the
 * same container/type/as-of day.
 */
@Injectable()
export class ContainerDemurrageService {
  private readonly logger = new Logger(ContainerDemurrageService.name);

  constructor(
    @InjectRepository(Container)
    private readonly containers: Repository<Container>,
    @InjectRepository(ContainerEvent)
    private readonly events: Repository<ContainerEvent>,
    @InjectRepository(DemurrageAccrual)
    private readonly accruals: Repository<DemurrageAccrual>,
    private readonly audit: AuditService,
    private readonly dataSource: DataSource,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  private actor(userId: string, organizationId: string): DemurrageActor {
    return { id: userId, organization_id: organizationId };
  }

  private async log(
    actor: DemurrageActor,
    action: string,
    resourceType: string,
    resourceId: string,
    metadata?: Record<string, unknown>,
  ): Promise<void> {
    try {
      await this.audit.log({
        organization_id: actor.organization_id,
        actor_user_id: actor.id,
        action,
        resource_type: resourceType,
        resource_id: resourceId,
        metadata,
      });
    } catch (error) {
      this.logger.warn(`Demurrage audit ${action} failed: ${String(error)}`);
    }
  }

  private async emit(
    organizationId: string,
    topic: string,
    data: Record<string, unknown>,
  ): Promise<void> {
    try {
      await this.webhooks?.dispatchEvent(organizationId, topic, data);
    } catch (error) {
      this.logger.warn(`Demurrage event ${topic} failed: ${String(error)}`);
    }
  }

  private containerOrThrow(organizationId: string, id: string) {
    return this.containers.findOne({ where: { id, organizationId } }).then((c) => {
      if (!c) throw new NotFoundException('Container not found');
      return c;
    });
  }

  // -------------------------------------------------------------- Containers

  async createContainer(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const number = String(input.number || '').trim().toUpperCase();
    if (!number) throw new BadRequestException('number is required');
    const duplicate = await this.containers.findOne({ where: { organizationId, number } });
    if (duplicate) throw new ConflictException(`Container ${number} already exists`);
    if (input.last_free_day && !validDate(String(input.last_free_day))) {
      throw new BadRequestException('last_free_day must be a valid YYYY-MM-DD date');
    }
    const container = this.containers.create({
      organizationId,
      number,
      type: String(input.type || '40HC').toUpperCase(),
      bookingRef: input.booking_ref || null,
      shipmentRef: input.shipment_ref || null,
      port: input.port || null,
      terminal: input.terminal || null,
      status: 'in_transit',
      freeTimeDays: Number.isFinite(Number(input.free_time_days))
        ? Math.max(0, Math.trunc(Number(input.free_time_days)))
        : 5,
      lastFreeDay: input.last_free_day || null,
      demurrageRatePerDay: round2(Number(input.demurrage_rate_per_day) || 0),
      detentionRatePerDay: round2(Number(input.detention_rate_per_day) || 0),
      currency: String(input.currency || 'USD').toUpperCase(),
      notes: input.notes || null,
    });
    const saved = await this.containers.save(container);
    await this.log(actor, 'demurrage.container.created', 'container', saved.id, { number });
    return saved;
  }

  async listContainers(
    organizationId: string,
    filters: { status?: string; page?: number; limit?: number } = {},
  ) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(MAX_ROWS, Math.max(1, filters.limit || 20));
    const qb = this.containers
      .createQueryBuilder('c')
      .where('c.organization_id = :organizationId', { organizationId });
    if (filters.status && filters.status !== 'all') {
      qb.andWhere('c.status = :status', { status: filters.status });
    }
    const [items, total] = await qb
      .orderBy('c.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    const asOf = today();
    return {
      items: items.map((container) => {
        const risk = demurrageRisk({
          last_free_day: container.lastFreeDay,
          rate_per_day: Number(container.demurrageRatePerDay),
          as_of: asOf,
        });
        return {
          ...container,
          free_days_left: freeTimeRemaining(container.lastFreeDay, asOf),
          billable_days: billableDays(container.lastFreeDay, asOf),
          risk,
        };
      }),
      total,
      page,
      limit,
    };
  }

  async getContainer(organizationId: string, id: string) {
    const container = await this.containerOrThrow(organizationId, id);
    const events = await this.events.find({
      where: { organizationId, containerId: id },
      order: { occurredAt: 'ASC' },
    });
    const accruals = await this.accruals.find({
      where: { organizationId, containerId: id },
      order: { createdAt: 'DESC' },
    });
    const asOf = today();
    return {
      ...container,
      free_days_left: freeTimeRemaining(container.lastFreeDay, asOf),
      billable_days: billableDays(container.lastFreeDay, asOf),
      risk: demurrageRisk({
        last_free_day: container.lastFreeDay,
        rate_per_day: Number(container.demurrageRatePerDay),
        as_of: asOf,
      }),
      events,
      accruals,
    };
  }

  async updateContainer(userId: string, organizationId: string, id: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const container = await this.containerOrThrow(organizationId, id);
    if (container.status === 'closed') {
      throw new BadRequestException('A closed container is read-only');
    }
    if (input.last_free_day !== undefined && input.last_free_day && !validDate(String(input.last_free_day))) {
      throw new BadRequestException('last_free_day must be a valid YYYY-MM-DD date');
    }
    const whitelist: string[] = [
      'type', 'booking_ref', 'shipment_ref', 'port', 'terminal', 'free_time_days',
      'last_free_day', 'demurrage_rate_per_day', 'detention_rate_per_day', 'currency', 'notes',
    ];
    const changed: string[] = [];
    for (const key of whitelist) {
      if (input[key] !== undefined) {
        (container as any)[key] = input[key];
        changed.push(key);
      }
    }
    const saved = await this.containers.save(container);
    await this.log(actor, 'demurrage.container.updated', 'container', id, { changed });
    return saved;
  }

  async setContainerStatus(
    userId: string,
    organizationId: string,
    id: string,
    status: string,
  ) {
    const actor = this.actor(userId, organizationId);
    const container = await this.containerOrThrow(organizationId, id);
    if (!['in_transit', 'discharged', 'on_dwell', 'gate_out', 'returned', 'closed'].includes(status)) {
      throw new BadRequestException('Invalid container status');
    }
    if (container.status === status) return container;
    container.status = status as any;
    const saved = await this.containers.save(container);
    await this.log(actor, 'demurrage.container.status_changed', 'container', id, { status });
    await this.emit(organizationId, 'demurrage.container.status_changed', {
      container_id: id,
      status,
    });
    return saved;
  }

  async addEvent(userId: string, organizationId: string, id: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const container = await this.containerOrThrow(organizationId, id);
    if (!validDate(String(input.occurred_at))) {
      throw new BadRequestException('occurred_at must be a valid YYYY-MM-DD date');
    }
    const occurredAt = new Date(`${input.occurred_at}T00:00:00.000Z`);
    const event = this.events.create({
      organizationId,
      containerId: id,
      eventType: input.event_type,
      location: input.location || null,
      occurredAt,
      note: input.note || null,
    });
    const saved = await this.events.save(event);
    // A discharge or gate-in starts the free-time clock from the event date.
    if (['discharge', 'gate_in'].includes(input.event_type) && !container.lastFreeDay) {
      container.lastFreeDay = input.occurred_at;
      container.status = input.event_type === 'discharge' ? 'discharged' : 'on_dwell';
      await this.containers.save(container);
    }
    if (input.event_type === 'gate_out') {
      container.status = 'gate_out';
      await this.containers.save(container);
    }
    if (input.event_type === 'empty_return') {
      container.status = 'returned';
      await this.containers.save(container);
    }
    await this.log(actor, 'demurrage.container.event_added', 'container', id, {
      event_type: input.event_type,
      occurred_at: input.occurred_at,
    });
    await this.emit(organizationId, 'demurrage.container.event_added', {
      container_id: id,
      event_type: input.event_type,
      occurred_at: input.occurred_at,
    });
    return saved;
  }

  // ----------------------------------------------------------------- Accruals

  async accrueCharge(userId: string, organizationId: string, id: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const asOf = input.as_of || today();
    if (!validDate(asOf)) {
      throw new BadRequestException('as_of must be a valid YYYY-MM-DD date');
    }
    return this.dataSource.transaction(async (manager) => {
      const container = await manager.findOne(Container, { where: { id, organizationId } });
      if (!container) throw new NotFoundException('Container not found');
      const existing = await manager.findOne(DemurrageAccrual, {
        where: {
          organizationId,
          containerId: id,
          chargeType: input.charge_type as any,
          asOf,
          status: 'accrued' as any,
        },
      });
      if (existing) {
        throw new ConflictException(
          `An ${input.charge_type} accrual already exists for ${asOf}`,
        );
      }
      const ratePerDay =
        input.charge_type === 'detention'
          ? Number(container.detentionRatePerDay)
          : Number(container.demurrageRatePerDay);
      const result = accrue({
        charge_type: input.charge_type,
        last_free_day: container.lastFreeDay,
        rate_per_day: ratePerDay,
        tiers: Array.isArray(input.tiers) && input.tiers.length > 0 ? input.tiers : undefined,
        as_of: asOf,
      });
      const accrual = manager.create(DemurrageAccrual, {
        organizationId,
        containerId: id,
        chargeType: input.charge_type,
        freeDays: Number(container.freeTimeDays) || 0,
        billableDays: result.billable_days,
        ratePerDay: round2(ratePerDay),
        amount: result.amount,
        currency: container.currency,
        status: 'accrued',
        asOf,
      });
      const saved = await manager.save(DemurrageAccrual, accrual);
      await this.log(actor, 'demurrage.accrual.created', 'demurrage_accrual', saved.id, {
        container_id: id,
        charge_type: input.charge_type,
        billable_days: result.billable_days,
        amount: result.amount,
      });
      await this.emit(organizationId, 'demurrage.accrual.created', {
        accrual_id: saved.id,
        container_id: id,
        charge_type: input.charge_type,
        amount: result.amount,
        currency: container.currency,
      });
      return saved;
    });
  }

  async setAccrualStatus(
    userId: string,
    organizationId: string,
    id: string,
    status: string,
    note?: string,
  ) {
    const actor = this.actor(userId, organizationId);
    const accrual = await this.accruals.findOne({ where: { id, organizationId } });
    if (!accrual) throw new NotFoundException('Accrual not found');
    if (!['accrued', 'waived', 'billed'].includes(status)) {
      throw new BadRequestException('Invalid accrual status');
    }
    if (accrual.status === 'billed') {
      throw new BadRequestException('A billed accrual is locked');
    }
    accrual.status = status as any;
    if (note !== undefined) accrual.note = note || null;
    const saved = await this.accruals.save(accrual);
    await this.log(actor, 'demurrage.accrual.status_changed', 'demurrage_accrual', id, { status });
    return saved;
  }

  // ----------------------------------------------------------- Derived & stats

  async dashboard(organizationId: string) {
    const containers = await this.containers.find({ where: { organizationId } });
    const accruals = await this.accruals.find({
      where: { organizationId, status: 'accrued' as any },
    });
    const asOf = today();
    const atRisk = containers
      .map((container) => ({
        id: container.id,
        number: container.number,
        currency: container.currency,
        risk: demurrageRisk({
          last_free_day: container.lastFreeDay,
          rate_per_day: Number(container.demurrageRatePerDay),
          as_of: asOf,
        }),
      }))
      .filter((row) => row.risk.band !== 'none');
    return {
      containers: {
        total: containers.length,
        on_dwell: containers.filter((c) => ['discharged', 'on_dwell'].includes(c.status)).length,
        gate_out: containers.filter((c) => c.status === 'gate_out').length,
        returned: containers.filter((c) => c.status === 'returned').length,
      },
      exposure: portfolioExposure(
        accruals.map((accrual) => ({
          charge_type: accrual.chargeType,
          amount: Number(accrual.amount),
          currency: accrual.currency,
        })),
      ),
      at_risk: atRisk.sort((a, b) => b.risk.projected_cost - a.risk.projected_cost),
    };
  }

  async listAccruals(
    organizationId: string,
    filters: { containerId?: string; status?: string; page?: number; limit?: number } = {},
  ) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(MAX_ROWS, Math.max(1, filters.limit || 50));
    const qb = this.accruals
      .createQueryBuilder('a')
      .where('a.organization_id = :organizationId', { organizationId });
    if (filters.containerId) {
      qb.andWhere('a.container_id = :containerId', { containerId: filters.containerId });
    }
    if (filters.status && filters.status !== 'all') {
      qb.andWhere('a.status = :status', { status: filters.status });
    }
    const [items, total] = await qb
      .orderBy('a.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { items, total, page, limit };
  }

  async exportAccrualsCsv(organizationId: string) {
    const accruals = await this.accruals.find({ where: { organizationId } });
    const containers = await this.containers.find({ where: { organizationId } });
    const byId = new Map(containers.map((container) => [container.id, container]));
    const escape = (value: any) => {
      const text = value == null ? '' : String(value);
      return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
    };
    const rows = [
      ['Accrual', 'Container', 'Type', 'Billable days', 'Rate', 'Amount', 'Currency', 'Status', 'As of'],
      ...accruals.map((accrual) => [
        accrual.id,
        byId.get(accrual.containerId)?.number || accrual.containerId,
        accrual.chargeType,
        accrual.billableDays,
        round2(Number(accrual.ratePerDay)),
        round2(Number(accrual.amount)),
        accrual.currency,
        accrual.status,
        accrual.asOf,
      ]),
    ];
    return {
      filename: `demurrage-accruals-${today()}.csv`,
      mime_type: 'text/csv',
      content: rows.map((row) => row.map(escape).join(',')).join('\n'),
    };
  }
}
