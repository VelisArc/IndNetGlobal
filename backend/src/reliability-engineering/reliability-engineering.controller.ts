import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { ReliabilityEngineeringService } from './reliability-engineering.service';
import {
  parsePagination,
  requireEnum,
  requireFields,
  requireNumber,
  requireString,
} from '../utils/validation.util';
import { SloKind } from './entities/slo.entity';
import { IncidentSeverity } from './entities/incident-postmortem.entity';

const WINDOWS = ['1h', '6h', '24h', '7d', '28d', '30d'] as const;

/**
 * RBAC-guarded REST surface for reliability engineering. All endpoints are
 * tenant-scoped: the organization id is always taken from the authenticated
 * principal, never from the request body.
 */
@Controller('api/v1/private/reliability')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class ReliabilityEngineeringController {
  constructor(private readonly reliability: ReliabilityEngineeringService) {}

  private orgId(req: any): string {
    return req.user.organization_id;
  }

  private actorId(req: any): string {
    return req.user.id;
  }

  /* ------------------------------------------------------------------ SLOs */

  @Post('slos')
  @Roles(Role.OWNER, Role.ORG_ADMIN, Role.PLATFORM_ADMIN)
  async createSlo(@Body() body: any, @Req() req: any) {
    requireFields(body, ['service_name', 'sli_name', 'kind', 'window', 'target']);
    return this.reliability.createSlo({
      organization_id: this.orgId(req),
      service_name: requireString(body.service_name, 'service_name', {
        required: true,
        max: 120,
      }) as string,
      sli_name: requireString(body.sli_name, 'sli_name', { required: true, max: 160 }) as string,
      kind: requireEnum(body.kind, 'kind', [
        'availability',
        'latency',
        'error_rate',
        'throughput',
        'saturation',
      ]) as SloKind,
      window: requireEnum(body.window, 'window', WINDOWS),
      target: requireNumber(body.target, 'target', { required: true, min: 0 }) as number,
      comparison: body.comparison,
      aggregation: body.aggregation,
      description: body.description,
      actor_user_id: this.actorId(req),
    });
  }

  @Get('slos')
  @Roles(
    Role.OWNER,
    Role.ORG_ADMIN,
    Role.PLATFORM_ADMIN,
    Role.VIEWER,
    Role.FINANCE_VIEWER,
  )
  async listSlos(@Query() query: any, @Req() req: any) {
    const { page, limit } = parsePagination(query, { defaultLimit: 50, maxLimit: 200 });
    return this.reliability.listSlos({
      organization_id: this.orgId(req),
      service_name: query.service_name,
      kind: query.kind,
      status: query.status,
      page,
      limit,
    });
  }

  @Post('slos/:id/observations')
  @Roles(Role.OWNER, Role.ORG_ADMIN, Role.PLATFORM_ADMIN)
  async recordObservation(
    @Param('id') id: string,
    @Body() body: any,
    @Req() req: any,
  ) {
    requireFields(body, ['good', 'total']);
    return this.reliability.recordSliObservation({
      organization_id: this.orgId(req),
      slo_id: id,
      good: requireNumber(body.good, 'good', { required: true, min: 0 }) as number,
      total: requireNumber(body.total, 'total', { required: true, min: 0 }) as number,
      actor_user_id: this.actorId(req),
    });
  }

  @Post('slos/evaluate')
  @Roles(Role.OWNER, Role.ORG_ADMIN, Role.PLATFORM_ADMIN)
  async evaluateAll(@Req() req: any) {
    return this.reliability.evaluateAll({
      organization_id: this.orgId(req),
      actor_user_id: this.actorId(req),
    });
  }

  @Get('budget-decisions/:service')
  @Roles(Role.OWNER, Role.ORG_ADMIN, Role.PLATFORM_ADMIN, Role.VIEWER)
  async budgetDecision(@Param('service') serviceName: string, @Req() req: any) {
    return this.reliability.evaluateBudgetDecision({
      organization_id: this.orgId(req),
      service_name: serviceName,
      actor_user_id: this.actorId(req),
    });
  }

  @Post('error-budget-policies')
  @Roles(Role.OWNER, Role.ORG_ADMIN, Role.PLATFORM_ADMIN)
  async upsertPolicy(@Body() body: any, @Req() req: any) {
    requireFields(body, ['service_name']);
    return this.reliability.upsertErrorBudgetPolicy({
      organization_id: this.orgId(req),
      service_name: requireString(body.service_name, 'service_name', {
        required: true,
        max: 120,
      }) as string,
      warn_burn_rate: requireNumber(body.warn_burn_rate, 'warn_burn_rate', { min: 0 }),
      freeze_burn_rate: requireNumber(body.freeze_burn_rate, 'freeze_burn_rate', { min: 0 }),
      escalate_burn_rate: requireNumber(body.escalate_burn_rate, 'escalate_burn_rate', {
        min: 0,
      }),
      warn_action: body.warn_action,
      freeze_action: body.freeze_action,
      escalate_action: body.escalate_action,
      active: body.active,
      notes: body.notes,
      actor_user_id: this.actorId(req),
    });
  }

  /* ------------------------------------------------------------ postmortems */

  @Post('postmortems')
  @Roles(Role.OWNER, Role.ORG_ADMIN, Role.PLATFORM_ADMIN)
  async createPostmortem(@Body() body: any, @Req() req: any) {
    requireFields(body, [
      'service_name',
      'title',
      'severity',
      'started_at',
      'detected_at',
      'customer_impact',
    ]);
    return this.reliability.createPostmortem({
      organization_id: this.orgId(req),
      service_name: requireString(body.service_name, 'service_name', {
        required: true,
        max: 120,
      }) as string,
      title: requireString(body.title, 'title', { required: true, max: 200 }) as string,
      severity: requireEnum(body.severity, 'severity', ['sev1', 'sev2', 'sev3', 'sev4']) as IncidentSeverity,
      started_at: body.started_at,
      detected_at: body.detected_at,
      mitigated_at: body.mitigated_at,
      resolved_at: body.resolved_at,
      customer_impact: requireString(body.customer_impact, 'customer_impact', {
        required: true,
        max: 500,
      }) as string,
      timeline: body.timeline,
      contributing_factors: body.contributing_factors,
      action_items: body.action_items,
      what_went_well: body.what_went_well,
      lessons_learned: body.lessons_learned,
      notes: body.notes,
      actor_user_id: this.actorId(req),
    });
  }

  @Get('postmortems')
  @Roles(Role.OWNER, Role.ORG_ADMIN, Role.PLATFORM_ADMIN, Role.VIEWER)
  async listPostmortems(@Query() query: any, @Req() req: any) {
    const { page, limit } = parsePagination(query, { defaultLimit: 25, maxLimit: 100 });
    // List is thin: filtering is by service/severity via the stats endpoints,
    // which are the ones operators actually query during a review.
    const stats = await this.reliability.getPostmortemStats({
      organization_id: this.orgId(req),
      days: 3650,
      service_name: query.service_name,
    });
    return { ...stats, page, limit };
  }

  @Get('postmortems/stats')
  @Roles(Role.OWNER, Role.ORG_ADMIN, Role.PLATFORM_ADMIN, Role.VIEWER)
  async postmortemStats(@Query() query: any, @Req() req: any) {
    return this.reliability.getPostmortemStats({
      organization_id: this.orgId(req),
      days: query.days ? Number(query.days) : 90,
      service_name: query.service_name,
    });
  }

  @Post('postmortems/:id/transitions')
  @Roles(Role.OWNER, Role.ORG_ADMIN, Role.PLATFORM_ADMIN)
  async transitionPostmortem(
    @Param('id') id: string,
    @Body() body: any,
    @Req() req: any,
  ) {
    requireFields(body, ['status']);
    return this.reliability.transitionPostmortem({
      organization_id: this.orgId(req),
      postmortem_id: id,
      status: body.status,
      notes: body.notes,
      actor_user_id: this.actorId(req),
    });
  }

  /* -------------------------------------------------------------- runbooks */

  @Post('runbooks')
  @Roles(Role.OWNER, Role.ORG_ADMIN, Role.PLATFORM_ADMIN)
  async createRunbook(@Body() body: any, @Req() req: any) {
    requireFields(body, ['service_name', 'name']);
    return this.reliability.createRunbook({
      organization_id: this.orgId(req),
      service_name: requireString(body.service_name, 'service_name', {
        required: true,
        max: 120,
      }) as string,
      name: requireString(body.name, 'name', { required: true, max: 120 }) as string,
      description: body.description,
      triggers: body.triggers,
      steps: body.steps,
      on_call_roles: body.on_call_roles,
      actor_user_id: this.actorId(req),
    });
  }

  @Get('runbooks')
  @Roles(Role.OWNER, Role.ORG_ADMIN, Role.PLATFORM_ADMIN, Role.VIEWER)
  async listRunbooks(@Query() query: any, @Req() req: any) {
    const { page, limit } = parsePagination(query, { defaultLimit: 25, maxLimit: 100 });
    return this.reliability.getRunbookCoverage({
      organization_id: this.orgId(req),
      stale_days: query.stale_days ? Number(query.stale_days) : 90,
    }).then((coverage) => ({ ...coverage, page, limit }));
  }

  @Post('runbooks/:id/activate')
  @Roles(Role.OWNER, Role.ORG_ADMIN, Role.PLATFORM_ADMIN)
  async activateRunbook(@Param('id') id: string, @Body() body: any, @Req() req: any) {
    return this.reliability.activateRunbook({
      organization_id: this.orgId(req),
      runbook_id: id,
      review_notes: body.review_notes,
      actor_user_id: this.actorId(req),
    });
  }

  @Post('runbooks/:id/executions')
  @Roles(Role.OWNER, Role.ORG_ADMIN, Role.PLATFORM_ADMIN, Role.VIEWER)
  async startExecution(@Param('id') id: string, @Body() body: any, @Req() req: any) {
    return this.reliability.startRunbookExecution({
      organization_id: this.orgId(req),
      runbook_id: id,
      trigger_signature: body.trigger_signature,
      incident_id: body.incident_id,
      started_by: body.started_by ?? this.actorId(req),
      actor_user_id: this.actorId(req),
    });
  }

  @Post('executions/:id/steps')
  @Roles(Role.OWNER, Role.ORG_ADMIN, Role.PLATFORM_ADMIN, Role.VIEWER)
  async recordStep(
    @Param('id') id: string,
    @Body() body: any,
    @Req() req: any,
  ) {
    requireFields(body, ['step_id', 'status']);
    return this.reliability.recordExecutionStep({
      organization_id: this.orgId(req),
      execution_id: id,
      step_id: requireString(body.step_id, 'step_id', { required: true, max: 120 }) as string,
      status: requireEnum(body.status, 'status', ['skipped', 'succeeded', 'failed']),
      output: body.output,
      error: body.error,
      actor_user_id: this.actorId(req),
    });
  }
}