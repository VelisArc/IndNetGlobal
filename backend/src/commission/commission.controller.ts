import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Role } from '../auth/dto/login.dto';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { CommissionService } from './commission.service';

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

/** Compensation structures are privileged: only sales leadership and finance write. */
const WRITE_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
];

/** Releasing money is a separate, narrower right than designing a plan. */
const PAYOUT_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.FINANCE_VIEWER,
];

const STATEMENT_TRANSITIONS = ['approved', 'paid', 'cancelled'] as const;
const CLAWBACK_RESOLUTIONS = ['recovered', 'waived', 'written_off'] as const;

@Controller('api/v1/private/commission')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class CommissionController {
  constructor(private readonly service: CommissionService) {}

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any, @Query('period') period?: string) {
    return this.service.summarize(req.user.organization_id, period);
  }

  // ------------------------------------------------------------------ plans

  @Get('plans')
  @Roles(...READ_ROLES)
  plans(@Req() req: any) {
    return this.service.listPlans(req.user.organization_id);
  }

  @Post('plans')
  @Roles(...WRITE_ROLES)
  createPlan(@Req() req: any, @Body() body: any) {
    return this.service.createPlan(req.user, body);
  }

  @Get('plans/:id')
  @Roles(...READ_ROLES)
  plan(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getPlan(req.user.organization_id, id);
  }

  @Post('plans/:id/tiers')
  @Roles(...WRITE_ROLES)
  createTier(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.service.createTier(req.user, id, body);
  }

  @Delete('tiers/:id')
  @Roles(...WRITE_ROLES)
  deleteTier(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.deleteTier(req.user, id);
  }

  @Post('plans/:id/default')
  @Roles(...WRITE_ROLES)
  setDefault(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    if (typeof body?.is_default !== 'boolean') {
      throw new BadRequestException('is_default must be a boolean');
    }
    return this.service.setDefaultPlan(req.user, id, body.is_default);
  }

  // ----------------------------------------------------------------- quotas

  @Get('quotas')
  @Roles(...READ_ROLES)
  quotas(@Req() req: any, @Query('period') period?: string) {
    return this.service.listQuotas(req.user.organization_id, period);
  }

  @Post('quotas')
  @Roles(...WRITE_ROLES)
  upsertQuota(@Req() req: any, @Body() body: any) {
    return this.service.upsertQuota(req.user, body);
  }

  // ------------------------------------------------------------- attainment

  @Get('attainment')
  @Roles(...READ_ROLES)
  attainment(@Req() req: any, @Query('period') period?: string) {
    return this.service.attainment(req.user.organization_id, period);
  }

  // --------------------------------------------------------------- statements

  @Get('statements')
  @Roles(...READ_ROLES)
  statements(
    @Req() req: any,
    @Query('period') period?: string,
    @Query('user_id') user_id?: string,
    @Query('status') status?: string,
  ) {
    return this.service.listStatements(req.user.organization_id, { period, user_id, status });
  }

  @Post('statements/generate')
  @Roles(...WRITE_ROLES)
  generate(
    @Req() req: any,
    @Body() body: { period?: string; user_id?: string } | undefined,
  ) {
    return this.service.generateStatements(req.user, {
      period: body?.period,
      user_id: body?.user_id,
    });
  }

  @Post('statements/:id/transition')
  @Roles(...WRITE_ROLES)
  transition(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    if (!STATEMENT_TRANSITIONS.includes(body?.status)) {
      throw new BadRequestException(
        `status must be one of: ${STATEMENT_TRANSITIONS.join(', ')}`,
      );
    }
    return this.service.transitionStatement(req.user, id, body.status, body);
  }

  // ----------------------------------------------------------------- payouts

  @Get('payouts')
  @Roles(...READ_ROLES)
  payouts(@Req() req: any, @Query('period') period?: string) {
    return this.service.listPayouts(req.user.organization_id, period);
  }

  @Post('statements/:id/payouts')
  @Roles(...PAYOUT_ROLES)
  createPayout(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.service.createPayout(req.user, id, body);
  }

  // ------------------------------------------------------------- adjustments

  @Get('adjustments')
  @Roles(...READ_ROLES)
  adjustments(
    @Req() req: any,
    @Query('period') period?: string,
    @Query('user_id') user_id?: string,
  ) {
    return this.service.listAdjustments(req.user.organization_id, period, user_id);
  }

  @Post('adjustments')
  @Roles(...WRITE_ROLES)
  createAdjustment(@Req() req: any, @Body() body: any) {
    return this.service.createAdjustment(req.user, body);
  }

  // -------------------------------------------------------------- claw-backs

  @Get('clawbacks')
  @Roles(...READ_ROLES)
  clawbacks(@Req() req: any, @Query('period') period?: string) {
    return this.service.listClawbacks(req.user.organization_id, period);
  }

  @Post('clawbacks')
  @Roles(...WRITE_ROLES)
  createClawback(@Req() req: any, @Body() body: any) {
    return this.service.createClawback(req.user, body);
  }

  @Post('clawbacks/:id/resolve')
  @Roles(...WRITE_ROLES)
  resolveClawback(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    if (!CLAWBACK_RESOLUTIONS.includes(body?.status)) {
      throw new BadRequestException(
        `status must be one of: ${CLAWBACK_RESOLUTIONS.join(', ')}`,
      );
    }
    return this.service.resolveClawback(req.user, id, body.status);
  }
}