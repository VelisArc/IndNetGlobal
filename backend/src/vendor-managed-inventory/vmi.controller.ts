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
import { VmiService, VmiActor } from './vmi.service';
import type {
  VmiAgreementStatus,
  VmiSettlementStatus,
  VmiSignalStatus,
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

@Controller('api/v1/private/vmi')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class VmiController {
  constructor(private readonly service: VmiService) {}

  private actor(req: any): VmiActor {
    return {
      id: req.user.id || req.user.sub,
      organization_id: req.user.organization_id,
    };
  }

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.service.summary(req.user.organization_id);
  }

  @Get('agreements')
  @Roles(...READ_ROLES)
  agreements(@Req() req: any, @Query('status') status?: VmiAgreementStatus) {
    return this.service.listAgreements(req.user.organization_id, status);
  }

  @Get('agreements/:id')
  @Roles(...READ_ROLES)
  agreement(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getAgreement(req.user.organization_id, id);
  }

  @Post('agreements')
  @Roles(...WRITE_ROLES)
  createAgreement(@Req() req: any, @Body() body: Record<string, any>) {
    return this.service.createAgreement(this.actor(req), body || {});
  }

  @Patch('agreements/:id')
  @Roles(...WRITE_ROLES)
  updateAgreement(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.updateAgreement(this.actor(req), id, body || {});
  }

  @Post('agreements/:id/status')
  @Roles(...WRITE_ROLES)
  agreementStatus(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { status?: VmiAgreementStatus },
  ) {
    return this.service.transitionAgreement(this.actor(req), id, body?.status as VmiAgreementStatus);
  }

  @Get('pools')
  @Roles(...READ_ROLES)
  pools(@Req() req: any, @Query('agreement_id') agreementId?: string) {
    return this.service.listPools(req.user.organization_id, agreementId);
  }

  @Get('pools/:id')
  @Roles(...READ_ROLES)
  pool(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getPool(req.user.organization_id, id);
  }

  @Post('pools')
  @Roles(...WRITE_ROLES)
  registerPool(@Req() req: any, @Body() body: Record<string, any>) {
    return this.service.registerPool(this.actor(req), body || {});
  }

  @Post('pools/:id/status')
  @Roles(...WRITE_ROLES)
  poolStatus(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { status?: 'active' | 'blocked' | 'closed' },
  ) {
    return this.service.setPoolStatus(this.actor(req), id, body?.status as any);
  }

  @Post('pools/:id/receive')
  @Roles(...WRITE_ROLES)
  receive(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.receiveStock(this.actor(req), id, body || {});
  }

  @Post('pools/:id/adjust')
  @Roles(...WRITE_ROLES)
  adjust(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.adjustStock(this.actor(req), id, body || {});
  }

  @Post('pools/:id/consume')
  @Roles(...WRITE_ROLES)
  consume(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.consumeStock(this.actor(req), id, body || {});
  }

  @Get('pools/:id/movements')
  @Roles(...READ_ROLES)
  movements(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.listMovements(req.user.organization_id, id);
  }

  @Get('consumption')
  @Roles(...READ_ROLES)
  consumption(@Req() req: any, @Query('pool_id') poolId?: string) {
    return this.service.listConsumption(req.user.organization_id, poolId);
  }

  @Get('signals')
  @Roles(...READ_ROLES)
  signals(
    @Req() req: any,
    @Query('status') status?: VmiSignalStatus,
    @Query('pool_id') poolId?: string,
  ) {
    return this.service.listSignals(req.user.organization_id, { status, poolId });
  }

  @Post('signals/generate')
  @Roles(...WRITE_ROLES)
  generateSignals(@Req() req: any, @Body() body: { agreement_id?: string } = {}) {
    return this.service.generateSignals(this.actor(req), body?.agreement_id);
  }

  @Post('signals/:id/status')
  @Roles(...WRITE_ROLES)
  signalStatus(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { status?: VmiSignalStatus; po_reference?: string },
  ) {
    return this.service.transitionSignal(this.actor(req), id, body?.status as VmiSignalStatus, body || {});
  }

  @Get('settlements')
  @Roles(...READ_ROLES)
  settlements(@Req() req: any, @Query('status') status?: VmiSettlementStatus) {
    return this.service.listSettlements(req.user.organization_id, status);
  }

  @Post('settlements')
  @Roles(...WRITE_ROLES)
  createSettlement(@Req() req: any, @Body() body: Record<string, any>) {
    return this.service.createSettlement(this.actor(req), body || {});
  }

  @Post('settlements/:id/status')
  @Roles(...WRITE_ROLES)
  settlementStatus(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { status?: VmiSettlementStatus },
  ) {
    return this.service.transitionSettlement(
      this.actor(req),
      id,
      body?.status as VmiSettlementStatus,
    );
  }
}
