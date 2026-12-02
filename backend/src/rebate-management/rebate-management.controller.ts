import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RebateManagementService } from './rebate-management.service';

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

const WRITE_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.APPROVER,
];

@Controller('api/v1/private/rebates')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class RebateManagementController {
  constructor(private readonly service: RebateManagementService) {}

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.service.getSummary(req.user.organization_id);
  }

  @Get('dashboard')
  @Roles(...READ_ROLES)
  dashboard(@Req() req: any) {
    return this.service.getDashboard(req.user.organization_id);
  }

  @Get('programs')
  @Roles(...READ_ROLES)
  listPrograms(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('supplier_id') supplierId?: string,
    @Query('scope') scope?: string,
    @Query('q') q?: string,
  ) {
    return this.service.listPrograms(req.user.organization_id, {
      status,
      supplier_id: supplierId,
      scope,
      q,
    });
  }

  @Post('programs')
  @Roles(...WRITE_ROLES)
  createProgram(@Req() req: any, @Body() body: any) {
    return this.service.createProgram(req.user, body);
  }

  @Get('programs/:id')
  @Roles(...READ_ROLES)
  getProgram(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getProgramDetail(req.user.organization_id, id);
  }

  @Patch('programs/:id')
  @Roles(...WRITE_ROLES)
  updateProgram(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.service.updateProgram(req.user, id, body);
  }

  @Patch('programs/:id/status')
  @Roles(...WRITE_ROLES)
  setProgramStatus(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.service.setProgramStatus(req.user, id, body);
  }

  @Get('programs/:id/tiers')
  @Roles(...READ_ROLES)
  listTiers(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.listTiers(req.user.organization_id, id);
  }

  @Get('programs/:id/forecast')
  @Roles(...READ_ROLES)
  forecastProgram(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.forecastProgram(req.user.organization_id, id);
  }

  @Post('programs/:id/transactions')
  @Roles(...WRITE_ROLES)
  recordTransactions(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.service.recordTransactions(req.user, id, body);
  }

  @Post('programs/:id/import-purchase-orders')
  @Roles(...WRITE_ROLES)
  importPurchaseOrders(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.service.importPurchaseOrders(req.user, id, body);
  }

  @Post('programs/:id/accruals/calculate')
  @Roles(...WRITE_ROLES)
  calculateAccrual(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.service.calculateAccrual(req.user, id, body);
  }

  @Post('programs/:id/accruals/generate')
  @Roles(...WRITE_ROLES)
  generateAccruals(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.service.generateAccruals(req.user, id, body);
  }

  @Get('transactions')
  @Roles(...READ_ROLES)
  listTransactions(
    @Req() req: any,
    @Query('program_id') programId?: string,
    @Query('status') status?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('q') q?: string,
  ) {
    return this.service.listTransactions(req.user.organization_id, {
      program_id: programId,
      status,
      from,
      to,
      q,
    });
  }

  @Post('transactions/:id/reverse')
  @Roles(...WRITE_ROLES)
  reverseTransaction(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.reverseTransaction(req.user, id);
  }

  @Get('accruals')
  @Roles(...READ_ROLES)
  listAccruals(
    @Req() req: any,
    @Query('program_id') programId?: string,
    @Query('status') status?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.service.listAccruals(req.user.organization_id, {
      program_id: programId,
      status,
      from,
      to,
    });
  }

  @Post('accruals/:id/post')
  @Roles(...WRITE_ROLES)
  postAccrual(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.postAccrual(req.user, id);
  }

  @Post('accruals/:id/reverse')
  @Roles(...WRITE_ROLES)
  reverseAccrual(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.reverseAccrual(req.user, id);
  }

  @Get('claims')
  @Roles(...READ_ROLES)
  listClaims(
    @Req() req: any,
    @Query('program_id') programId?: string,
    @Query('status') status?: string,
    @Query('q') q?: string,
  ) {
    return this.service.listClaims(req.user.organization_id, {
      program_id: programId,
      status,
      q,
    });
  }

  @Post('claims')
  @Roles(...WRITE_ROLES)
  createClaim(@Req() req: any, @Body() body: any) {
    return this.service.createClaim(req.user, body);
  }

  @Get('claims/export.csv')
  @Roles(...READ_ROLES)
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="rebate-claims.csv"')
  exportClaims(@Req() req: any) {
    return this.service.exportClaimsCsv(req.user.organization_id);
  }

  @Post('claims/:id/submit')
  @Roles(...WRITE_ROLES)
  submitClaim(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.submitClaim(req.user, id);
  }

  @Post('claims/:id/review')
  @Roles(...WRITE_ROLES)
  reviewClaim(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.service.reviewClaim(req.user, id, body);
  }

  @Post('claims/:id/settle')
  @Roles(...WRITE_ROLES)
  settleClaim(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.service.settleClaim(req.user, id, body);
  }

  @Post('claims/:id/cancel')
  @Roles(...WRITE_ROLES)
  cancelClaim(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.cancelClaim(req.user, id);
  }

  @Get('chargebacks/summary')
  @Roles(...READ_ROLES)
  chargebackSummary(@Req() req: any) {
    return this.service.getChargebackSummary(req.user.organization_id);
  }

  @Get('chargebacks')
  @Roles(...READ_ROLES)
  listChargebacks(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('reason') reason?: string,
    @Query('supplier_id') supplierId?: string,
    @Query('q') q?: string,
  ) {
    return this.service.listChargebacks(req.user.organization_id, {
      status,
      reason,
      supplier_id: supplierId,
      q,
    });
  }

  @Post('chargebacks')
  @Roles(...WRITE_ROLES)
  createChargeback(@Req() req: any, @Body() body: any) {
    return this.service.createChargeback(req.user, body);
  }

  @Get('chargebacks/export.csv')
  @Roles(...READ_ROLES)
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="chargebacks.csv"')
  exportChargebacks(@Req() req: any) {
    return this.service.exportChargebacksCsv(req.user.organization_id);
  }

  @Patch('chargebacks/:id')
  @Roles(...WRITE_ROLES)
  updateChargeback(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.service.updateChargeback(req.user, id, body);
  }

  @Patch('chargebacks/:id/status')
  @Roles(...WRITE_ROLES)
  setChargebackStatus(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.service.setChargebackStatus(req.user, id, body);
  }

  @Post('chargebacks/:id/recover')
  @Roles(...WRITE_ROLES)
  recoverChargeback(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.service.recoverChargeback(req.user, id, body);
  }
}
