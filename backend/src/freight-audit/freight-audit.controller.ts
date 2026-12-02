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
import { FreightAuditService } from './freight-audit.service';
import {
  AuditSettingsDto,
  CreateInvoiceDto,
  CreatePaymentRunDto,
  CreateRateCardDto,
  InvoiceStatusDto,
  ResolveFindingDto,
  UpdateRateCardDto,
} from './dto';

@ApiTags('freight-audit')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('api/v1/private/freight-audit')
export class FreightAuditController {
  constructor(private readonly freightAudit: FreightAuditService) {}

  @Get('dashboard')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Freight audit dashboard' })
  dashboard(@CurrentUser() user: any) {
    return this.freightAudit.getDashboard(user.organization_id);
  }

  @Get('rate-cards')
  @Roles('admin', 'owner', 'member', 'viewer')
  listRateCards(
    @CurrentUser() user: any,
    @Query('carrier') carrier?: string,
    @Query('status') status?: string,
    @Query('mode') mode?: string,
  ) {
    return this.freightAudit.listRateCards(user.organization_id, {
      carrier,
      status,
      mode,
    });
  }

  @Post('rate-cards')
  @Roles('admin', 'owner', 'member')
  createRateCard(@CurrentUser() user: any, @Body() dto: CreateRateCardDto) {
    return this.freightAudit.createRateCard(user.sub, user.organization_id, dto);
  }

  @Patch('rate-cards/:id')
  @Roles('admin', 'owner', 'member')
  updateRateCard(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateRateCardDto,
  ) {
    return this.freightAudit.updateRateCard(
      user.sub,
      user.organization_id,
      id,
      dto,
    );
  }

  @Get('invoices')
  @Roles('admin', 'owner', 'member', 'viewer')
  listInvoices(
    @CurrentUser() user: any,
    @Query('status') status?: string,
    @Query('carrier') carrier?: string,
    @Query('search') search?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.freightAudit.listInvoices(user.organization_id, {
      status,
      carrier,
      search,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
    });
  }

  @Post('invoices')
  @Roles('admin', 'owner', 'member')
  createInvoice(@CurrentUser() user: any, @Body() dto: CreateInvoiceDto) {
    return this.freightAudit.createInvoice(user.sub, user.organization_id, dto);
  }

  @Get('invoices/export')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Export the freight invoice ledger as CSV' })
  exportInvoices(@CurrentUser() user: any) {
    return this.freightAudit.exportInvoices(user.organization_id);
  }

  @Get('invoices/:id')
  @Roles('admin', 'owner', 'member', 'viewer')
  getInvoice(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.freightAudit.getInvoice(user.organization_id, id);
  }

  @Post('invoices/:id/audit')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Audit an invoice against its governing rate card' })
  auditInvoice(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AuditSettingsDto,
  ) {
    return this.freightAudit.auditInvoice(
      user.sub,
      user.organization_id,
      id,
      dto || {},
    );
  }

  @Post('invoices/:id/status')
  @Roles('admin', 'owner', 'member')
  setInvoiceStatus(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: InvoiceStatusDto,
  ) {
    return this.freightAudit.setInvoiceStatus(
      user.sub,
      user.organization_id,
      id,
      dto.status,
      dto.notes,
    );
  }

  @Get('findings')
  @Roles('admin', 'owner', 'member', 'viewer')
  listFindings(
    @CurrentUser() user: any,
    @Query('status') status?: string,
    @Query('severity') severity?: string,
    @Query('type') type?: string,
    @Query('invoiceId') invoiceId?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.freightAudit.listFindings(user.organization_id, {
      status,
      severity,
      type,
      invoiceId,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
    });
  }

  @Post('findings/:id/resolve')
  @Roles('admin', 'owner', 'member')
  resolveFinding(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ResolveFindingDto,
  ) {
    return this.freightAudit.resolveFinding(
      user.sub,
      user.organization_id,
      id,
      dto,
    );
  }

  @Get('payment-runs')
  @Roles('admin', 'owner', 'member', 'viewer')
  listPaymentRuns(
    @CurrentUser() user: any,
    @Query('status') status?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.freightAudit.listPaymentRuns(user.organization_id, {
      status,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
    });
  }

  @Post('payment-runs')
  @Roles('admin', 'owner', 'member')
  createPaymentRun(@CurrentUser() user: any, @Body() dto: CreatePaymentRunDto) {
    return this.freightAudit.createPaymentRun(
      user.sub,
      user.organization_id,
      dto,
    );
  }

  @Get('payment-runs/:id')
  @Roles('admin', 'owner', 'member', 'viewer')
  getPaymentRun(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.freightAudit.getPaymentRun(user.organization_id, id);
  }

  @Post('payment-runs/:id/post')
  @Roles('admin', 'owner')
  postPaymentRun(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.freightAudit.setPaymentRunStatus(
      user.sub,
      user.organization_id,
      id,
      'posted',
    );
  }

  @Post('payment-runs/:id/pay')
  @Roles('admin', 'owner')
  payPaymentRun(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.freightAudit.setPaymentRunStatus(
      user.sub,
      user.organization_id,
      id,
      'paid',
    );
  }

  // ============================================================================
  // ADVANCED FREIGHT AUDIT ENDPOINTS
  // ============================================================================

  @Get('rate-cards/validate')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Validate all rate cards for consistency' })
  validateRateCards(@CurrentUser() user: any) {
    return this.freightAudit.validateRateCards(user.organization_id);
  }

  @Post('invoices/bulk-audit')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Bulk audit multiple invoices' })
  bulkAudit(
    @CurrentUser() user: any,
    @Body() body: { invoice_ids: string[]; tolerance_pct?: number; tolerance_abs?: number },
  ) {
    return this.freightAudit.bulkAudit(
      user.sub,
      user.organization_id,
      body,
    );
  }

  @Get('carrier-comparison')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Get carrier comparison report' })
  getCarrierComparison(@CurrentUser() user: any) {
    return this.freightAudit.getCarrierComparison(user.organization_id);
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
    return this.freightAudit.listEvents(user.organization_id, {
      entityType,
      entityId,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
    });
  }
}
