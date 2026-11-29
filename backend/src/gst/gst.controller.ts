import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { GstService } from './gst.service';

const READ_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.APPROVER,
  Role.FINANCE_VIEWER,
  Role.PRODUCT_DESIGNER,
  Role.VIEWER,
];

const WRITE_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.APPROVER,
];

const FINANCE_WRITE_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.FINANCE_VIEWER,
];

@Controller('api/v1/private/gst')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class GstController {
  constructor(private readonly gstService: GstService) {}

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.gstService.getSummary(req.user.organization_id);
  }

  @Get('profile')
  @Roles(...READ_ROLES)
  async getProfile(@Req() req: any) {
    const profile = await this.gstService.getProfile(req.user.organization_id);
    return { profile };
  }

  @Put('profile')
  @Roles(...FINANCE_WRITE_ROLES)
  async upsertProfile(@Req() req: any, @Body() body: any) {
    const profile = await this.gstService.upsertProfile(req.user, body ?? {});
    return { profile };
  }

  @Post('validate-gstin')
  @Roles(...READ_ROLES)
  validateGstin(@Body() body: any) {
    return this.gstService.validateGstin(body?.gstin);
  }

  @Get('hsn')
  @Roles(...READ_ROLES)
  hsn(@Query('q') q?: string, @Query('type') type?: string) {
    return this.gstService.listHsn({ q, type });
  }

  @Post('hsn')
  @Roles(...FINANCE_WRITE_ROLES)
  createHsn(@Req() req: any, @Body() body: any) {
    return this.gstService.createHsn(req.user, body ?? {});
  }

  @Get('hsn/:code/rate')
  @Roles(...READ_ROLES)
  rate(@Param('code') code: string) {
    return this.gstService.resolveRate('', code);
  }

  @Post('tax/calculate')
  @Roles(...READ_ROLES)
  calculateTax(@Req() req: any, @Body() body: any) {
    return this.gstService.calculateTax(
      { state_code: String(body?.seller_state_code ?? '27') } as any,
      body ?? {},
    );
  }

  @Get('e-invoices')
  @Roles(...READ_ROLES)
  eInvoices(@Req() req: any, @Query('status') status?: string) {
    return this.gstService.listEInvoices(req.user.organization_id, { status });
  }

  @Post('e-invoices')
  @Roles(...FINANCE_WRITE_ROLES)
  generateEinvoice(@Req() req: any, @Body() body: any) {
    return this.gstService.generateEinvoice(req.user, body ?? {});
  }

  @Post('e-invoices/:id/cancel')
  @Roles(...FINANCE_WRITE_ROLES)
  cancelEinvoice(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.gstService.cancelEinvoice(req.user, id, body ?? {});
  }

  @Get('e-way-bills')
  @Roles(...READ_ROLES)
  ewayBills(@Req() req: any, @Query('status') status?: string) {
    return this.gstService.listEwayBills(req.user.organization_id, { status });
  }

  @Post('e-way-bills')
  @Roles(...WRITE_ROLES)
  createEwayBill(@Req() req: any, @Body() body: any) {
    return this.gstService.createEwayBill(req.user, body ?? {});
  }

  @Post('e-way-bills/:id/cancel')
  @Roles(...WRITE_ROLES)
  cancelEwayBill(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.gstService.cancelEwayBill(req.user, id, body ?? {});
  }

  @Post('e-way-bills/:id/extend')
  @Roles(...WRITE_ROLES)
  extendEwayBill(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.gstService.extendEwayBill(req.user, id, body ?? {});
  }

  @Get('returns/register')
  @Roles(...READ_ROLES)
  returnRegister(@Req() req: any, @Query('period') period: string) {
    return this.gstService.returnRegister(req.user.organization_id, period);
  }

  @Get('tds-tcs')
  @Roles(...READ_ROLES)
  tdsTcs(
    @Req() req: any,
    @Query('kind') kind?: string,
    @Query('period') period?: string,
  ) {
    return this.gstService.listTdsTcs(req.user.organization_id, { kind, period });
  }

  @Post('tds-tcs')
  @Roles(...FINANCE_WRITE_ROLES)
  createTdsTcs(@Req() req: any, @Body() body: any) {
    return this.gstService.createTdsTcsEntry(req.user, body ?? {});
  }

  @Get('tds-tcs/summary')
  @Roles(...READ_ROLES)
  tdsTcsSummary(@Req() req: any) {
    return this.gstService.tdsTcsSummary(req.user.organization_id);
  }

  @Patch('e-way-bills/:id/note')
  @Roles(...WRITE_ROLES)
  async annotateEway(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    const bill = await this.gstService.extendEwayBill(req.user, id, {
      additional_days: Number(body?.additional_days ?? 1),
      note: body?.note,
    });
    return bill;
  }
}