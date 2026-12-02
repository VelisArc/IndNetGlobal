import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { BankPaymentHubService } from './bank-payment-hub.service';
import {
  AutoReconcileDto,
  CreateBankAccountDto,
  CreateBankConnectionDto,
  CreateBankStatementDto,
  CreatePaymentFileDto,
  CreatePaymentInstructionDto,
  CreateStatementTransactionDto,
  GeneratePaymentFileDto,
  ListBankAccountsDto,
  ListPaymentsDto,
  ManualReconcileDto,
  SendPaymentFileDto,
  UpdateBankAccountDto,
  UpdateBankConnectionDto,
  UpdatePaymentFileDto,
} from './dto';

@ApiTags('bank-payment-hub')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('api/v1/private/bank-payment-hub')
export class BankPaymentHubController {
  constructor(private readonly hub: BankPaymentHubService) {}

  @Get('dashboard')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Bank payment hub dashboard' })
  dashboard(@CurrentUser() user: any) {
    return this.hub.getDashboard(user.organization_id);
  }

  @Get('bank-accounts')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List bank accounts' })
  listBankAccounts(@CurrentUser() user: any, @Query() query: ListBankAccountsDto) {
    return this.hub.listBankAccounts(user.organization_id, query);
  }

  @Post('bank-accounts')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Register a bank account' })
  createBankAccount(@CurrentUser() user: any, @Body() dto: CreateBankAccountDto) {
    return this.hub.createBankAccount(user.sub, user.organization_id, dto);
  }

  @Get('bank-accounts/:id')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Get a bank account' })
  getBankAccount(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.hub.getBankAccount(user.organization_id, id);
  }

  @Patch('bank-accounts/:id')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Update a bank account' })
  updateBankAccount(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateBankAccountDto,
  ) {
    return this.hub.updateBankAccount(user.sub, user.organization_id, id, dto);
  }

  @Get('bank-connections')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List bank connections' })
  listBankConnections(@CurrentUser() user: any) {
    return this.hub.listBankConnections(user.organization_id);
  }

  @Post('bank-connections')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Create a bank connection' })
  createBankConnection(@CurrentUser() user: any, @Body() dto: CreateBankConnectionDto) {
    return this.hub.createBankConnection(user.sub, user.organization_id, dto);
  }

  @Patch('bank-connections/:id')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Update a bank connection' })
  updateBankConnection(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateBankConnectionDto,
  ) {
    return this.hub.updateBankConnection(user.sub, user.organization_id, id, dto);
  }

  @Get('payment-files')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List payment files' })
  listPaymentFiles(@CurrentUser() user: any, @Query('bankAccountId') bankAccountId?: string) {
    return this.hub.listPaymentFiles(user.organization_id, bankAccountId);
  }

  @Post('payment-files/generate')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Generate a payment file' })
  generatePaymentFile(@CurrentUser() user: any, @Body() dto: GeneratePaymentFileDto) {
    return this.hub.generatePaymentFile(user.sub, user.organization_id, dto);
  }

  @Post('payment-files/:id/send')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Send a payment file to the bank' })
  sendPaymentFile(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SendPaymentFileDto,
  ) {
    return this.hub.sendPaymentFile(user.sub, user.organization_id, id, dto.bankReference);
  }

  @Patch('payment-files/:id')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Update a payment file' })
  updatePaymentFile(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePaymentFileDto,
  ) {
    return this.hub.updatePaymentFile(user.sub, user.organization_id, id, dto);
  }

  @Get('payment-instructions')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List payment instructions' })
  listPaymentInstructions(
    @CurrentUser() user: any,
    @Query() query: ListPaymentsDto,
  ) {
    return this.hub.listPaymentInstructions(user.organization_id, query);
  }

  @Post('payment-instructions')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Create a payment instruction' })
  createPaymentInstruction(@CurrentUser() user: any, @Body() dto: CreatePaymentInstructionDto) {
    return this.hub.createPaymentInstruction(user.sub, user.organization_id, dto);
  }

  @Patch('payment-instructions/:id/status')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Set payment instruction status' })
  setPaymentInstructionStatus(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() { status }: { status: string },
  ) {
    return this.hub.setPaymentInstructionStatus(user.sub, user.organization_id, id, status);
  }

  @Get('bank-statements')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List bank statements' })
  listBankStatements(@CurrentUser() user: any, @Query('bankAccountId') bankAccountId?: string) {
    return this.hub.listBankStatements(user.organization_id, bankAccountId);
  }

  @Post('bank-statements')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Create a bank statement' })
  createBankStatement(@CurrentUser() user: any, @Body() dto: CreateBankStatementDto) {
    return this.hub.createBankStatement(user.sub, user.organization_id, dto);
  }

  @Get('bank-statements/:id/transactions')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List statement transactions' })
  listStatementTransactions(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.hub.listStatementTransactions(user.organization_id, id);
  }

  @Post('bank-statements/:id/transactions')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Add a statement transaction' })
  addStatementTransaction(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateStatementTransactionDto,
  ) {
    return this.hub.addStatementTransaction(user.sub, user.organization_id, id, dto);
  }

  @Post('reconciliation/auto')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Auto-reconcile statement transactions to payments' })
  autoReconcile(
    @CurrentUser() user: any,
    @Query('statementId') statementId: string,
    @Body() dto: AutoReconcileDto,
  ) {
    return this.hub.autoReconcile(user.sub, user.organization_id, statementId, dto);
  }

  @Post('reconciliation/manual')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Manually reconcile a statement transaction' })
  manualReconcile(@CurrentUser() user: any, @Body() dto: ManualReconcileDto) {
    return this.hub.manualReconcile(user.sub, user.organization_id, dto);
  }

  @Get('reconciliations')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List reconciliations' })
  listReconciliations(
    @CurrentUser() user: any,
    @Query('statementId') statementId?: string,
  ) {
    return this.hub.listReconciliations(user.organization_id, statementId);
  }
}
