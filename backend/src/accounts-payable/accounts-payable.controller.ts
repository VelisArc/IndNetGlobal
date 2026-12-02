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
import { AccountsPayableService } from './accounts-payable.service';
import {
  ApprovePaymentRunDto,
  CreateInvoiceDto,
  CreatePaymentRunDto,
  EarlyPaymentDto,
  InvoiceStatusDto,
  MatchInvoiceDto,
  RejectInvoiceDto,
  UpdateInvoiceDto,
} from './dto';

@ApiTags('accounts-payable')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('api/v1/private/accounts-payable')
export class AccountsPayableController {
  constructor(private readonly ap: AccountsPayableService) {}

  @Get('dashboard')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Payables dashboard' })
  dashboard(@CurrentUser() user: any) {
    return this.ap.getDashboard(user.organization_id);
  }

  @Get('invoices')
  @Roles('admin', 'owner', 'member', 'viewer')
  listInvoices(
    @CurrentUser() user: any,
    @Query('status') status?: string,
    @Query('vendorRef') vendorRef?: string,
    @Query('dueState') dueState?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.ap.listInvoices(user.organization_id, {
      status,
      vendorRef,
      dueState,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
    });
  }

  @Post('invoices')
  @Roles('admin', 'owner', 'member')
  createInvoice(@CurrentUser() user: any, @Body() dto: CreateInvoiceDto) {
    return this.ap.createInvoice(user.sub, user.organization_id, dto);
  }

  @Get('invoices/:id')
  @Roles('admin', 'owner', 'member', 'viewer')
  getInvoice(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.ap.getInvoice(user.organization_id, id);
  }

  @Patch('invoices/:id')
  @Roles('admin', 'owner', 'member')
  updateInvoice(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateInvoiceDto,
  ) {
    return this.ap.updateInvoice(user.sub, user.organization_id, id, dto);
  }

  @Post('invoices/:id/submit')
  @Roles('admin', 'owner', 'member')
  submit(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.ap.submitForApproval(user.sub, user.organization_id, id);
  }

  @Post('invoices/:id/approve')
  @Roles('admin', 'owner')
  approve(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.ap.approveInvoice(user.sub, user.organization_id, id);
  }

  @Post('invoices/:id/reject')
  @Roles('admin', 'owner')
  reject(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RejectInvoiceDto,
  ) {
    return this.ap.rejectInvoice(user.sub, user.organization_id, id, dto.reason);
  }

  @Post('invoices/:id/hold')
  @Roles('admin', 'owner', 'member')
  hold(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: InvoiceStatusDto,
  ) {
    return this.ap.setHold(user.sub, user.organization_id, id, dto.status === 'on_hold');
  }

  @Post('invoices/:id/match')
  @Roles('admin', 'owner', 'member')
  match(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: MatchInvoiceDto,
  ) {
    return this.ap.runMatch(user.sub, user.organization_id, id, dto);
  }

  @Get('payment-runs')
  @Roles('admin', 'owner', 'member', 'viewer')
  listPaymentRuns(
    @CurrentUser() user: any,
    @Query('status') status?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.ap.listPaymentRuns(user.organization_id, {
      status,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
    });
  }

  @Post('payment-runs')
  @Roles('admin', 'owner', 'member')
  createPaymentRun(@CurrentUser() user: any, @Body() dto: CreatePaymentRunDto) {
    return this.ap.createPaymentRun(user.sub, user.organization_id, dto);
  }

  @Get('payment-runs/:id')
  @Roles('admin', 'owner', 'member', 'viewer')
  getPaymentRun(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.ap.getPaymentRun(user.organization_id, id);
  }

  @Post('payment-runs/:id/approve')
  @Roles('admin', 'owner')
  approvePaymentRun(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ApprovePaymentRunDto,
  ) {
    return this.ap.approvePaymentRun(user.sub, user.organization_id, id);
  }

  @Post('payment-runs/:id/pay')
  @Roles('admin', 'owner')
  payPaymentRun(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.ap.payPaymentRun(user.sub, user.organization_id, id);
  }

  @Post('payment-runs/:id/cancel')
  @Roles('admin', 'owner')
  cancelPaymentRun(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.ap.cancelPaymentRun(user.sub, user.organization_id, id);
  }

  @Get('aging')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Payables ageing report' })
  aging(@CurrentUser() user: any, @Query('as_of') asOf?: string) {
    return this.ap.aging(user.organization_id, asOf);
  }

  @Get('duplicates')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Find potential duplicate invoices' })
  duplicates(
    @CurrentUser() user: any,
    @Query('vendorRef') vendorRef?: string,
    @Query('invoiceNumber') invoiceNumber?: string,
  ) {
    return this.ap.findDuplicates(user.organization_id, vendorRef, invoiceNumber);
  }

  @Post('early-payment')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Evaluate an early-payment discount decision' })
  earlyPayment(@Body() dto: EarlyPaymentDto) {
    return this.ap.earlyPayment(dto);
  }

  @Get('events')
  @Roles('admin', 'owner', 'member', 'viewer')
  listEvents(
    @CurrentUser() user: any,
    @Query('entityType') entityType?: string,
    @Query('entityId') entityId?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '50',
  ) {
    return this.ap.listEvents(user.organization_id, {
      entityType,
      entityId,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
    });
  }

  @Get('export')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Export invoices as CSV' })
  export(@CurrentUser() user: any) {
    return this.ap.exportInvoicesCsv(user.organization_id);
  }
}