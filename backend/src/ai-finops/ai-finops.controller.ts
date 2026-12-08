import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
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
import {
  parseBoundedInt,
  parsePagination,
  requireFields,
  requireNumber,
} from '../utils/validation.util';
import { AiFinopsService } from './ai-finops.service';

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
  Role.FINANCE_VIEWER,
];

@Controller('api/v1/private/ai-finops')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class AiFinopsController {
  constructor(private readonly service: AiFinopsService) {}

  @Get('dashboard')
  @Roles(...READ_ROLES)
  dashboard(@Req() req: any) {
    return this.service.getFinopsDashboard(req.user.organization_id);
  }

  @Get('pricing')
  @Roles(...READ_ROLES)
  pricing() {
    return this.service.getPricingTable();
  }

  @Get('usage/summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any, @Query('days') days?: string) {
    return this.service.getUsageSummary(
      req.user.organization_id,
      parseBoundedInt(days, 30, 1, 365),
    );
  }

  @Get('usage')
  @Roles(...READ_ROLES)
  listUsage(@Req() req: any, @Query() query: any) {
    const paging = parsePagination(query, { defaultLimit: 50, maxLimit: 200 });
    return this.service.listUsage(req.user.organization_id, {
      model: query.model,
      provider: query.provider,
      feature: query.feature,
      status: query.status,
      requester_user_id: query.requester_user_id,
      from: query.from,
      to: query.to,
      page: paging.page,
      limit: paging.limit,
    });
  }

  @Post('usage')
  @Roles(...WRITE_ROLES)
  recordUsage(@Req() req: any, @Body() body: any) {
    return this.service.recordUsage(req.user, body);
  }

  @Post('usage/batch')
  @Roles(...WRITE_ROLES)
  recordBatch(@Req() req: any, @Body() body: any) {
    requireFields(body, ['records']);
    return this.service.bulkRecordUsage(req.user, body);
  }

  @Get('forecast')
  @Roles(...READ_ROLES)
  forecast(@Req() req: any) {
    return this.service.getSpendForecast(req.user.organization_id);
  }

  @Get('anomalies')
  @Roles(...READ_ROLES)
  anomalies(
    @Req() req: any,
    @Query('days') days?: string,
    @Query('sigma') sigma?: string,
  ) {
    return this.service.detectAnomalies(
      req.user.organization_id,
      parseBoundedInt(days, 30, 7, 365),
      requireNumber(sigma, 'sigma', { min: 1, max: 8 }) ?? 2.5,
    );
  }

  @Get('recommendations')
  @Roles(...READ_ROLES)
  recommendations(@Req() req: any) {
    return this.service.getOptimisationRecommendations(req.user.organization_id);
  }

  @Get('budgets')
  @Roles(...READ_ROLES)
  listBudgets(@Req() req: any, @Query() query: any) {
    return this.service.listBudgets(req.user.organization_id, {
      status: query.status,
      scope_type: query.scope_type,
    });
  }

  @Post('budgets')
  @Roles(...WRITE_ROLES)
  createBudget(@Req() req: any, @Body() body: any) {
    return this.service.createBudget(req.user, body);
  }

  @Get('budgets/:id')
  @Roles(...READ_ROLES)
  getBudget(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getBudget(req.user.organization_id, id);
  }

  @Post('budgets/evaluate')
  @Roles(...WRITE_ROLES)
  evaluateBudgets(@Req() req: any) {
    return this.service.evaluateBudgets(req.user.organization_id, req.user);
  }

  @Get('alerts')
  @Roles(...READ_ROLES)
  listAlerts(@Req() req: any, @Query() query: any) {
    return this.service.listAlerts(req.user.organization_id, {
      status: query.status,
      severity: query.severity,
    });
  }

  @Post('alerts/:id/status')
  @Roles(...WRITE_ROLES)
  updateAlertStatus(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    requireFields(body, ['status']);
    return this.service.updateAlertStatus(
      req.user.organization_id,
      id,
      body.status,
      req.user,
    );
  }
}