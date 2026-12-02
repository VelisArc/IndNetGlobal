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
import { IndustrialHygieneService, IhActor } from './industrial-hygiene.service';
import type {
  IhAgentSource,
  IhAgentStatus,
  IhAgentType,
  IhAssessmentStatus,
  IhControlHierarchy,
  IhControlStatus,
  IhExposureRoute,
  IhFitTestStatus,
  IhFitTestType,
  IhIncidentStatus,
  IhIncidentType,
  IhPlanStatus,
  IhRiskRating,
  IhSampleStatus,
  IhUnit,
} from './entities';

const READ_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.APPROVER,
  Role.VIEWER,
];
const WRITE_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
];

@Controller('api/v1/private/industrial-hygiene')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class IndustrialHygieneController {
  constructor(private readonly service: IndustrialHygieneService) {}

  private actor(req: any): IhActor {
    return {
      id: req.user.id || req.user.sub,
      organization_id: req.user.organization_id,
    };
  }

  // ------------------------------------------------------------------ summary

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any, @Query('window_days') windowDays?: string) {
    return this.service.summary(req.user.organization_id, windowDays);
  }

  // ------------------------------------------------------------------- agents

  @Get('agents')
  @Roles(...READ_ROLES)
  agents(
    @Req() req: any,
    @Query('agent_type') agentType?: IhAgentType,
    @Query('source') source?: IhAgentSource,
    @Query('exposure_route') exposureRoute?: IhExposureRoute,
    @Query('status') status?: IhAgentStatus,
    @Query('carcinogen') carcinogen?: string,
    @Query('sensitizer') sensitizer?: string,
  ) {
    return this.service.listAgents(req.user.organization_id, {
      agentType,
      source,
      exposureRoute,
      status,
      carcinogen,
      sensitizer,
    });
  }

  @Get('agents/:id')
  @Roles(...READ_ROLES)
  agent(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getAgent(req.user.organization_id, id);
  }

  @Post('agents')
  @Roles(...WRITE_ROLES)
  createAgent(@Req() req: any, @Body() body: Record<string, any>) {
    return this.service.createAgent(this.actor(req), body || {});
  }

  @Patch('agents/:id')
  @Roles(...WRITE_ROLES)
  updateAgent(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.updateAgent(this.actor(req), id, body || {});
  }

  @Post('agents/:id/status')
  @Roles(...WRITE_ROLES)
  agentStatus(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { status?: IhAgentStatus },
  ) {
    return this.service.transitionAgent(
      this.actor(req),
      id,
      body?.status as IhAgentStatus,
    );
  }

  // ------------------------------------------------------------ sampling plans

  @Get('plans')
  @Roles(...READ_ROLES)
  plans(
    @Req() req: any,
    @Query('status') status?: IhPlanStatus,
    @Query('agent_id') agentId?: string,
    @Query('assigned_to') assignedTo?: string,
    @Query('area') area?: string,
  ) {
    return this.service.listPlans(req.user.organization_id, {
      status,
      agentId,
      assignedTo,
      area,
    });
  }

  @Get('plans/overdue')
  @Roles(...READ_ROLES)
  overduePlans(@Req() req: any) {
    return this.service.listOverduePlans(req.user.organization_id);
  }

  @Get('plans/:id')
  @Roles(...READ_ROLES)
  plan(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getPlan(req.user.organization_id, id);
  }

  @Post('plans')
  @Roles(...WRITE_ROLES)
  createPlan(@Req() req: any, @Body() body: Record<string, any>) {
    return this.service.createPlan(this.actor(req), body || {});
  }

  @Patch('plans/:id')
  @Roles(...WRITE_ROLES)
  updatePlan(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.updatePlan(this.actor(req), id, body || {});
  }

  @Post('plans/:id/status')
  @Roles(...WRITE_ROLES)
  planStatus(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { status?: IhPlanStatus },
  ) {
    return this.service.transitionPlan(
      this.actor(req),
      id,
      body?.status as IhPlanStatus,
    );
  }

  /** Re-schedule the next sampling round and reset the counter-based cadence. */
  @Post('plans/:id/resample')
  @Roles(...WRITE_ROLES)
  resample(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.resamplePlan(this.actor(req), id);
  }

  // ------------------------------------------------------------------ samples

  @Get('samples')
  @Roles(...READ_ROLES)
  samples(
    @Req() req: any,
    @Query('plan_id') planId?: string,
    @Query('agent_id') agentId?: string,
    @Query('worker_id') workerId?: string,
    @Query('status') status?: IhSampleStatus,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('exceeded') exceeded?: string,
  ) {
    return this.service.listSamples(req.user.organization_id, {
      planId,
      agentId,
      workerId,
      status,
      from,
      to,
      exceeded,
    });
  }

  @Get('samples/exceedances')
  @Roles(...READ_ROLES)
  exceedances(@Req() req: any, @Query('window_days') windowDays?: string) {
    return this.service.listExceedances(req.user.organization_id, windowDays);
  }

  @Get('samples/:id')
  @Roles(...READ_ROLES)
  sample(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getSample(req.user.organization_id, id);
  }

  @Post('samples')
  @Roles(...WRITE_ROLES)
  createSample(@Req() req: any, @Body() body: Record<string, any>) {
    return this.service.createSample(this.actor(req), body || {});
  }

  /** Batch (same-day / SEG) sample submission against a single plan. */
  @Post('samples/batch')
  @Roles(...WRITE_ROLES)
  createSamples(
    @Req() req: any,
    @Body() body: Record<string, any>,
  ) {
    return this.service.createSampleBatch(this.actor(req), body || {});
  }

  @Patch('samples/:id')
  @Roles(...WRITE_ROLES)
  updateSample(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.updateSample(this.actor(req), id, body || {});
  }

  @Post('samples/:id/status')
  @Roles(...WRITE_ROLES)
  sampleStatus(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { status?: IhSampleStatus },
  ) {
    return this.service.transitionSample(
      this.actor(req),
      id,
      body?.status as IhSampleStatus,
    );
  }

  // -------------------------------------------------------------- assessments

  @Get('assessments')
  @Roles(...READ_ROLES)
  assessments(
    @Req() req: any,
    @Query('status') status?: IhAssessmentStatus,
    @Query('risk_rating') riskRating?: IhRiskRating,
    @Query('area') area?: string,
    @Query('agent_id') agentId?: string,
  ) {
    return this.service.listAssessments(req.user.organization_id, {
      status,
      riskRating,
      area,
      agentId,
    });
  }

  @Get('assessments/:id')
  @Roles(...READ_ROLES)
  assessment(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getAssessment(req.user.organization_id, id);
  }

  @Post('assessments')
  @Roles(...WRITE_ROLES)
  createAssessment(@Req() req: any, @Body() body: Record<string, any>) {
    return this.service.createAssessment(this.actor(req), body || {});
  }

  @Patch('assessments/:id')
  @Roles(...WRITE_ROLES)
  updateAssessment(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.updateAssessment(this.actor(req), id, body || {});
  }

  @Post('assessments/:id/status')
  @Roles(...WRITE_ROLES)
  assessmentStatus(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { status?: IhAssessmentStatus },
  ) {
    return this.service.transitionAssessment(
      this.actor(req),
      id,
      body?.status as IhAssessmentStatus,
    );
  }

  // ----------------------------------------------------------------- controls

  @Get('controls')
  @Roles(...READ_ROLES)
  controls(
    @Req() req: any,
    @Query('status') status?: IhControlStatus,
    @Query('assessment_id') assessmentId?: string,
    @Query('hierarchy_level') hierarchyLevel?: IhControlHierarchy,
  ) {
    return this.service.listControls(req.user.organization_id, {
      status,
      assessmentId,
      hierarchyLevel,
    });
  }

  @Get('controls/:id')
  @Roles(...READ_ROLES)
  control(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getControl(req.user.organization_id, id);
  }

  @Post('controls')
  @Roles(...WRITE_ROLES)
  createControl(@Req() req: any, @Body() body: Record<string, any>) {
    return this.service.createControl(this.actor(req), body || {});
  }

  @Patch('controls/:id')
  @Roles(...WRITE_ROLES)
  updateControl(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.updateControl(this.actor(req), id, body || {});
  }

  @Post('controls/:id/verify')
  @Roles(...WRITE_ROLES)
  verifyControl(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.verifyControl(this.actor(req), id, body || {});
  }

  @Post('controls/:id/status')
  @Roles(...WRITE_ROLES)
  controlStatus(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { status?: IhControlStatus },
  ) {
    return this.service.transitionControl(
      this.actor(req),
      id,
      body?.status as IhControlStatus,
    );
  }

  // --------------------------------------------------------------- fit tests

  @Get('fit-tests')
  @Roles(...READ_ROLES)
  fitTests(
    @Req() req: any,
    @Query('worker_id') workerId?: string,
    @Query('status') status?: IhFitTestStatus,
    @Query('test_type') testType?: IhFitTestType,
  ) {
    return this.service.listFitTests(req.user.organization_id, {
      workerId,
      status,
      testType,
    });
  }

  @Get('fit-tests/expiring')
  @Roles(...READ_ROLES)
  expiringFitTests(
    @Req() req: any,
    @Query('window_days') windowDays?: string,
  ) {
    return this.service.listExpiringFitTests(
      req.user.organization_id,
      windowDays,
    );
  }

  @Get('fit-tests/:id')
  @Roles(...READ_ROLES)
  fitTest(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getFitTest(req.user.organization_id, id);
  }

  @Post('fit-tests')
  @Roles(...WRITE_ROLES)
  createFitTest(@Req() req: any, @Body() body: Record<string, any>) {
    return this.service.createFitTest(this.actor(req), body || {});
  }

  @Patch('fit-tests/:id')
  @Roles(...WRITE_ROLES)
  updateFitTest(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.updateFitTest(this.actor(req), id, body || {});
  }

  @Post('fit-tests/:id/status')
  @Roles(...WRITE_ROLES)
  fitTestStatus(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { status?: IhFitTestStatus },
  ) {
    return this.service.transitionFitTest(
      this.actor(req),
      id,
      body?.status as IhFitTestStatus,
    );
  }

  // ----------------------------------------------------------------- incidents

  @Get('incidents')
  @Roles(...READ_ROLES)
  incidents(
    @Req() req: any,
    @Query('status') status?: IhIncidentStatus,
    @Query('event_type') eventType?: IhIncidentType,
    @Query('agent_id') agentId?: string,
    @Query('worker_id') workerId?: string,
  ) {
    return this.service.listIncidents(req.user.organization_id, {
      status,
      eventType,
      agentId,
      workerId,
    });
  }

  @Get('incidents/:id')
  @Roles(...READ_ROLES)
  incident(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getIncident(req.user.organization_id, id);
  }

  @Post('incidents')
  @Roles(...WRITE_ROLES)
  createIncident(@Req() req: any, @Body() body: Record<string, any>) {
    return this.service.createIncident(this.actor(req), body || {});
  }

  @Patch('incidents/:id')
  @Roles(...WRITE_ROLES)
  updateIncident(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.updateIncident(this.actor(req), id, body || {});
  }

  @Post('incidents/:id/status')
  @Roles(...WRITE_ROLES)
  incidentStatus(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { status?: IhIncidentStatus },
  ) {
    return this.service.transitionIncident(
      this.actor(req),
      id,
      body?.status as IhIncidentStatus,
    );
  }

  @Get('units')
  @Roles(...READ_ROLES)
  units() {
    return this.service.listUnits();
  }
}