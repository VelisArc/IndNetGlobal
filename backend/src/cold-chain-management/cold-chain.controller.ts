import {
  Body,
  Controller,
  Delete,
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
import { ColdChainService, ColdChainActor } from './cold-chain.service';
import type {
  ColdChainAssetStatus,
  ColdChainShipmentStatus,
  ColdChainAlertStatus,
  ColdChainCertificateStatus,
} from './entities';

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
];

@Controller('api/v1/private/cold-chain')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class ColdChainController {
  constructor(private readonly service: ColdChainService) {}

  private actor(req: any): ColdChainActor {
    return {
      id: req.user.id || req.user.sub,
      organization_id: req.user.organization_id,
    };
  }

  /* ===================== Assets ===================== */

  @Get('assets')
  @Roles(...READ_ROLES)
  listAssets(@Req() req: any, @Query('status') status?: ColdChainAssetStatus) {
    return this.service.listAssets(req.user.organization_id, status);
  }

  @Get('assets/:id')
  @Roles(...READ_ROLES)
  getAsset(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getAsset(req.user.organization_id, id);
  }

  @Post('assets')
  @Roles(...WRITE_ROLES)
  createAsset(@Req() req: any, @Body() body: Record<string, any>) {
    return this.service.createAsset(this.actor(req), body || {});
  }

  @Patch('assets/:id')
  @Roles(...WRITE_ROLES)
  updateAsset(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.updateAsset(this.actor(req), id, body || {});
  }

  @Delete('assets/:id')
  @Roles(...WRITE_ROLES)
  removeAsset(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.removeAsset(this.actor(req), id);
  }

  /* ===================== Shipments ===================== */

  @Get('shipments')
  @Roles(...READ_ROLES)
  listShipments(@Req() req: any, @Query('status') status?: ColdChainShipmentStatus) {
    return this.service.listShipments(req.user.organization_id, status);
  }

  @Get('shipments/:id')
  @Roles(...READ_ROLES)
  getShipment(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getShipment(req.user.organization_id, id);
  }

  @Post('shipments')
  @Roles(...WRITE_ROLES)
  createShipment(@Req() req: any, @Body() body: Record<string, any>) {
    return this.service.createShipment(this.actor(req), body || {});
  }

  @Post('shipments/:id/status')
  @Roles(...WRITE_ROLES)
  transitionShipment(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { status?: ColdChainShipmentStatus },
  ) {
    return this.service.transitionShipment(this.actor(req), id, body?.status as ColdChainShipmentStatus);
  }

  /* ===================== Temperature Logs ===================== */

  @Get('temperature-logs')
  @Roles(...READ_ROLES)
  listTemperatureLogs(
    @Req() req: any,
    @Query('asset_id') assetId?: string,
    @Query('shipment_id') shipmentId?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.service.listTemperatureLogs(req.user.organization_id, { assetId, shipmentId, from, to });
  }

  @Post('temperature-logs')
  @Roles(...WRITE_ROLES)
  recordTemperature(@Req() req: any, @Body() body: Record<string, any>) {
    return this.service.recordTemperature(this.actor(req), body || {});
  }

  /* ===================== Compliance Rules ===================== */

  @Get('compliance-rules')
  @Roles(...READ_ROLES)
  listComplianceRules(@Req() req: any, @Query('scope') scope?: string) {
    return this.service.listComplianceRules(req.user.organization_id, scope as any);
  }

  @Post('compliance-rules')
  @Roles(...WRITE_ROLES)
  createComplianceRule(@Req() req: any, @Body() body: Record<string, any>) {
    return this.service.createComplianceRule(this.actor(req), body || {});
  }

  /* ===================== Alerts ===================== */

  @Get('alerts')
  @Roles(...READ_ROLES)
  listAlerts(@Req() req: any, @Query('status') status?: ColdChainAlertStatus) {
    return this.service.listAlerts(req.user.organization_id, status);
  }

  @Post('alerts/:id/acknowledge')
  @Roles(...WRITE_ROLES)
  acknowledgeAlert(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.acknowledgeAlert(this.actor(req), id);
  }

  @Post('alerts/:id/resolve')
  @Roles(...WRITE_ROLES)
  resolveAlert(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.resolveAlert(this.actor(req), id, body || {});
  }

  /* ===================== Certificates ===================== */

  @Get('certificates')
  @Roles(...READ_ROLES)
  listCertificates(@Req() req: any, @Query('status') status?: ColdChainCertificateStatus) {
    return this.service.listCertificates(req.user.organization_id, status);
  }

  @Post('certificates')
  @Roles(...WRITE_ROLES)
  createCertificate(@Req() req: any, @Body() body: Record<string, any>) {
    return this.service.createCertificate(this.actor(req), body || {});
  }

  /* ===================== Analytics ===================== */

  @Get('compliance-summary')
  @Roles(...READ_ROLES)
  complianceSummary(@Req() req: any, @Query('shipment_id') shipmentId?: string) {
    return this.service.complianceSummary(req.user.organization_id, shipmentId);
  }

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.service.summary(req.user.organization_id);
  }
}
