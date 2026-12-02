import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';

import { GovernanceRiskComplianceService } from './governance-risk-compliance.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';

const grcRoles = [
  Role.SUPER_ADMIN,
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.APPROVER,
  Role.FINANCE_VIEWER,
  Role.VIEWER,
];

const grcWriters = [
  Role.SUPER_ADMIN,
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
];

@Controller('api/v1/private/grc')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class GovernanceRiskComplianceController {
  constructor(private readonly grc: GovernanceRiskComplianceService) {}

  // ------------------------------------------------------------------ summary
  @Get('summary')
  @Roles(...grcRoles)
  summary(@Req() req: any) {
    return this.grc.summary(req.user.organization_id);
  }

  // -------------------------------------------------------------- regulations
  @Get('regulations')
  @Roles(...grcRoles)
  listRegulations(@Req() req: any, @Query() query: any) {
    return this.grc.listRegulations(req.user.organization_id, query);
  }

  @Post('regulations')
  @Roles(...grcWriters)
  createRegulation(@Req() req: any, @Body() body: any) {
    return this.grc.createRegulation(req.user.organization_id, req.user.id, body);
  }

  @Patch('regulations/:id')
  @Roles(...grcWriters)
  updateRegulation(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.grc.updateRegulation(req.user.organization_id, req.user.id, id, body);
  }

  @Delete('regulations/:id')
  @Roles(...grcWriters)
  removeRegulation(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.grc.removeRegulation(req.user.organization_id, req.user.id, id);
  }

  // -------------------------------------------------------------------- risks
  @Get('risks')
  @Roles(...grcRoles)
  listRisks(@Req() req: any, @Query() query: any) {
    return this.grc.listRisks(req.user.organization_id, query);
  }

  @Post('risks')
  @Roles(...grcWriters)
  createRisk(@Req() req: any, @Body() body: any) {
    return this.grc.createRisk(req.user.organization_id, req.user.id, body);
  }

  @Post('risks/:id/assess')
  @Roles(...grcWriters)
  assessRisk(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.grc.assessRisk(req.user.organization_id, req.user.id, id, body);
  }

  @Put('risks/:id/status')
  @Roles(...grcWriters)
  updateRiskStatus(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { status: string },
  ) {
    return this.grc.updateRiskStatus(req.user.organization_id, req.user.id, id, body.status);
  }

  // ----------------------------------------------------------------- controls
  @Get('controls')
  @Roles(...grcRoles)
  listControls(@Req() req: any, @Query() query: any) {
    return this.grc.listControls(req.user.organization_id, query);
  }

  @Post('controls')
  @Roles(...grcWriters)
  createControl(@Req() req: any, @Body() body: any) {
    return this.grc.createControl(req.user.organization_id, req.user.id, body);
  }

  @Patch('controls/:id')
  @Roles(...grcWriters)
  updateControl(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.grc.updateControl(req.user.organization_id, req.user.id, id, body);
  }

  // ----------------------------------------------------------------- policies
  @Get('policies')
  @Roles(...grcRoles)
  listPolicies(@Req() req: any, @Query() query: any) {
    return this.grc.listPolicies(req.user.organization_id, query);
  }

  @Post('policies')
  @Roles(...grcWriters)
  createPolicy(@Req() req: any, @Body() body: any) {
    return this.grc.createPolicy(req.user.organization_id, req.user.id, body);
  }

  @Patch('policies/:id')
  @Roles(...grcWriters)
  updatePolicy(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.grc.updatePolicy(req.user.organization_id, req.user.id, id, body);
  }

  // ------------------------------------------------------------------- audits
  @Get('audits')
  @Roles(...grcRoles)
  listAudits(@Req() req: any, @Query() query: any) {
    return this.grc.listAudits(req.user.organization_id, query);
  }

  @Post('audits')
  @Roles(...grcWriters)
  createAudit(@Req() req: any, @Body() body: any) {
    return this.grc.createAudit(req.user.organization_id, req.user.id, body);
  }

  @Patch('audits/:id')
  @Roles(...grcWriters)
  updateAudit(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.grc.updateAudit(req.user.organization_id, req.user.id, id, body);
  }

  @Get('findings')
  @Roles(...grcRoles)
  listFindings(@Req() req: any, @Query() query: any) {
    return this.grc.listFindings(req.user.organization_id, query);
  }

  @Post('audits/:id/findings')
  @Roles(...grcWriters)
  createFinding(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.grc.createFinding(req.user.organization_id, req.user.id, id, body);
  }

  @Put('findings/:id/resolve')
  @Roles(...grcWriters)
  resolveFinding(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { resolution_notes?: string },
  ) {
    return this.grc.resolveFinding(req.user.organization_id, req.user.id, id, body);
  }

  // ---------------------------------------------------------------- incidents
  @Get('incidents')
  @Roles(...grcRoles)
  listIncidents(@Req() req: any, @Query() query: any) {
    return this.grc.listIncidents(req.user.organization_id, query);
  }

  @Post('incidents')
  @Roles(...grcWriters)
  createIncident(@Req() req: any, @Body() body: any) {
    return this.grc.createIncident(req.user.organization_id, req.user.id, body);
  }

  @Put('incidents/:id/stage')
  @Roles(...grcWriters)
  advanceIncident(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { stage: 'triage' | 'contain' | 'resolve' | 'close' },
  ) {
    return this.grc.advanceIncident(req.user.organization_id, req.user.id, id, body.stage);
  }

  // -------------------------------------------------------------- third party
  @Get('third-party-assessments')
  @Roles(...grcRoles)
  listThirdParty(@Req() req: any, @Query() query: any) {
    return this.grc.listThirdPartyAssessments(req.user.organization_id, query);
  }

  @Post('third-party-assessments')
  @Roles(...grcWriters)
  createThirdParty(@Req() req: any, @Body() body: any) {
    return this.grc.createThirdPartyAssessment(req.user.organization_id, req.user.id, body);
  }

  // ----------------------------------------------------------------- training
  @Get('training')
  @Roles(...grcRoles)
  listTraining(@Req() req: any, @Query() query: any) {
    return this.grc.listTraining(req.user.organization_id, query);
  }

  @Post('training')
  @Roles(...grcWriters)
  assignTraining(@Req() req: any, @Body() body: any) {
    return this.grc.assignTraining(req.user.organization_id, req.user.id, body);
  }

  @Put('training/:id/complete')
  @Roles(...grcWriters)
  completeTraining(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { score: number },
  ) {
    return this.grc.completeTraining(req.user.organization_id, req.user.id, id, body.score);
  }

  // ------------------------------------------------------- business continuity
  @Get('continuity-plans')
  @Roles(...grcRoles)
  listContinuityPlans(@Req() req: any, @Query() query: any) {
    return this.grc.listContinuityPlans(req.user.organization_id, query);
  }

  @Post('continuity-plans')
  @Roles(...grcWriters)
  createContinuityPlan(@Req() req: any, @Body() body: any) {
    return this.grc.createContinuityPlan(req.user.organization_id, req.user.id, body);
  }

  @Patch('continuity-plans/:id')
  @Roles(...grcWriters)
  updateContinuityPlan(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.grc.updateContinuityPlan(req.user.organization_id, req.user.id, id, body);
  }
}