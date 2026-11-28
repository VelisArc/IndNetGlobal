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
import { ApiTags, ApiOperation, ApiBearerAuth, ApiParam, ApiQuery } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { User } from '../iam/entities/user.entity';
import { AccountService } from './services/account.service';
import { JournalEntryService } from './services/journal-entry.service';
import { InvoiceService } from './services/invoice.service';
import { PaymentService } from './services/payment.service';
import { BankAccountService } from './services/bank-account.service';
import { BudgetService } from './services/budget.service';
import { TaxRateService } from './services/tax-rate.service';
import {
  CreateAccountDto,
  UpdateAccountDto,
  AccountQueryDto,
  CreateJournalEntryDto,
  UpdateJournalEntryDto,
  JournalEntryQueryDto,
  PostJournalEntryDto,
  ReverseJournalEntryDto,
  CreateInvoiceDto,
  UpdateInvoiceDto,
  InvoiceQueryDto,
  ApproveInvoiceDto,
  SendInvoiceDto,
  CancelInvoiceDto,
  CreatePaymentDto,
  UpdatePaymentDto,
  PaymentQueryDto,
  ProcessPaymentDto,
  RefundPaymentDto,
  CancelPaymentDto,
  CreateBankAccountDto,
  UpdateBankAccountDto,
  BankAccountQueryDto,
  CreateBudgetDto,
  UpdateBudgetDto,
  BudgetQueryDto,
  SubmitBudgetDto,
  ApproveBudgetDto,
} from './dto';

interface Actor {
  id: string;
  organization_id: string;
  role: string;
  first_name?: string;
  last_name?: string;
}

@ApiTags('financial')
@ApiBearerAuth()
@Controller('api/v1/private/financial')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class FinancialController {
  constructor(
    private readonly accountService: AccountService,
    private readonly journalEntryService: JournalEntryService,
    private readonly invoiceService: InvoiceService,
    private readonly paymentService: PaymentService,
    private readonly bankAccountService: BankAccountService,
    private readonly budgetService: BudgetService,
    private readonly taxRateService: TaxRateService,
  ) {}

  private getActor(user: User): Actor {
    return {
      id: user.id,
      organization_id: user.organization_id,
      role: user.role,
      first_name: user.first_name,
      last_name: user.last_name,
    };
  }

  // ============ ACCOUNTS ============

  @Get('accounts')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'finance_manager', 'finance_viewer', 'accountant')
  @ApiOperation({ summary: 'List accounts' })
  async listAccounts(@CurrentUser() user: User, @Query() query: AccountQueryDto) {
    return this.accountService.list(this.getActor(user), query);
  }

  @Get('accounts/tree')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'finance_manager', 'finance_viewer', 'accountant')
  @ApiOperation({ summary: 'Get account tree' })
  async getAccountTree(@CurrentUser() user: User) {
    return this.accountService.getTree(this.getActor(user));
  }

  @Get('accounts/trial-balance')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'finance_manager', 'finance_viewer', 'accountant')
  @ApiOperation({ summary: 'Get trial balance' })
  async getTrialBalance(@CurrentUser() user: User, @Query('as_of_date') asOfDate?: string) {
    return this.accountService.getTrialBalance(this.getActor(user), asOfDate ? new Date(asOfDate) : undefined);
  }

  @Post('accounts/initialize-system')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin')
  @ApiOperation({ summary: 'Initialize system accounts' })
  async initializeSystemAccounts(@CurrentUser() user: User) {
    return this.accountService.initializeSystemAccounts(this.getActor(user));
  }

  @Get('accounts/:id')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'finance_manager', 'finance_viewer', 'accountant')
  @ApiOperation({ summary: 'Get account details' })
  @ApiParam({ name: 'id', description: 'Account ID' })
  async getAccount(@CurrentUser() user: User, @Param('id') id: string) {
    return this.accountService.detail(this.getActor(user), id);
  }

  @Get('accounts/:id/balance')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'finance_manager', 'finance_viewer', 'accountant')
  @ApiOperation({ summary: 'Get account balance' })
  @ApiParam({ name: 'id', description: 'Account ID' })
  @ApiQuery({ name: 'as_of_date', required: false, description: 'Balance as of date' })
  async getAccountBalance(@CurrentUser() user: User, @Param('id') id: string, @Query('as_of_date') asOfDate?: string) {
    return this.accountService.getBalance(this.getActor(user), id, asOfDate ? new Date(asOfDate) : undefined);
  }

  @Post('accounts')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'finance_manager')
  @ApiOperation({ summary: 'Create account' })
  async createAccount(@CurrentUser() user: User, @Body() dto: CreateAccountDto) {
    return this.accountService.create(this.getActor(user), dto);
  }

  @Put('accounts/:id')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'finance_manager')
  @ApiOperation({ summary: 'Update account' })
  @ApiParam({ name: 'id', description: 'Account ID' })
  async updateAccount(@CurrentUser() user: User, @Param('id') id: string, @Body() dto: UpdateAccountDto) {
    return this.accountService.update(this.getActor(user), id, dto);
  }

  @Delete('accounts/:id')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'finance_manager')
  @ApiOperation({ summary: 'Delete account' })
  @ApiParam({ name: 'id', description: 'Account ID' })
  @HttpCode(HttpStatus.OK)
  async deleteAccount(@CurrentUser() user: User, @Param('id') id: string) {
    return this.accountService.delete(this.getActor(user), id);
  }

  // ============ JOURNAL ENTRIES ============

  @Get('journal-entries')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'finance_manager', 'finance_viewer', 'accountant')
  @ApiOperation({ summary: 'List journal entries' })
  async listJournalEntries(@CurrentUser() user: User, @Query() query: JournalEntryQueryDto) {
    return this.journalEntryService.list(this.getActor(user), query);
  }

  @Get('journal-entries/:id')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'finance_manager', 'finance_viewer', 'accountant')
  @ApiOperation({ summary: 'Get journal entry details' })
  @ApiParam({ name: 'id', description: 'Journal entry ID' })
  async getJournalEntry(@CurrentUser() user: User, @Param('id') id: string) {
    return this.journalEntryService.detail(this.getActor(user), id);
  }

  @Post('journal-entries')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'finance_manager', 'accountant')
  @ApiOperation({ summary: 'Create journal entry' })
  async createJournalEntry(@CurrentUser() user: User, @Body() dto: CreateJournalEntryDto) {
    return this.journalEntryService.create(this.getActor(user), dto);
  }

  @Put('journal-entries/:id')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'finance_manager', 'accountant')
  @ApiOperation({ summary: 'Update journal entry' })
  @ApiParam({ name: 'id', description: 'Journal entry ID' })
  async updateJournalEntry(@CurrentUser() user: User, @Param('id') id: string, @Body() dto: UpdateJournalEntryDto) {
    return this.journalEntryService.update(this.getActor(user), id, dto);
  }

  @Post('journal-entries/:id/post')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'finance_manager', 'accountant')
  @ApiOperation({ summary: 'Post journal entry' })
  @ApiParam({ name: 'id', description: 'Journal entry ID' })
  async postJournalEntry(@CurrentUser() user: User, @Param('id') id: string, @Body() dto: PostJournalEntryDto) {
    return this.journalEntryService.post(this.getActor(user), id, dto);
  }

  @Post('journal-entries/:id/reverse')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'finance_manager', 'accountant')
  @ApiOperation({ summary: 'Reverse journal entry' })
  @ApiParam({ name: 'id', description: 'Journal entry ID' })
  async reverseJournalEntry(@CurrentUser() user: User, @Param('id') id: string, @Body() dto: ReverseJournalEntryDto) {
    return this.journalEntryService.reverse(this.getActor(user), id, dto);
  }

  @Delete('journal-entries/:id')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'finance_manager', 'accountant')
  @ApiOperation({ summary: 'Delete journal entry' })
  @ApiParam({ name: 'id', description: 'Journal entry ID' })
  @HttpCode(HttpStatus.OK)
  async deleteJournalEntry(@CurrentUser() user: User, @Param('id') id: string) {
    return this.journalEntryService.delete(this.getActor(user), id);
  }

  @Get('journal-entries/next-number')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'finance_manager', 'accountant')
  @ApiOperation({ summary: 'Get next journal entry number' })
  async getNextJournalEntryNumber(@CurrentUser() user: User) {
    return this.journalEntryService.getNextEntryNumber(this.getActor(user));
  }

  // ============ INVOICES ============

  @Get('invoices')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'finance_manager', 'finance_viewer', 'accountant', 'sales_manager', 'procurement_manager')
  @ApiOperation({ summary: 'List invoices' })
  async listInvoices(@CurrentUser() user: User, @Query() query: InvoiceQueryDto) {
    return this.invoiceService.list(this.getActor(user), query);
  }

  @Get('invoices/aging')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'finance_manager', 'finance_viewer', 'accountant')
  @ApiOperation({ summary: 'Get accounts receivable aging report' })
  @ApiQuery({ name: 'as_of_date', required: false, description: 'Aging as of date' })
  async getAgingReport(@CurrentUser() user: User, @Query('as_of_date') asOfDate?: string) {
    return this.invoiceService.getAgingReport(this.getActor(user), asOfDate ? new Date(asOfDate) : undefined);
  }

  @Get('invoices/:id')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'finance_manager', 'finance_viewer', 'accountant', 'sales_manager', 'procurement_manager')
  @ApiOperation({ summary: 'Get invoice details' })
  @ApiParam({ name: 'id', description: 'Invoice ID' })
  async getInvoice(@CurrentUser() user: User, @Param('id') id: string) {
    return this.invoiceService.detail(this.getActor(user), id);
  }

  @Post('invoices')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'finance_manager', 'accountant', 'sales_manager')
  @ApiOperation({ summary: 'Create invoice' })
  async createInvoice(@CurrentUser() user: User, @Body() dto: CreateInvoiceDto) {
    return this.invoiceService.create(this.getActor(user), dto);
  }

  @Put('invoices/:id')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'finance_manager', 'accountant', 'sales_manager')
  @ApiOperation({ summary: 'Update invoice' })
  @ApiParam({ name: 'id', description: 'Invoice ID' })
  async updateInvoice(@CurrentUser() user: User, @Param('id') id: string, @Body() dto: UpdateInvoiceDto) {
    return this.invoiceService.update(this.getActor(user), id, dto);
  }

  @Post('invoices/:id/approve')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'finance_manager')
  @ApiOperation({ summary: 'Approve invoice' })
  @ApiParam({ name: 'id', description: 'Invoice ID' })
  async approveInvoice(@CurrentUser() user: User, @Param('id') id: string, @Body() dto: ApproveInvoiceDto) {
    return this.invoiceService.approve(this.getActor(user), id, dto);
  }

  @Post('invoices/:id/send')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'finance_manager', 'accountant', 'sales_manager')
  @ApiOperation({ summary: 'Send invoice' })
  @ApiParam({ name: 'id', description: 'Invoice ID' })
  async sendInvoice(@CurrentUser() user: User, @Param('id') id: string, @Body() dto: SendInvoiceDto) {
    return this.invoiceService.send(this.getActor(user), id, dto);
  }

  @Post('invoices/:id/cancel')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'finance_manager')
  @ApiOperation({ summary: 'Cancel invoice' })
  @ApiParam({ name: 'id', description: 'Invoice ID' })
  async cancelInvoice(@CurrentUser() user: User, @Param('id') id: string, @Body() dto: CancelInvoiceDto) {
    return this.invoiceService.cancel(this.getActor(user), id, dto);
  }

  @Delete('invoices/:id')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'finance_manager', 'accountant')
  @ApiOperation({ summary: 'Delete invoice' })
  @ApiParam({ name: 'id', description: 'Invoice ID' })
  @HttpCode(HttpStatus.OK)
  async deleteInvoice(@CurrentUser() user: User, @Param('id') id: string) {
    return this.invoiceService.delete(this.getActor(user), id);
  }

  // ============ PAYMENTS ============

  @Get('payments')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'finance_manager', 'finance_viewer', 'accountant')
  @ApiOperation({ summary: 'List payments' })
  async listPayments(@CurrentUser() user: User, @Query() query: PaymentQueryDto) {
    return this.paymentService.list(this.getActor(user), query);
  }

  @Get('payments/:id')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'finance_manager', 'finance_viewer', 'accountant')
  @ApiOperation({ summary: 'Get payment details' })
  @ApiParam({ name: 'id', description: 'Payment ID' })
  async getPayment(@CurrentUser() user: User, @Param('id') id: string) {
    return this.paymentService.detail(this.getActor(user), id);
  }

  @Post('payments')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'finance_manager', 'accountant')
  @ApiOperation({ summary: 'Create payment' })
  async createPayment(@CurrentUser() user: User, @Body() dto: CreatePaymentDto) {
    return this.paymentService.create(this.getActor(user), dto);
  }

  @Put('payments/:id')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'finance_manager', 'accountant')
  @ApiOperation({ summary: 'Update payment' })
  @ApiParam({ name: 'id', description: 'Payment ID' })
  async updatePayment(@CurrentUser() user: User, @Param('id') id: string, @Body() dto: UpdatePaymentDto) {
    return this.paymentService.update(this.getActor(user), id, dto);
  }

  @Post('payments/:id/process')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'finance_manager', 'accountant')
  @ApiOperation({ summary: 'Process payment' })
  @ApiParam({ name: 'id', description: 'Payment ID' })
  async processPayment(@CurrentUser() user: User, @Param('id') id: string, @Body() dto: ProcessPaymentDto) {
    return this.paymentService.process(this.getActor(user), id, dto);
  }

  @Post('payments/:id/refund')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'finance_manager')
  @ApiOperation({ summary: 'Refund payment' })
  @ApiParam({ name: 'id', description: 'Payment ID' })
  async refundPayment(@CurrentUser() user: User, @Param('id') id: string, @Body() dto: RefundPaymentDto) {
    return this.paymentService.refund(this.getActor(user), id, dto);
  }

  @Post('payments/:id/cancel')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'finance_manager')
  @ApiOperation({ summary: 'Cancel payment' })
  @ApiParam({ name: 'id', description: 'Payment ID' })
  async cancelPayment(@CurrentUser() user: User, @Param('id') id: string, @Body() dto: CancelPaymentDto) {
    return this.paymentService.cancel(this.getActor(user), id, dto);
  }

  @Delete('payments/:id')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'finance_manager', 'accountant')
  @ApiOperation({ summary: 'Delete payment' })
  @ApiParam({ name: 'id', description: 'Payment ID' })
  @HttpCode(HttpStatus.OK)
  async deletePayment(@CurrentUser() user: User, @Param('id') id: string) {
    return this.paymentService.delete(this.getActor(user), id);
  }

  // ============ BANK ACCOUNTS ============

  @Get('bank-accounts')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'finance_manager', 'finance_viewer', 'accountant')
  @ApiOperation({ summary: 'List bank accounts' })
  async listBankAccounts(@CurrentUser() user: User, @Query() query: BankAccountQueryDto) {
    return this.bankAccountService.list(this.getActor(user), query);
  }

  @Get('bank-accounts/:id')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'finance_manager', 'finance_viewer', 'accountant')
  @ApiOperation({ summary: 'Get bank account details' })
  @ApiParam({ name: 'id', description: 'Bank account ID' })
  async getBankAccount(@CurrentUser() user: User, @Param('id') id: string) {
    return this.bankAccountService.detail(this.getActor(user), id);
  }

  @Post('bank-accounts')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'finance_manager')
  @ApiOperation({ summary: 'Create bank account' })
  async createBankAccount(@CurrentUser() user: User, @Body() dto: CreateBankAccountDto) {
    return this.bankAccountService.create(this.getActor(user), dto);
  }

  @Put('bank-accounts/:id')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'finance_manager')
  @ApiOperation({ summary: 'Update bank account' })
  @ApiParam({ name: 'id', description: 'Bank account ID' })
  async updateBankAccount(@CurrentUser() user: User, @Param('id') id: string, @Body() dto: UpdateBankAccountDto) {
    return this.bankAccountService.update(this.getActor(user), id, dto);
  }

  @Delete('bank-accounts/:id')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'finance_manager')
  @ApiOperation({ summary: 'Delete bank account' })
  @ApiParam({ name: 'id', description: 'Bank account ID' })
  @HttpCode(HttpStatus.OK)
  async deleteBankAccount(@CurrentUser() user: User, @Param('id') id: string) {
    return this.bankAccountService.delete(this.getActor(user), id);
  }

  @Post('bank-accounts/:id/reconciliation/start')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'finance_manager', 'accountant')
  @ApiOperation({ summary: 'Start bank reconciliation' })
  @ApiParam({ name: 'id', description: 'Bank account ID' })
  async startReconciliation(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() dto: { statement_date: string; statement_ending_balance: number }
  ) {
    return this.bankAccountService.startReconciliation(this.getActor(user), id, dto.statement_date, dto.statement_ending_balance);
  }

  @Get('reconciliations/:id')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'finance_manager', 'finance_viewer', 'accountant')
  @ApiOperation({ summary: 'Get reconciliation details' })
  @ApiParam({ name: 'id', description: 'Reconciliation ID' })
  async getReconciliation(@CurrentUser() user: User, @Param('id') id: string) {
    return this.bankAccountService.getReconciliation(this.getActor(user), id);
  }

  @Post('reconciliations/:id/complete')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'finance_manager', 'accountant')
  @ApiOperation({ summary: 'Complete bank reconciliation' })
  @ApiParam({ name: 'id', description: 'Reconciliation ID' })
  async completeReconciliation(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() dto: { adjustments?: Array<{ account_id: string; amount: number; description: string }> }
  ) {
    return this.bankAccountService.completeReconciliation(this.getActor(user), id, dto.adjustments || []);
  }

  // ============ BUDGETS ============

  @Get('budgets')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'finance_manager', 'finance_viewer', 'accountant')
  @ApiOperation({ summary: 'List budgets' })
  async listBudgets(@CurrentUser() user: User, @Query() query: BudgetQueryDto) {
    return this.budgetService.list(this.getActor(user), query);
  }

  @Get('budgets/:id')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'finance_manager', 'finance_viewer', 'accountant')
  @ApiOperation({ summary: 'Get budget details' })
  @ApiParam({ name: 'id', description: 'Budget ID' })
  async getBudget(@CurrentUser() user: User, @Param('id') id: string) {
    return this.budgetService.detail(this.getActor(user), id);
  }

  @Get('budgets/:id/variance')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'finance_manager', 'finance_viewer', 'accountant')
  @ApiOperation({ summary: 'Get budget variance report' })
  @ApiParam({ name: 'id', description: 'Budget ID' })
  @ApiQuery({ name: 'period', required: false, type: Number })
  async getVarianceReport(@CurrentUser() user: User, @Param('id') id: string, @Query('period') period?: number) {
    return this.budgetService.getVarianceReport(this.getActor(user), id, period);
  }

  @Post('budgets')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'finance_manager')
  @ApiOperation({ summary: 'Create budget' })
  async createBudget(@CurrentUser() user: User, @Body() dto: CreateBudgetDto) {
    return this.budgetService.create(this.getActor(user), dto);
  }

  @Put('budgets/:id')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'finance_manager')
  @ApiOperation({ summary: 'Update budget' })
  @ApiParam({ name: 'id', description: 'Budget ID' })
  async updateBudget(@CurrentUser() user: User, @Param('id') id: string, @Body() dto: UpdateBudgetDto) {
    return this.budgetService.update(this.getActor(user), id, dto);
  }

  @Post('budgets/:id/submit')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'finance_manager')
  @ApiOperation({ summary: 'Submit budget for approval' })
  @ApiParam({ name: 'id', description: 'Budget ID' })
  async submitBudget(@CurrentUser() user: User, @Param('id') id: string, @Body() dto: SubmitBudgetDto) {
    return this.budgetService.submit(this.getActor(user), id, dto);
  }

  @Post('budgets/:id/approve')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin')
  @ApiOperation({ summary: 'Approve budget' })
  @ApiParam({ name: 'id', description: 'Budget ID' })
  async approveBudget(@CurrentUser() user: User, @Param('id') id: string, @Body() dto: ApproveBudgetDto) {
    return this.budgetService.approve(this.getActor(user), id, dto);
  }

  @Post('budgets/:id/activate')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin')
  @ApiOperation({ summary: 'Activate budget' })
  @ApiParam({ name: 'id', description: 'Budget ID' })
  async activateBudget(@CurrentUser() user: User, @Param('id') id: string) {
    return this.budgetService.activate(this.getActor(user), id);
  }

  @Post('budgets/:id/close')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin')
  @ApiOperation({ summary: 'Close budget' })
  @ApiParam({ name: 'id', description: 'Budget ID' })
  async closeBudget(@CurrentUser() user: User, @Param('id') id: string) {
    return this.budgetService.close(this.getActor(user), id);
  }

  @Post('budgets/:id/update-actuals')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'finance_manager', 'accountant')
  @ApiOperation({ summary: 'Update budget actuals from transactions' })
  @ApiParam({ name: 'id', description: 'Budget ID' })
  @ApiQuery({ name: 'as_of_date', required: false })
  async updateBudgetActuals(@CurrentUser() user: User, @Param('id') id: string, @Query('as_of_date') asOfDate?: string) {
    return this.budgetService.updateActuals(this.getActor(user), id, asOfDate ? new Date(asOfDate) : new Date());
  }

  @Delete('budgets/:id')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'finance_manager')
  @ApiOperation({ summary: 'Delete budget' })
  @ApiParam({ name: 'id', description: 'Budget ID' })
  @HttpCode(HttpStatus.OK)
  async deleteBudget(@CurrentUser() user: User, @Param('id') id: string) {
    return this.budgetService.delete(this.getActor(user), id);
  }

  // ============ TAX RATES ============

  @Get('tax-rates')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'finance_manager', 'finance_viewer', 'accountant')
  @ApiOperation({ summary: 'List tax rates' })
  async listTaxRates(@CurrentUser() user: User, @Query() query: any) {
    return this.taxRateService.list(this.getActor(user), query);
  }

  @Get('tax-rates/:id')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'finance_manager', 'finance_viewer', 'accountant')
  @ApiOperation({ summary: 'Get tax rate details' })
  @ApiParam({ name: 'id', description: 'Tax rate ID' })
  async getTaxRate(@CurrentUser() user: User, @Param('id') id: string) {
    return this.taxRateService.detail(this.getActor(user), id);
  }

  @Post('tax-rates')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'finance_manager')
  @ApiOperation({ summary: 'Create tax rate' })
  async createTaxRate(@CurrentUser() user: User, @Body() dto: any) {
    return this.taxRateService.create(this.getActor(user), dto);
  }

  @Put('tax-rates/:id')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'finance_manager')
  @ApiOperation({ summary: 'Update tax rate' })
  @ApiParam({ name: 'id', description: 'Tax rate ID' })
  async updateTaxRate(@CurrentUser() user: User, @Param('id') id: string, @Body() dto: any) {
    return this.taxRateService.update(this.getActor(user), id, dto);
  }

  @Delete('tax-rates/:id')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'finance_manager')
  @ApiOperation({ summary: 'Delete tax rate' })
  @ApiParam({ name: 'id', description: 'Tax rate ID' })
  @HttpCode(HttpStatus.OK)
  async deleteTaxRate(@CurrentUser() user: User, @Param('id') id: string) {
    return this.taxRateService.delete(this.getActor(user), id);
  }

  @Post('tax-rates/calculate')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'finance_manager', 'finance_viewer', 'accountant', 'sales_manager')
  @ApiOperation({ summary: 'Calculate tax for an amount' })
  async calculateTax(@CurrentUser() user: User, @Body() dto: any) {
    return this.taxRateService.calculateTax(this.getActor(user), dto);
  }
}