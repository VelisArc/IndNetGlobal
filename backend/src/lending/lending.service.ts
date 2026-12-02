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
  LoanAccount,
  LoanApplication,
  LoanEvent,
  LoanProduct,
  LoanSchedule,
} from './entities';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  buildAmortisation,
  daysPastDue,
  delinquencyBucket,
  equatedMonthlyInstalment,
  loanSummary,
  payoffQuote,
  processingFee,
  round2,
  totalInterest,
} from './lending-math.util';

export interface LendingActor {
  id: string;
  organization_id: string;
}

const MAX_ROWS = 500;

/** Loan products, origination, servicing and delinquency analytics. */
@Injectable()
export class LendingService {
  private readonly logger = new Logger(LendingService.name);

  constructor(
    @InjectRepository(LoanProduct)
    private readonly products: Repository<LoanProduct>,
    @InjectRepository(LoanApplication)
    private readonly applications: Repository<LoanApplication>,
    @InjectRepository(LoanAccount)
    private readonly accounts: Repository<LoanAccount>,
    @InjectRepository(LoanSchedule)
    private readonly schedules: Repository<LoanSchedule>,
    @InjectRepository(LoanEvent)
    private readonly events: Repository<LoanEvent>,
    private readonly audit: AuditService,
    private readonly dataSource: DataSource,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  private actor(userId: string, organizationId: string): LendingActor {
    return { id: userId, organization_id: organizationId };
  }

  private async log(
    actor: LendingActor,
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
      this.logger.warn(`Lending audit ${action} failed: ${String(error)}`);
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
      this.logger.warn(`Lending event ${topic} failed: ${String(error)}`);
    }
  }

  private async event(
    organizationId: string,
    actorId: string,
    action: string,
    accountId?: string,
    detail?: string,
  ): Promise<void> {
    await this.events.save(
      this.events.create({
        organizationId,
        accountId: accountId || null,
        action,
        detail: detail || null,
        actorId,
      }),
    );
  }

  // ----- Products -----------------------------------------------------------

  async createProduct(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const code = String(input.code || '').trim().toUpperCase();
    if (!code) throw new BadRequestException('code is required');
    const duplicate = await this.products.findOne({ where: { organizationId, code } });
    if (duplicate) throw new ConflictException(`Product code ${code} already exists`);
    const min = Number(input.min_principal);
    const max = Number(input.max_principal);
    if (!Number.isFinite(min) || !Number.isFinite(max) || max < min || min < 0) {
      throw new BadRequestException('max_principal must be >= min_principal >= 0');
    }
    const minTenure = Math.max(1, Math.trunc(Number(input.min_tenure_months) || 12));
    const maxTenure = Math.max(minTenure, Math.trunc(Number(input.max_tenure_months) || 60));
    const product = this.products.create({
      organizationId,
      code,
      name: String(input.name || '').trim(),
      minPrincipal: round2(min),
      maxPrincipal: round2(max),
      annualRatePct: Number(input.annual_rate_pct) || 0,
      minTenureMonths: minTenure,
      maxTenureMonths: maxTenure,
      processingFeePct: Number(input.processing_fee_pct) || 0,
      status: 'active',
    });
    if (!product.name) throw new BadRequestException('name is required');
    const saved = await this.products.save(product);
    await this.log(actor, 'lending.product.created', 'loan_product', saved.id, { code });
    return saved;
  }

  async listProducts(organizationId: string) {
    return this.products.find({
      where: { organizationId },
      order: { code: 'ASC' },
      take: MAX_ROWS,
    });
  }

  // ----- Applications -------------------------------------------------------

  async createApplication(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const code = String(input.code || '').trim().toUpperCase();
    if (!code) throw new BadRequestException('code is required');
    const duplicate = await this.applications.findOne({ where: { organizationId, code } });
    if (duplicate) throw new ConflictException(`Application ${code} already exists`);
    const product = await this.products.findOne({
      where: { id: input.product_id, organizationId },
    });
    if (!product) throw new NotFoundException('Loan product not found');
    if (product.status !== 'active') {
      throw new BadRequestException('Loan product is not active');
    }
    const principal = Number(input.principal);
    if (!Number.isFinite(principal) || principal <= 0) {
      throw new BadRequestException('principal must be positive');
    }
    if (principal < Number(product.minPrincipal) || principal > Number(product.maxPrincipal)) {
      throw new BadRequestException(
        `principal must be between ${product.minPrincipal} and ${product.maxPrincipal}`,
      );
    }
    const tenure = Math.trunc(Number(input.tenure_months));
    if (tenure < product.minTenureMonths || tenure > product.maxTenureMonths) {
      throw new BadRequestException(
        `tenure must be between ${product.minTenureMonths} and ${product.maxTenureMonths} months`,
      );
    }
    const emi = equatedMonthlyInstalment(principal, Number(product.annualRatePct), tenure);
    const application = this.applications.create({
      organizationId,
      code,
      productId: product.id,
      borrowerName: String(input.borrower_name || '').trim(),
      principal: round2(principal),
      tenureMonths: tenure,
      annualRatePct: Number(product.annualRatePct),
      purpose: input.purpose || null,
      status: 'draft',
      emi,
      notes: input.notes || null,
    });
    if (!application.borrowerName) {
      throw new BadRequestException('borrower_name is required');
    }
    const saved = await this.applications.save(application);
    await this.event(organizationId, actor.id, 'application_created', undefined, code);
    await this.log(actor, 'lending.application.created', 'loan_application', saved.id, { code });
    return saved;
  }

  async listApplications(
    organizationId: string,
    filters: { status?: string; page?: number; limit?: number } = {},
  ) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(MAX_ROWS, Math.max(1, filters.limit || 20));
    const qb = this.applications
      .createQueryBuilder('a')
      .where('a.organization_id = :organizationId', { organizationId });
    if (filters.status && filters.status !== 'all') {
      qb.andWhere('a.status = :status', { status: filters.status });
    }
    const [items, total] = await qb
      .orderBy('a.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { items, total, page, limit };
  }

  async submitApplication(userId: string, organizationId: string, id: string) {
    const actor = this.actor(userId, organizationId);
    const application = await this.applications.findOne({ where: { id, organizationId } });
    if (!application) throw new NotFoundException('Application not found');
    if (application.status !== 'draft') {
      throw new BadRequestException('Only a draft application can be submitted');
    }
    application.status = 'submitted';
    const saved = await this.applications.save(application);
    await this.event(organizationId, actor.id, 'application_submitted', undefined, application.code);
    await this.log(actor, 'lending.application.submitted', 'loan_application', id);
    return saved;
  }

  async decideApplication(
    userId: string,
    organizationId: string,
    id: string,
    approve: boolean,
    input: any,
  ) {
    const actor = this.actor(userId, organizationId);
    const application = await this.applications.findOne({ where: { id, organizationId } });
    if (!application) throw new NotFoundException('Application not found');
    if (application.status !== 'submitted') {
      throw new BadRequestException('Only a submitted application can be decided');
    }
    if (approve) {
      if (input?.annual_rate_pct !== undefined) {
        application.annualRatePct = Number(input.annual_rate_pct);
        application.emi = equatedMonthlyInstalment(
          Number(application.principal),
          Number(application.annualRatePct),
          application.tenureMonths,
        );
      }
      application.status = 'approved';
    } else {
      application.status = 'rejected';
    }
    if (input?.notes) application.notes = String(input.notes);
    const saved = await this.applications.save(application);
    await this.event(
      organizationId,
      actor.id,
      approve ? 'application_approved' : 'application_rejected',
      undefined,
      application.code,
    );
    await this.log(
      actor,
      approve ? 'lending.application.approved' : 'lending.application.rejected',
      'loan_application',
      id,
    );
    await this.emit(organizationId, 'lending.application.decided', {
      application_id: id,
      status: application.status,
    });
    return saved;
  }

  // ----- Accounts & servicing ----------------------------------------------

  async disburse(userId: string, organizationId: string, applicationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const application = await this.applications.findOne({
      where: { id: applicationId, organizationId },
    });
    if (!application) throw new NotFoundException('Application not found');
    if (application.status !== 'approved') {
      throw new BadRequestException('Only an approved application can be disbursed');
    }
    const disbursedDate = input?.disbursed_date || new Date().toISOString().slice(0, 10);
    const product = await this.products.findOne({
      where: { id: application.productId, organizationId },
    });
    const fee = processingFee(Number(application.principal), Number(product?.processingFeePct) || 0);
    const accountCode = `LN-${application.code}`;
    const duplicate = await this.accounts.findOne({ where: { organizationId, code: accountCode } });
    if (duplicate) throw new ConflictException('Account already exists for this application');

    const rows = buildAmortisation({
      principal: Number(application.principal),
      annual_rate_pct: Number(application.annualRatePct),
      months: application.tenureMonths,
      start_date: disbursedDate,
    });

    await this.dataSource.transaction(async (manager) => {
      application.status = 'disbursed';
      await manager.save(LoanApplication, application);
      const account = manager.create(LoanAccount, {
        organizationId,
        code: accountCode,
        applicationId: application.id,
        borrowerName: application.borrowerName,
        principal: round2(Number(application.principal)),
        annualRatePct: Number(application.annualRatePct),
        tenureMonths: application.tenureMonths,
        emi: application.emi,
        outstandingPrincipal: round2(Number(application.principal)),
        disbursedDate,
        currency: String(input?.currency || 'INR').toUpperCase(),
        status: 'active',
      });
      const savedAccount = await manager.save(LoanAccount, account);
      const scheduleRows = rows.map((row) =>
        manager.create(LoanSchedule, {
          organizationId,
          accountId: savedAccount.id,
          period: row.period,
          dueDate: row.due_date,
          openingBalance: row.opening_balance,
          emi: row.emi,
          interest: row.interest,
          principal: row.principal,
          closingBalance: row.closing_balance,
          status: 'scheduled',
          paidAmount: 0,
        }),
      );
      await manager.save(scheduleRows);
      await manager.save(
        this.events.create({
          organizationId,
          accountId: savedAccount.id,
          action: 'account_disbursed',
          detail: `principal ${application.principal} · fee ${fee} · ${application.tenureMonths} instalments`,
          actorId: actor.id,
        }),
      );
    });

    await this.log(actor, 'lending.account.disbursed', 'loan_account', applicationId, {
      account_code: accountCode,
      processing_fee: fee,
    });
    await this.emit(organizationId, 'lending.account.disbursed', {
      application_id: applicationId,
      account_code: accountCode,
    });
    return this.getAccount(organizationId, accountCode);
  }

  async listAccounts(
    organizationId: string,
    filters: { status?: string; page?: number; limit?: number } = {},
  ) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(MAX_ROWS, Math.max(1, filters.limit || 20));
    const qb = this.accounts
      .createQueryBuilder('a')
      .where('a.organization_id = :organizationId', { organizationId });
    if (filters.status && filters.status !== 'all') {
      qb.andWhere('a.status = :status', { status: filters.status });
    }
    const [items, total] = await qb
      .orderBy('a.disbursedDate', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { items, total, page, limit };
  }

  async getAccount(organizationId: string, id: string) {
    const account = await this.accounts.findOne({
      where: { id, organizationId },
    });
    if (!account) {
      const byCode = await this.accounts.findOne({ where: { code: id, organizationId } });
      if (!byCode) throw new NotFoundException('Loan account not found');
      return this.assembleAccount(organizationId, byCode);
    }
    return this.assembleAccount(organizationId, account);
  }

  private async assembleAccount(organizationId: string, account: LoanAccount) {
    const [schedule, events] = await Promise.all([
      this.schedules.find({
        where: { organizationId, accountId: account.id },
        order: { period: 'ASC' },
      }),
      this.events.find({
        where: { organizationId, accountId: account.id },
        order: { createdAt: 'DESC' },
      }),
    ]);
    const paidCount = schedule.filter((row) => row.status === 'paid').length;
    return {
      ...account,
      schedule,
      events,
      summary: {
        ...loanSummary(schedule as any),
        paid_instalments: paidCount,
        remaining_instalments: schedule.length - paidCount,
        processing_fee: processingFee(
          Number(account.principal),
          0,
        ),
      },
    };
  }

  async recordRepayment(
    userId: string,
    organizationId: string,
    scheduleId: string,
    input: any,
  ) {
    const actor = this.actor(userId, organizationId);
    const row = await this.schedules.findOne({ where: { id: scheduleId, organizationId } });
    if (!row) throw new NotFoundException('Repayment schedule not found');
    if (row.status === 'paid') {
      throw new BadRequestException('Instalment is already paid');
    }
    const dueAmount = round2(Number(row.emi));
    const amount = input?.amount !== undefined ? round2(Number(input.amount)) : dueAmount;
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new BadRequestException('amount must be positive');
    }
    const paidDate = input?.paid_date || new Date().toISOString().slice(0, 10);

    await this.dataSource.transaction(async (manager) => {
      row.paidAmount = round2(Number(row.paidAmount) + amount);
      row.status = row.paidAmount >= dueAmount ? 'paid' : 'partial';
      row.paidAt = new Date();
      await manager.save(LoanSchedule, row);
      const account = await manager.findOne(LoanAccount, {
        where: { id: row.accountId, organizationId },
      });
      if (account) {
        const reduction = Math.min(Number(account.outstandingPrincipal), Number(row.principal));
        account.outstandingPrincipal = round2(Number(account.outstandingPrincipal) - reduction);
        if (account.outstandingPrincipal <= 0) {
          account.status = 'closed';
          account.closedAt = new Date();
        }
        await manager.save(LoanAccount, account);
      }
      await manager.save(
        this.events.create({
          organizationId,
          accountId: row.accountId,
          action: 'repayment_recorded',
          detail: `period ${row.period} · ${amount} of ${dueAmount}`,
          actorId: actor.id,
        }),
      );
    });

    await this.log(actor, 'lending.repayment.recorded', 'loan_schedule', scheduleId, {
      account_id: row.accountId,
      amount,
    });
    await this.emit(organizationId, 'lending.repayment.recorded', {
      schedule_id: scheduleId,
      account_id: row.accountId,
      amount,
    });
    return this.assembleAccount(
      organizationId,
      (await this.accounts.findOne({
        where: { id: row.accountId, organizationId },
      })) as LoanAccount,
    );
  }

  async payoffQuote(organizationId: string, accountId: string, asOf?: string) {
    const account = await this.accounts.findOne({ where: { id: accountId, organizationId } });
    if (!account) throw new NotFoundException('Loan account not found');
    const schedule = await this.schedules.find({
      where: { organizationId, accountId },
      order: { period: 'ASC' },
    });
    const paidCount = schedule.filter((row) => row.status === 'paid').length;
    return payoffQuote(
      Number(account.principal),
      Number(account.annualRatePct),
      account.tenureMonths,
      paidCount,
    );
  }

  async getDashboard(organizationId: string) {
    const [accounts, schedules] = await Promise.all([
      this.accounts.find({ where: { organizationId } }),
      this.schedules.find({ where: { organizationId } }),
    ]);
    const outstanding = accounts
      .filter((account) => account.status === 'active')
      .reduce((sum, account) => sum + Number(account.outstandingPrincipal), 0);
    const overdue = schedules.filter(
      (row) =>
        (row.status === 'scheduled' || row.status === 'partial') &&
        daysPastDue(row.dueDate, new Date()) > 0,
    );
    const buckets: Record<string, number> = {};
    for (const row of overdue) {
      const bucket = delinquencyBucket(daysPastDue(row.dueDate, new Date()));
      buckets[bucket] = (buckets[bucket] || 0) + round2(Number(row.emi) - Number(row.paidAmount));
    }
    const totalDisbursed = accounts.reduce((sum, account) => sum + Number(account.principal), 0);
    return {
      accounts: {
        total: accounts.length,
        active: accounts.filter((account) => account.status === 'active').length,
        closed: accounts.filter((account) => account.status === 'closed').length,
        defaulted: accounts.filter((account) => account.status === 'defaulted').length,
      },
      outstanding_principal: round2(outstanding),
      total_disbursed: round2(totalDisbursed),
      overdue_instalments: overdue.length,
      delinquency_buckets: buckets,
      scheduled_interest: round2(
        schedules.reduce((sum, row) => sum + Number(row.interest), 0),
      ),
    };
  }

  async listEvents(organizationId: string, accountId?: string) {
    const qb = this.events
      .createQueryBuilder('e')
      .where('e.organization_id = :organizationId', { organizationId });
    if (accountId) qb.andWhere('e.account_id = :accountId', { accountId });
    return qb.orderBy('e.created_at', 'DESC').take(MAX_ROWS).getMany();
  }

  async quoteInterest(organizationId: string, principal: number, annualRatePct: number, months: number) {
    return {
      emi: equatedMonthlyInstalment(principal, annualRatePct, months),
      total_interest: totalInterest(principal, annualRatePct, months),
    };
  }
}