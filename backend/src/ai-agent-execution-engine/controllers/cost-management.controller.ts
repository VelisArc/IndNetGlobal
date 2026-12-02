import {
  Controller,
  Get,
  Body,
  Param,
  Query,
  ParseUUIDPipe,
  UseGuards,
  DefaultValuePipe,
  ParseIntPipe, Post,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { Roles } from '../../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { OrgScopeGuard } from '../../guards/org-scope.guard';
import { OrganizationContext } from '../../iam/decorators/organization-context.decorator';

import { CostManagementService } from '../services/cost-management.service';

@ApiTags('AI Execution Cost Management')
@ApiBearerAuth()
@Controller('api/v1/execution-cost')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class CostManagementController {
  constructor(
    private readonly costManagementService: CostManagementService,
  ) {}

  // ============================================================================
  // COST SUMMARY ENDPOINTS
  // ============================================================================

  @Get('summary')
  @Roles('admin', 'owner', 'developer', 'viewer')
  @ApiOperation({ summary: 'Get cost summary for an organization' })
  @ApiQuery({ name: 'period', required: false, enum: ['24h', '7d', '30d', '90d', 'all'] })
  @ApiQuery({ name: 'groupBy', required: false, enum: ['day', 'week', 'month', 'status', 'trigger', 'template'] })
  async getCostSummary(
    @Query('period', new DefaultValuePipe('7d')) period: '24h' | '7d' | '30d' | '90d' | 'all',
    @Query('groupBy', new DefaultValuePipe('day')) groupBy: 'day' | 'week' | 'month' | 'status' | 'trigger' | 'template',
    @OrganizationContext() organizationId: string,
  ) {
    return this.costManagementService.getCostSummary(organizationId, period, groupBy);
  }

  @Get('breakdown')
  @Roles('admin', 'owner', 'developer', 'viewer')
  @ApiOperation({ summary: 'Get detailed cost breakdown' })
  @ApiQuery({ name: 'period', required: false, enum: ['24h', '7d', '30d', '90d', 'all'] })
  @ApiQuery({ name: 'category', required: false, enum: ['compute', 'storage', 'network', 'api', 'all'] })
  async getCostBreakdown(
    @Query('period', new DefaultValuePipe('7d')) period: '24h' | '7d' | '30d' | '90d' | 'all',
    @OrganizationContext() organizationId: string,
    @Query('category') category?: 'compute' | 'storage' | 'network' | 'api' | 'all',
  ) {
    const metricMap: Record<string, 'per-execution' | 'per-user' | 'per-template'> = {
      all: 'per-execution',
      compute: 'per-execution',
      storage: 'per-template',
      network: 'per-user',
      api: 'per-execution',
    };
    return this.costManagementService.getCostBreakdown(
      organizationId,
      period,
      metricMap[category || 'all'] || 'per-execution',
    );
  }

  // ============================================================================
  // BUDGET & ALERT ENDPOINTS
  // ============================================================================

  @Get('budget')
  @Roles('admin', 'owner', 'developer', 'viewer')
  @ApiOperation({ summary: 'Get budget configuration and status' })
  async getBudgetStatus(
    @OrganizationContext() organizationId: string,
  ) {
    return this.costManagementService.getBudgetStatus(organizationId);
  }

  @Post('budget')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Set or update budget configuration' })
  @ApiResponse({ status: 200, description: 'Budget updated' })
  async setBudget(
    @Body() body: {
      monthlyBudgetUsd: number;
      warningThreshold?: number;
      criticalThreshold?: number;
      alertChannels?: {
        email?: string[];
        slack?: string[];
        webhook?: string[];
      };
    },
    @OrganizationContext() organizationId: string,
  ) {
    return this.costManagementService.setBudgetConfiguration(
      organizationId,
      body.monthlyBudgetUsd,
      body.warningThreshold,
      body.criticalThreshold,
      body.alertChannels,
    );
  }

  @Post('budget/reset-tracking')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Reset budget tracking cycle' })
  async resetBudgetTracking(
    @OrganizationContext() organizationId: string,
  ) {
    return this.costManagementService.resetBudgetTracking(organizationId);
  }

  @Get('alerts/history')
  @Roles('admin', 'owner', 'developer', 'viewer')
  @ApiOperation({ summary: 'Get cost alert history' })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async getAlertHistory(
    @Query('limit', new DefaultValuePipe(50), ParseIntPipe) limit: number,
    @OrganizationContext() organizationId: string,
  ) {
    return this.costManagementService.getAlertHistory(organizationId, limit);
  }

  // ============================================================================
  // COST OPTIMIZATION ENDPOINTS
  // ============================================================================

  @Get('optimization/suggestions')
  @Roles('admin', 'owner', 'developer', 'viewer')
  @ApiOperation({ summary: 'Get cost optimization suggestions' })
  async getOptimizationSuggestions(
    @OrganizationContext() organizationId: string,
  ) {
    return this.costManagementService.getOptimizationSuggestions(organizationId);
  }

  @Post('optimization/execute')
  @Roles('admin', 'owner', 'developer')
  @ApiOperation({ summary: 'Execute cost optimization action' })
  @ApiResponse({ status: 200, description: 'Optimization executed' })
  async executeOptimization(
    @Body() body: {
      action: 'pause_non_essential' | 'scale_down' | 'cancel_high_cost' | 'optimize_templates';
      scope?: 'all' | 'specific';
      executionIds?: string[];
      threshold?: number;
    },
    @OrganizationContext() organizationId: string,
  ) {
    return this.costManagementService.executeOptimization(
      organizationId,
      body.action,
      body.scope,
      body.executionIds,
      body.threshold,
    );
  }

  // ============================================================================
  // INVOICE & BILLING ENDPOINTS
  // ============================================================================

  @Get('invoice')
  @Roles('admin', 'owner', 'developer', 'viewer')
  @ApiOperation({ summary: 'Generate usage invoice' })
  @ApiQuery({ name: 'period', required: false, enum: ['24h', '7d', '30d', 'custom'] })
  @ApiQuery({ name: 'startDate', required: false })
  @ApiQuery({ name: 'endDate', required: false })
  async generateInvoice(
    @Query('period', new DefaultValuePipe('30d')) period: '24h' | '7d' | '30d' | 'custom',
    @OrganizationContext() organizationId: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    const start = startDate ? new Date(startDate) : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const end = endDate ? new Date(endDate) : new Date();

    return this.costManagementService.generateInvoice(organizationId, start, end);
  }

  @Get('invoice/history')
  @Roles('admin', 'owner', 'developer', 'viewer')
  @ApiOperation({ summary: 'Get invoice history' })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async getInvoiceHistory(
    @Query('limit', new DefaultValuePipe(10), ParseIntPipe) limit: number,
    @OrganizationContext() organizationId: string,
  ) {
    return this.costManagementService.getInvoiceHistory(organizationId, limit);
  }

  // ============================================================================
  // COST COMPARISON ENDPOINTS
  // ============================================================================

  @Post('comparison/benchmark')
  @Roles('admin', 'owner', 'developer', 'viewer')
  @ApiOperation({ summary: 'Compare execution costs against benchmarks' })
  async compareCostWithBenchmark(
    @Body() body: {
      executionIds: string[];
      benchmarkType?: 'industry' | 'peer' | 'historical';
    },
    @OrganizationContext() organizationId: string,
  ) {
    return this.costManagementService.compareCostWithBenchmark(
      organizationId,
      body.executionIds,
      body.benchmarkType || 'historical',
    );
  }

  // ============================================================================
  // FORECASTING ENDPOINTS
  // ============================================================================

  @Get('forecasting')
  @Roles('admin', 'owner', 'developer', 'viewer')
  @ApiOperation({ summary: 'Get cost forecasting predictions' })
  @ApiQuery({ name: 'days', required: false, type: Number })
  @ApiQuery({ name: 'granularity', required: false, enum: ['daily', 'weekly', 'hourly'] })
  async getCostForecast(
    @Query('days', new DefaultValuePipe(30), ParseIntPipe) days: number,
    @Query('granularity', new DefaultValuePipe('daily')) granularity: 'daily' | 'weekly' | 'hourly',
    @OrganizationContext() organizationId: string,
  ) {
    return this.costManagementService.getCostForecast(organizationId, days, granularity);
  }

  @Get('forecasting/scenarios')
  @Roles('admin', 'owner', 'developer', 'viewer')
  @ApiOperation({ summary: 'Get cost forecast scenarios' })
  async getForecastScenarios(
    @OrganizationContext() organizationId: string,
  ) {
    return this.costManagementService.getForecastScenarios(organizationId);
  }

  // ============================================================================
  // EXPORT ENDPOINTS
  // ============================================================================

  @Get('export/csv')
  @Roles('admin', 'owner', 'developer')
  @ApiOperation({ summary: 'Export cost data as CSV' })
  @ApiQuery({ name: 'period', required: false, enum: ['24h', '7d', '30d', '90d', 'all'] })
  async exportCostCsv(
    @Query('period', new DefaultValuePipe('30d')) period: '24h' | '7d' | '30d' | '90d' | 'all',
    @OrganizationContext() organizationId: string,
  ) {
    return this.costManagementService.exportCostData(organizationId, period, 'csv');
  }

  @Get('export/json')
  @Roles('admin', 'owner', 'developer')
  @ApiOperation({ summary: 'Export cost data as JSON' })
  @ApiQuery({ name: 'period', required: false, enum: ['24h', '7d', '30d', '90d', 'all'] })
  async exportCostJson(
    @Query('period', new DefaultValuePipe('30d')) period: '24h' | '7d' | '30d' | '90d' | 'all',
    @OrganizationContext() organizationId: string,
  ) {
    return this.costManagementService.exportCostData(organizationId, period, 'json');
  }
}