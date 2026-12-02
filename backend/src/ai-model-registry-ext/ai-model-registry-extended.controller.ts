import {
  Controller,
  Get,
  Post,
  Put,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  Req,
  UseGuards,
  HttpCode,
  HttpStatus,
  ParseUUIDPipe,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentOrg } from '../auth/decorators/current-user.decorator';

import { AiModelRegistryExtendedService } from './ai-model-registry-extended.service';
import {
  CreateMonitoringConfigDto,
  UpdateMonitoringConfigDto,
  RecordPerformanceSnapshotDto,
  MonitoringFiltersDto,
} from './dto/monitoring.dto';
import {
  CreateRetrainingJobDto,
  UpdateRetrainingJobDto,
  CreateAutoRetrainPolicyDto,
  RetrainingFiltersDto,
} from './dto/retraining.dto';
import {
  CreateGovernanceRequirementsDto,
  UpdateGovernanceRequirementsDto,
  CreateComplianceAuditDto,
  GovernanceFiltersDto,
} from './dto/governance.dto';
import {
  CreateModelCostDto,
  UpdateModelCostDto,
  CreateCostOptimizationRecommendationDto,
  CostOptimizationFilterDto,
  CostReportQueryDto,
} from './dto/costs.dto';

@ApiTags('AI Model Registry Extended')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('api/v1/private/ai-model-registry-ext')
export class AiModelRegistryExtendedController {
  constructor(private readonly service: AiModelRegistryExtendedService) {}

  // ==================== MONITORING ====================

  @Post('models/:modelId/monitoring')
  @Roles('owner', 'admin', 'ml_engineer')
  @ApiOperation({ summary: 'Create monitoring configuration for a model' })
  @ApiResponse({ status: 201 })
  async createMonitoringConfig(
    @CurrentOrg() organizationId: string,
    @Param('modelId', ParseUUIDPipe) modelId: string,
    @Body() dto: CreateMonitoringConfigDto,
    @Req() req: any,
  ) {
    return this.service.createMonitoringConfig(organizationId, modelId, dto, req.user.id);
  }

  @Get('models/:modelId/monitoring')
  @Roles('owner', 'admin', 'ml_engineer', 'viewer')
  @ApiOperation({ summary: 'Get monitoring configuration for a model' })
  @ApiResponse({ status: 200 })
  async getMonitoringConfig(
    @CurrentOrg() organizationId: string,
    @Param('modelId', ParseUUIDPipe) modelId: string,
  ) {
    return this.service.getMonitoringConfig(organizationId, modelId);
  }

  @Patch('models/:modelId/monitoring')
  @Roles('owner', 'admin', 'ml_engineer')
  @ApiOperation({ summary: 'Update monitoring configuration for a model' })
  @ApiResponse({ status: 200 })
  async updateMonitoringConfig(
    @CurrentOrg() organizationId: string,
    @Param('modelId', ParseUUIDPipe) modelId: string,
    @Body() dto: UpdateMonitoringConfigDto,
  ) {
    return this.service.updateMonitoringConfig(organizationId, modelId, dto);
  }

  @Delete('models/:modelId/monitoring')
  @Roles('owner', 'admin', 'ml_engineer')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete monitoring configuration for a model' })
  async deleteMonitoringConfig(
    @CurrentOrg() organizationId: string,
    @Param('modelId', ParseUUIDPipe) modelId: string,
  ) {
    return this.service.deleteMonitoringConfig(organizationId, modelId);
  }

  @Post('models/:modelId/performance-snapshots')
  @Roles('owner', 'admin', 'ml_engineer')
  @ApiOperation({ summary: 'Record a performance snapshot for a model' })
  @ApiResponse({ status: 201 })
  async recordPerformanceSnapshot(
    @CurrentOrg() organizationId: string,
    @Param('modelId', ParseUUIDPipe) modelId: string,
    @Body() dto: RecordPerformanceSnapshotDto,
  ) {
    return this.service.recordPerformanceSnapshot(organizationId, {
      ...dto,
      model_id: modelId,
    });
  }

  @Get('models/:modelId/performance-snapshots')
  @Roles('owner', 'admin', 'ml_engineer', 'viewer')
  @ApiOperation({ summary: 'Get performance history for a model' })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'from', required: false, type: String })
  @ApiQuery({ name: 'to', required: false, type: String })
  async getPerformanceHistory(
    @CurrentOrg() organizationId: string,
    @Param('modelId', ParseUUIDPipe) modelId: string,
    @Query('limit') limit?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.service.getPerformanceHistory(organizationId, modelId, {
      limit: limit ? parseInt(limit, 10) : 100,
      from: from ? new Date(from) : undefined,
      to: to ? new Date(to) : undefined,
    });
  }

  // ==================== RETRAINING ====================

  @Post('retraining-jobs')
  @Roles('owner', 'admin', 'ml_engineer')
  @ApiOperation({ summary: 'Create a retraining job' })
  @ApiResponse({ status: 201 })
  async createRetrainingJob(
    @CurrentOrg() organizationId: string,
    @Body() dto: CreateRetrainingJobDto,
    @Req() req: any,
  ) {
    return this.service.createRetrainingJob(organizationId, dto, req.user.id);
  }

  @Get('retraining-jobs')
  @Roles('owner', 'admin', 'ml_engineer', 'viewer')
  @ApiOperation({ summary: 'List retraining jobs' })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'trigger_type', required: false })
  @ApiQuery({ name: 'strategy', required: false })
  async listRetrainingJobs(
    @CurrentOrg() organizationId: string,
    @Query() filters: RetrainingFiltersDto,
  ) {
    return this.service.listRetrainingJobs(organizationId, filters);
  }

  @Get('retraining-jobs/:id')
  @Roles('owner', 'admin', 'ml_engineer', 'viewer')
  @ApiOperation({ summary: 'Get a retraining job by ID' })
  async getRetrainingJob(
    @CurrentOrg() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.getRetrainingJob(organizationId, id);
  }

  @Put('retraining-jobs/:id')
  @Roles('owner', 'admin', 'ml_engineer')
  @ApiOperation({ summary: 'Update a retraining job' })
  async updateRetrainingJob(
    @CurrentOrg() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateRetrainingJobDto,
  ) {
    return this.service.updateRetrainingJob(organizationId, id, dto);
  }

  @Delete('retraining-jobs/:id')
  @Roles('owner', 'admin', 'ml_engineer')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cancel a retraining job' })
  async cancelRetrainingJob(
    @CurrentOrg() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.cancelRetrainingJob(organizationId, id);
  }

  @Post('models/:modelId/auto-retrain-policy')
  @Roles('owner', 'admin', 'ml_engineer')
  @ApiOperation({ summary: 'Create auto-retrain policy for a model' })
  @ApiResponse({ status: 201 })
  async createAutoRetrainPolicy(
    @CurrentOrg() organizationId: string,
    @Param('modelId', ParseUUIDPipe) modelId: string,
    @Body() dto: CreateAutoRetrainPolicyDto,
    @Req() req: any,
  ) {
    return this.service.createAutoRetrainPolicy(organizationId, {
      ...dto,
      model_id: modelId,
    }, req.user.id);
  }

  @Get('models/:modelId/auto-retrain-policy')
  @Roles('owner', 'admin', 'ml_engineer', 'viewer')
  @ApiOperation({ summary: 'Get auto-retrain policy for a model' })
  async getAutoRetrainPolicy(
    @CurrentOrg() organizationId: string,
    @Param('modelId', ParseUUIDPipe) modelId: string,
  ) {
    return this.service.getAutoRetrainPolicy(organizationId, modelId);
  }

  // ==================== GOVERNANCE ====================

  @Post('models/:modelId/governance')
  @Roles('owner', 'admin', 'ml_engineer', 'compliance')
  @ApiOperation({ summary: 'Create governance requirements for a model' })
  @ApiResponse({ status: 201 })
  async createGovernanceRequirements(
    @CurrentOrg() organizationId: string,
    @Param('modelId', ParseUUIDPipe) modelId: string,
    @Body() dto: CreateGovernanceRequirementsDto,
    @Req() req: any,
  ) {
    return this.service.createGovernanceRequirements(organizationId, modelId, dto, req.user.id);
  }

  @Get('models/:modelId/governance')
  @Roles('owner', 'admin', 'ml_engineer', 'viewer', 'compliance')
  @ApiOperation({ summary: 'Get governance requirements for a model' })
  async getGovernanceRequirements(
    @CurrentOrg() organizationId: string,
    @Param('modelId', ParseUUIDPipe) modelId: string,
  ) {
    return this.service.getGovernanceRequirements(organizationId, modelId);
  }

  @Get('models/:modelId/compliance-audits')
  @Roles('owner', 'admin', 'ml_engineer', 'viewer', 'compliance')
  @ApiOperation({ summary: 'List compliance audits for a model' })
  @ApiResponse({ status: 200 })
  async listComplianceAudits(
    @CurrentOrg() organizationId: string,
    @Param('modelId', ParseUUIDPipe) modelId: string,
  ) {
    return this.service.listComplianceAudits(organizationId, modelId);
  }

  @ApiOperation({ summary: 'Create compliance audit' })
  @ApiResponse({ status: 201 })
  @Post(['models/:modelId/compliance-audit', 'models/:modelId/compliance-audits'])
  async createComplianceAudit(
    @CurrentOrg() organizationId: string,
    @Param('modelId', ParseUUIDPipe) modelId: string,
    @Body() dto: CreateComplianceAuditDto,
    @Req() req: any,
  ) {
    return this.service.createComplianceAudit(organizationId, modelId, dto, req.user.id);
  }

  @Post('access-logs')
  @Roles('owner', 'admin', 'ml_engineer')
  @ApiOperation({ summary: 'Log model access' })
  @ApiResponse({ status: 201 })
  async logModelAccess(
    @CurrentOrg() organizationId: string,
    @Body() dto: {
      model_id: string;
      action: string;
      resource_id?: string;
      request_payload?: Record<string, any>;
    },
    @Req() req: any,
  ) {
    return this.service.logModelAccess(
      organizationId,
      req.user.id,
      {
        ...dto,
        access_time: new Date(),
      },
    );
  }

  // ==================== COST MANAGEMENT ====================

  @Post('costs')
  @Roles('owner', 'admin', 'finance')
  @ApiOperation({ summary: 'Record model cost' })
  @ApiResponse({ status: 201 })
  async recordModelCost(
    @CurrentOrg() organizationId: string,
    @Body() dto: CreateModelCostDto,
  ) {
    return this.service.recordModelCost(organizationId, dto);
  }

  @Get('costs/report')
  @Roles('owner', 'admin', 'finance', 'viewer')
  @ApiOperation({ summary: 'Get cost report' })
  @ApiQuery({ name: 'model_id', required: false })
  @ApiQuery({ name: 'from', required: false })
  @ApiQuery({ name: 'to', required: false })
  @ApiQuery({ name: 'cost_types', required: false })
  async getCostReport(
    @CurrentOrg() organizationId: string,
    @Query() query: CostReportQueryDto,
  ) {
    return this.service.getCostReport(organizationId, query);
  }

  @Post('cost-recommendations')
  @Roles('owner', 'admin', 'finance', 'ml_engineer')
  @ApiOperation({ summary: 'Create cost optimization recommendation' })
  @ApiResponse({ status: 201 })
  async createCostOptimizationRecommendation(
    @CurrentOrg() organizationId: string,
    @Body() dto: CreateCostOptimizationRecommendationDto,
  ) {
    return this.service.createCostOptimizationRecommendation(organizationId, dto);
  }

  @Get('cost-recommendations')
  @Roles('owner', 'admin', 'finance', 'ml_engineer', 'viewer')
  @ApiOperation({ summary: 'List cost optimization recommendations' })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'min_savings', required: false, type: Number })
  async listCostOptimizationRecommendations(
    @CurrentOrg() organizationId: string,
    @Query() filters: CostOptimizationFilterDto,
  ) {
    return this.service.listCostOptimizationRecommendations(organizationId, filters);
  }

  @Post('models/:modelId/pricing-tiers')
  @Roles('owner', 'admin', 'finance')
  @ApiOperation({ summary: 'Create pricing tier for a model' })
  @ApiResponse({ status: 201 })
  async createPricingTier(
    @CurrentOrg() organizationId: string,
    @Param('modelId', ParseUUIDPipe) modelId: string,
    @Body() dto: {
      tier_name?: string;
      pricing_model: string;
      pricing_config: any;
      is_default?: boolean;
    },
  ) {
    return this.service.createPricingTier(organizationId, modelId, dto);
  }
}