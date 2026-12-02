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
import { SupplierCorrectiveActionService, ScaActor } from './supplier-corrective-action.service';
import type {
  ContainmentStatus,
  CorrectiveActionStatus,
  DefectCategory,
  DetectionStage,
  NcrSeverity,
  QualityAgreementStatus,
  SupplierNcrStatus,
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

@Controller('api/v1/private/supplier-corrective-action')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class SupplierCorrectiveActionController {
  constructor(private readonly service: SupplierCorrectiveActionService) {}

  private actor(req: any): ScaActor {
    return {
      id: req.user.id || req.user.sub,
      organization_id: req.user.organization_id,
    };
  }

  // ---------------------------------------------------------------- summary

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.service.summary(req.user.organization_id);
  }

  // -------------------------------------------------------------- ncrs

  @Get('ncrs')
  @Roles(...READ_ROLES)
  ncrs(
    @Req() req: any,
    @Query('status') status?: SupplierNcrStatus,
    @Query('severity') severity?: NcrSeverity,
    @Query('defect_category') defectCategory?: DefectCategory,
    @Query('detection_stage') detectionStage?: DetectionStage,
    @Query('supplier_id') supplierId?: string,
    @Query('overdue') overdue?: string,
    @Query('q') q?: string,
  ) {
    return this.service.listNcrs(req.user.organization_id, {
      status,
      severity,
      defectCategory,
      detectionStage,
      supplierId,
      overdue,
      q,
    });
  }

  @Get('ncrs/:id')
  @Roles(...READ_ROLES)
  ncr(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getNcr(req.user.organization_id, id);
  }

  @Post('ncrs')
  @Roles(...WRITE_ROLES)
  createNcr(@Req() req: any, @Body() body: Record<string, any>) {
    return this.service.createNcr(this.actor(req), body || {});
  }

  @Patch('ncrs/:id')
  @Roles(...WRITE_ROLES)
  updateNcr(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.updateNcr(this.actor(req), id, body || {});
  }

  @Post('ncrs/:id/status')
  @Roles(...WRITE_ROLES)
  ncrStatus(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { status?: SupplierNcrStatus; notes?: string },
  ) {
    return this.service.transitionNcr(
      this.actor(req),
      id,
      body?.status as SupplierNcrStatus,
      body || {},
    );
  }

  @Post('ncrs/:id/close')
  @Roles(...WRITE_ROLES)
  closeNcr(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.closeNcr(this.actor(req), id, body || {});
  }

  // -------------------------------------------------------- containments

  @Get('containments')
  @Roles(...READ_ROLES)
  containments(
    @Req() req: any,
    @Query('ncr_id') ncrId?: string,
    @Query('status') status?: ContainmentStatus,
    @Query('supplier_id') supplierId?: string,
  ) {
    return this.service.listContainments(req.user.organization_id, {
      ncrId,
      status,
      supplierId,
    });
  }

  @Post('ncrs/:id/containment')
  @Roles(...WRITE_ROLES)
  openContainment(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.openContainment(this.actor(req), id, body || {});
  }

  @Patch('containments/:id')
  @Roles(...WRITE_ROLES)
  updateContainment(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.updateContainment(this.actor(req), id, body || {});
  }

  @Post('containments/:id/complete')
  @Roles(...WRITE_ROLES)
  completeContainment(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.completeContainment(this.actor(req), id, body || {});
  }

  @Post('containments/:id/verify')
  @Roles(...WRITE_ROLES)
  verifyContainment(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.verifyContainment(this.actor(req), id, body || {});
  }

  // ------------------------------------------------- corrective actions

  @Get('corrective-actions')
  @Roles(...READ_ROLES)
  correctiveActions(
    @Req() req: any,
    @Query('status') status?: CorrectiveActionStatus,
    @Query('supplier_id') supplierId?: string,
    @Query('ncr_id') ncrId?: string,
    @Query('overdue') overdue?: string,
    @Query('q') q?: string,
  ) {
    return this.service.listCorrectiveActions(req.user.organization_id, {
      status,
      supplierId,
      ncrId,
      overdue,
      q,
    });
  }

  @Get('corrective-actions/:id')
  @Roles(...READ_ROLES)
  correctiveAction(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getCorrectiveAction(req.user.organization_id, id);
  }

  @Post('ncrs/:id/corrective-action')
  @Roles(...WRITE_ROLES)
  issueScar(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.issueScar(this.actor(req), id, body || {});
  }

  @Patch('corrective-actions/:id')
  @Roles(...WRITE_ROLES)
  updateCorrectiveAction(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.updateCorrectiveAction(this.actor(req), id, body || {});
  }

  @Post('corrective-actions/:id/respond')
  @Roles(...WRITE_ROLES)
  respondScar(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.respondScar(this.actor(req), id, body || {});
  }

  @Post('corrective-actions/:id/review')
  @Roles(...WRITE_ROLES)
  reviewScar(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.reviewScar(this.actor(req), id, body || {});
  }

  @Post('corrective-actions/:id/approve')
  @Roles(...WRITE_ROLES)
  approveScar(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.approveScar(this.actor(req), id, body || {});
  }

  @Post('corrective-actions/:id/verify')
  @Roles(...WRITE_ROLES)
  verifyScar(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.verifyScar(this.actor(req), id, body || {});
  }

  @Post('corrective-actions/:id/escalate')
  @Roles(...WRITE_ROLES)
  escalateScar(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.escalateScar(this.actor(req), id, body || {});
  }

  @Post('corrective-actions/:id/close')
  @Roles(...WRITE_ROLES)
  closeScar(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.closeScar(this.actor(req), id, body || {});
  }

  // --------------------------------------------------------------- tasks

  @Get('corrective-actions/:id/tasks')
  @Roles(...READ_ROLES)
  tasks(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.listTasks(req.user.organization_id, id);
  }

  @Post('corrective-actions/:id/tasks')
  @Roles(...WRITE_ROLES)
  createTask(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.createTask(this.actor(req), id, body || {});
  }

  @Patch('tasks/:id')
  @Roles(...WRITE_ROLES)
  updateTask(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.updateTask(this.actor(req), id, body || {});
  }

  @Post('tasks/:id/complete')
  @Roles(...WRITE_ROLES)
  completeTask(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.completeTask(this.actor(req), id, body || {});
  }

  // ---------------------------------------------------- quality agreements

  @Get('quality-agreements')
  @Roles(...READ_ROLES)
  qualityAgreements(
    @Req() req: any,
    @Query('status') status?: QualityAgreementStatus,
    @Query('supplier_id') supplierId?: string,
    @Query('expiring_within_days') expiringWithinDays?: string,
    @Query('q') q?: string,
  ) {
    return this.service.listQualityAgreements(req.user.organization_id, {
      status,
      supplierId,
      expiringWithinDays,
      q,
    });
  }

  @Get('quality-agreements/:id')
  @Roles(...READ_ROLES)
  qualityAgreement(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getQualityAgreement(req.user.organization_id, id);
  }

  @Post('quality-agreements')
  @Roles(...WRITE_ROLES)
  createQualityAgreement(@Req() req: any, @Body() body: Record<string, any>) {
    return this.service.createQualityAgreement(this.actor(req), body || {});
  }

  @Patch('quality-agreements/:id')
  @Roles(...WRITE_ROLES)
  updateQualityAgreement(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.updateQualityAgreement(this.actor(req), id, body || {});
  }

  @Post('quality-agreements/:id/activate')
  @Roles(...WRITE_ROLES)
  activateQualityAgreement(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.activateQualityAgreement(this.actor(req), id, body || {});
  }

  @Post('quality-agreements/:id/terminate')
  @Roles(...WRITE_ROLES)
  terminateQualityAgreement(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.terminateQualityAgreement(this.actor(req), id, body || {});
  }

  @Post('quality-agreements/refresh-renewals')
  @Roles(...WRITE_ROLES)
  refreshRenewals(@Req() req: any) {
    return this.service.refreshRenewalFlags(this.actor(req));
  }

  // ---------------------------------------------------------- scorecards

  @Get('scorecards')
  @Roles(...READ_ROLES)
  scorecards(
    @Req() req: any,
    @Query('supplier_id') supplierId?: string,
    @Query('grade') grade?: string,
    @Query('period_start') periodStart?: string,
  ) {
    return this.service.listScorecards(req.user.organization_id, {
      supplierId,
      grade,
      periodStart,
    });
  }

  @Get('scorecards/:id')
  @Roles(...READ_ROLES)
  scorecard(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getScorecard(req.user.organization_id, id);
  }

  @Post('scorecards')
  @Roles(...WRITE_ROLES)
  createScorecard(@Req() req: any, @Body() body: Record<string, any>) {
    return this.service.createScorecard(this.actor(req), body || {});
  }

  @Get('suppliers/:supplierId/scorecards')
  @Roles(...READ_ROLES)
  supplierScorecards(
    @Req() req: any,
    @Param('supplierId', ParseUUIDPipe) supplierId: string,
  ) {
    return this.service.supplierScorecardTrend(
      req.user.organization_id,
      supplierId,
    );
  }
}