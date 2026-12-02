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
import { CurrentUser, CurrentOrg } from '../../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';
import { FinancialManagementService } from '../services/financial-management.service';
import {
  AccountType,
  AccountSubType,
  TransactionType,
  TransactionStatus,
  InvoiceStatus,
  BillStatus,
  PaymentMethod,
  TaxType,
  TaxJurisdiction,
  ReportingPeriod,
  FinancialReportType,
  FMChartOfAccount,
  FMJournalEntry,
  FMInvoice,
  FMBill,
  FMPayment,
  FMInvoiceCreditNote,
  FMTaxCode,
  FMTaxReturn,
  FMBudget,
  FMFinancialReport,
} from '../entities/financial-management.entity';
import { User } from '../../iam/entities/user.entity';
import { Organization } from '../../iam/entities/organization.entity';

@ApiTags('Financial Management')
@ApiBearerAuth()
@Controller('api/v1/private/financial-management')
@UseGuards(JwtAuthGuard, RolesGuard)
export class FinancialManagementController {
  constructor(private readonly fmService: FinancialManagementService) {}

  // ==================== CHART OF ACCOUNTS ====================

  @Post('accounts')
  @Roles('admin', 'accountant')
  @ApiOperation({ summary: 'Create chart of account' })
  @ApiResponse({ status: 201, type: FMChartOfAccount })
  async createAccount(
    @CurrentOrg() org: Organization,
    @CurrentUser() user: User,
    @Body()
    data: {
      code: string;
      name: string;
      description?: string;
      type: AccountType;
      subType: AccountSubType;
      parentId?: string;
      metadata?: Record<string, any>;
      taxConfig?: Record<string, any>;
    },
  ): Promise<FMChartOfAccount> {
    return this.fmService.createAccount(org.id, user.id, data);
  }

  @Get('accounts')
  @Roles('admin', 'accountant', 'viewer')
  @ApiOperation({ summary: 'List accounts' })
  @ApiResponse({ status: 200, type: [FMChartOfAccount] })
  async listAccounts(
    @CurrentOrg() org: Organization,
    @Query('type') type?: AccountType,
    @Query('isActive') isActive?: boolean,
    @Query('parentId') parentId?: string,
  ): Promise<FMChartOfAccount[]> {
    return this.fmService.listAccounts(org.id, { type, isActive, parentId });
  }

  @Get('accounts/hierarchy')
  @Roles('admin', 'accountant', 'viewer')
  @ApiOperation({ summary: 'Get account hierarchy' })
  @ApiResponse({ status: 200, type: [FMChartOfAccount] })
  async getAccountHierarchy(@CurrentOrg() org: Organization): Promise<FMChartOfAccount[]> {
    return this.fmService.getAccountHierarchy(org.id);
  }

  @Get('accounts/:id')
  @Roles('admin', 'accountant', 'viewer')
  @ApiOperation({ summary: 'Get account' })
  @ApiResponse({ status: 200, type: FMChartOfAccount })
  async getAccount(@CurrentOrg() org: Organization, @Param('id') id: string): Promise<FMChartOfAccount> {
    return this.fmService.getAccount(id, org.id);
  }

  // ==================== JOURNAL ENTRIES ====================

  @Post('journal-entries')
  @Roles('admin', 'accountant')
  @ApiOperation({ summary: 'Create journal entry' })
  @ApiResponse({ status: 201, type: FMJournalEntry })
  async createJournalEntry(
    @CurrentOrg() org: Organization,
    @CurrentUser() user: User,
    @Body()
    data: {
      type: TransactionType;
      transactionDate: Date;
      description?: string;
      memo?: string;
      lines: Array<{
        accountId: string;
        debit?: number;
        credit?: number;
        description?: string;
        dimensions?: Record<string, any>;
      }>;
      sourceDocumentId?: string;
      sourceDocumentType?: string;
      isRecurring?: boolean;
      recurringConfig?: Record<string, any>;
    },
  ): Promise<FMJournalEntry> {
    return this.fmService.createJournalEntry(org.id, user.id, data);
  }

  @Post('journal-entries/:id/post')
  @Roles('admin', 'accountant')
  @ApiOperation({ summary: 'Post journal entry' })
  @ApiResponse({ status: 200, type: FMJournalEntry })
  async postJournalEntry(
    @CurrentOrg() org: Organization,
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() data?: { postingDate?: Date },
  ): Promise<FMJournalEntry> {
    return this.fmService.postJournalEntry(id, org.id, user.id, data?.postingDate);
  }

  @Post('journal-entries/:id/void')
  @Roles('admin', 'accountant')
  @ApiOperation({ summary: 'Void journal entry' })
  @ApiResponse({ status: 200, type: FMJournalEntry })
  async voidJournalEntry(
    @CurrentOrg() org: Organization,
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() data: { reason: string },
  ): Promise<FMJournalEntry> {
    return this.fmService.voidJournalEntry(id, org.id, user.id, data.reason);
  }

  @Post('journal-entries/:id/reverse')
  @Roles('admin', 'accountant')
  @ApiOperation({ summary: 'Reverse journal entry' })
  @ApiResponse({ status: 201, type: FMJournalEntry })
  async reverseJournalEntry(
    @CurrentOrg() org: Organization,
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() data: { reversalDate: Date; reason: string },
  ): Promise<FMJournalEntry> {
    return this.fmService.reverseJournalEntry(id, org.id, user.id, data.reversalDate, data.reason);
  }

  @Get('journal-entries')
  @Roles('admin', 'accountant', 'viewer')
  @ApiOperation({ summary: 'List journal entries' })
  @ApiResponse({ status: 200, type: [FMJournalEntry] })
  async listJournalEntries(
    @CurrentOrg() org: Organization,
    @Query('status') status?: TransactionStatus,
    @Query('type') type?: TransactionType,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('accountId') accountId?: string,
  ): Promise<FMJournalEntry[]> {
    return this.fmService.listJournalEntries(org.id, {
      status,
      type,
      dateRange: startDate && endDate ? { start: new Date(startDate), end: new Date(endDate) } : undefined,
      accountId,
    });
  }

  @Get('journal-entries/:id')
  @Roles('admin', 'accountant', 'viewer')
  @ApiOperation({ summary: 'Get journal entry' })
  @ApiResponse({ status: 200, type: FMJournalEntry })
  async getJournalEntry(@CurrentOrg() org: Organization, @Param('id') id: string): Promise<FMJournalEntry> {
    return this.fmService.getJournalEntry(id, org.id);
  }

  // ==================== INVOICES ====================

  @Post('invoices')
  @Roles('admin', 'accountant', 'sales')
  @ApiOperation({ summary: 'Create invoice' })
  @ApiResponse({ status: 201, type: FMInvoice })
  async createInvoice(
    @CurrentOrg() org: Organization,
    @CurrentUser() user: User,
    @Body()
    data: {
      customerId: string;
      customerName: string;
      customerAddress?: Record<string, any>;
      billingAddress?: Record<string, any>;
      shippingAddress?: Record<string, any>;
      invoiceDate: Date;
      dueDate: Date;
      currency?: string;
      exchangeRate?: number;
      lineItems: Array<{
        description: string;
        quantity: number;
        unitPrice: number;
        taxCodeId?: string;
        discount?: number;
        accountId?: string;
      }>;
      notes?: string;
      termsAndConditions?: string;
      salesOrderId?: string;
      quoteId?: string;
    },
  ): Promise<FMInvoice> {
    return this.fmService.createInvoice(org.id, user.id, data);
  }

  @Post('invoices/:id/send')
  @Roles('admin', 'accountant', 'sales')
  @ApiOperation({ summary: 'Send invoice' })
  @ApiResponse({ status: 200, type: FMInvoice })
  async sendInvoice(@CurrentOrg() org: Organization, @CurrentUser() user: User, @Param('id') id: string): Promise<FMInvoice> {
    return this.fmService.sendInvoice(id, org.id, user.id);
  }

  @Get('invoices')
  @Roles('admin', 'accountant', 'sales', 'viewer')
  @ApiOperation({ summary: 'List invoices' })
  @ApiResponse({ status: 200, type: [FMInvoice] })
  async listInvoices(
    @CurrentOrg() org: Organization,
    @Query('status') status?: InvoiceStatus,
    @Query('customerId') customerId?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ): Promise<FMInvoice[]> {
    return this.fmService.listInvoices(org.id, {
      status,
      customerId,
      dateRange: startDate && endDate ? { start: new Date(startDate), end: new Date(endDate) } : undefined,
    });
  }

  @Get('invoices/:id')
  @Roles('admin', 'accountant', 'sales', 'viewer')
  @ApiOperation({ summary: 'Get invoice' })
  @ApiResponse({ status: 200, type: FMInvoice })
  async getInvoice(@CurrentOrg() org: Organization, @Param('id') id: string): Promise<FMInvoice> {
    return this.fmService.getInvoice(id, org.id);
  }

  // ==================== BILLS ====================

  @Post('bills')
  @Roles('admin', 'accountant', 'procurement')
  @ApiOperation({ summary: 'Create bill' })
  @ApiResponse({ status: 201, type: FMBill })
  async createBill(
    @CurrentOrg() org: Organization,
    @CurrentUser() user: User,
    @Body()
    data: {
      vendorId: string;
      vendorName: string;
      vendorAddress?: Record<string, any>;
      billDate: Date;
      dueDate: Date;
      currency?: string;
      exchangeRate?: number;
      lineItems: Array<{
        description: string;
        quantity: number;
        unitPrice: number;
        taxCodeId?: string;
        accountId?: string;
      }>;
      notes?: string;
      purchaseOrderId?: string;
    },
  ): Promise<FMBill> {
    return this.fmService.createBill(org.id, user.id, data);
  }

  @Post('bills/:id/approve')
  @Roles('admin', 'accountant')
  @ApiOperation({ summary: 'Approve bill' })
  @ApiResponse({ status: 200, type: FMBill })
  async approveBill(@CurrentOrg() org: Organization, @CurrentUser() user: User, @Param('id') id: string): Promise<FMBill> {
    return this.fmService.approveBill(id, org.id, user.id);
  }

  @Get('bills')
  @Roles('admin', 'accountant', 'procurement', 'viewer')
  @ApiOperation({ summary: 'List bills' })
  @ApiResponse({ status: 200, type: [FMBill] })
  async listBills(
    @CurrentOrg() org: Organization,
    @Query('status') status?: BillStatus,
    @Query('vendorId') vendorId?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ): Promise<FMBill[]> {
    return this.fmService.listBills(org.id, {
      status,
      vendorId,
      dateRange: startDate && endDate ? { start: new Date(startDate), end: new Date(endDate) } : undefined,
    });
  }

  @Get('bills/:id')
  @Roles('admin', 'accountant', 'procurement', 'viewer')
  @ApiOperation({ summary: 'Get bill' })
  @ApiResponse({ status: 200, type: FMBill })
  async getBill(@CurrentOrg() org: Organization, @Param('id') id: string): Promise<FMBill> {
    return this.fmService.getBill(id, org.id);
  }

  // ==================== PAYMENTS ====================

  @Post('payments')
  @Roles('admin', 'accountant', 'treasury')
  @ApiOperation({ summary: 'Create payment' })
  @ApiResponse({ status: 201, type: FMPayment })
  async createPayment(
    @CurrentOrg() org: Organization,
    @CurrentUser() user: User,
    @Body()
    data: {
      method: PaymentMethod;
      amount: number;
      currency?: string;
      exchangeRate?: number;
      paymentDate: Date;
      invoiceId?: string;
      billId?: string;
      customerId?: string;
      vendorId?: string;
      paymentDetails?: Record<string, any>;
      gatewayResponse?: Record<string, any>;
      reference?: string;
      notes?: string;
    },
  ): Promise<FMPayment> {
    return this.fmService.createPayment(org.id, user.id, data);
  }

  @Post('payments/:id/process')
  @Roles('admin', 'accountant', 'treasury')
  @ApiOperation({ summary: 'Process payment' })
  @ApiResponse({ status: 200, type: FMPayment })
  async processPayment(@CurrentOrg() org: Organization, @CurrentUser() user: User, @Param('id') id: string): Promise<FMPayment> {
    return this.fmService.processPayment(id, org.id, user.id);
  }

  // ==================== TAX ====================

  @Post('tax-codes')
  @Roles('admin', 'accountant', 'tax_manager')
  @ApiOperation({ summary: 'Create tax code' })
  @ApiResponse({ status: 201, type: FMTaxCode })
  async createTaxCode(
    @CurrentOrg() org: Organization,
    @CurrentUser() user: User,
    @Body()
    data: {
      code: string;
      name: string;
      description?: string;
      type: TaxType;
      jurisdiction: TaxJurisdiction;
      rate: number;
      applicability?: Record<string, any>;
      exemptions?: Record<string, any>;
    },
  ): Promise<FMTaxCode> {
    return this.fmService.createTaxCode(org.id, user.id, data);
  }

  @Get('tax-codes')
  @Roles('admin', 'accountant', 'tax_manager', 'viewer')
  @ApiOperation({ summary: 'List tax codes' })
  @ApiResponse({ status: 200, type: [FMTaxCode] })
  async getTaxCodes(@CurrentOrg() org: Organization): Promise<FMTaxCode[]> {
    return this.fmService.getTaxCodes(org.id);
  }

  @Post('tax/calculate')
  @Roles('admin', 'accountant', 'tax_manager')
  @ApiOperation({ summary: 'Calculate tax' })
  async calculateTax(
    @CurrentOrg() org: Organization,
    @Body() data: { amount: number; taxCodeIds: string[] },
  ) {
    return this.fmService.calculateTax(org.id, data);
  }

  // ==================== FINANCIAL REPORTS ====================

  @Post('reports')
  @Roles('admin', 'accountant', 'cfo')
  @ApiOperation({ summary: 'Generate financial report' })
  @ApiResponse({ status: 201, type: FMFinancialReport })
  async generateReport(
    @CurrentOrg() org: Organization,
    @CurrentUser() user: User,
    @Body()
    data: {
      name: string;
      type: FinancialReportType;
      period: ReportingPeriod;
      periodStart: Date;
      periodEnd: Date;
      parameters?: Record<string, any>;
    },
  ): Promise<FMFinancialReport> {
    return this.fmService.generateReport(org.id, user.id, data);
  }

  @Get('reports')
  @Roles('admin', 'accountant', 'cfo', 'viewer')
  @ApiOperation({ summary: 'List financial reports' })
  @ApiResponse({ status: 200, type: [FMFinancialReport] })
  async listReports(
    @CurrentOrg() org: Organization,
    @Query('type') type?: FinancialReportType,
    @Query('status') status?: string,
  ): Promise<FMFinancialReport[]> {
    const query = this.fmService['reportRepo'].createQueryBuilder('r').where('r.organizationId = :organizationId', { organizationId: org.id });
    if (type) query.andWhere('r.type = :type', { type });
    if (status) query.andWhere('r.status = :status', { status });
    return query.orderBy('r.createdAt', 'DESC').getMany();
  }

  // ==================== BUDGETS ====================

  @Post('budgets')
  @Roles('admin', 'accountant', 'cfo')
  @ApiOperation({ summary: 'Create budget' })
  @ApiResponse({ status: 201, type: FMBudget })
  async createBudget(
    @CurrentOrg() org: Organization,
    @CurrentUser() user: User,
    @Body()
    data: {
      name: string;
      fiscalYear: number;
      period: number;
      accountId: string;
      budgetedAmount: number;
    },
  ): Promise<FMBudget> {
    return this.fmService.createBudget(org.id, user.id, data);
  }

  @Get('budgets')
  @Roles('admin', 'accountant', 'cfo', 'viewer')
  @ApiOperation({ summary: 'List budgets' })
  @ApiResponse({ status: 200, type: [FMBudget] })
  async getBudgets(@CurrentOrg() org: Organization, @Query('fiscalYear') fiscalYear?: number): Promise<FMBudget[]> {
    return this.fmService.getBudgets(org.id, fiscalYear);
  }
}
