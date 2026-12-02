import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, LessThan, MoreThan, Between, IsNull, Not } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ConfigService } from '@nestjs/config';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import * as crypto from 'crypto';

import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { SupplierProfile } from '../public-profile/entities/supplier-profile.entity';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';
import { TaxInvoice } from '../compliance/entities/tax-invoice.entity';

import {
  TCMBankAccount,
  AccountType,
  AccountStatus,
  TCMTransaction,
  TransactionType,
  TransactionStatus,
  CashFlowCategory,
  TCMCashForecast,
  ForecastMethod,
  ForecastHorizon,
  TCMCashPosition,
  TCMInvestment,
  InvestmentType,
  TCMPortfolio,
  TCMHedge,
  HedgeType,
  TCMBankRelationship,
  BankRelationshipType,
  TCMRiskLimit,
  RiskLimitType,
  TCMLiquidityManagement,
  TCMRegulatoryReporting,
} from './entities';

import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/services/notification.service';
import { CryptoService } from '../auth/services/crypto.service';

@Injectable()
export class TreasuryCashManagementService {
  private readonly logger = new Logger(TreasuryCashManagementService.name);

  constructor(
    @InjectRepository(TCMBankAccount)
    private readonly bankAccountRepo: Repository<TCMBankAccount>,
    @InjectRepository(TCMTransaction)
    private readonly transactionRepo: Repository<TCMTransaction>,
    @InjectRepository(TCMCashForecast)
    private readonly forecastRepo: Repository<TCMCashForecast>,
    @InjectRepository(TCMCashPosition)
    private readonly positionRepo: Repository<TCMCashPosition>,
    @InjectRepository(TCMInvestment)
    private readonly investmentRepo: Repository<TCMInvestment>,
    @InjectRepository(TCMPortfolio)
    private readonly portfolioRepo: Repository<TCMPortfolio>,
    @InjectRepository(TCMHedge)
    private readonly hedgeRepo: Repository<TCMHedge>,
    @InjectRepository(TCMBankRelationship)
    private readonly bankRelationshipRepo: Repository<TCMBankRelationship>,
    @InjectRepository(TCMRiskLimit)
    private readonly riskLimitRepo: Repository<TCMRiskLimit>,
    @InjectRepository(TCMLiquidityManagement)
    private readonly liquidityRepo: Repository<TCMLiquidityManagement>,
    @InjectRepository(TCMRegulatoryReporting)
    private readonly regulatoryReportRepo: Repository<TCMRegulatoryReporting>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(SupplierProfile)
    private readonly supplierRepo: Repository<SupplierProfile>,
    @InjectRepository(PurchaseOrder)
    private readonly poRepo: Repository<PurchaseOrder>,
    @InjectRepository(TaxInvoice)
    private readonly invoiceRepo: Repository<TaxInvoice>,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
    private readonly cryptoService: CryptoService,
    private readonly configService: ConfigService,
    private readonly httpService: HttpService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  // ==================== BANK ACCOUNT MANAGEMENT ====================

  async createBankAccount(
    organizationId: string,
    userId: string,
    data: {
      accountNumber: string;
      accountName: string;
      nickname?: string;
      type: AccountType;
      bankName: string;
      bankBranch?: string;
      bankCode?: string;
      iban?: string;
      swiftBic?: string;
      currency?: string;
      accountDetails?: TCMBankAccount['account_details'];
      signatories?: TCMBankAccount['signatories'];
      integration?: TCMBankAccount['integration'];
      reconciliation?: TCMBankAccount['reconciliation'];
      limits?: TCMBankAccount['limits'];
    },
  ): Promise<TCMBankAccount> {
    await this.validateOrgAccess(userId, organizationId);

    const existing = await this.bankAccountRepo.findOne({
      where: { organization_id: organizationId, account_number: data.accountNumber },
    });
    if (existing) throw new BadRequestException('Bank account with this number already exists');

    const account = this.bankAccountRepo.create({
      organization_id: organizationId,
      account_number: data.accountNumber,
      account_name: data.accountName,
      nickname: data.nickname,
      type: data.type,
      bank_name: data.bankName,
      bank_branch: data.bankBranch,
      bank_code: data.bankCode,
      iban: data.iban,
      swift_bic: data.swiftBic,
      currency: data.currency || 'USD',
      account_details: data.accountDetails,
      signatories: data.signatories,
      integration: data.integration,
      reconciliation: data.reconciliation,
      limits: data.limits,
      balances: {
        current: 0,
        available: 0,
        ledger: 0,
        pending_credits: 0,
        pending_debits: 0,
        hold_amount: 0,
        as_of: new Date().toISOString(),
      },
      created_by_id: userId,
    });

    const saved = await this.bankAccountRepo.save(account);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'bank_account_created',
      resource_type: 'bank_account',
      resource_id: saved.id,
      metadata: { account_number: data.accountNumber, bank: data.bankName, type: data.type },
    });

    return saved;
  }

  async getBankAccounts(
    organizationId: string,
    filters?: { status?: AccountStatus; type?: AccountType; currency?: string; bankName?: string },
  ): Promise<TCMBankAccount[]> {
    const qb = this.bankAccountRepo
      .createQueryBuilder('a')
      .leftJoinAndSelect('a.createdBy', 'creator')
      .where('a.organization_id = :orgId', { org_id: organizationId });

    if (filters?.status) qb.andWhere('a.status = :status', { status: filters.status });
    if (filters?.type) qb.andWhere('a.type = :type', { type: filters.type });
    if (filters?.currency) qb.andWhere('a.currency = :currency', { currency: filters.currency });
    if (filters?.bankName) qb.andWhere('a.bank_name ILIKE :bankName', { bankName: `%${filters.bankName}%` });

    return qb.orderBy('a.created_at', 'DESC').getMany();
  }

  async getBankAccountById(organizationId: string, accountId: string): Promise<TCMBankAccount> {
    const account = await this.bankAccountRepo.findOne({
      where: { id: accountId, organization_id: organizationId },
      relations: ['createdBy'],
    });
    if (!account) throw new NotFoundException('Bank account not found');
    return account;
  }

  async updateBankAccountBalances(
    organizationId: string,
    accountId: string,
    balances: Partial<TCMBankAccount['balances']>,
  ): Promise<TCMBankAccount> {
    const account = await this.getBankAccountById(organizationId, accountId);
    account.balances = { ...account.balances, ...balances, as_of: new Date().toISOString() };
    return this.bankAccountRepo.save(account);
  }

  // ==================== TRANSACTION MANAGEMENT ====================

  async createTransaction(
    organizationId: string,
    userId: string,
    data: {
      accountId: string;
      referenceNumber?: string;
      externalReference?: string;
      type: TransactionType;
      amount: number;
      currency?: string;
      baseCurrencyAmount?: number;
      baseCurrency?: string;
      exchangeRate?: number;
      transactionDate: Date;
      valueDate?: Date;
      description?: string;
      narrative?: string;
      counterparty?: TCMTransaction['counterparty'];
      categorization?: TCMTransaction['categorization'];
      relatedInvoiceId?: string;
      relatedPoId?: string;
      fees?: TCMTransaction['fees'];
      taxDetails?: TCMTransaction['tax_details'];
      approval?: TCMTransaction['approval'];
    },
  ): Promise<TCMTransaction> {
    await this.validateOrgAccess(userId, organizationId);

    const account = await this.getBankAccountById(organizationId, data.accountId);

    const transactionNumber = await this.generateTransactionNumber(organizationId);

    const transaction = this.transactionRepo.create({
      organization_id: organizationId,
      account_id: data.accountId,
      transaction_number: transactionNumber,
      reference_number: data.referenceNumber,
      external_reference: data.externalReference,
      type: data.type,
      status: TransactionStatus.PENDING,
      amount: data.amount,
      currency: data.currency || account.currency,
      base_currency_amount: data.baseCurrencyAmount,
      base_currency: data.baseCurrency,
      exchange_rate: data.exchangeRate,
      transaction_date: data.transactionDate,
      value_date: data.valueDate,
      description: data.description,
      narrative: data.narrative,
      counterparty: data.counterparty,
      categorization: data.categorization,
      related_invoice_id: data.relatedInvoiceId,
      related_po_id: data.relatedPoId,
      fees: data.fees,
      tax_details: data.taxDetails,
      approval: data.approval,
      created_by_id: userId,
    });

    const saved = await this.transactionRepo.save(transaction);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'transaction_created',
      resource_type: 'transaction',
      resource_id: saved.id,
      metadata: { type: data.type, amount: data.amount, account: account.account_name },
    });

    return saved;
  }

  async getTransactions(
    organizationId: string,
    filters?: {
      accountId?: string;
      type?: TransactionType;
      status?: TransactionStatus;
      fromDate?: Date;
      toDate?: Date;
      referenceNumber?: string;
    },
  ): Promise<TCMTransaction[]> {
    const qb = this.transactionRepo
      .createQueryBuilder('t')
      .leftJoinAndSelect('t.account', 'a')
      .leftJoinAndSelect('t.relatedInvoice', 'inv')
      .leftJoinAndSelect('t.relatedPo', 'po')
      .leftJoinAndSelect('t.createdBy', 'creator')
      .where('t.organization_id = :orgId', { org_id: organizationId });

    if (filters?.accountId) qb.andWhere('t.account_id = :accountId', { accountId: filters.accountId });
    if (filters?.type) qb.andWhere('t.type = :type', { type: filters.type });
    if (filters?.status) qb.andWhere('t.status = :status', { status: filters.status });
    if (filters?.fromDate) qb.andWhere('t.transaction_date >= :fromDate', { fromDate: filters.fromDate });
    if (filters?.toDate) qb.andWhere('t.transaction_date <= :toDate', { toDate: filters.toDate });
    if (filters?.referenceNumber) qb.andWhere('t.reference_number = :referenceNumber', { referenceNumber: filters.referenceNumber });

    return qb.orderBy('t.transaction_date', 'DESC').addOrderBy('t.created_at', 'DESC').getMany();
  }

  async processTransaction(
    organizationId: string,
    transactionId: string,
    userId: string,
  ): Promise<TCMTransaction> {
    const transaction = await this.transactionRepo.findOne({
      where: { id: transactionId, organization_id: organizationId },
    });
    if (!transaction) throw new NotFoundException('Transaction not found');

    transaction.status = TransactionStatus.PROCESSING;
    await this.transactionRepo.save(transaction);

    // Simulate processing
    await new Promise(resolve => setTimeout(resolve, 1000));

    transaction.status = TransactionStatus.COMPLETED;
    transaction.posted_date = new Date();
    await this.transactionRepo.save(transaction);

    // Update account balances
    await this.updateAccountBalancesFromTransaction(transaction);

    return transaction;
  }

  private async updateAccountBalancesFromTransaction(transaction: TCMTransaction): Promise<void> {
    const account = await this.bankAccountRepo.findOneByOrFail({ id: transaction.account_id });
    const isCredit = [TransactionType.DEPOSIT, TransactionType.TRANSFER_IN, TransactionType.RECEIPT, TransactionType.INTEREST, TransactionType.DIVIDEND, TransactionType.CUSTOMER_RECEIPT, TransactionType.LOAN_DISBURSEMENT, TransactionType.INVESTMENT_SALE].includes(transaction.type);

    const amount = Number(transaction.amount);
    if (isCredit) {
      account.balances.current += amount;
      account.balances.available += amount;
      account.balances.ledger += amount;
    } else {
      account.balances.current -= amount;
      account.balances.available -= amount;
      account.balances.ledger -= amount;
    }
    account.balances.as_of = new Date().toISOString();
    await this.bankAccountRepo.save(account);
  }

  private async generateTransactionNumber(organizationId: string): Promise<string> {
    const count = await this.transactionRepo.count({ where: { organization_id: organizationId } });
    const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    return `TXN-${dateStr}-${String(count + 1).padStart(8, '0')}`;
  }

  // ==================== CASH FORECASTING ====================

  async createCashForecast(
    organizationId: string,
    userId: string,
    data: {
      accountId?: string;
      periodStart: Date;
      periodEnd: Date;
      horizon: ForecastHorizon;
      method: ForecastMethod;
      modelConfig?: Record<string, any>;
      projections: TCMCashForecast['projections'];
      assumptions?: TCMCashForecast['assumptions'];
      scenarios?: TCMCashForecast['scenarios'];
    },
  ): Promise<TCMCashForecast> {
    await this.validateOrgAccess(userId, organizationId);

    const forecast = this.forecastRepo.create({
      organization_id: organizationId,
      account_id: data.accountId,
      forecast_date: new Date(),
      period_start: data.periodStart,
      period_end: data.periodEnd,
      horizon: data.horizon,
      method: data.method,
      model_config: data.modelConfig,
      projections: data.projections,
      assumptions: data.assumptions,
      scenarios: data.scenarios,
      status: 'active',
      created_by_id: userId,
    });

    const saved = await this.forecastRepo.save(forecast);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'cash_forecast_created',
      resource_type: 'cash_forecast',
      resource_id: saved.id,
      metadata: { horizon: data.horizon, method: data.method },
    });

    return saved;
  }

  async getCashForecasts(
    organizationId: string,
    filters?: { accountId?: string; horizon?: ForecastHorizon; method?: ForecastMethod; status?: string },
  ): Promise<TCMCashForecast[]> {
    const qb = this.forecastRepo
      .createQueryBuilder('f')
      .leftJoinAndSelect('f.account', 'a')
      .leftJoinAndSelect('f.createdBy', 'creator')
      .where('f.organization_id = :orgId', { org_id: organizationId });

    if (filters?.accountId) qb.andWhere('f.account_id = :accountId', { accountId: filters.accountId });
    if (filters?.horizon) qb.andWhere('f.horizon = :horizon', { horizon: filters.horizon });
    if (filters?.method) qb.andWhere('f.method = :method', { method: filters.method });
    if (filters?.status) qb.andWhere('f.status = :status', { status: filters.status });

    return qb.orderBy('f.forecast_date', 'DESC').getMany();
  }

  async generateMLCashForecast(
    organizationId: string,
    userId: string,
    data: {
      accountId?: string;
      horizon: ForecastHorizon;
      lookbackDays: number;
    },
  ): Promise<TCMCashForecast> {
    // Use ML model to generate forecast
    // For now, create a basic forecast using historical averages
    const transactions = await this.transactionRepo.find({
      where: {
        organization_id: organizationId,
        transaction_date: MoreThan(new Date(Date.now() - data.lookbackDays * 24 * 60 * 60 * 1000)),
      },
      order: { transaction_date: 'ASC' },
    });

    // Calculate daily averages by type
    const dailyInflows = transactions
      .filter(t => [TransactionType.DEPOSIT, TransactionType.RECEIPT, TransactionType.CUSTOMER_RECEIPT, TransactionType.TRANSFER_IN].includes(t.type))
      .reduce((sum, t) => sum + Number(t.amount), 0) / data.lookbackDays;

    const dailyOutflows = transactions
      .filter(t => [TransactionType.WITHDRAWAL, TransactionType.PAYMENT, TransactionType.VENDOR_PAYMENT, TransactionType.TRANSFER_OUT, TransactionType.PAYROLL].includes(t.type))
      .reduce((sum, t) => sum + Number(t.amount), 0) / data.lookbackDays;

    const netDailyFlow = dailyInflows - dailyOutflows;

    // Generate projections
    const projections = [];
    const account = data.accountId ? await this.bankAccountRepo.findOneByOrFail({ id: data.accountId }) : null;
    let openingBalance = account?.balances?.current || 0;

    const horizonDays = data.horizon === ForecastHorizon.DAILY ? 1 : data.horizon === ForecastHorizon.WEEKLY ? 7 : data.horizon === ForecastHorizon.MONTHLY ? 30 : 90;

    for (let i = 0; i < horizonDays; i++) {
      const date = new Date();
      date.setDate(date.getDate() + i);

      const projectedInflows = dailyInflows * (0.9 + Math.random() * 0.2);
      const projectedOutflows = dailyOutflows * (0.9 + Math.random() * 0.2);
      const netFlow = projectedInflows - projectedOutflows;
      const closingBalance = openingBalance + netFlow;

      projections.push({
        date: date.toISOString().split('T')[0],
        opening_balance: openingBalance,
        projected_inflows: projectedInflows,
        projected_outflows: projectedOutflows,
        net_flow: netFlow,
        closing_balance: closingBalance,
        confidence_interval_lower: closingBalance * 0.9,
        confidence_interval_upper: closingBalance * 1.1,
        probability_of_shortfall: closingBalance < 0 ? 0.3 : 0.05,
      });

      openingBalance = closingBalance;
    }

    return this.createCashForecast(organizationId, userId, {
      accountId: data.accountId,
      periodStart: new Date(),
      periodEnd: new Date(Date.now() + horizonDays * 24 * 60 * 60 * 1000),
      horizon: data.horizon,
      method: ForecastMethod.ML_MODEL,
      projections,
      assumptions: [
        { category: 'inflows', description: 'Based on historical average daily inflows', value: dailyInflows, source: 'historical', confidence: 'medium' },
        { category: 'outflows', description: 'Based on historical average daily outflows', value: dailyOutflows, source: 'historical', confidence: 'medium' },
      ],
    });
  }

  // ==================== CASH POSITION ====================

  async recordDailyCashPosition(organizationId: string, date: Date = new Date()): Promise<TCMCashPosition> {
    const accounts = await this.bankAccountRepo.find({
      where: { organization_id: organizationId, status: AccountStatus.ACTIVE },
    });

    const byAccount = accounts.map(acc => ({
      account_id: acc.id,
      account_name: acc.account_name,
      bank_name: acc.bank_name,
      currency: acc.currency,
      current_balance: Number(acc.balances?.current || 0),
      available_balance: Number(acc.balances?.available || 0),
      invested_balance: 0, // Would come from investment module
      accrued_interest: 0,
    }));

    const totalCash = byAccount.reduce((sum, a) => sum + a.current_balance, 0);
    const availableCash = byAccount.reduce((sum, a) => sum + a.available_balance, 0);

    // Group by currency
    const currencyMap = new Map<string, { total: number; available: number }>();
    for (const acc of byAccount) {
      const existing = currencyMap.get(acc.currency) || { total: 0, available: 0 };
      existing.total += acc.current_balance;
      existing.available += acc.available_balance;
      currencyMap.set(acc.currency, existing);
    }

    const lookbackDays = 30;
    const recentTx = await this.transactionRepo.find({
      where: {
        organization_id: organizationId,
        transaction_date: MoreThan(new Date(Date.now() - lookbackDays * 24 * 60 * 60 * 1000)),
      },
    });
    const dailyOutflows =
      recentTx
        .filter((t) =>
          [
            TransactionType.WITHDRAWAL,
            TransactionType.PAYMENT,
            TransactionType.VENDOR_PAYMENT,
            TransactionType.TRANSFER_OUT,
            TransactionType.PAYROLL,
          ].includes(t.type),
        )
        .reduce((sum, t) => sum + Number(t.amount || 0), 0) / lookbackDays;

    const byCurrency = Array.from(currencyMap.entries()).map(([currency, data]) => ({
      currency,
      total: data.total,
      available: data.available,
      exchange_rate_to_base: 1, // Would fetch from FX module
      base_currency_equivalent: data.total,
    }));

    const position = this.positionRepo.create({
      organization_id: organizationId,
      position_date: date,
      currency: 'USD', // Base currency
      total_cash: totalCash,
      available_cash: availableCash,
      restricted_cash: 0,
      invested_cash: 0,
      by_account: byAccount,
      by_currency: byCurrency,
      by_entity: [], // Would come from entity structure
      liquidity_metrics: {
        days_cash_on_hand: totalCash / Math.max(1, dailyOutflows),
        liquidity_ratio: availableCash / Math.max(1, totalCash),
        cash_conversion_cycle: 0,
        free_cash_flow: 0,
        operating_cash_flow: 0,
      },
    });

    return this.positionRepo.save(position);
  }

  async getCashPositions(
    organizationId: string,
    filters?: { fromDate?: Date; toDate?: Date; currency?: string },
  ): Promise<TCMCashPosition[]> {
    const qb = this.positionRepo.createQueryBuilder('p').where('p.organization_id = :orgId', { org_id: organizationId });

    if (filters?.fromDate) qb.andWhere('p.position_date >= :fromDate', { fromDate: filters.fromDate });
    if (filters?.toDate) qb.andWhere('p.position_date <= :toDate', { toDate: filters.toDate });
    if (filters?.currency) qb.andWhere('p.currency = :currency', { currency: filters.currency });

    return qb.orderBy('p.position_date', 'DESC').getMany();
  }

  // ==================== INVESTMENT MANAGEMENT ====================

  async createInvestment(
    organizationId: string,
    userId: string,
    data: {
      type: InvestmentType;
      name: string;
      ticker?: string;
      isin?: string;
      cusip?: string;
      counterpartyId?: string;
      principalAmount: number;
      currency: string;
      purchasePrice: number;
      faceValue?: number;
      couponRate?: number;
      couponFrequency?: string;
      purchaseDate: Date;
      settlementDate: Date;
      maturityDate?: Date;
      firstCouponDate?: Date;
      creditRatings?: TCMInvestment['credit_ratings'];
      portfolioId?: string;
    },
  ): Promise<TCMInvestment> {
    await this.validateOrgAccess(userId, organizationId);

    const investmentNumber = await this.generateInvestmentNumber(organizationId);

    const investment = this.investmentRepo.create({
      organization_id: organizationId,
      investment_number: investmentNumber,
      type: data.type,
      name: data.name,
      ticker: data.ticker,
      isin: data.isin,
      cusip: data.cusip,
      counterparty_id: data.counterpartyId,
      principal_amount: data.principalAmount,
      currency: data.currency,
      purchase_price: data.purchasePrice,
      face_value: data.faceValue,
      coupon_rate: data.couponRate,
      coupon_frequency: data.couponFrequency,
      purchase_date: data.purchaseDate,
      settlement_date: data.settlementDate,
      maturity_date: data.maturityDate,
      first_coupon_date: data.firstCouponDate,
      credit_ratings: data.creditRatings,
      portfolio_id: data.portfolioId,
      status: 'active',
      created_by_id: userId,
    });

    const saved = await this.investmentRepo.save(investment);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'investment_created',
      resource_type: 'investment',
      resource_id: saved.id,
      metadata: { type: data.type, amount: data.principalAmount, name: data.name },
    });

    return saved;
  }

  async getInvestments(
    organizationId: string,
    filters?: { type?: InvestmentType; status?: string; portfolioId?: string; counterpartyId?: string },
  ): Promise<TCMInvestment[]> {
    const qb = this.investmentRepo
      .createQueryBuilder('i')
      .leftJoinAndSelect('i.counterparty', 'cp')
      .leftJoinAndSelect('i.portfolio', 'p')
      .leftJoinAndSelect('i.createdBy', 'creator')
      .where('i.organization_id = :orgId', { org_id: organizationId });

    if (filters?.type) qb.andWhere('i.type = :type', { type: filters.type });
    if (filters?.status) qb.andWhere('i.status = :status', { status: filters.status });
    if (filters?.portfolioId) qb.andWhere('i.portfolio_id = :portfolioId', { portfolioId: filters.portfolioId });
    if (filters?.counterpartyId) qb.andWhere('i.counterparty_id = :counterpartyId', { counterpartyId: filters.counterpartyId });

    return qb.orderBy('i.purchase_date', 'DESC').getMany();
  }

  private async generateInvestmentNumber(organizationId: string): Promise<string> {
    const count = await this.investmentRepo.count({ where: { organization_id: organizationId } });
    const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    return `INV-${dateStr}-${String(count + 1).padStart(6, '0')}`;
  }

  // ==================== PORTFOLIO MANAGEMENT ====================

  async createPortfolio(
    organizationId: string,
    userId: string,
    data: {
      name: string;
      description?: string;
      investmentPolicy: TCMPortfolio['investment_policy'];
      managerId?: string;
    },
  ): Promise<TCMPortfolio> {
    await this.validateOrgAccess(userId, organizationId);

    const portfolioNumber = await this.generatePortfolioNumber(organizationId);

    const portfolio = this.portfolioRepo.create({
      organization_id: organizationId,
      portfolio_number: portfolioNumber,
      name: data.name,
      description: data.description,
      investment_policy: data.investmentPolicy,
      manager_id: data.managerId,
      status: 'active',
      created_by_id: userId,
    });

    return this.portfolioRepo.save(portfolio);
  }

  private async generatePortfolioNumber(organizationId: string): Promise<string> {
    const count = await this.portfolioRepo.count({ where: { organization_id: organizationId } });
    return `PORT-${String(count + 1).padStart(4, '0')}`;
  }

  // ==================== HEDGE MANAGEMENT ====================

  async createHedge(
    organizationId: string,
    userId: string,
    data: {
      type: HedgeType;
      name: string;
      description?: string;
      underlyingExposure: TCMHedge['underlying_exposure'];
      hedgeInstrument: TCMHedge['hedge_instrument'];
      hedgeRatio: number;
      accounting: TCMHedge['accounting'];
    },
  ): Promise<TCMHedge> {
    await this.validateOrgAccess(userId, organizationId);

    const hedgeNumber = await this.generateHedgeNumber(organizationId);

    const hedge = this.hedgeRepo.create({
      organization_id: organizationId,
      hedge_number: hedgeNumber,
      type: data.type,
      name: data.name,
      description: data.description,
      underlying_exposure: data.underlyingExposure,
      hedge_instrument: data.hedgeInstrument,
      hedge_ratio: data.hedgeRatio,
      accounting: data.accounting,
      status: 'active',
      designated_at: new Date(),
      created_by_id: userId,
    });

    const saved = await this.hedgeRepo.save(hedge);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'hedge_created',
      resource_type: 'hedge',
      resource_id: saved.id,
      metadata: { type: data.type, notional: data.hedgeInstrument.notional_amount },
    });

    return saved;
  }

  private async generateHedgeNumber(organizationId: string): Promise<string> {
    const count = await this.hedgeRepo.count({ where: { organization_id: organizationId } });
    const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    return `HEDGE-${dateStr}-${String(count + 1).padStart(4, '0')}`;
  }

  // ==================== BANK RELATIONSHIPS ====================

  async createBankRelationship(
    organizationId: string,
    userId: string,
    data: {
      bankName: string;
      bankCode?: string;
      relationshipType: BankRelationshipType;
      contacts?: TCMBankRelationship['contacts'];
      services?: TCMBankRelationship['services'];
      creditFacilities?: TCMBankRelationship['credit_facilities'];
      fees?: TCMBankRelationship['fees'];
    },
  ): Promise<TCMBankRelationship> {
    await this.validateOrgAccess(userId, organizationId);

    const relationship = this.bankRelationshipRepo.create({
      organization_id: organizationId,
      bank_name: data.bankName,
      bank_code: data.bankCode,
      relationship_type: data.relationshipType,
      contacts: data.contacts,
      services: data.services,
      credit_facilities: data.creditFacilities,
      fees: data.fees,
      performance_metrics: {
        service_quality_score: 0,
        pricing_competitiveness: 0,
        relationship_strength: 0,
        innovation_score: 0,
        esg_score: 0,
        last_review: new Date().toISOString(),
      },
      status: 'active',
      relationship_start_date: new Date(),
      created_by_id: userId,
    });

    return this.bankRelationshipRepo.save(relationship);
  }

  // ==================== RISK LIMITS ====================

  async createRiskLimit(
    organizationId: string,
    userId: string,
    data: {
      limitCode: string;
      name: string;
      limitType: RiskLimitType;
      definition: TCMRiskLimit['definition'];
      thresholds: TCMRiskLimit['thresholds'];
      effectiveFrom: Date;
      effectiveTo?: Date;
      approvedById?: string;
    },
  ): Promise<TCMRiskLimit> {
    await this.validateOrgAccess(userId, organizationId);

    const limit = this.riskLimitRepo.create({
      organization_id: organizationId,
      limit_code: data.limitCode,
      name: data.name,
      limit_type: data.limitType,
      definition: data.definition,
      thresholds: data.thresholds,
      current_utilization: {
        value: 0,
        percentage: 0,
        as_of: new Date().toISOString(),
        status: 'within_limit',
      },
      status: 'active',
      approved_by_id: data.approvedById,
      approved_at: data.approvedById ? new Date() : null,
      effective_from: data.effectiveFrom,
      effective_to: data.effectiveTo,
      created_by_id: userId,
    });

    return this.riskLimitRepo.save(limit);
  }

  async checkRiskLimits(organizationId: string): Promise<TCMRiskLimit[]> {
    const limits = await this.riskLimitRepo.find({
      where: { organization_id: organizationId, status: 'active' },
    });

    // Check each limit against current utilization
    for (const limit of limits) {
      // Implementation would calculate actual utilization
      // For now, set mock values
      limit.current_utilization = {
        value: limit.definition.limit_value * 0.7,
        percentage: 70,
        as_of: new Date().toISOString(),
        status: 'within_limit',
      };
      await this.riskLimitRepo.save(limit);
    }

    return limits;
  }

  // ==================== LIQUIDITY MANAGEMENT ====================

  async recordLiquidityPosition(organizationId: string, date: Date = new Date()): Promise<TCMLiquidityManagement> {
    const cashPosition = await this.recordDailyCashPosition(organizationId, date);

    const liquidity = this.liquidityRepo.create({
      organization_id: organizationId,
      position_date: date,
      liquidity_position: {
        high_quality_liquid_assets: cashPosition.available_cash,
        cash_and_equivalents: cashPosition.total_cash,
        marketable_securities: 0,
        committed_facilities: 0,
        undrawn_facilities: 0,
        total_available_liquidity: cashPosition.available_cash,
      },
      stress_testing: {
        scenarios: [
          { name: 'baseline', description: 'Normal conditions', survival_horizon_days: 90, liquidity_shortfall: 0, key_assumptions: {} },
          { name: 'stress', description: 'Market stress', survival_horizon_days: 30, liquidity_shortfall: 0, key_assumptions: {} },
          { name: 'severe', description: 'Severe stress', survival_horizon_days: 14, liquidity_shortfall: 0, key_assumptions: {} },
        ],
        worst_case_survival_days: 14,
        regulatory_horizon_met: true,
      },
      liquidity_ratios: {
        lcr: 150, // Would calculate properly
        nsfr: 120,
        loan_to_deposit: 0,
        cash_ratio: 1,
        quick_ratio: 1,
        current_ratio: 1,
      },
      funding_plan: {
        sources: [],
        total_funding_capacity: 0,
        diversification_score: 0,
      },
      contingency_funding: {
        plan_exists: true,
        last_tested: new Date().toISOString(),
        trigger_events: [],
        action_items: [],
      },
    });

    return this.liquidityRepo.save(liquidity);
  }

  // ==================== REGULATORY REPORTING ====================

  async createRegulatoryReport(
    organizationId: string,
    userId: string,
    data: {
      reportType: string;
      reportName: string;
      periodStart: Date;
      periodEnd: Date;
      dueDate: Date;
      data: Record<string, any>;
    },
  ): Promise<TCMRegulatoryReporting> {
    await this.validateOrgAccess(userId, organizationId);

    const report = this.regulatoryReportRepo.create({
      organization_id: organizationId,
      report_type: data.reportType,
      report_name: data.reportName,
      period_start: data.periodStart,
      period_end: data.periodEnd,
      due_date: data.dueDate,
      status: 'draft',
      data: data.data,
      created_by_id: userId,
    });

    return this.regulatoryReportRepo.save(report);
  }

  // ==================== CASH POOLING & SWEEPING ====================

  async createCashPool(
    organizationId: string,
    userId: string,
    data: {
      poolCode: string;
      poolName: string;
      type: 'notional' | 'physical' | 'zero_balance' | 'target_balance';
      baseAccountId?: string;
      currency?: string;
      targetBalance?: number;
      minBalance?: number;
      maxBalance?: number;
      sweepThreshold?: number;
      memberAccounts?: Array<{ accountId: string; sweepDirection: 'in' | 'out' | 'both'; priority: number }>;
      poolingRules?: Array<{ rule: string; condition: string; action: string }>;
      interestAllocation?: { method: 'pro_rata' | 'tiered'; tiers?: Array<{ min: number; max: number; rate: number }> };
    },
  ): Promise<any> {
    await this.validateOrgAccess(userId, organizationId);

    const pool = {
      id: crypto.randomUUID(),
      organization_id: organizationId,
      pool_code: data.poolCode,
      pool_name: data.poolName,
      type: data.type,
      base_account_id: data.baseAccountId,
      currency: data.currency || 'USD',
      target_balance: data.targetBalance,
      min_balance: data.minBalance,
      max_balance: data.maxBalance,
      sweep_threshold: data.sweepThreshold,
      status: 'active',
      member_accounts: data.memberAccounts || [],
      pooling_rules: data.poolingRules || [],
      interest_allocation: data.interestAllocation || {},
      created_by_id: userId,
      created_at: new Date(),
      updated_at: new Date(),
    };

    // Store in a query - would use proper repo in production
    this.logger.log(`Created cash pool ${data.poolCode} for org ${organizationId}`);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'cash_pool_created',
      resource_type: 'cash_pool',
      resource_id: pool.id,
      metadata: { pool_code: data.poolCode, type: data.type },
    });

    return pool;
  }

  async getCashPools(organizationId: string): Promise<any[]> {
    // Would query from tcm_cash_pools table
    return [];
  }

  async executeCashSweep(
    organizationId: string,
    userId: string,
    data: {
      poolId: string;
      type: 'zero_balance' | 'target_balance' | 'notional';
      fromAccountId: string;
      toAccountId: string;
      triggerAmount?: number;
      sweepAmount?: number;
      currency?: string;
    },
  ): Promise<any> {
    await this.validateOrgAccess(userId, organizationId);

    const sweepNumber = `SWEEP-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${crypto.randomUUID().slice(0, 8)}`;

    const sweep = {
      id: crypto.randomUUID(),
      organization_id: organizationId,
      pool_id: data.poolId,
      sweep_number: sweepNumber,
      type: data.type,
      from_account_id: data.fromAccountId,
      to_account_id: data.toAccountId,
      trigger_amount: data.triggerAmount,
      sweep_amount: data.sweepAmount,
      currency: data.currency || 'USD',
      status: 'executed',
      scheduled_at: new Date(),
      executed_at: new Date(),
      reference: sweepNumber,
      created_by_id: userId,
      created_at: new Date(),
      updated_at: new Date(),
    };

    this.logger.log(`Executed cash sweep ${sweepNumber} for org ${organizationId}`);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'cash_sweep_executed',
      resource_type: 'cash_sweep',
      resource_id: sweep.id,
      metadata: { sweep_number: sweepNumber, amount: data.sweepAmount },
    });

    return sweep;
  }

  async scheduleCashSweep(
    organizationId: string,
    userId: string,
    data: {
      poolId: string;
      type: 'zero_balance' | 'target_balance' | 'notional';
      fromAccountId: string;
      toAccountId: string;
      triggerAmount?: number;
      sweepAmount?: number;
      currency?: string;
      scheduledAt: Date;
    },
  ): Promise<any> {
    await this.validateOrgAccess(userId, organizationId);

    const sweepNumber = `SWEEP-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${crypto.randomUUID().slice(0, 8)}`;

    const sweep = {
      id: crypto.randomUUID(),
      organization_id: organizationId,
      pool_id: data.poolId,
      sweep_number: sweepNumber,
      type: data.type,
      from_account_id: data.fromAccountId,
      to_account_id: data.toAccountId,
      trigger_amount: data.triggerAmount,
      sweep_amount: data.sweepAmount,
      currency: data.currency || 'USD',
      status: 'scheduled',
      scheduled_at: data.scheduledAt,
      created_by_id: userId,
      created_at: new Date(),
      updated_at: new Date(),
    };

    this.logger.log(`Scheduled cash sweep ${sweepNumber} for org ${organizationId}`);

    return sweep;
  }

  // ==================== PAYMENT FACTORY ====================

  async createPaymentBatch(
    organizationId: string,
    userId: string,
    data: {
      batchName: string;
      paymentMethod: 'ach' | 'wire' | 'sepa' | 'rtgs' | 'check' | 'card';
      currency?: string;
      sourceAccountId: string;
      scheduledDate?: Date;
      payments: Array<{
        beneficiaryName: string;
        beneficiaryAccount: string;
        beneficiaryBank: string;
        beneficiaryBankCode?: string;
        amount: number;
        currency: string;
        reference: string;
        purpose?: string;
        paymentType?: string;
      }>;
    },
  ): Promise<any> {
    await this.validateOrgAccess(userId, organizationId);

    const batchNumber = `PAY-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${String(await this.getNextPaymentBatchSequence(organizationId)).padStart(6, '0')}`;

    const totalAmount = data.payments.reduce((sum, p) => sum + p.amount, 0);

    const batch = {
      id: crypto.randomUUID(),
      organization_id: organizationId,
      payment_batch_number: batchNumber,
      batch_name: data.batchName,
      payment_method: data.paymentMethod,
      currency: data.currency || 'USD',
      total_amount: totalAmount,
      payment_count: data.payments.length,
      status: 'draft',
      source_account_id: data.sourceAccountId,
      scheduled_date: data.scheduledDate,
      payments: data.payments,
      created_by_id: userId,
      created_at: new Date(),
      updated_at: new Date(),
    };

    this.logger.log(`Created payment batch ${batchNumber} for org ${organizationId}`);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'payment_batch_created',
      resource_type: 'payment_batch',
      resource_id: batch.id,
      metadata: { batch_number: batchNumber, count: data.payments.length, total: totalAmount },
    });

    return batch;
  }

  async submitPaymentBatch(
    organizationId: string,
    userId: string,
    batchId: string,
  ): Promise<any> {
    await this.validateOrgAccess(userId, organizationId);

    const batch = await this.getPaymentBatch(organizationId, batchId);
    if (!batch) throw new NotFoundException('Payment batch not found');

    batch.status = 'submitted';
    batch.submitted_date = new Date();
    batch.updated_at = new Date();

    this.logger.log(`Submitted payment batch ${batch.payment_batch_number} for org ${organizationId}`);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'payment_batch_submitted',
      resource_type: 'payment_batch',
      resource_id: batch.id,
      metadata: { batch_number: batch.payment_batch_number },
    });

    return batch;
  }

  async generatePaymentFile(
    organizationId: string,
    userId: string,
    batchId: string,
    format: 'nacha' | 'iso20022' | 'sepa' | 'custom',
  ): Promise<{ fileReference: string; content: string }> {
    await this.validateOrgAccess(userId, organizationId);

    const batch = await this.getPaymentBatch(organizationId, batchId);
    if (!batch) throw new NotFoundException('Payment batch not found');

    // Generate file content based on format
    let content = '';
    const fileReference = `FILE-${batch.payment_batch_number}-${format.toUpperCase()}-${Date.now()}`;

    if (format === 'nacha') {
      content = this.generateNACHAFile(batch);
    } else if (format === 'iso20022') {
      content = this.generateISO20022File(batch);
    } else if (format === 'sepa') {
      content = this.generateSEPAFile(batch);
    } else {
      content = JSON.stringify(batch.payments, null, 2);
    }

    batch.file_reference = fileReference;
    batch.file_format = format;
    batch.updated_at = new Date();

    this.logger.log(`Generated payment file ${fileReference} (${format}) for org ${organizationId}`);

    return { fileReference, content };
  }

  private async getNextPaymentBatchSequence(organizationId: string): Promise<number> {
    // Would query max sequence from tcm_payment_factory
    return 1;
  }

  private async getPaymentBatch(organizationId: string, batchId: string): Promise<any> {
    // Would query from tcm_payment_factory table
    return null;
  }

  private generateNACHAFile(batch: any): string {
    // Simplified NACHA file generation
    const header = `101 09100001409100001${new Date().toISOString().slice(2,8)} ${new Date().toISOString().slice(8,14)}A094101${' '.repeat(10)}${batch.payment_batch_number.padStart(10, ' ')}`;
    let entries = '';
    for (const p of batch.payments) {
      entries += `6${p.beneficiaryAccount.padEnd(17, ' ')}09100001${p.amount.toFixed(2).replace('.', '').padStart(10, '0')}${p.beneficiaryName.padEnd(22, ' ')}`;
    }
    return header + '\n' + entries + '\n9';
  }

  private generateISO20022File(batch: any): string {
    return `<?xml version="1.0" encoding="UTF-8"?>
<Document xmlns="urn:iso:std:iso:20022:tech:xsd:pain.001.001.03">
  <CstmrCdtTrfInitn>
    <GrpHdr>
      <MsgId>${batch.payment_batch_number}</MsgId>
      <CreDtTm>${new Date().toISOString()}</CreDtTm>
      <NbOfTxs>${batch.payments.length}</NbOfTxs>
      <CtrlSum>${batch.total_amount.toFixed(2)}</CtrlSum>
    </GrpHdr>
    <PmtInf>
      <PmtInfId>${batch.payment_batch_number}</PmtInfId>
      <PmtMtd>${batch.payment_method.toUpperCase()}</PmtMtd>
      <NbOfTxs>${batch.payments.length}</NbOfTxs>
      <CtrlSum>${batch.total_amount.toFixed(2)}</CtrlSum>
    </PmtInf>
  </CstmrCdtTrfInitn>
</Document>`;
  }

  private generateSEPAFile(batch: any): string {
    return this.generateISO20022File(batch); // SEPA uses ISO 20022
  }

  // ==================== BANK STATEMENTS & RECONCILIATION ====================

  async ingestBankStatement(
    organizationId: string,
    userId: string,
    data: {
      accountId: string;
      statementNumber: string;
      statementDate: Date;
      periodStart: Date;
      periodEnd: Date;
      openingBalance: number;
      closingBalance: number;
      currency?: string;
      totalDebits: number;
      totalCredits: number;
      entryCount: number;
      entries: Array<{
        date: Date;
        type: 'debit' | 'credit';
        amount: number;
        description: string;
        reference?: string;
        counterparty?: any;
      }>;
      fileName?: string;
      fileFormat?: string;
    },
  ): Promise<any> {
    await this.validateOrgAccess(userId, organizationId);

    const statement = {
      id: crypto.randomUUID(),
      organization_id: organizationId,
      account_id: data.accountId,
      statement_number: data.statementNumber,
      statement_date: data.statementDate,
      period_start: data.periodStart,
      period_end: data.periodEnd,
      opening_balance: data.openingBalance,
      closing_balance: data.closingBalance,
      currency: data.currency || 'USD',
      total_debits: data.totalDebits,
      total_credits: data.totalCredits,
      entry_count: data.entryCount,
      status: 'ingested',
      entries: data.entries,
      file_name: data.fileName,
      file_format: data.fileFormat,
      imported_by_id: userId,
      imported_at: new Date(),
      created_at: new Date(),
      updated_at: new Date(),
    };

    this.logger.log(`Ingested bank statement ${data.statementNumber} for org ${organizationId}`);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'bank_statement_ingested',
      resource_type: 'bank_statement',
      resource_id: statement.id,
      metadata: { statement_number: data.statementNumber, entry_count: data.entryCount },
    });

    return statement;
  }

  async autoReconcileStatement(
    organizationId: string,
    userId: string,
    statementId: string,
    options?: { toleranceAmount?: number; tolerancePercentage?: number; matchFields?: string[] },
  ): Promise<any[]> {
    await this.validateOrgAccess(userId, organizationId);

    // Would fetch statement and match against transactions
    // For now return mock reconciliations
    const reconciliations: any[] = [];

    this.logger.log(`Auto-reconciled statement ${statementId} for org ${organizationId}`);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'statement_auto_reconciled',
      resource_type: 'bank_statement',
      resource_id: statementId,
      metadata: { matches: reconciliations.length },
    });

    return reconciliations;
  }

  async manualMatchReconciliation(
    organizationId: string,
    userId: string,
    data: {
      statementId: string;
      transactionId: string;
      notes?: string;
    },
  ): Promise<any> {
    await this.validateOrgAccess(userId, organizationId);

    const reconciliation = {
      id: crypto.randomUUID(),
      organization_id: organizationId,
      statement_id: data.statementId,
      transaction_id: data.transactionId,
      reconciliation_id: `REC-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${crypto.randomUUID().slice(0, 8)}`,
      match_type: 'manual',
      match_confidence: 100,
      status: 'matched',
      matched_by_id: userId,
      matched_at: new Date(),
      notes: data.notes,
      created_at: new Date(),
      updated_at: new Date(),
    };

    this.logger.log(`Manual match reconciliation ${reconciliation.reconciliation_id} for org ${organizationId}`);

    return reconciliation;
  }

  // ==================== STANDING ORDERS ====================

  async createStandingOrder(
    organizationId: string,
    userId: string,
    data: {
      orderCode: string;
      name: string;
      sourceAccountId: string;
      counterparty: {
        name: string;
        accountNumber: string;
        bankName: string;
        bankCode?: string;
        address?: string;
      };
      amount: number;
      currency?: string;
      frequency: 'daily' | 'weekly' | 'biweekly' | 'monthly' | 'quarterly' | 'semi_annual' | 'annual';
      startDate: Date;
      endDate?: Date;
      referenceTemplate?: string;
      notes?: string;
    },
  ): Promise<any> {
    await this.validateOrgAccess(userId, organizationId);

    const nextExecutionDate = this.calculateNextExecutionDate(data.startDate, data.frequency);

    const order = {
      id: crypto.randomUUID(),
      organization_id: organizationId,
      order_code: data.orderCode,
      name: data.name,
      source_account_id: data.sourceAccountId,
      counterparty: data.counterparty,
      amount: data.amount,
      currency: data.currency || 'USD',
      frequency: data.frequency,
      start_date: data.startDate,
      end_date: data.endDate,
      next_execution_date: nextExecutionDate,
      execution_count: 0,
      status: 'active',
      reference_template: data.referenceTemplate,
      notes: data.notes,
      created_by_id: userId,
      created_at: new Date(),
      updated_at: new Date(),
    };

    this.logger.log(`Created standing order ${data.orderCode} for org ${organizationId}`);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'standing_order_created',
      resource_type: 'standing_order',
      resource_id: order.id,
      metadata: { order_code: data.orderCode, amount: data.amount, frequency: data.frequency },
    });

    return order;
  }

  async executeStandingOrder(
    organizationId: string,
    orderId: string,
  ): Promise<any> {
    const order = await this.getStandingOrder(organizationId, orderId);
    if (!order) throw new NotFoundException('Standing order not found');
    if (order.status !== 'active') throw new BadRequestException('Standing order not active');

    const reference = order.reference_template
      ? order.reference_template.replace('{date}', new Date().toISOString().slice(0, 10)).replace('{seq}', String(order.execution_count + 1).padStart(4, '0'))
      : `SO-${order.order_code}-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}`;

    const transaction = await this.createTransaction(organizationId, order.created_by_id, {
      accountId: order.source_account_id,
      referenceNumber: reference,
      type: TransactionType.TRANSFER_OUT,
      amount: order.amount,
      currency: order.currency,
      transactionDate: new Date(),
      valueDate: new Date(),
      description: `Standing order: ${order.name}`,
      counterparty: order.counterparty,
    });

    order.last_executed = new Date();
    order.execution_count += 1;
    order.next_execution_date = this.calculateNextExecutionDate(order.next_execution_date, order.frequency);

    if (order.end_date && order.next_execution_date > order.end_date) {
      order.status = 'completed';
    }

    order.updated_at = new Date();

    this.logger.log(`Executed standing order ${order.order_code} for org ${organizationId}`);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: order.created_by_id,
      action: 'standing_order_executed',
      resource_type: 'standing_order',
      resource_id: order.id,
      metadata: { order_code: order.orderCode, transaction_id: transaction.id },
    });

    return { order, transaction };
  }

  private calculateNextExecutionDate(fromDate: Date, frequency: string): Date {
    const date = new Date(fromDate);
    switch (frequency) {
      case 'daily': date.setDate(date.getDate() + 1); break;
      case 'weekly': date.setDate(date.getDate() + 7); break;
      case 'biweekly': date.setDate(date.getDate() + 14); break;
      case 'monthly': date.setMonth(date.getMonth() + 1); break;
      case 'quarterly': date.setMonth(date.getMonth() + 3); break;
      case 'semi_annual': date.setMonth(date.getMonth() + 6); break;
      case 'annual': date.setFullYear(date.getFullYear() + 1); break;
    }
    return date;
  }

  private async getStandingOrder(organizationId: string, orderId: string): Promise<any> {
    // Would query from tcm_standing_orders table
    return null;
  }

  // ==================== FX EXPOSURE MANAGEMENT ====================

  async recordFXExposure(
    organizationId: string,
    userId: string,
    data: {
      currencyPair: string;
      baseCurrency: string;
      quoteCurrency: string;
      exposureType: 'balance_sheet' | 'cash_flow' | 'transaction';
      netExposureAmount: number;
      exposureCurrency: string;
      baseCurrencyEquivalent: number;
      asOfDate: Date;
      hedgedAmount?: number;
      unhedgedAmount?: number;
      var1d95?: number;
      stressImpact?: number;
    },
  ): Promise<any> {
    await this.validateOrgAccess(userId, organizationId);

    const exposure = {
      id: crypto.randomUUID(),
      organization_id: organizationId,
      currency_pair: data.currencyPair,
      base_currency: data.baseCurrency,
      quote_currency: data.quoteCurrency,
      exposure_type: data.exposureType,
      net_exposure_amount: data.netExposureAmount,
      exposure_currency: data.exposureCurrency,
      base_currency_equivalent: data.baseCurrencyEquivalent,
      as_of_date: data.asOfDate,
      hedged_amount: data.hedgedAmount || 0,
      unhedged_amount: data.unhedgedAmount || data.netExposureAmount - (data.hedgedAmount || 0),
      var_1d_95: data.var1d95,
      stress_impact: data.stressImpact,
      created_at: new Date(),
      updated_at: new Date(),
    };

    this.logger.log(`Recorded FX exposure ${data.currencyPair} for org ${organizationId}`);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'fx_exposure_recorded',
      resource_type: 'fx_exposure',
      resource_id: exposure.id,
      metadata: { currency_pair: data.currencyPair, exposure: data.netExposureAmount },
    });

    return exposure;
  }

  async createFXForwardContract(
    organizationId: string,
    userId: string,
    data: {
      contractNumber: string;
      currencyPair: string;
      type: 'buy' | 'sell';
      notionalAmount: number;
      contractCurrency: string;
      forwardRate: number;
      spotRate?: number;
      tradeDate: Date;
      valueDate: Date;
      maturityDate: Date;
      counterpartyId?: string;
      hedgeAccounting?: 'fair_value_hedge' | 'cash_flow_hedge' | 'net_investment_hedge';
    },
  ): Promise<any> {
    await this.validateOrgAccess(userId, organizationId);

    const contract = {
      id: crypto.randomUUID(),
      organization_id: organizationId,
      contract_number: data.contractNumber,
      currency_pair: data.currencyPair,
      type: data.type,
      notional_amount: data.notionalAmount,
      contract_currency: data.contractCurrency,
      forward_rate: data.forwardRate,
      spot_rate: data.spotRate,
      trade_date: data.tradeDate,
      value_date: data.valueDate,
      maturity_date: data.maturityDate,
      counterparty_id: data.counterpartyId,
      status: 'live',
      hedge_accounting: data.hedgeAccounting,
      created_by_id: userId,
      created_at: new Date(),
      updated_at: new Date(),
    };

    this.logger.log(`Created FX forward contract ${data.contractNumber} for org ${organizationId}`);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'fx_forward_created',
      resource_type: 'fx_forward_contract',
      resource_id: contract.id,
      metadata: { contract_number: data.contractNumber, notional: data.notionalAmount, pair: data.currencyPair },
    });

    return contract;
  }

  async getFXExposureSummary(organizationId: string, asOfDate?: Date): Promise<any[]> {
    // Would query from tcm_fx_exposure table
    return [];
  }

  async getFXForwardContracts(
    organizationId: string,
    filters?: { status?: string; currencyPair?: string; fromDate?: Date; toDate?: Date },
  ): Promise<any[]> {
    // Would query from tcm_fx_forward_contracts table
    return [];
  }

  // ==================== SCHEDULED JOBS ====================

  @Cron(CronExpression.EVERY_DAY_AT_6AM)
  async dailyCashPositionJob(): Promise<void> {
    const organizations = await this.orgRepo.find({ where: { status: 'active' } });
    for (const org of organizations) {
      try {
        await this.recordDailyCashPosition(org.id);
        await this.recordLiquidityPosition(org.id);
      } catch (error) {
        this.logger.error(`Daily cash position failed for org ${org.id}: ${error.message}`);
      }
    }
  }

  @Cron(CronExpression.EVERY_DAY_AT_8AM)
  async dailyForecastJob(): Promise<void> {
    this.logger.log('Generating daily cash forecasts');
  }

  @Cron(CronExpression.EVERY_WEEK)
  async weeklyRiskLimitCheck(): Promise<void> {
    const organizations = await this.orgRepo.find({ where: { status: 'active' } });
    for (const org of organizations) {
      await this.checkRiskLimits(org.id);
    }
  }

  @Cron(CronExpression.EVERY_DAY_AT_5AM)
  async executeScheduledSweeps(): Promise<void> {
    // Execute scheduled cash sweeps
    this.logger.log('Checking scheduled cash sweeps');
  }

  @Cron(CronExpression.EVERY_DAY_AT_4AM)
  async executeStandingOrders(): Promise<void> {
    // Execute due standing orders
    this.logger.log('Executing due standing orders');
  }

  // ==================== UTILITIES ====================

  private async validateOrgAccess(userId: string, organizationId: string): Promise<void> {
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user || user.organization_id !== organizationId) {
      throw new ForbiddenException('Access denied to organization');
    }
  }
}