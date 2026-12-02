import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import {
  pickDefined, requireEnum, requireNumber, requireString, requireUuid,
} from '../utils/validation.util';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  AGGREGATIONS, AggregateStatus, AGGREGATE_STATUSES, BILLING_PERIODS, BillingPeriod,
  INVOICE_LINE_STATUSES, InvoiceLineStatus, UsageAggregate, UsageEvent,
  UsageInvoiceLine, UsageMeter,
} from './entities';
import {
  aggregate, billingWindow, dedupeEvents, eventValue, eventsInWindow, overage,
  rate, round2, round4, summarizeMeter,
} from './usage-math.util';

const MAX_ROWS = 500;

export interface BillingActor {
  id: string;
  organization_id: string;
}

type LooseBody = Record<string, any>;

/** Idempotent usage ingestion, window aggregation, quota rating and invoice lines. */
@Injectable()
export class UsageBillingService {
  private readonly logger = new Logger(UsageBillingService.name);

  constructor(
    @InjectRepository(UsageMeter) private readonly meters: Repository<UsageMeter>,
    @InjectRepository(UsageEvent) private readonly events: Repository<UsageEvent>,
    @InjectRepository(UsageAggregate) private readonly aggregates: Repository<UsageAggregate>,
    @InjectRepository(UsageInvoiceLine) private readonly invoiceLines: Repository<UsageInvoiceLine>,
    private readonly audit: AuditService,
    private readonly dataSource: DataSource,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  private async emit(org: string, topic: string, data: Record<string, unknown>): Promise<void> {
    try {
      await this.webhooks?.dispatchEvent(org, topic, data);
    } catch (error) {
      this.logger.warn(`Usage event ${topic} dispatch failed: ${String(error)}`);
    }
  }

  private async log(
    actor: BillingActor, action: string, resourceType: string,
    resourceId: string, metadata?: Record<string, unknown>,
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
      this.logger.warn(`Usage audit ${action} failed: ${String(error)}`);
    }
  }

  private async meterOrFail(org: string, id: string): Promise<UsageMeter> {
    requireUuid(id, 'meter_id');
    const meter = await this.meters.findOne({ where: { id, organization_id: org } });
    if (!meter) throw new NotFoundException('Usage meter not found');
    return meter;
  }

  private subject(body: LooseBody): { subject_type: string; subject_id: string } {
    const subjectType = requireString(body.subject_type ?? 'organization', 'subject_type', { max: 24 })!;
    const subjectId = requireString(body.subject_id, 'subject_id', { required: true })!;
    requireUuid(subjectId, 'subject_id');
    return { subject_type: subjectType, subject_id: subjectId };
  }

  async summary(org: string) {
    const meters = await this.meters.find({ where: { organization_id: org } });
    const aggregates = await this.aggregates.find({
      where: { organization_id: org }, order: { window_start: 'DESC' }, take: MAX_ROWS,
    });
    const latestByKey = new Map<string, UsageAggregate>();
    for (const a of aggregates) {
      const key = `${a.meter_id}:${a.subject_type}:${a.subject_id}`;
      if (!latestByKey.has(key)) latestByKey.set(key, a);
    }
    const invoiceTotal = await this.invoiceLines
      .createQueryBuilder('l')
      .select('COALESCE(SUM(l.amount), 0)', 'total')
      .where('l.organization_id = :org', { org })
      .andWhere("l.status != 'void'")
      .getRawOne<{ total: string }>();
    return {
      meter_count: meters.length,
      active_meters: meters.filter((m) => m.is_active).length,
      event_count: await this.events.count({ where: { organization_id: org } }),
      aggregate_count: aggregates.length,
      invoice_line_count: await this.invoiceLines.count({ where: { organization_id: org } }),
      invoiced_amount: round2(Number(invoiceTotal?.total ?? 0)),
      by_meter: meters.map((m) => summarizeMeter(
        m,
        [...latestByKey.values()]
          .filter((a) => a.meter_id === m.id)
          .reduce((s, a) => s + Number(a.total_quantity), 0),
      )),
    };
  }

  // ----------------------------------------------------------------- meters

  async listMeters(org: string, activeOnly = false) {
    const where: Record<string, unknown> = { organization_id: org };
    if (activeOnly) where.is_active = true;
    return this.meters.find({ where, order: { created_at: 'DESC' } });
  }

  async createMeter(actor: BillingActor, body: LooseBody) {
    const code = requireString(body.meter_code, 'meter_code', { min: 1, max: 80, required: true })!;
    const name = requireString(body.name, 'name', { min: 2, max: 240, required: true })!;
    const eventName = requireString(body.event_name, 'event_name', { min: 1, max: 120, required: true })!;
    const aggregation = requireEnum(body.aggregation ?? 'sum', 'aggregation', AGGREGATIONS);
    const period = requireEnum(body.billing_period ?? 'monthly', 'billing_period', BILLING_PERIODS);
    const meter = await this.meters.save(this.meters.create({
      organization_id: actor.organization_id,
      meter_code: code,
      name,
      event_name: eventName,
      aggregation,
      unit: requireString(body.unit ?? 'units', 'unit', { max: 40 }) ?? 'units',
      billing_period: period as BillingPeriod,
      unit_price: requireNumber(body.unit_price ?? 0, 'unit_price', { min: 0 }) ?? 0,
      currency: requireString(body.currency ?? 'INR', 'currency', { max: 3 }) ?? 'INR',
      quota_per_period: requireNumber(body.quota_per_period ?? 0, 'quota_per_period', { min: 0 }) ?? 0,
      is_active: body.is_active === undefined ? true : Boolean(body.is_active),
      notes: requireString(body.notes ?? '', 'notes', { max: 2000 }) ?? '',
      created_by: actor.id,
    })).catch(() => { throw new ConflictException('Meter code already exists in this organisation'); });
    await this.log(actor, 'usage_meter.created', 'usage_meter', meter.id, {
      meter_code: code, aggregation,
    });
    await this.emit(actor.organization_id, 'usage.meter.created', {
      meter_id: meter.id, meter_code: code,
    });
    return meter;
  }

  async updateMeter(actor: BillingActor, id: string, body: LooseBody) {
    const meter = await this.meterOrFail(actor.organization_id, id);
    const patch = pickDefined<UsageMeter>(body, [
      'name', 'event_name', 'aggregation', 'unit', 'billing_period',
      'unit_price', 'currency', 'quota_per_period', 'is_active', 'notes',
    ]);
    if (patch.aggregation) requireEnum(patch.aggregation, 'aggregation', AGGREGATIONS);
    if (patch.billing_period) requireEnum(patch.billing_period, 'billing_period', BILLING_PERIODS);
    Object.assign(meter, patch);
    const saved = await this.meters.save(meter);
    await this.log(actor, 'usage_meter.updated', 'usage_meter', saved.id, patch);
    return saved;
  }

  async setMeterActive(actor: BillingActor, id: string, active: boolean) {
    const meter = await this.meterOrFail(actor.organization_id, id);
    meter.is_active = active;
    const saved = await this.meters.save(meter);
    await this.log(actor, active ? 'usage_meter.activated' : 'usage_meter.deactivated', 'usage_meter', saved.id, {});
    return saved;
  }

  // ----------------------------------------------------------------- events

  async listEvents(
    org: string,
    filters: { meterId?: string; subjectId?: string; from?: string; to?: string },
  ) {
    const qb = this.events
      .createQueryBuilder('e')
      .where('e.organization_id = :org', { org })
      .orderBy('e.occurred_at', 'DESC')
      .take(MAX_ROWS);
    if (filters.meterId) qb.andWhere('e.meter_id = :meterId', { meterId: filters.meterId });
    if (filters.subjectId) qb.andWhere('e.subject_id = :subjectId', { subjectId: filters.subjectId });
    if (filters.from) qb.andWhere('e.occurred_at >= :from', { from: new Date(filters.from) });
    if (filters.to) qb.andWhere('e.occurred_at <= :to', { to: new Date(filters.to) });
    return qb.getMany();
  }

  /** Ingest one event; an existing event_id answers 409 instead of double-counting. */
  async ingest(actor: BillingActor, body: LooseBody) {
    const eventId = requireString(body.event_id, 'event_id', { min: 1, max: 120, required: true })!;
    const meter = await this.meterOrFail(actor.organization_id, String(body.meter_id));
    if (!meter.is_active) throw new BadRequestException('Meter is not active');
    if (body.event_name && String(body.event_name) !== meter.event_name) {
      throw new BadRequestException(`event_name must be ${meter.event_name} for this meter`);
    }
    const { subject_type, subject_id } = this.subject(body);
    const quantity = requireNumber(body.quantity ?? 1, 'quantity', { min: 0.0001 }) ?? 1;
    const occurredAt = body.occurred_at ? new Date(String(body.occurred_at)) : new Date();
    if (!Number.isFinite(occurredAt.getTime())) {
      throw new BadRequestException('occurred_at must be a valid date');
    }
    const event = await this.events.save(this.events.create({
      organization_id: actor.organization_id,
      event_id: eventId,
      meter_id: meter.id,
      subject_type,
      subject_id,
      quantity: round4(quantity),
      occurred_at: occurredAt,
      metadata: body.metadata && typeof body.metadata === 'object' ? body.metadata : null,
    })).catch(() => { throw new ConflictException(`Event ${eventId} was already ingested`); });
    await this.log(actor, 'usage_event.ingested', 'usage_event', event.id, {
      meter_id: meter.id, event_id: eventId, quantity,
    });
    return event;
  }

  /** Batch ingestion: deduplicate by event_id and insert only unseen events. */
  async ingestBatch(actor: BillingActor, body: LooseBody) {
    const rows = Array.isArray(body.events) ? body.events : [];
    if (rows.length === 0) throw new BadRequestException('events must be a non-empty array');
    if (rows.length > 5000) throw new BadRequestException('at most 5000 events per batch');
    const { unique, duplicates } = dedupeEvents(rows);
    const meterIds = [...new Set(unique.map((e) => String(e?.meter_id ?? '')))];
    const meters = await this.meters.find({
      where: meterIds.map((id) => ({ id, organization_id: actor.organization_id })),
    });
    const meterById = new Map(meters.map((m) => [m.id, m]));
    const existing = await this.events.find({
      where: {
        organization_id: actor.organization_id,
        event_id: In(unique.map((e) => String(e.event_id))),
      },
    });
    const existingIds = new Set(existing.map((e) => e.event_id));
    const prepared = unique.reduce<UsageEvent[]>((acc, e) => {
      const meter = meterById.get(String(e?.meter_id ?? ''));
      if (!meter || !meter.is_active || existingIds.has(String(e.event_id))) return acc;
      const occurredAt = e?.occurred_at ? new Date(String(e.occurred_at)) : new Date();
      const quantity = Number(e?.quantity ?? 1);
      const subjectId = String(e?.subject_id ?? '');
      if (!Number.isFinite(occurredAt.getTime()) || !Number.isFinite(quantity) || quantity <= 0 || !subjectId) {
        return acc;
      }
      acc.push(this.events.create({
        organization_id: actor.organization_id,
        event_id: String(e.event_id),
        meter_id: meter.id,
        subject_type: String(e?.subject_type ?? 'organization'),
        subject_id: subjectId,
        quantity: round4(quantity),
        occurred_at: occurredAt,
        metadata: e?.metadata && typeof e.metadata === 'object' ? e.metadata : null,
      }));
      return acc;
    }, []);
    const saved = prepared.length ? await this.events.save(prepared) : [];
    await this.log(actor, 'usage_events.ingested', 'usage_event', 'bulk', {
      accepted: saved.length, duplicates, skipped: unique.length - saved.length,
    });
    await this.emit(actor.organization_id, 'usage.events.ingested', { accepted: saved.length });
    return {
      submitted: rows.length,
      accepted: saved.length,
      duplicates,
      skipped: rows.length - saved.length - duplicates,
    };
  }

  // ------------------------------------------------------------- aggregates

  async listAggregates(
    org: string,
    filters: { meterId?: string; subjectId?: string; status?: AggregateStatus },
  ) {
    const qb = this.aggregates
      .createQueryBuilder('a')
      .where('a.organization_id = :org', { org })
      .orderBy('a.window_start', 'DESC')
      .take(MAX_ROWS);
    if (filters.meterId) qb.andWhere('a.meter_id = :meterId', { meterId: filters.meterId });
    if (filters.subjectId) qb.andWhere('a.subject_id = :subjectId', { subjectId: filters.subjectId });
    if (filters.status) qb.andWhere('a.status = :status', { status: filters.status });
    return qb.getMany();
  }

  /** Recompute a meter/subject window from stored events; invoiced rows are frozen. */
  async recompute(actor: BillingActor, body: LooseBody) {
    const meter = await this.meterOrFail(actor.organization_id, String(body.meter_id));
    const { subject_type, subject_id } = this.subject(body);
    const ref = body.window_start ? new Date(String(body.window_start)) : new Date();
    if (!Number.isFinite(ref.getTime())) {
      throw new BadRequestException('window_start must be a valid date');
    }
    const window = billingWindow(ref, meter.billing_period);
    const events = await this.events.find({
      where: {
        organization_id: actor.organization_id,
        meter_id: meter.id,
        subject_type,
        subject_id,
      },
      take: 5000,
    });
    const inWindow = eventsInWindow(events, window.start, window.end);
    const values = inWindow.map((e) =>
      eventValue(e, meter.aggregation, String(body.metadata_field ?? '') || undefined),
    );
    const total = aggregate(meter.aggregation as any, values);
    const billable = overage(total, Number(meter.quota_per_period));
    const amount = rate(billable, Number(meter.unit_price));
    return this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(UsageAggregate);
      let row = await repo.findOne({
        where: {
          organization_id: actor.organization_id,
          meter_id: meter.id,
          subject_type,
          subject_id,
          window_start: window.start,
        },
      });
      if (row?.status === 'invoiced') {
        throw new ConflictException('This window has already been invoiced and cannot be recomputed');
      }
      if (!row) {
        row = repo.create({
          organization_id: actor.organization_id,
          meter_id: meter.id,
          subject_type,
          subject_id,
          window_start: window.start,
          window_end: window.end,
          period_label: window.label,
          status: 'open',
          currency: meter.currency,
        });
      }
      row.total_quantity = round4(total);
      row.event_count = inWindow.length;
      row.overage_quantity = billable;
      row.quota = round4(meter.quota_per_period);
      row.rated_amount = amount;
      row.currency = meter.currency;
      const saved = await repo.save(row);
      await this.log(actor, 'usage_aggregate.recomputed', 'usage_aggregate', saved.id, {
        meter_id: meter.id,
        period_label: window.label,
        total_quantity: total,
        rated_amount: amount,
      });
      await this.emit(actor.organization_id, 'usage.aggregate.recomputed', {
        aggregate_id: saved.id,
        meter_id: meter.id,
        period_label: window.label,
      });
      return saved;
    });
  }

  async closeAggregate(actor: BillingActor, id: string) {
    requireUuid(id, 'aggregate_id');
    const row = await this.aggregates.findOne({
      where: { id, organization_id: actor.organization_id },
    });
    if (!row) throw new NotFoundException('Usage aggregate not found');
    if (row.status === 'invoiced') throw new ConflictException('Aggregate is already invoiced');
    row.status = 'closed';
    const saved = await this.aggregates.save(row);
    await this.log(actor, 'usage_aggregate.closed', 'usage_aggregate', saved.id, {});
    return saved;
  }

  // ---------------------------------------------------------- invoice lines

  async listInvoiceLines(org: string, status?: InvoiceLineStatus) {
    const where: Record<string, unknown> = { organization_id: org };
    if (status) where.status = status;
    return this.invoiceLines.find({ where, order: { created_at: 'DESC' }, take: MAX_ROWS });
  }

  /** Generate draft lines from closed aggregates; mark them invoiced atomically. */
  async generateInvoiceLines(actor: BillingActor, body: LooseBody = {}) {
    const where: Record<string, unknown> = {
      organization_id: actor.organization_id,
      status: 'closed',
    };
    if (body.meter_id) where.meter_id = String(body.meter_id);
    const rows = await this.aggregates.find({ where, take: MAX_ROWS });
    const existing = await this.invoiceLines.find({
      where: { organization_id: actor.organization_id }, take: MAX_ROWS,
    });
    const existingIds = new Set(existing.map((l) => l.aggregate_id));
    const candidates = rows.filter((a) => !existingIds.has(a.id) && Number(a.rated_amount) > 0);
    if (candidates.length === 0) return { generated: 0, lines: [] };
    return this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(UsageInvoiceLine);
      const lines: UsageInvoiceLine[] = [];
      for (const a of candidates) {
        const meter = await manager.getRepository(UsageMeter).findOne({
          where: { id: a.meter_id, organization_id: actor.organization_id },
        });
        lines.push(repo.create({
          organization_id: actor.organization_id,
          line_number: `USG-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${String(lines.length + 1).padStart(4, '0')}`,
          aggregate_id: a.id,
          meter_id: a.meter_id,
          subject_type: a.subject_type,
          subject_id: a.subject_id,
          period_label: a.period_label,
          quantity: round4(a.overage_quantity),
          unit_price: Number(meter?.unit_price ?? 0),
          amount: round2(a.rated_amount),
          currency: a.currency,
          status: 'draft',
        }));
      }
      const saved = await repo.save(lines);
      await manager.getRepository(UsageAggregate).update(
        candidates.map((a) => a.id),
        { status: 'invoiced' },
      );
      await this.log(actor, 'usage_invoice_lines.generated', 'usage_invoice_line', 'bulk', {
        count: saved.length,
      });
      await this.emit(actor.organization_id, 'usage.invoice_lines.generated', {
        count: saved.length,
      });
      return { generated: saved.length, lines: saved };
    });
  }

  async setInvoiceLineStatus(actor: BillingActor, id: string, body: LooseBody) {
    requireUuid(id, 'invoice_line_id');
    const line = await this.invoiceLines.findOne({
      where: { id, organization_id: actor.organization_id },
    });
    if (!line) throw new NotFoundException('Usage invoice line not found');
    const status = requireEnum(body.status, 'status', INVOICE_LINE_STATUSES);
    if (line.status === 'void' && status !== 'void') {
      throw new ConflictException('A void line cannot be reactivated');
    }
    line.status = status;
    if (status === 'issued') {
      line.issued_by = actor.id;
      line.issued_at = new Date();
    }
    const saved = await this.invoiceLines.save(line);
    await this.log(actor, `usage_invoice_line.${status}`, 'usage_invoice_line', saved.id, {});
    await this.emit(actor.organization_id, `usage.invoice_line.${status}`, { line_id: saved.id });
    return saved;
  }

  async report(org: string, period?: string) {
    const meters = await this.meters.find({ where: { organization_id: org } });
    const aggregates = await this.aggregates.find({
      where: { organization_id: org }, take: MAX_ROWS,
    });
    const filtered = period ? aggregates.filter((a) => a.period_label === period) : aggregates;
    return {
      period: period ?? 'all',
      meters: meters.map((m) => {
        const rows = filtered.filter((a) => a.meter_id === m.id);
        return {
          ...summarizeMeter(m, rows.reduce((s, a) => s + Number(a.total_quantity), 0)),
          unit: m.unit,
          event_count: rows.reduce((s, a) => s + a.event_count, 0),
        };
      }),
      total_amount: round2(filtered.reduce((s, a) => s + Number(a.rated_amount), 0)),
    };
  }
}
