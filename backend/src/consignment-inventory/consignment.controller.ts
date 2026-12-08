import {
  Body,
  Controller,
  Get,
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
import { ConsignmentService } from './consignment.service';
import {
  ConsignmentAgreementStatus,
  ConsignmentSettlementStatus,
} from './entities/consignment-entities';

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

@Controller('api/v1/private/consignment')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class ConsignmentController {
  constructor(private readonly consignmentService: ConsignmentService) {}

  // ---- Agreements ----

  @Get('agreements')
  @Roles(...READ_ROLES)
  listAgreements(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('q') q?: string,
  ) {
    return this.consignmentService.listAgreements(req.user.organization_id, { status, q });
  }

  @Post('agreements')
  @Roles(...WRITE_ROLES)
  createAgreement(@Req() req: any, @Body() body: any) {
    return this.consignmentService.createAgreement(req.user, body);
  }

  @Get('agreements/:id')
  @Roles(...READ_ROLES)
  getAgreement(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.consignmentService.getAgreement(req.user.organization_id, id);
  }

  @Patch('agreements/:id/status')
  @Roles(...WRITE_ROLES)
  updateAgreementStatus(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { status: ConsignmentAgreementStatus; notes?: string; version?: number },
  ) {
    return this.consignmentService.updateAgreementStatus(req.user, id, body);
  }

  // ---- Stock ----

  @Get('stock')
  @Roles(...READ_ROLES)
  listStock(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('sku') sku?: string,
    @Query('agreement_id') agreementId?: string,
  ) {
    return this.consignmentService.listStock(req.user.organization_id, { status, sku, agreement_id: agreementId });
  }

  @Post('stock')
  @Roles(...WRITE_ROLES)
  createStock(@Req() req: any, @Body() body: any) {
    return this.consignmentService.createStock(req.user, body);
  }

  @Get('stock/:id')
  @Roles(...READ_ROLES)
  getStock(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.consignmentService.getStock(req.user.organization_id, id);
  }

  @Patch('stock/:id')
  @Roles(...WRITE_ROLES)
  adjustStock(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.consignmentService.adjustStock(req.user, id, body);
  }

  // ---- Consumption ----

  @Get('consumption')
  @Roles(...READ_ROLES)
  listConsumption(
    @Req() req: any,
    @Query('stock_id') stockId?: string,
    @Query('settled') settled?: string,
  ) {
    return this.consignmentService.listConsumption(req.user.organization_id, {
      stock_id: stockId,
      settled: settled === undefined ? undefined : settled === 'true',
    });
  }

  @Post('consumption')
  @Roles(...WRITE_ROLES)
  recordConsumption(@Req() req: any, @Body() body: any) {
    return this.consignmentService.recordConsumption(req.user, body);
  }

  // ---- Settlements ----

  @Get('settlements')
  @Roles(...READ_ROLES)
  listSettlements(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('supplier_id') supplierId?: string,
  ) {
    return this.consignmentService.listSettlements(req.user.organization_id, { status, supplier_id: supplierId });
  }

  @Post('settlements')
  @Roles(...WRITE_ROLES)
  createSettlement(@Req() req: any, @Body() body: any) {
    return this.consignmentService.createSettlement(req.user, body);
  }

  @Patch('settlements/:id/status')
  @Roles(...WRITE_ROLES)
  updateSettlementStatus(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { status: ConsignmentSettlementStatus; notes?: string; version?: number },
  ) {
    return this.consignmentService.updateSettlementStatus(req.user, id, body);
  }

  // ---- Valuation & signals ----

  @Get('valuation')
  @Roles(...READ_ROLES)
  valuation(
    @Req() req: any,
    @Query('agreement_id') agreementId?: string,
  ) {
    return this.consignmentService.getValuation(req.user.organization_id, { agreement_id: agreementId });
  }

  @Get('reorder-signals')
  @Roles(...READ_ROLES)
  reorderSignals(@Req() req: any) {
    return this.consignmentService.getReorderSignals(req.user.organization_id);
  }

  @Get('ageing')
  @Roles(...READ_ROLES)
  ageing(@Req() req: any, @Query('as_of') asOf?: string) {
    return this.consignmentService.getAgeing(req.user.organization_id, asOf);
  }

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.consignmentService.getSummary(req.user.organization_id);
  }
}
