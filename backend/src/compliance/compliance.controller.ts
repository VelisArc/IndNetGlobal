import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { Role } from '../auth/dto/login.dto';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { ComplianceService } from './compliance.service';

const READ_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.APPROVER,
  Role.FINANCE_VIEWER,
  Role.VIEWER,
];

const FINANCE_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.FINANCE_VIEWER,
];

@Controller('api/v1/private/compliance')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class ComplianceController {
  constructor(private readonly complianceService: ComplianceService) {}

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.complianceService.getSummary(req.user.organization_id);
  }

  @Get('profile')
  @Roles(...READ_ROLES)
  getProfile(@Req() req: any) {
    return this.complianceService.getProfile(req.user.organization_id);
  }

  @Post('profile')
  @Roles(...FINANCE_ROLES)
  upsertProfile(@Req() req: any, @Body() body: any) {
    return this.complianceService.upsertProfile(req.user, body);
  }

  @Get('gst-split')
  @Roles(...READ_ROLES)
  gstSplit(@Query() query: any) {
    return this.complianceService.splitGst(
      Number(query?.taxable_value),
      Number(query?.gst_rate),
      query?.supply_type === 'intra' ? 'intra' : 'inter',
      Number(query?.cess_rate) || 0,
    );
  }

  @Get('hsn-codes')
  @Roles(...READ_ROLES)
  listHsn(@Req() req: any, @Query() query: any) {
    return this.complianceService.listHsnCodes(req.user.organization_id, {
      q: query?.q,
      supply_type: query?.supply_type,
    });
  }

  @Post('hsn-codes')
  @Roles(...FINANCE_ROLES)
  createHsn(@Req() req: any, @Body() body: any) {
    return this.complianceService.createHsnCode(req.user, body);
  }

  @Patch('hsn-codes/:id')
  @Roles(...FINANCE_ROLES)
  updateHsn(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.complianceService.updateHsnCode(req.user, id, body);
  }

  @Get('gstr-1')
  @Roles(...READ_ROLES)
  gstr1(@Req() req: any, @Query('period') period: string) {
    return this.complianceService.getGstr1Summary(req.user.organization_id, period);
  }

  @Post('e-invoices')
  @Roles(...FINANCE_ROLES)
  generateEInvoice(@Req() req: any, @Body() body: any) {
    return this.complianceService.generateEInvoice(req.user, body);
  }

  @Post('e-way-bills')
  @Roles(...FINANCE_ROLES)
  generateEwayBill(@Req() req: any, @Body() body: any) {
    return this.complianceService.generateEwayBill(req.user, body);
  }

  @Get('documents')
  @Roles(...READ_ROLES)
  listDocuments(@Req() req: any, @Query() query: any) {
    return this.complianceService.listDocuments(req.user.organization_id, {
      doc_type: query?.doc_type,
      status: query?.status,
      invoice_id: query?.invoice_id,
      consignment_id: query?.consignment_id,
      q: query?.q,
      page: query?.page,
      limit: query?.limit,
    });
  }

  @Get('documents/:id')
  @Roles(...READ_ROLES)
  getDocument(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.complianceService.getDocument(req.user.organization_id, id);
  }

  @Post('documents/:id/reference')
  @Roles(...FINANCE_ROLES)
  recordReference(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.complianceService.registerEInvoiceReference(req.user, id, body);
  }

  @Post('documents/:id/cancel')
  @Roles(...FINANCE_ROLES)
  cancelDocument(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.complianceService.cancelDocument(req.user, id, body);
  }

  @Get('filings')
  @Roles(...READ_ROLES)
  listFilings(@Req() req: any, @Query() query: any) {
    return this.complianceService.listFilings(req.user.organization_id, {
      form: query?.form,
      status: query?.status,
    });
  }

  @Post('filings')
  @Roles(...FINANCE_ROLES)
  upsertFiling(@Req() req: any, @Body() body: any) {
    return this.complianceService.upsertFiling(req.user, body);
  }

  @Get('filings/calendar')
  @Roles(...READ_ROLES)
  filingCalendar(@Req() req: any) {
    return this.complianceService.getFilingCalendar(req.user.organization_id);
  }
}