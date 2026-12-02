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
  RoyaltyContract,
  RoyaltyEvent,
  RoyaltyStatement,
  RoyaltyTier,
} from './entities';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  advanceRecoupment,
  minimumGuaranteeShortfall,
  periodOf,
  round2,
  royaltyForStatement,
  tieredRoyalty,
} from './royalty-math.util';

export interface RoyaltyActor {
  id: string;
  organization_id: string;
}

const MAX_ROWS = 500;

/** Royalty contract lifecycle, tiering, statements and advance recoupment. */
@Injectable()
export class RoyaltyService {
  private readonly logger = new Logger(RoyaltyService.name);

  constructor(
    @InjectRepository(RoyaltyContract)
    private readonly contracts: Repository<RoyaltyContract>,
    @InjectRepository(RoyaltyTier)
    private readonly tiers: Repository<RoyaltyTier>,
    @InjectRepository(RoyaltyStatement)
    private readonly statements: Repository<RoyaltyStatement>,
    @InjectRepository(RoyaltyEvent)
    private readonly events: Repository<RoyaltyEvent>,
    private readonly audit: AuditService,
    private readonly dataSource: DataSource,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  private actor(userId: string, organizationId: string): RoyaltyActor {
    return { id: userId, organization_id: organizationId };
  }

  private async log(
    actor: RoyaltyActor,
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
      this.logger.warn(`Royalty audit ${action} failed: ${String(error)}`);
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
      this.logger.warn(`Royalty event ${topic} failed: ${String(error)}`);
    }
  }

  private async event(
    organizationId: string,
    actorId: string,
    contractId: string,
    action: string,
    detail?: string,
  ): Promise<void> {
    await this.events.save(
      this.events.create({
        organizationId,
        contractId,
        action,
        detail: detail || null,
        actorId,
      }),
    );
  }

  private async contractOrThrow(organizationId: string, id: string) {
    const contract = await this.contracts.findOne({
      where: { id, organizationId },
    });
    if (!contract) throw new NotFoundException('Royalty contract not found');
    return contract;
  }

  private assertDates(startDate: string, endDate: string): void {
    const start = new Date(startDate).getTime();
    const end = new Date(endDate).getTime();
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
      throw new BadRequestException('end_date must be after start_date');
    }
  }

  async createContract(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const code = String(input.code || '').trim().toUpperCase();
    if (!code) throw new BadRequestException('code is required');
    const duplicate = await this.contracts.findOne({
      where: { organizationId, code },
    });
    if (duplicate) {
      throw new ConflictException(`Royalty code ${code} already exists`);
    }
    if (
      !input.licensor_name ||
      !input.licensee_name ||
      !input.ip_description
    ) {
      throw new BadRequestException(
        'licensor_name, licensee_name and ip_description are required',
      );
    }
    this.assertDates(input.start_date, input.end_date);
    const basis = input.basis || 'net_sales';
    if (!['net_sales', 'gross_sales', 'units', 'fixed'].includes(basis)) {
      throw new BadRequestException('invalid basis');
    }
    const advance = round2(Math.max(0, Number(input.advance_amount) || 0));

    const contract = await this.dataSource.transaction(async (manager) => {
      const saved = await manager.save(
        manager.create(RoyaltyContract, {
          organizationId,
          code,
          licensorName: String(input.licensor_name).trim(),
          licenseeName: String(input.licensee_name).trim(),
          ipDescription: String(input.ip_description).trim(),
          basis: basis as any,
          ratePct: Number(input.rate_pct) || 0,
          fixedFee: Number(input.fixed_fee) || 0,
          minimumAnnualGuarantee:
            Number(input.minimum_annual_guarantee) || 0,
          advanceAmount: advance,
          advanceBalance: advance,
          startDate: input.start_date,
          endDate: input.end_date,
          currency: String(input.currency || 'INR').toUpperCase(),
          status: 'draft',
          notes: input.notes || null,
        }),
      );
      const tierRows = Array.isArray(input.tiers) ? input.tiers : [];
      if (tierRows.length > 0) {
        const entities = tierRows.map((tier: any) =>
          manager.create(RoyaltyTier, {
            organizationId,
            contractId: saved.id,
            fromUnits: Math.max(0, Math.trunc(Number(tier.from_units) || 0)),
            toUnits:
              tier.to_units === null || tier.to_units === undefined
                ? null
                : Math.max(0, Math.trunc(Number(tier.to_units))),
            ratePct: Number(tier.rate_pct) || 0,
          }),
        );
        await manager.save(entities);
      }
      await manager.save(
        manager.create(RoyaltyEvent, {
          organizationId,
          contractId: saved.id,
          action: 'created',
          detail: code,
          actorId: actor.id,
        }),
      );
      return saved;
    });

    await this.log(actor, 'royalty.contract.created', 'royalty_contract', contract.id, {
      code,
      basis,
    });
    await this.emit(organizationId, 'royalty.contract.created', {
      contract_id: contract.id,
      code,
    });
    return this.getContract(organizationId, contract.id);
  }

  async listContracts(
    organizationId: string,
    filters: { status?: string; page?: number; limit?: number } = {},
  ) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(MAX_ROWS, Math.max(1, filters.limit || 20));
    const qb = this.contracts
      .createQueryBuilder('c')
      .where('c.organization_id = :organizationId', { organizationId });
    if (filters.status && filters.status !== 'all') {
      qb.andWhere('c.status = :status', { status: filters.status });
    }
    const [items, total] = await qb
      .orderBy('c.start_date', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { items, total, page, limit };
  }

  async getContract(organizationId: string, id: string) {
    const contract = await this.contractOrThrow(organizationId, id);
    const [tiers, statements, events] = await Promise.all([
      this.tiers.find({
        where: { organizationId, contractId: id },
        order: { fromUnits: 'ASC' },
      }),
      this.statements.find({
        where: { organizationId, contractId: id },
        order: { period: 'DESC' },
      }),
      this.events.find({
        where: { organizationId, contractId: id },
        order: { createdAt: 'DESC' },
      }),
    ]);
    return { ...contract, tiers, statements, events };
  }

  async activateContract(userId: string, organizationId: string, id: string) {
    const actor = this.actor(userId, organizationId);
    const contract = await this.contractOrThrow(organizationId, id);
    if (contract.status !== 'draft') {
      throw new BadRequestException('Only a draft contract can be activated');
    }
    contract.status = 'active';
    await this.contracts.save(contract);
    await this.event(organizationId, actor.id, id, 'activated', contract.code);
    await this.log(actor, 'royalty.contract.activated', 'royalty_contract', id);
    await this.emit(organizationId, 'royalty.contract.activated', {
      contract_id: id,
    });
    return this.getContract(organizationId, id);
  }

  async terminateContract(
    userId: string,
    organizationId: string,
    id: string,
    notes?: string,
  ) {
    const actor = this.actor(userId, organizationId);
    const contract = await this.contractOrThrow(organizationId, id);
    if (contract.status !== 'active') {
      throw new BadRequestException('Only an active contract can be terminated');
    }
    contract.status = 'terminated';
    if (notes !== undefined) contract.notes = notes || null;
    await this.contracts.save(contract);
    await this.event(organizationId, actor.id, id, 'terminated', notes);
    await this.log(actor, 'royalty.contract.terminated', 'royalty_contract', id);
    await this.emit(organizationId, 'royalty.contract.terminated', {
      contract_id: id,
    });
    return this.getContract(organizationId, id);
  }

  async createStatement(
    userId: string,
    organizationId: string,
    contractId: string,
    input: any,
  ) {
    const actor = this.actor(userId, organizationId);
    const contract = await this.contractOrThrow(organizationId, contractId);
    if (contract.status === 'draft') {
      throw new BadRequestException('Activate the contract before billing');
    }
    const period = String(input.period || '').trim();
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) {
      throw new BadRequestException('period must be YYYY-MM');
    }
    const duplicate = await this.statements.findOne({
      where: { organizationId, contractId, period },
    });
    if (duplicate) {
      throw new ConflictException(`Statement for ${period} already exists`);
    }

    const tiers = await this.tiers.find({
      where: { organizationId, contractId },
      order: { fromUnits: 'ASC' },
    });
    const royaltyEarned = royaltyForStatement({
      basis: contract.basis as any,
      rate_pct: Number(contract.ratePct),
      fixed_fee: Number(contract.fixedFee),
      gross_sales: Number(input.gross_sales) || 0,
      returns: Number(input.returns) || 0,
      allowances: Number(input.allowances) || 0,
      units: Number(input.units) || 0,
      tiers: tiers.map((tier) => ({
        from_units: Number(tier.fromUnits),
        to_units: tier.toUnits ?? null,
        rate_pct: Number(tier.ratePct),
      })),
    });

    const minimumShortfall = minimumGuaranteeShortfall(
      royaltyEarned,
      Number(contract.minimumAnnualGuarantee),
    );
    const due = round2(royaltyEarned + minimumShortfall);
    const recoup = advanceRecoupment(Number(contract.advanceBalance), due);

    await this.dataSource.transaction(async (manager) => {
      const statement = await manager.save(
        manager.create(RoyaltyStatement, {
          organizationId,
          contractId,
          period,
          grossSales: round2(Math.max(0, Number(input.gross_sales) || 0)),
          returns: round2(Math.max(0, Number(input.returns) || 0)),
          allowances: round2(Math.max(0, Number(input.allowances) || 0)),
          units: Math.max(0, Math.trunc(Number(input.units) || 0)),
          royaltyEarned,
          minimumShortfall,
          advanceRecouped: recoup.recouped,
          netPayable: recoup.payable,
          status: 'draft',
        }),
      );
      contract.advanceBalance = recoup.carried_forward;
      await manager.save(RoyaltyContract, contract);
      await manager.save(
        manager.create(RoyaltyEvent, {
          organizationId,
          contractId,
          action: 'statement_created',
          detail: `${period} · earned ${royaltyEarned} · payable ${recoup.payable}`,
          actorId: actor.id,
        }),
      );
      return statement;
    });

    await this.log(actor, 'royalty.statement.created', 'royalty_statement', contractId, {
      period,
      royalty_earned: royaltyEarned,
    });
    await this.emit(organizationId, 'royalty.statement.created', {
      contract_id: contractId,
      period,
      net_payable: recoup.payable,
    });
    return this.getContract(organizationId, contractId);
  }

  async reviewStatement(userId: string, organizationId: string, statementId: string) {
    const actor = this.actor(userId, organizationId);
    const statement = await this.statements.findOne({
      where: { id: statementId, organizationId },
    });
    if (!statement) throw new NotFoundException('Statement not found');
    if (statement.status !== 'draft') {
      throw new BadRequestException('Only a draft statement can be reviewed');
    }
    statement.status = 'reviewed';
    statement.reviewedAt = new Date();
    await this.statements.save(statement);
    await this.event(
      organizationId,
      actor.id,
      statement.contractId,
      'statement_reviewed',
      statement.period,
    );
    await this.log(
      actor,
      'royalty.statement.reviewed',
      'royalty_statement',
      statementId,
    );
    return statement;
  }

  async payStatement(
    userId: string,
    organizationId: string,
    statementId: string,
  ) {
    const actor = this.actor(userId, organizationId);
    const statement = await this.statements.findOne({
      where: { id: statementId, organizationId },
    });
    if (!statement) throw new NotFoundException('Statement not found');
    if (statement.status !== 'reviewed') {
      throw new BadRequestException('Only a reviewed statement can be paid');
    }
    statement.status = 'paid';
    statement.paidAt = new Date();
    await this.statements.save(statement);
    await this.event(
      organizationId,
      actor.id,
      statement.contractId,
      'statement_paid',
      `${statement.period} · ${statement.netPayable}`,
    );
    await this.log(
      actor,
      'royalty.statement.paid',
      'royalty_statement',
      statementId,
      { net_payable: Number(statement.netPayable) },
    );
    await this.emit(organizationId, 'royalty.statement.paid', {
      contract_id: statement.contractId,
      statement_id: statementId,
      net_payable: Number(statement.netPayable),
    });
    return statement;
  }

  async getDashboard(organizationId: string) {
    const contracts = await this.contracts.find({ where: { organizationId } });
    const statements = await this.statements.find({ where: { organizationId } });
    const active = contracts.filter((c) => c.status === 'active');
    const outstanding = statements
      .filter((s) => s.status === 'reviewed')
      .reduce((sum, s) => sum + Number(s.netPayable), 0);
    const paidThisYear = statements
      .filter(
        (s) =>
          s.status === 'paid' &&
          s.paidAt &&
          new Date(s.paidAt).getUTCFullYear() === new Date().getUTCFullYear(),
      )
      .reduce((sum, s) => sum + Number(s.netPayable), 0);
    const unrecouped = active.reduce(
      (sum, c) => sum + Number(c.advanceBalance),
      0,
    );
    return {
      contracts: {
        total: contracts.length,
        draft: contracts.filter((c) => c.status === 'draft').length,
        active: active.length,
        terminated: contracts.filter((c) => c.status === 'terminated').length,
      },
      statements: {
        total: statements.length,
        draft: statements.filter((s) => s.status === 'draft').length,
        reviewed: statements.filter((s) => s.status === 'reviewed').length,
        paid: statements.filter((s) => s.status === 'paid').length,
      },
      outstanding_payable: round2(outstanding),
      paid_this_year: round2(paidThisYear),
      unrecouped_advance: round2(unrecouped),
      royalty_earned_total: round2(
        statements.reduce((sum, s) => sum + Number(s.royaltyEarned), 0),
      ),
    };
  }

  async listEvents(organizationId: string, contractId?: string) {
    const qb = this.events
      .createQueryBuilder('e')
      .where('e.organization_id = :organizationId', { organizationId });
    if (contractId) qb.andWhere('e.contract_id = :contractId', { contractId });
    return qb.orderBy('e.created_at', 'DESC').take(MAX_ROWS).getMany();
  }

  async exportStatementsCsv(organizationId: string, contractId: string) {
    const contract = await this.contractOrThrow(organizationId, contractId);
    const rows = await this.statements.find({
      where: { organizationId, contractId },
      order: { period: 'ASC' },
    });
    const lines = [
      ['Period', 'Gross sales', 'Returns', 'Allowances', 'Units', 'Royalty earned', 'Minimum shortfall', 'Advance recouped', 'Net payable', 'Status'],
      ...rows.map((row) => [
        row.period,
        Number(row.grossSales),
        Number(row.returns),
        Number(row.allowances),
        row.units,
        Number(row.royaltyEarned),
        Number(row.minimumShortfall),
        Number(row.advanceRecouped),
        Number(row.netPayable),
        row.status,
      ]),
    ];
    return {
      filename: `royalty-statements-${contract.code}.csv`,
      mime_type: 'text/csv',
      content: lines.map((line) => line.join(',')).join('\n'),
    };
  }

  async previewTiering(organizationId: string, contractId: string, units: number) {
    const contract = await this.contractOrThrow(organizationId, contractId);
    const tiers = await this.tiers.find({
      where: { organizationId, contractId },
      order: { fromUnits: 'ASC' },
    });
    if (tiers.length === 0) {
      throw new BadRequestException('Contract has no tiers configured');
    }
    const result = tieredRoyalty(units, tiers as any);
    return { contract: contract.code, units, ...result };
  }

  async currentPeriod(date: string = new Date().toISOString()) {
    return periodOf(date);
  }
}