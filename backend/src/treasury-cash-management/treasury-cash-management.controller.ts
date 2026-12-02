import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';

import { TreasuryCashManagementService } from './treasury-cash-management.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { User } from '../iam/entities/user.entity';

import {
  AccountType,
  AccountStatus,
  TransactionType,
  TransactionStatus,
  ForecastMethod,
  ForecastHorizon,
  InvestmentType,
  HedgeType,
  BankRelationshipType,
  RiskLimitType,
} from './entities';

@ApiTags('Treasury & Cash Management')
@ApiBearerAuth()
@Controller('api/v1/private/treasury')
@UseGuards(JwtAuthGuard, RolesGuard)
export class TreasuryCashManagementController {
  constructor(private readonly service: TreasuryCashManagementService) {}

  // ==================== BANK ACCOUNTS ====================

  @Post('bank-accounts')
  @Roles('owner', 'admin', 'finance_manager', 'treasury_manager')
  @ApiOperation({ summary: 'Create bank account' })
  async createBankAccount(
    @CurrentUser() user: User,
    @Body()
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
      accountDetails?: any;
      signatories?: any;
      integration?: any;
      reconciliation?: any;
      limits?: any;
    },
  ) {
    return this.service.createBankAccount(user.organization_id, user.id, data);
  }

  @Get('bank-accounts')
  @Roles('owner', 'admin', 'finance_manager', 'finance_viewer', 'treasury_manager', 'treasury_viewer')
  @ApiOperation({ summary: 'List bank accounts' })
  async getBankAccounts(
    @CurrentUser() user: User,
    @Query('status') status?: AccountStatus,
    @Query('type') type?: AccountType,
    @Query('currency') currency?: string,
    @Query('bankName') bankName?: string,
  ) {
    return this.service.getBankAccounts(user.organization_id, { status, type, currency, bankName });
  }

  @Get('bank-accounts/:id')
  @Roles('owner', 'admin', 'finance_manager', 'finance_viewer', 'treasury_manager', 'treasury_viewer')
  @ApiOperation({ summary: 'Get bank account by ID' })
  async getBankAccountById(@CurrentUser() user: User, @Param('id') id: string) {
    return this.service.getBankAccountById(user.organization_id, id);
  }

  @Put('bank-accounts/:id/balances')
  @Roles('owner', 'admin', 'finance_manager', 'treasury_manager', 'system')
  @ApiOperation({ summary: 'Update bank account balances' })
  async updateBankAccountBalances(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body('balances') balances: any,
  ) {
    return this.service.updateBankAccountBalances(user.organization_id, id, balances);
  }

  // ==================== TRANSACTIONS ====================

  @Post('transactions')
  @Roles('owner', 'admin', 'finance_manager', 'treasury_manager')
  @ApiOperation({ summary: 'Create transaction' })
  async createTransaction(
    @CurrentUser() user: User,
    @Body()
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
      counterparty?: any;
      categorization?: any;
      relatedInvoiceId?: string;
      relatedPoId?: string;
      fees?: any;
      taxDetails?: any;
      approval?: any;
    },
  ) {
    return this.service.createTransaction(user.organization_id, user.id, data);
  }

  @Get('transactions')
  @Roles('owner', 'admin', 'finance_manager', 'finance_viewer', 'treasury_manager', 'treasury_viewer')
  @ApiOperation({ summary: 'List transactions' })
  async getTransactions(
    @CurrentUser() user: User,
    @Query('accountId') accountId?: string,
    @Query('type') type?: TransactionType,
    @Query('status') status?: TransactionStatus,
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
    @Query('referenceNumber') referenceNumber?: string,
  ) {
    return this.service.getTransactions(user.organization_id, {
      accountId,
      type,
      status,
      fromDate: fromDate ? new Date(fromDate) : undefined,
      toDate: toDate ? new Date(toDate) : undefined,
      referenceNumber,
    });
  }

  @Post('transactions/:id/process')
  @Roles('owner', 'admin', 'finance_manager', 'treasury_manager')
  @ApiOperation({ summary: 'Process transaction' })
  async processTransaction(@CurrentUser() user: User, @Param('id') id: string) {
    return this.service.processTransaction(user.organization_id, id, user.id);
  }

  // ==================== CASH FORECASTING ====================

  @Post('cash-forecasts')
  @Roles('owner', 'admin', 'finance_manager', 'treasury_manager')
  @ApiOperation({ summary: 'Create cash forecast' })
  async createCashForecast(
    @CurrentUser() user: User,
    @Body()
    data: {
      accountId?: string;
      periodStart: Date;
      periodEnd: Date;
      horizon: ForecastHorizon;
      method: ForecastMethod;
      modelConfig?: any;
      projections: any;
      assumptions?: any;
      scenarios?: any;
    },
  ) {
    return this.service.createCashForecast(user.organization_id, user.id, data);
  }

  @Get('cash-forecasts')
  @Roles('owner', 'admin', 'finance_manager', 'finance_viewer', 'treasury_manager', 'treasury_viewer')
  @ApiOperation({ summary: 'List cash forecasts' })
  async getCashForecasts(
    @CurrentUser() user: User,
    @Query('accountId') accountId?: string,
    @Query('horizon') horizon?: ForecastHorizon,
    @Query('method') method?: ForecastMethod,
    @Query('status') status?: string,
  ) {
    return this.service.getCashForecasts(user.organization_id, { accountId, horizon, method, status });
  }

  @Post('cash-forecasts/ml')
  @Roles('owner', 'admin', 'finance_manager', 'treasury_manager')
  @ApiOperation({ summary: 'Generate ML-based cash forecast' })
  async generateMLCashForecast(
    @CurrentUser() user: User,
    @Body()
    data: {
      accountId?: string;
      horizon: ForecastHorizon;
      lookbackDays: number;
    },
  ) {
    return this.service.generateMLCashForecast(user.organization_id, user.id, data);
  }

  // ==================== CASH POSITIONS ====================

  @Post('cash-positions/record')
  @Roles('owner', 'admin', 'finance_manager', 'treasury_manager', 'system')
  @ApiOperation({ summary: 'Record daily cash position' })
  @HttpCode(HttpStatus.OK)
  async recordDailyCashPosition(
    @CurrentUser() user: User,
    @Body('date') date?: string,
  ) {
    return this.service.recordDailyCashPosition(user.organization_id, date ? new Date(date) : new Date());
  }

  @Get('cash-positions')
  @Roles('owner', 'admin', 'finance_manager', 'finance_viewer', 'treasury_manager', 'treasury_viewer')
  @ApiOperation({ summary: 'Get cash positions' })
  async getCashPositions(
    @CurrentUser() user: User,
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
    @Query('currency') currency?: string,
  ) {
    return this.service.getCashPositions(user.organization_id, {
      fromDate: fromDate ? new Date(fromDate) : undefined,
      toDate: toDate ? new Date(toDate) : undefined,
      currency,
    });
  }

  // ==================== INVESTMENTS ====================

  @Post('investments')
  @Roles('owner', 'admin', 'finance_manager', 'treasury_manager')
  @ApiOperation({ summary: 'Create investment' })
  async createInvestment(
    @CurrentUser() user: User,
    @Body()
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
      creditRatings?: any;
      portfolioId?: string;
    },
  ) {
    return this.service.createInvestment(user.organization_id, user.id, data);
  }

  @Get('investments')
  @Roles('owner', 'admin', 'finance_manager', 'finance_viewer', 'treasury_manager', 'treasury_viewer')
  @ApiOperation({ summary: 'List investments' })
  async getInvestments(
    @CurrentUser() user: User,
    @Query('type') type?: InvestmentType,
    @Query('status') status?: string,
    @Query('portfolioId') portfolioId?: string,
    @Query('counterpartyId') counterpartyId?: string,
  ) {
    return this.service.getInvestments(user.organization_id, { type, status, portfolioId, counterpartyId });
  }

  // ==================== PORTFOLIOS ====================

  @Post('portfolios')
  @Roles('owner', 'admin', 'finance_manager', 'treasury_manager')
  @ApiOperation({ summary: 'Create portfolio' })
  async createPortfolio(
    @CurrentUser() user: User,
    @Body()
    data: {
      name: string;
      description?: string;
      investmentPolicy: any;
      managerId?: string;
    },
  ) {
    return this.service.createPortfolio(user.organization_id, user.id, data);
  }

  @Get('portfolios')
  @Roles('owner', 'admin', 'finance_manager', 'finance_viewer', 'treasury_manager', 'treasury_viewer')
  @ApiOperation({ summary: 'List portfolios' })
  async getPortfolios(@CurrentUser() user: User) {
    // Implementation would query portfolios
    return [];
  }

  // ==================== HEDGES ====================

  @Post('hedges')
  @Roles('owner', 'admin', 'finance_manager', 'treasury_manager')
  @ApiOperation({ summary: 'Create hedge' })
  async createHedge(
    @CurrentUser() user: User,
    @Body()
    data: {
      type: HedgeType;
      name: string;
      description?: string;
      underlyingExposure: any;
      hedgeInstrument: any;
      hedgeRatio: number;
      accounting: any;
    },
  ) {
    return this.service.createHedge(user.organization_id, user.id, data);
  }

  @Get('hedges')
  @Roles('owner', 'admin', 'finance_manager', 'finance_viewer', 'treasury_manager', 'treasury_viewer')
  @ApiOperation({ summary: 'List hedges' })
  async getHedges(@CurrentUser() user: User) {
    // Implementation would query hedges
    return [];
  }

  // ==================== BANK RELATIONSHIPS ====================

  @Post('bank-relationships')
  @Roles('owner', 'admin', 'finance_manager', 'treasury_manager')
  @ApiOperation({ summary: 'Create bank relationship' })
  async createBankRelationship(
    @CurrentUser() user: User,
    @Body()
    data: {
      bankName: string;
      bankCode?: string;
      relationshipType: BankRelationshipType;
      contacts?: any;
      services?: any;
      creditFacilities?: any;
      fees?: any;
    },
  ) {
    return this.service.createBankRelationship(user.organization_id, user.id, data);
  }

  @Get('bank-relationships')
  @Roles('owner', 'admin', 'finance_manager', 'finance_viewer', 'treasury_manager', 'treasury_viewer')
  @ApiOperation({ summary: 'List bank relationships' })
  async getBankRelationships(@CurrentUser() user: User) {
    // Implementation would query bank relationships
    return [];
  }

  // ==================== RISK LIMITS ====================

  @Post('risk-limits')
  @Roles('owner', 'admin', 'finance_manager', 'treasury_manager', 'risk_manager')
  @ApiOperation({ summary: 'Create risk limit' })
  async createRiskLimit(
    @CurrentUser() user: User,
    @Body()
    data: {
      limitCode: string;
      name: string;
      limitType: RiskLimitType;
      definition: any;
      thresholds: any;
      effectiveFrom: Date;
      effectiveTo?: Date;
      approvedById?: string;
    },
  ) {
    return this.service.createRiskLimit(user.organization_id, user.id, data);
  }

  @Get('risk-limits')
  @Roles('owner', 'admin', 'finance_manager', 'finance_viewer', 'treasury_manager', 'treasury_viewer', 'risk_manager')
  @ApiOperation({ summary: 'List risk limits' })
  async getRiskLimits(@CurrentUser() user: User) {
    // Implementation would query risk limits
    return [];
  }

  @Post('risk-limits/check')
  @Roles('owner', 'admin', 'finance_manager', 'treasury_manager', 'risk_manager', 'system')
  @ApiOperation({ summary: 'Check risk limits' })
  @HttpCode(HttpStatus.OK)
  async checkRiskLimits(@CurrentUser() user: User) {
    return this.service.checkRiskLimits(user.organization_id);
  }

  // ==================== LIQUIDITY MANAGEMENT ====================

  @Post('liquidity/record')
  @Roles('owner', 'admin', 'finance_manager', 'treasury_manager', 'system')
  @ApiOperation({ summary: 'Record liquidity position' })
  @HttpCode(HttpStatus.OK)
  async recordLiquidityPosition(
    @CurrentUser() user: User,
    @Body('date') date?: string,
  ) {
    return this.service.recordLiquidityPosition(user.organization_id, date ? new Date(date) : new Date());
  }

  @Get('liquidity')
  @Roles('owner', 'admin', 'finance_manager', 'finance_viewer', 'treasury_manager', 'treasury_viewer')
  @ApiOperation({ summary: 'Get liquidity positions' })
  async getLiquidityPositions(@CurrentUser() user: User) {
    // Implementation would query liquidity positions
    return [];
  }

  // ==================== REGULATORY REPORTING ====================

  @Post('regulatory-reports')
  @Roles('owner', 'admin', 'finance_manager', 'treasury_manager', 'compliance_manager')
  @ApiOperation({ summary: 'Create regulatory report' })
  async createRegulatoryReport(
    @CurrentUser() user: User,
    @Body()
    data: {
      reportType: string;
      reportName: string;
      periodStart: Date;
      periodEnd: Date;
      dueDate: Date;
      data: any;
    },
  ) {
    return this.service.createRegulatoryReport(user.organization_id, user.id, data);
  }

  @Get('regulatory-reports')
  @Roles('owner', 'admin', 'finance_manager', 'finance_viewer', 'treasury_manager', 'treasury_viewer', 'compliance_manager')
  @ApiOperation({ summary: 'List regulatory reports' })
  async getRegulatoryReports(@CurrentUser() user: User) {
    // Implementation would query regulatory reports
    return [];
  }

  // ==================== CASH POOLING & SWEEPING ====================

  @Post('cash-pools')
  @Roles('owner', 'admin', 'finance_manager', 'treasury_manager')
  @ApiOperation({ summary: 'Create cash pool' })
  async createCashPool(
    @CurrentUser() user: User,
    @Body()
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
  ) {
    return this.service.createCashPool(user.organization_id, user.id, data);
  }

  @Get('cash-pools')
  @Roles('owner', 'admin', 'finance_manager', 'finance_viewer', 'treasury_manager', 'treasury_viewer')
  @ApiOperation({ summary: 'List cash pools' })
  async getCashPools(@CurrentUser() user: User) {
    return this.service.getCashPools(user.organization_id);
  }

  @Post('cash-sweeps/execute')
  @Roles('owner', 'admin', 'finance_manager', 'treasury_manager')
  @ApiOperation({ summary: 'Execute cash sweep' })
  async executeCashSweep(
    @CurrentUser() user: User,
    @Body()
    data: {
      poolId: string;
      type: 'zero_balance' | 'target_balance' | 'notional';
      fromAccountId: string;
      toAccountId: string;
      triggerAmount?: number;
      sweepAmount?: number;
      currency?: string;
    },
  ) {
    return this.service.executeCashSweep(user.organization_id, user.id, data);
  }

  @Post('cash-sweeps/schedule')
  @Roles('owner', 'admin', 'finance_manager', 'treasury_manager')
  @ApiOperation({ summary: 'Schedule cash sweep' })
  async scheduleCashSweep(
    @CurrentUser() user: User,
    @Body()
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
  ) {
    return this.service.scheduleCashSweep(user.organization_id, user.id, data);
  }

  // ==================== PAYMENT FACTORY ====================

  @Post('payment-batches')
  @Roles('owner', 'admin', 'finance_manager', 'treasury_manager')
  @ApiOperation({ summary: 'Create payment batch' })
  async createPaymentBatch(
    @CurrentUser() user: User,
    @Body()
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
  ) {
    return this.service.createPaymentBatch(user.organization_id, user.id, data);
  }

  @Post('payment-batches/:id/submit')
  @Roles('owner', 'admin', 'finance_manager', 'treasury_manager')
  @ApiOperation({ summary: 'Submit payment batch' })
  async submitPaymentBatch(@CurrentUser() user: User, @Param('id') batchId: string) {
    return this.service.submitPaymentBatch(user.organization_id, user.id, batchId);
  }

  @Post('payment-batches/:id/generate-file')
  @Roles('owner', 'admin', 'finance_manager', 'treasury_manager')
  @ApiOperation({ summary: 'Generate payment file (NACHA/ISO20022/SEPA)' })
  async generatePaymentFile(
    @CurrentUser() user: User,
    @Param('id') batchId: string,
    @Query('format') format: 'nacha' | 'iso20022' | 'sepa' | 'custom',
  ) {
    return this.service.generatePaymentFile(user.organization_id, user.id, batchId, format);
  }

  // ==================== BANK STATEMENTS & RECONCILIATION ====================

  @Post('bank-statements/ingest')
  @Roles('owner', 'admin', 'finance_manager', 'treasury_manager', 'system')
  @ApiOperation({ summary: 'Ingest bank statement' })
  async ingestBankStatement(
    @CurrentUser() user: User,
    @Body()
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
  ) {
    return this.service.ingestBankStatement(user.organization_id, user.id, data);
  }

  @Post('bank-statements/:id/auto-reconcile')
  @Roles('owner', 'admin', 'finance_manager', 'treasury_manager')
  @ApiOperation({ summary: 'Auto-reconcile bank statement' })
  async autoReconcileStatement(
    @CurrentUser() user: User,
    @Param('id') statementId: string,
    @Body() options?: { toleranceAmount?: number; tolerancePercentage?: number; matchFields?: string[] },
  ) {
    return this.service.autoReconcileStatement(user.organization_id, user.id, statementId, options);
  }

  @Post('reconciliations/manual-match')
  @Roles('owner', 'admin', 'finance_manager', 'treasury_manager')
  @ApiOperation({ summary: 'Manual match reconciliation' })
  async manualMatchReconciliation(
    @CurrentUser() user: User,
    @Body()
    data: {
      statementId: string;
      transactionId: string;
      notes?: string;
    },
  ) {
    return this.service.manualMatchReconciliation(user.organization_id, user.id, data);
  }

  // ==================== STANDING ORDERS ====================

  @Post('standing-orders')
  @Roles('owner', 'admin', 'finance_manager', 'treasury_manager')
  @ApiOperation({ summary: 'Create standing order' })
  async createStandingOrder(
    @CurrentUser() user: User,
    @Body()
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
  ) {
    return this.service.createStandingOrder(user.organization_id, user.id, data);
  }

  @Post('standing-orders/:id/execute')
  @Roles('owner', 'admin', 'finance_manager', 'treasury_manager', 'system')
  @ApiOperation({ summary: 'Execute standing order' })
  @HttpCode(HttpStatus.OK)
  async executeStandingOrder(@CurrentUser() user: User, @Param('id') orderId: string) {
    return this.service.executeStandingOrder(user.organization_id, orderId);
  }

  // ==================== FX EXPOSURE MANAGEMENT ====================

  @Post('fx/exposure')
  @Roles('owner', 'admin', 'finance_manager', 'treasury_manager', 'risk_manager')
  @ApiOperation({ summary: 'Record FX exposure' })
  async recordFXExposure(
    @CurrentUser() user: User,
    @Body()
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
  ) {
    return this.service.recordFXExposure(user.organization_id, user.id, data);
  }

  @Post('fx/forwards')
  @Roles('owner', 'admin', 'finance_manager', 'treasury_manager')
  @ApiOperation({ summary: 'Create FX forward contract' })
  async createFXForwardContract(
    @CurrentUser() user: User,
    @Body()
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
  ) {
    return this.service.createFXForwardContract(user.organization_id, user.id, data);
  }

  @Get('fx/exposure-summary')
  @Roles('owner', 'admin', 'finance_manager', 'finance_viewer', 'treasury_manager', 'treasury_viewer', 'risk_manager')
  @ApiOperation({ summary: 'Get FX exposure summary' })
  async getFXExposureSummary(
    @CurrentUser() user: User,
    @Query('asOfDate') asOfDate?: string,
  ) {
    return this.service.getFXExposureSummary(user.organization_id, asOfDate ? new Date(asOfDate) : undefined);
  }

  @Get('fx/forwards')
  @Roles('owner', 'admin', 'finance_manager', 'finance_viewer', 'treasury_manager', 'treasury_viewer')
  @ApiOperation({ summary: 'List FX forward contracts' })
  async getFXForwardContracts(
    @CurrentUser() user: User,
    @Query('status') status?: string,
    @Query('currencyPair') currencyPair?: string,
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
  ) {
    return this.service.getFXForwardContracts(user.organization_id, { status, currencyPair, fromDate: fromDate ? new Date(fromDate) : undefined, toDate: toDate ? new Date(toDate) : undefined });
  }
}