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

import {
  JointVenture,
  JointVentureContribution,
  JointVentureDistribution,
  JointVentureEvent,
  JointVenturePartner,
} from './entities';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  allocateByOwnership,
  buildDistributionSchedule,
  distributionCapacity,
  equityCarryingAmount,
  equityMethodShare,
  round2,
  summariseVenture,
  validateOwnership,
} from './joint-venture-math.util';

export interface JointVentureActor {
  id: string;
  organization_id: string;
}

const MAX_ROWS = 500;

/** Joint venture formation, partners, contributions, equity method and distributions. */
@Injectable()
export class JointVentureService {
  private readonly logger = new Logger(JointVentureService.name);

  constructor(
    @InjectRepository(JointVenture)
    private readonly ventures: Repository<JointVenture>,
    @InjectRepository(JointVenturePartner)
    private readonly partners: Repository<JointVenturePartner>,
    @InjectRepository(JointVentureContribution)
    private readonly contributions: Repository<JointVentureContribution>,
    @InjectRepository(JointVentureDistribution)
    private readonly distributions: Repository<JointVentureDistribution>,
    @InjectRepository(JointVentureEvent)
    private readonly events: Repository<JointVentureEvent>,
    private readonly audit: AuditService,
    private readonly dataSource: DataSource,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  private actor(userId: string, organizationId: string): JointVentureActor {
    return { id: userId, organization_id: organizationId };
  }

  private async log(
    actor: JointVentureActor,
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
      this.logger.warn(`Joint venture audit ${action} failed: ${String(error)}`);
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
      this.logger.warn(`Joint venture event ${topic} failed: ${String(error)}`);
    }
  }

  private async event(
    organizationId: string,
    actorId: string,
    ventureId: string,
    action: string,
    detail?: string,
  ): Promise<void> {
    await this.events.save(
      this.events.create({
        organizationId,
        jointVentureId: ventureId,
        action,
        detail: detail || null,
        actorId,
      }),
    );
  }

  private async ventureOrThrow(organizationId: string, id: string) {
    const venture = await this.ventures.findOne({ where: { id, organizationId } });
    if (!venture) throw new NotFoundException('Joint venture not found');
    return venture;
  }

  private assertPeriod(period: string): void {
    if (!/^[0-9]{4}-(0[1-9]|1[0-2])$/.test(String(period))) {
      throw new BadRequestException('period must be YYYY-MM');
    }
  }

  async createVenture(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const code = String(input.code || '').trim().toUpperCase();
    if (!code) throw new BadRequestException('code is required');
    const name = String(input.name || '').trim();
    const purpose = String(input.business_purpose || '').trim();
    if (!name || !purpose) {
      throw new BadRequestException('name and business_purpose are required');
    }
    const duplicate = await this.ventures.findOne({ where: { organizationId, code } });
    if (duplicate) throw new ConflictException(`Joint venture code ${code} already exists`);
    const venture = this.ventures.create({
      organizationId,
      code,
      name,
      businessPurpose: purpose,
      currency: String(input.currency || 'INR').toUpperCase(),
      accountingMethod: (input.accounting_method || 'equity') as any,
      status: 'forming',
      committedCapital: Number(input.committed_capital) || 0,
      retainedEarnings: 0,
      notes: input.notes || null,
    });
    const saved = await this.ventures.save(venture);
    await this.event(organizationId, actor.id, saved.id, 'created', code);
    await this.log(actor, 'joint_venture.created', 'joint_venture', saved.id, { code });
    return saved;
  }

  async listVentures(
    organizationId: string,
    filters: { status?: string; page?: number; limit?: number } = {},
  ) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(MAX_ROWS, Math.max(1, filters.limit || 20));
    const qb = this.ventures
      .createQueryBuilder('v')
      .where('v.organization_id = :organizationId', { organizationId });
    if (filters.status && filters.status !== 'all') {
      qb.andWhere('v.status = :status', { status: filters.status });
    }
    const [items, total] = await qb
      .orderBy('v.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { items, total, page, limit };
  }

  async getVenture(organizationId: string, id: string) {
    const venture = await this.ventureOrThrow(organizationId, id);
    const [partners, contributions, distributions, events] = await Promise.all([
      this.partners.find({ where: { organizationId, jointVentureId: id } }),
      this.contributions.find({
        where: { organizationId, jointVentureId: id },
        order: { contributedOn: 'ASC' },
      }),
      this.distributions.find({
        where: { organizationId, jointVentureId: id },
        order: { period: 'DESC' },
      }),
      this.events.find({
        where: { organizationId, jointVentureId: id },
        order: { createdAt: 'DESC' },
      }),
    ]);
    const contributed = contributions
      .filter((row) => row.kind === 'equity')
      .reduce((sum, row) => sum + Number(row.amount), 0);
    const summary = summariseVenture({
      ownershipPcts: partners.map((row) => Number(row.ownershipPct)),
      contributedCapital: contributed,
      committedCapital: Number(venture.committedCapital),
      retainedEarnings: Number(venture.retainedEarnings),
    });
    return { ...venture, partners, contributions, distributions, events, summary };
  }

  async setPartners(userId: string, organizationId: string, id: string, partners: any[]) {
    const actor = this.actor(userId, organizationId);
    const venture = await this.ventureOrThrow(organizationId, id);
    if (!Array.isArray(partners) || partners.length < 2) {
      throw new BadRequestException('a joint venture needs at least two partners');
    }
    const rows = partners.map((item) =>
      this.partners.create({
        organizationId,
        jointVentureId: id,
        partnerName: String(item.partner_name || '').trim(),
        partnerType: (item.partner_type || 'corporate') as any,
        ownershipPct: Number(item.ownership_pct) || 0,
        contributionAmount: Number(item.contribution_amount) || 0,
      }),
    );
    if (rows.some((row) => !row.partnerName)) {
      throw new BadRequestException('partner_name is required for each partner');
    }
    const ownership = validateOwnership(rows.map((row) => Number(row.ownershipPct)));
    await this.dataSource.transaction(async (manager) => {
      await manager.delete(JointVenturePartner, { organizationId, jointVentureId: id });
      await manager.save(rows);
      if (venture.status === 'forming' && ownership.balanced) {
        venture.status = 'active';
        await manager.save(JointVenture, venture);
      }
      await manager.save(
        this.events.create({
          organizationId,
          jointVentureId: id,
          action: 'partners_set',
          detail: `${rows.length} partners · ownership ${ownership.total_pct}%`,
          actorId: actor.id,
        }),
      );
    });
    await this.log(actor, 'joint_venture.partners.set', 'joint_venture', id, {
      count: rows.length,
      balanced: ownership.balanced,
    });
    await this.emit(organizationId, 'joint_venture.partners.set', {
      joint_venture_id: id,
      count: rows.length,
    });
    return this.getVenture(organizationId, id);
  }

  async recordContribution(
    userId: string,
    organizationId: string,
    id: string,
    input: any,
  ) {
    const actor = this.actor(userId, organizationId);
    await this.ventureOrThrow(organizationId, id);
    const partner = await this.partners.findOne({
      where: { id: input.partner_id, organizationId, jointVentureId: id },
    });
    if (!partner) throw new NotFoundException('Partner not found in this venture');
    if (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(String(input.contributed_on))) {
      throw new BadRequestException('contributed_on must be YYYY-MM-DD');
    }
    const amount = Number(input.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new BadRequestException('amount must be positive');
    }
    const row = this.contributions.create({
      organizationId,
      jointVentureId: id,
      partnerId: partner.id,
      kind: input.kind === 'loan' ? 'loan' : 'equity',
      amount: round2(amount),
      contributedOn: String(input.contributed_on),
    });
    const saved = await this.contributions.save(row);
    await this.event(organizationId, actor.id, id, 'contribution_recorded', `${saved.kind} ${saved.amount}`);
    await this.log(actor, 'joint_venture.contribution.recorded', 'joint_venture_contribution', saved.id, {
      joint_venture_id: id,
      amount: saved.amount,
    });
    return saved;
  }

  async declareDistribution(
    userId: string,
    organizationId: string,
    id: string,
    input: any,
  ) {
    const actor = this.actor(userId, organizationId);
    const venture = await this.ventureOrThrow(organizationId, id);
    this.assertPeriod(input.period);
    const amount = Number(input.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new BadRequestException('amount must be positive');
    }
    const partners = await this.partners.find({ where: { organizationId, jointVentureId: id } });
    const capacity = partners.reduce(
      (sum, row) => sum + distributionCapacity(Number(venture.retainedEarnings), Number(row.ownershipPct)),
      0,
    );
    if (amount > capacity + 0.5) {
      throw new BadRequestException(
        `Distribution ${amount} exceeds distributable capacity ${round2(capacity)}`,
      );
    }
    const schedule = buildDistributionSchedule(
      amount,
      partners.map((row) => Number(row.ownershipPct)),
    );
    const row = this.distributions.create({
      organizationId,
      jointVentureId: id,
      period: String(input.period),
      amount: round2(amount),
      status: 'declared',
    });
    await this.dataSource.transaction(async (manager) => {
      const saved = await manager.save(JointVentureDistribution, row);
      venture.retainedEarnings = round2(Number(venture.retainedEarnings) - amount);
      await manager.save(JointVenture, venture);
      await manager.save(
        this.events.create({
          organizationId,
          jointVentureId: id,
          action: 'distribution_declared',
          detail: `${saved.period} · ${saved.amount} · ${schedule.length} partners`,
          actorId: actor.id,
        }),
      );
    });
    await this.log(actor, 'joint_venture.distribution.declared', 'joint_venture_distribution', id, {
      period: row.period,
      amount: row.amount,
    });
    await this.emit(organizationId, 'joint_venture.distribution.declared', {
      joint_venture_id: id,
      amount: row.amount,
    });
    return { distribution: row, schedule };
  }

  async payDistribution(
    userId: string,
    organizationId: string,
    distributionId: string,
  ) {
    const actor = this.actor(userId, organizationId);
    const row = await this.distributions.findOne({
      where: { id: distributionId, organizationId },
    });
    if (!row) throw new NotFoundException('Distribution not found');
    if (row.status !== 'declared') {
      throw new BadRequestException('Only a declared distribution can be marked paid');
    }
    row.status = 'paid';
    const saved = await this.distributions.save(row);
    await this.event(organizationId, actor.id, row.jointVentureId, 'distribution_paid', `${row.period} ${row.amount}`);
    await this.log(actor, 'joint_venture.distribution.paid', 'joint_venture_distribution', distributionId);
    return saved;
  }

  async equityMethod(userId: string, organizationId: string, id: string, input: any) {
    const actor = this.actor(userId, organizationId);
    await this.ventureOrThrow(organizationId, id);
    const partners = await this.partners.find({ where: { organizationId, jointVentureId: id } });
    const netIncome = Number(input.net_income) || 0;
    const perPartner = partners.map((row) => ({
      partner_id: row.id,
      partner_name: row.partnerName,
      ownership_pct: Number(row.ownershipPct),
      share_of_profit: equityMethodShare(netIncome, Number(row.ownershipPct)),
      carrying_amount: equityCarryingAmount(
        Number(input.opening_carrying?.[row.id]) || 0,
        equityMethodShare(netIncome, Number(row.ownershipPct)),
        Number(input.dividends?.[row.id]) || 0,
      ),
    }));
    await this.event(organizationId, actor.id, id, 'equity_method', `net income ${netIncome}`);
    await this.log(actor, 'joint_venture.equity_method', 'joint_venture', id, { net_income: netIncome });
    return { net_income: round2(netIncome), per_partner: perPartner };
  }

  async recordEarnings(userId: string, organizationId: string, id: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const venture = await this.ventureOrThrow(organizationId, id);
    const amount = Number(input.amount);
    if (!Number.isFinite(amount)) {
      throw new BadRequestException('amount must be a number');
    }
    venture.retainedEarnings = round2(Number(venture.retainedEarnings) + amount);
    const saved = await this.ventures.save(venture);
    await this.event(organizationId, actor.id, id, 'earnings_recorded', `${amount}`);
    await this.log(actor, 'joint_venture.earnings.recorded', 'joint_venture', id, { amount });
    return saved;
  }

  async setStatus(userId: string, organizationId: string, id: string, status: string) {
    const actor = this.actor(userId, organizationId);
    const allowed = ['forming', 'active', 'winding_down', 'closed'];
    if (!allowed.includes(status)) {
      throw new BadRequestException(`status must be one of ${allowed.join(', ')}`);
    }
    const venture = await this.ventureOrThrow(organizationId, id);
    if (venture.status === 'closed') {
      throw new BadRequestException('A closed venture cannot change status');
    }
    venture.status = status as any;
    const saved = await this.ventures.save(venture);
    await this.event(organizationId, actor.id, id, 'status_changed', status);
    await this.log(actor, 'joint_venture.status', 'joint_venture', id, { status });
    await this.emit(organizationId, 'joint_venture.status', { joint_venture_id: id, status });
    return saved;
  }

  async getDashboard(organizationId: string) {
    const ventures = await this.ventures.find({ where: { organizationId } });
    const contributions = await this.contributions.find({ where: { organizationId } });
    const distributions = await this.distributions.find({ where: { organizationId } });
    const contributed = contributions
      .filter((row) => row.kind === 'equity')
      .reduce((sum, row) => sum + Number(row.amount), 0);
    const distributed = distributions
      .filter((row) => row.status === 'paid')
      .reduce((sum, row) => sum + Number(row.amount), 0);
    return {
      ventures: {
        total: ventures.length,
        forming: ventures.filter((v) => v.status === 'forming').length,
        active: ventures.filter((v) => v.status === 'active').length,
        winding_down: ventures.filter((v) => v.status === 'winding_down').length,
        closed: ventures.filter((v) => v.status === 'closed').length,
      },
      contributed_capital: round2(contributed),
      distributed_total: round2(distributed),
      retained_earnings_total: round2(
        ventures.reduce((sum, v) => sum + Number(v.retainedEarnings), 0),
      ),
      committed_capital_total: round2(
        ventures.reduce((sum, v) => sum + Number(v.committedCapital), 0),
      ),
    };
  }

  async listEvents(organizationId: string, ventureId?: string) {
    const qb = this.events
      .createQueryBuilder('e')
      .where('e.organization_id = :organizationId', { organizationId });
    if (ventureId) qb.andWhere('e.joint_venture_id = :ventureId', { ventureId });
    return qb.orderBy('e.created_at', 'DESC').take(MAX_ROWS).getMany();
  }

  async previewAllocation(organizationId: string, id: string, input: any) {
    await this.ventureOrThrow(organizationId, id);
    const partners = await this.partners.find({ where: { organizationId, jointVentureId: id } });
    const amount = Number(input.amount) || 0;
    const allocations = allocateByOwnership(
      amount,
      partners.map((row) => Number(row.ownershipPct)),
    );
    return {
      amount: round2(amount),
      allocations: partners.map((row, index) => ({
        partner_name: row.partnerName,
        ownership_pct: Number(row.ownershipPct),
        amount: allocations[index],
      })),
    };
  }
}