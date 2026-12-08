import {
  Controller,
  Get,
  Query,
  Req,
  UseGuards,
  ParseUUIDPipe,
  Body,
  Post,
} from '@nestjs/common';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../../guards/org-scope.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { Role } from '../../auth/dto/login.dto';
import { AdvancedRiskAnalyticsService, RiskAnalyticsQuery, RiskTrendAnalysis } from '../advanced-risk-analytics.service';
import { User } from '../../iam/entities/user.entity';

@Controller('api/v1/private/risk-analytics')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
@Roles(
  Role.SUPER_ADMIN,
  Role.OWNER,
  Role.ORG_ADMIN,
  Role.THIRD_PARTY_RISK_MANAGER,
  Role.VIEWER,
)
export class AdvancedRiskAnalyticsController {
  constructor(
    private readonly riskAnalyticsService: AdvancedRiskAnalyticsService,
  ) {}

  @Get('analytics')
  @Roles(Role.ORG_ADMIN, Role.THIRD_PARTY_RISK_MANAGER, Role.VIEWER)
  async getRiskAnalytics(
    @CurrentUser() user: User,
    @Query('category') category?: string,
    @Query('minSeverity') minSeverity?: string,
    @Query('maxSeverity') maxSeverity?: string,
    @Query('status') status?: string,
    @Query('dateFrom') dateFrom?: string,
    @Query('dateTo') dateTo?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const query: RiskAnalyticsQuery = {};

    if (category) query.category = category;
    if (minSeverity) query.minSeverity = minSeverity as any;
    if (maxSeverity) query.maxSeverity = maxSeverity as any;
    if (status) query.status = status as any;
    if (dateFrom || dateTo) {
      query.dateRange = {
        from: dateFrom ? new Date(dateFrom) : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
        to: dateTo ? new Date(dateTo) : new Date(),
      };
    }
    if (page) query.page = parseInt(page, 10);
    if (limit) query.limit = parseInt(limit, 10);

    return this.riskAnalyticsService.getRiskAnalytics(user.organization_id, query);
  }

  @Get('trends')
  @Roles(Role.ORG_ADMIN, Role.THIRD_PARTY_RISK_MANAGER)
  async getRiskTrends(
    @CurrentUser() user: User,
    @Query('days') days?: string,
  ) {
    const timeRangeDays = days ? parseInt(days, 10) : 30;
    return this.riskAnalyticsService.getRiskTrendAnalysis(user.organization_id, timeRangeDays);
  }

  @Get('predictions/escalations')
  @Roles(Role.ORG_ADMIN, Role.THIRD_PARTY_RISK_MANAGER)
  async getPredictedEscalations(
    @CurrentUser() user: User,
    @Query('lookAheadDays') lookAheadDays?: string,
  ) {
    const lookAhead = lookAheadDays ? parseInt(lookAheadDays, 10) : 7;
    return this.riskAnalyticsService.predictRiskEscalations(user.organization_id, lookAhead);
  }

  @Get('correlation-matrix')
  @Roles(Role.ORG_ADMIN, Role.THIRD_PARTY_RISK_MANAGER, Role.VIEWER)
  async getCorrelationMatrix(
    @CurrentUser() user: User,
  ) {
    return this.riskAnalyticsService.getRiskCorrelationMatrix(user.organization_id);
  }

  @Get('deduplication')
  @Roles(Role.ORG_ADMIN, Role.THIRD_PARTY_RISK_MANAGER)
  async getDeduplicationReport(
    @CurrentUser() user: User,
  ) {
    return this.riskAnalyticsService.getRiskDeduplicationReport(user.organization_id);
  }

  @Post('insights/from-events')
  @Roles(Role.ORG_ADMIN, Role.THIRD_PARTY_RISK_MANAGER)
  async generateInsightsFromEvents(
    @CurrentUser() user: User,
    @Body() body: { eventTypes?: string[] },
  ) {
    return this.riskAnalyticsService.generateRiskInsightFromEvents(
      user.organization_id,
      body.eventTypes || ['SUPPLY_DISRUPTION', 'DEMAND_SPIKE', 'MARKET_VOLATILITY'],
    );
  }
}