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

import {
  LeaseContract,
  LeaseEvent,
  LeasePayment,
  LeaseSchedule,
} from './entities';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  buildSchedule,
  classifyLease,
  initialRouAsset,
  leaseSummary,
  monthlyRate,
  monthsBetween,
  periodOf,
  presentValue,
  round2,
  terminationGainLoss,
} from './lease-math.util';

export interface LeaseActor {
  id: string;
  organization_id: string;
}

const MAX_ROWS = 500;

/** Lease lifecycle, payment ledger and IFRS 16 style accounting schedules. */
@Injectable()
export class LeaseService {
  private readonly logger = new Logger(LeaseService.name);

  constructor(
    @InjectRepository(LeaseContract)
    private readonly leases: Repository<LeaseContract>,
    @InjectRepository(LeasePayment)
    private readonly payments: Repository<LeasePayment>,
    @InjectRepository(LeaseSchedule)
    private readonly schedules: Repository<LeaseSchedule>,
    @InjectRepository(LeaseEvent)
    private readonly events: Repository<LeaseEvent>,
    private readonly audit: AuditService,
    private readonly dataSource: DataSource,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  private actor(userId: string, organizationId: string): LeaseActor {
    return { id: userId, organization_id: organizationId };
  }

  private async log(
    actor: LeaseActor,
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
      this.logger.warn(`Lease audit ${action} failed: ${String(error)}`);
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
      this.logger.warn(`Lease event ${topic} failed: ${String(error)}`);
    }
  }

  private async event(
    organizationId: string,
    actorId: string,
    leaseId: string,
    action: string,
    detail?: string,
  ): Promise<void> {
    await this.events.save(
      this.events.create({
        organizationId,
        leaseId,
        action,
        detail: detail || null,
        actorId,
      }),
    );
  }

  private async leaseOrThrow(organizationId: string, id: string) {
    const lease = await this.leases.findOne({ where: { id, organizationId } });
    if (!lease) throw new NotFoundException('Lease not found');
    return lease;
  }

  private assertDates(startDate: string, endDate: string): number {
    const start = new Date(startDate).getTime();
    const end = new Date(endDate).getTime();
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
      throw new BadRequestException('end_date must be after start_date');
    }
    const months = monthsBetween(startDate, endDate);
    if (months < 1) throw new BadRequestException('Lease term must be at least one month');
    if (months > 600) throw new BadRequestException('Lease term cannot exceed 600 months');
    return months;
  }

  async createLease(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const code = String(input.code || '').trim().toUpperCase();
    if (!code) throw new BadRequestException('code is required');
    const duplicate = await this.leases.findOne({ where: { organizationId, code } });
    if (duplicate) throw new ConflictException(`Lease code ${code} already exists`);
    this.assertDates(input.start_date, input.end_date);
    const payment = Number(input.payment_amount);
    if (!Number.isFinite(payment) || payment <= 0) {
      throw new BadRequestException('payment_amount must be positive');
    }
    const lease = this.leases.create({
      organizationId,
      code,
      lessorName: String(input.lessor_name || '').trim(),
      assetDescription: String(input.asset_description || '').trim(),
      startDate: input.start_date,
      endDate: input.end_date,
      paymentAmount: round2(payment),
      paymentFrequency: input.payment_frequency || 'monthly',
      annualDiscountRatePct: Number(input.annual_discount_rate_pct) || 0,
      initialDirectCosts: Number(input.initial_direct_costs) || 0,
      restorationCost: Number(input.restoration_cost) || 0,
      fairValue: Number(input.fair_value) || 0,
      usefulLifeMonths: Number(input.useful_life_months) || 0,
      lowValue: Boolean(input.low_value),
      leaseType: 'operating',
      currency: String(input.currency || 'INR').toUpperCase(),
      status: 'draft',
      notes: input.notes || null,
    });
    if (!lease.lessorName || !lease.assetDescription) {
      throw new BadRequestException('lessor_name and asset_description are required');
    }
    const saved = await this.leases.save(lease);
    await this.event(organizationId, actor.id, saved.id, 'created', code);
    await this.log(actor, 'lease.created', 'lease_contract', saved.id, { code });
    return saved;
  }

  async listLeases(
    organizationId: string,
    filters: { status?: string; page?: number; limit?: number } = {},
  ) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(MAX_ROWS, Math.max(1, filters.limit || 20));
    const qb = this.leases
      .createQueryBuilder('l')
      .where('l.organization_id = :organizationId', { organizationId });
    if (filters.status && filters.status !== 'all') {
      qb.andWhere('l.status = :status', { status: filters.status });
    }
    const [items, total] = await qb
      .orderBy('l.start_date', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { items, total, page, limit };
  }

  async getLease(organizationId: string, id: string) {
    const lease = await this.leaseOrThrow(organizationId, id);
    const [payments, schedules, events] = await Promise.all([
      this.payments.find({
        where: { organizationId, leaseId: id },
        order: { dueDate: 'ASC' },
      }),
      this.schedules.find({
        where: { organizationId, leaseId: id },
        order: { period: 'ASC' },
      }),
      this.events.find({
        where: { organizationId, leaseId: id },
        order: { createdAt: 'DESC' },
      }),
    ]);
    return { ...lease, payments, schedules, events, summary: leaseSummary(schedules as any) };
  }

  async activateLease(userId: string, organizationId: string, id: string) {
    const actor = this.actor(userId, organizationId);
    const lease = await this.leaseOrThrow(organizationId, id);
    if (lease.status !== 'draft') {
      throw new BadRequestException('Only a draft lease can be activated');
    }
    const months = this.assertDates(lease.startDate, lease.endDate);
    const rate = monthlyRate(Number(lease.annualDiscountRatePct));
    const timesPerYear =
      lease.paymentFrequency === 'annual' ? 1 : lease.paymentFrequency === 'quarterly' ? 4 : 12;
    const paymentCount = Math.max(
      1,
      Math.ceil((months / 12) * timesPerYear),
    );
    const periodicPayment =
      timesPerYear === 12
        ? Number(lease.paymentAmount)
        : round2((Number(lease.paymentAmount) * 12) / timesPerYear);
    const pv = presentValue(periodicPayment, rate, paymentCount);
    const type = classifyLease({
      present_value: pv,
      fair_value: Number(lease.fairValue),
      term_months: months,
      useful_life_months: Number(lease.usefulLifeMonths),
      low_value: lease.lowValue,
    });
    const rou = initialRouAsset(
      pv,
      Number(lease.initialDirectCosts),
      Number(lease.restorationCost),
    );

    await this.dataSource.transaction(async (manager) => {
      lease.status = 'active';
      lease.leaseType = type as any;
      lease.initialLiability = pv;
      lease.rouAsset = rou;
      lease.activatedAt = new Date();
      await manager.save(LeaseContract, lease);

      const paymentRows: LeasePayment[] = [];
      const scheduleRows: LeaseSchedule[] = [];
      const rows = buildSchedule({
        start_date: lease.startDate,
        months: paymentCount,
        payment: periodicPayment,
        annual_rate_pct: Number(lease.annualDiscountRatePct),
        initial_liability: pv,
        rou_asset: rou,
        depreciation_life_months:
          type === 'finance' && Number(lease.usefulLifeMonths) > 0
            ? Number(lease.usefulLifeMonths)
            : paymentCount,
        lease_type: type,
      });
      for (const row of rows) {
        paymentRows.push(
          manager.create(LeasePayment, {
            organizationId,
            leaseId: id,
            dueDate: row.due_date,
            amount: row.principal + row.interest || periodicPayment,
            status: 'scheduled',
          }),
        );
        scheduleRows.push(
          manager.create(LeaseSchedule, {
            organizationId,
            leaseId: id,
            period: row.period,
            openingLiability: row.opening_liability,
            interest: row.interest,
            principal: row.principal,
            closingLiability: row.closing_liability,
            rouOpening: row.rou_opening,
            depreciation: row.depreciation,
            rouClosing: row.rou_closing,
            posted: false,
          }),
        );
      }
      await manager.save(paymentRows);
      await manager.save(scheduleRows);
      await manager.save(
        this.events.create({
          organizationId,
          leaseId: id,
          action: 'activated',
          detail: `${type} · PV ${pv} · ${paymentCount} payments`,
          actorId: actor.id,
        }),
      );
    });

    await this.log(actor, 'lease.activated', 'lease_contract', id, {
      lease_type: type,
      present_value: pv,
    });
    await this.emit(organizationId, 'lease.activated', {
      lease_id: id,
      lease_type: type,
      present_value: pv,
    });
    return this.getLease(organizationId, id);
  }

  async recordPayment(
    userId: string,
    organizationId: string,
    paymentId: string,
    reference?: string,
  ) {
    const actor = this.actor(userId, organizationId);
    const payment = await this.payments.findOne({
      where: { id: paymentId, organizationId },
    });
    if (!payment) throw new NotFoundException('Lease payment not found');
    if (payment.status !== 'scheduled') {
      throw new BadRequestException('Only a scheduled payment can be recorded as paid');
    }
    payment.status = 'paid';
    payment.paidAt = new Date();
    payment.paymentReference = reference || null;
    const saved = await this.payments.save(payment);
    await this.event(organizationId, actor.id, payment.leaseId, 'payment_paid', reference);
    await this.log(actor, 'lease.payment.paid', 'lease_payment', paymentId, {
      lease_id: payment.leaseId,
    });
    return saved;
  }

  async skipPayment(userId: string, organizationId: string, paymentId: string) {
    const actor = this.actor(userId, organizationId);
    const payment = await this.payments.findOne({
      where: { id: paymentId, organizationId },
    });
    if (!payment) throw new NotFoundException('Lease payment not found');
    if (payment.status !== 'scheduled') {
      throw new BadRequestException('Only a scheduled payment can be waived');
    }
    payment.status = 'waived';
    const saved = await this.payments.save(payment);
    await this.event(organizationId, actor.id, payment.leaseId, 'payment_waived');
    await this.log(actor, 'lease.payment.waived', 'lease_payment', paymentId);
    return saved;
  }

  async postSchedule(userId: string, organizationId: string, scheduleId: string) {
    const actor = this.actor(userId, organizationId);
    const row = await this.schedules.findOne({
      where: { id: scheduleId, organizationId },
    });
    if (!row) throw new NotFoundException('Lease schedule row not found');
    if (row.posted) throw new BadRequestException('Schedule row is already posted');
    const earlierOpen = await this.schedules.count({
      where: {
        organizationId,
        leaseId: row.leaseId,
        posted: false,
        period: In(
          (
            await this.schedules.find({
              where: { organizationId, leaseId: row.leaseId },
            })
          )
            .filter((item) => item.period < row.period)
            .map((item) => item.period),
        ),
      },
    });
    if (earlierOpen > 0) {
      throw new BadRequestException('Post earlier periods before this one');
    }
    row.posted = true;
    row.postedAt = new Date();
    const saved = await this.schedules.save(row);
    await this.event(organizationId, actor.id, row.leaseId, 'schedule_posted', row.period);
    await this.log(actor, 'lease.schedule.posted', 'lease_schedule', scheduleId, {
      lease_id: row.leaseId,
      period: row.period,
    });
    return saved;
  }

  async remeasureLease(
    userId: string,
    organizationId: string,
    id: string,
    input: any,
  ) {
    const actor = this.actor(userId, organizationId);
    const lease = await this.leaseOrThrow(organizationId, id);
    if (!['active', 'remeasured'].includes(lease.status)) {
      throw new BadRequestException('Only an active lease can be remeasured');
    }
    const payment = Number(input.payment_amount ?? lease.paymentAmount);
    const ratePct = Number(input.annual_discount_rate_pct ?? lease.annualDiscountRatePct);
    const endDate = String(input.end_date || lease.endDate);
    const months = this.assertDates(lease.startDate, endDate);
    if (!Number.isFinite(payment) || payment <= 0) {
      throw new BadRequestException('payment_amount must be positive');
    }

    const existing = await this.schedules.find({
      where: { organizationId, leaseId: id },
      order: { period: 'ASC' },
    });
    const existingPeriods = new Set(existing.map((row) => row.period));
    const firstOpenIndex = existing.findIndex((row) => !row.posted);
    const fromIndex = firstOpenIndex === -1 ? existing.length : firstOpenIndex;
    const start = fromIndex === 0
      ? lease.startDate
      : `${existing[fromIndex - 1].period}-28`;
    const remaining = Math.max(0, months - fromIndex);
    if (remaining === 0) {
      throw new BadRequestException('The revised term has no remaining periods');
    }
    const rate = monthlyRate(ratePct);
    const openingLiability =
      fromIndex === 0
        ? Number(lease.initialLiability)
        : Number(existing[fromIndex - 1].closingLiability);
    const rou = fromIndex === 0
      ? Number(lease.rouAsset)
      : Number(existing[fromIndex - 1].rouClosing);
    const rows = buildSchedule({
      start_date: start,
      months: remaining,
      payment,
      annual_rate_pct: ratePct,
      initial_liability: openingLiability,
      rou_asset: rou,
      depreciation_life_months: remaining,
    });

    await this.dataSource.transaction(async (manager) => {
      const toDelete = existing.slice(fromIndex).map((row) => row.id);
      if (toDelete.length > 0) {
        await manager.delete(LeaseSchedule, { id: In(toDelete) });
        await manager.delete(LeasePayment, {
          organizationId,
          leaseId: id,
          status: 'scheduled',
          dueDate: In(
            rows
              .filter((row) => existingPeriods.has(row.period))
              .map((row) => row.due_date),
          ),
        });
      }
      for (const row of rows) {
        if (existingPeriods.has(row.period)) continue;
        await manager.save(
          manager.create(LeaseSchedule, {
            organizationId,
            leaseId: id,
            period: row.period,
            openingLiability: row.opening_liability,
            interest: row.interest,
            principal: row.principal,
            closingLiability: row.closing_liability,
            rouOpening: row.rou_opening,
            depreciation: row.depreciation,
            rouClosing: row.rou_closing,
            posted: false,
          }),
        );
      }
      lease.paymentAmount = round2(payment);
      lease.annualDiscountRatePct = ratePct;
      lease.endDate = endDate;
      lease.initialLiability = round2(
        presentValue(payment, rate, remaining),
      );
      lease.status = 'remeasured';
      await manager.save(LeaseContract, lease);
      await manager.save(
        this.events.create({
          organizationId,
          leaseId: id,
          action: 'remeasured',
          detail: `payment ${payment}, rate ${ratePct}%, ${remaining} periods remaining`,
          actorId: actor.id,
        }),
      );
    });

    await this.log(actor, 'lease.remeasured', 'lease_contract', id, {
      payment,
      rate_pct: ratePct,
    });
    await this.emit(organizationId, 'lease.remeasured', { lease_id: id, payment });
    return this.getLease(organizationId, id);
  }

  async terminateLease(
    userId: string,
    organizationId: string,
    id: string,
    notes?: string,
  ) {
    const actor = this.actor(userId, organizationId);
    const lease = await this.leaseOrThrow(organizationId, id);
    if (!['active', 'remeasured'].includes(lease.status)) {
      throw new BadRequestException('Only an active lease can be terminated');
    }
    const rows = await this.schedules.find({
      where: { organizationId, leaseId: id },
      order: { period: 'ASC' },
    });
    const last = rows[rows.length - 1];
    const rouCarrying = last ? Number(last.rouClosing) : Number(lease.rouAsset);
    const liability = last ? Number(last.closingLiability) : Number(lease.initialLiability);
    const gainLoss = terminationGainLoss(rouCarrying, liability);

    await this.dataSource.transaction(async (manager) => {
      lease.status = 'terminated';
      lease.terminatedAt = new Date();
      lease.terminationGainLoss = gainLoss;
      if (notes !== undefined) lease.notes = notes || null;
      await manager.save(LeaseContract, lease);
      await manager.update(
        LeasePayment,
        { organizationId, leaseId: id, status: 'scheduled' },
        { status: 'skipped' },
      );
      await manager.delete(
        LeaseSchedule,
        { organizationId, leaseId: id, posted: false },
      );
      await manager.save(
        this.events.create({
          organizationId,
          leaseId: id,
          action: 'terminated',
          detail: `gain/loss ${gainLoss}`,
          actorId: actor.id,
        }),
      );
    });

    await this.log(actor, 'lease.terminated', 'lease_contract', id, { gain_loss: gainLoss });
    await this.emit(organizationId, 'lease.terminated', {
      lease_id: id,
      gain_loss: gainLoss,
    });
    return this.getLease(organizationId, id);
  }

  async getDashboard(organizationId: string) {
    const leases = await this.leases.find({ where: { organizationId } });
    const schedules = await this.schedules.find({ where: { organizationId } });
    const payments = await this.payments.find({ where: { organizationId } });
    const active = leases.filter((lease) =>
      ['active', 'remeasured'].includes(lease.status),
    );
    const byLease = new Map<string, LeaseSchedule[]>();
    for (const row of schedules) {
      const list = byLease.get(row.leaseId) || [];
      list.push(row);
      byLease.set(row.leaseId, list);
    }
    const outstanding = active.reduce((sum, lease) => {
      const rows = byLease.get(lease.id) || [];
      const last = rows[rows.length - 1];
      return sum + Number(last?.closingLiability ?? lease.initialLiability);
    }, 0);
    const rouNet = active.reduce((sum, lease) => {
      const rows = byLease.get(lease.id) || [];
      const last = rows[rows.length - 1];
      return sum + Number(last?.rouClosing ?? lease.rouAsset);
    }, 0);
    const nextPayments = payments
      .filter((payment) => payment.status === 'scheduled')
      .sort((a, b) => String(a.dueDate).localeCompare(String(b.dueDate)))
      .slice(0, 10);
    return {
      leases: {
        total: leases.length,
        draft: leases.filter((lease) => lease.status === 'draft').length,
        active: active.length,
        terminated: leases.filter((lease) => lease.status === 'terminated').length,
      },
      outstanding_liability: round2(outstanding),
      rou_net: round2(rouNet),
      finance_leases: active.filter((lease) => lease.leaseType === 'finance').length,
      next_payments: nextPayments.map((payment) => ({
        id: payment.id,
        lease_id: payment.leaseId,
        due_date: payment.dueDate,
        amount: Number(payment.amount),
      })),
      overdue_payments: payments.filter(
        (payment) =>
          payment.status === 'scheduled' &&
          String(payment.dueDate) < new Date().toISOString().slice(0, 10),
      ).length,
    };
  }

  async listEvents(organizationId: string, leaseId?: string) {
    const qb = this.events
      .createQueryBuilder('e')
      .where('e.organization_id = :organizationId', { organizationId });
    if (leaseId) qb.andWhere('e.lease_id = :leaseId', { leaseId });
    return qb.orderBy('e.created_at', 'DESC').take(MAX_ROWS).getMany();
  }

  async exportScheduleCsv(organizationId: string, leaseId: string) {
    const lease = await this.leaseOrThrow(organizationId, leaseId);
    const rows = await this.schedules.find({
      where: { organizationId, leaseId },
      order: { period: 'ASC' },
    });
    const lines = [
      ['Period', 'Opening liability', 'Interest', 'Principal', 'Closing liability', 'ROU opening', 'Depreciation', 'ROU closing', 'Posted'],
      ...rows.map((row) => [
        row.period,
        Number(row.openingLiability),
        Number(row.interest),
        Number(row.principal),
        Number(row.closingLiability),
        Number(row.rouOpening),
        Number(row.depreciation),
        Number(row.rouClosing),
        row.posted,
      ]),
    ];
    return {
      filename: `lease-schedule-${lease.code}.csv`,
      mime_type: 'text/csv',
      content: lines.map((line) => line.join(',')).join('\n'),
    };
  }

  async currentPeriod(date: string = new Date().toISOString()) {
    return periodOf(date);
  }
}
