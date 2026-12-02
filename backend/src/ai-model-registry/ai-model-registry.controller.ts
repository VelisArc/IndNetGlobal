import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
  UseGuards,
  Request,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentOrg } from '../auth/decorators/current-user.decorator';

import { AiModelRegistryService } from './ai-model-registry.service';
import type {
  CreateModelDto,
  UpdateModelDto,
  CreateVersionDto,
  CreateDeploymentDto,
  RecordMetricsDto,
  ModelListFilters,
} from './ai-model-registry.service';
import {
  ModelEntity,
  ModelType,
  ModelFramework,
  ModelStatus,
  ModelVisibility,
} from './entities/model.entity';
import {
  ModelVersionEntity,
  ModelVersionStatus,
} from './entities/model-version.entity';
import {
  ModelDeploymentEntity,
  DeploymentStatus,
  DeploymentTarget,
  DeploymentStrategy,
} from './entities/model-deployment.entity';
import {
  ModelMetricsEntity,
  MetricType,
  MetricAggregation,
} from './entities/model-metrics.entity';
import { ModelArtifactEntity, ArtifactType, ArtifactStorage } from './entities/model-artifact.entity';
import { ModelExperimentEntity, ExperimentStatus, ExperimentType } from './entities/model-experiment.entity';
import { ModelLineageEntity, LineageType, LineageRelation } from './entities/model-lineage.entity';

@ApiTags('AI Model Registry')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller(['api/v1/ai-model-registry', 'api/v1/private/ai-model-registry', 'ai-model-registry'])
export class AiModelRegistryController {
  constructor(private readonly service: AiModelRegistryService) {}

  // ==================== Model Endpoints ====================

  @Post('models')
  @Roles('admin', 'ml_engineer', 'data_scientist')
  @ApiOperation({ summary: 'Create a new AI model' })
  @ApiResponse({ status: 201, type: ModelEntity })
  async createModel(
    @CurrentOrg() organizationId: string,
    @Request() req: any,
    @Body() dto: CreateModelDto
  ): Promise<ModelEntity> {
    return this.service.createModel(organizationId, req.user.id, dto);
  }

  @Get('models')
  @Roles('admin', 'ml_engineer', 'data_scientist', 'viewer')
  @ApiOperation({ summary: 'List AI models with filters' })
  @ApiResponse({ status: 200, description: 'List of models' })
  @ApiQuery({ name: 'status', required: false, enum: ModelStatus })
  @ApiQuery({ name: 'type', required: false, enum: ModelType })
  @ApiQuery({ name: 'framework', required: false, enum: ModelFramework })
  @ApiQuery({ name: 'visibility', required: false, enum: ModelVisibility })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'sortBy', required: false, type: String })
  @ApiQuery({ name: 'sortOrder', required: false, enum: ['ASC', 'DESC'] })
  async listModels(
    @CurrentOrg() organizationId: string,
    @Query() filters: ModelListFilters
  ): Promise<{ models: ModelEntity[]; total: number }> {
    return this.service.listModels(organizationId, filters);
  }

  @Get('models/summary')
  @Roles('admin', 'ml_engineer', 'data_scientist', 'viewer')
  @ApiOperation({ summary: 'Get model registry summary statistics' })
  @ApiResponse({ status: 200 })
  async getModelSummary(@CurrentOrg() organizationId: string) {
    return this.service.getModelSummary(organizationId);
  }

  @Get('models/:id')
  @Roles('admin', 'ml_engineer', 'data_scientist', 'viewer')
  @ApiOperation({ summary: 'Get a model by ID' })
  @ApiResponse({ status: 200, type: ModelEntity })
  async getModel(
    @CurrentOrg() organizationId: string,
    @Param('id') id: string
  ): Promise<ModelEntity> {
    return this.service.getModel(organizationId, id);
  }

  @Get('models/:id/with-versions')
  @Roles('admin', 'ml_engineer', 'data_scientist', 'viewer')
  @ApiOperation({ summary: 'Get a model with all its versions' })
  @ApiResponse({ status: 200, type: ModelEntity })
  async getModelWithVersions(
    @CurrentOrg() organizationId: string,
    @Param('id') id: string
  ): Promise<ModelEntity> {
    return this.service.getModelWithVersions(organizationId, id);
  }

  @Put('models/:id')
  @Roles('admin', 'ml_engineer', 'data_scientist')
  @ApiOperation({ summary: 'Update a model' })
  @ApiResponse({ status: 200, type: ModelEntity })
  async updateModel(
    @CurrentOrg() organizationId: string,
    @Request() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateModelDto
  ): Promise<ModelEntity> {
    return this.service.updateModel(organizationId, id, req.user.id, dto);
  }

  @Delete('models/:id')
  @Roles('admin', 'ml_engineer')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a model (soft delete)' })
  @ApiResponse({ status: 204 })
  async deleteModel(
    @CurrentOrg() organizationId: string,
    @Request() req: any,
    @Param('id') id: string
  ): Promise<void> {
    return this.service.deleteModel(organizationId, id, req.user.id);
  }

  // ==================== Version Endpoints ====================

  @Post('models/:modelId/versions')
  @Roles('admin', 'ml_engineer', 'data_scientist')
  @ApiOperation({ summary: 'Create a new model version' })
  @ApiResponse({ status: 201, type: ModelVersionEntity })
  async createVersion(
    @CurrentOrg() organizationId: string,
    @Request() req: any,
    @Param('modelId') modelId: string,
    @Body() dto: Omit<CreateVersionDto, 'model_id'>
  ): Promise<ModelVersionEntity> {
    return this.service.createVersion(organizationId, req.user.id, { ...dto, model_id: modelId });
  }

  @Get('models/:modelId/versions')
  @Roles('admin', 'ml_engineer', 'data_scientist', 'viewer')
  @ApiOperation({ summary: 'List model versions' })
  @ApiResponse({ status: 200, description: 'List of versions' })
  @ApiQuery({ name: 'status', required: false, enum: ModelVersionStatus })
  @ApiQuery({ name: 'is_baseline', required: false, type: Boolean })
  @ApiQuery({ name: 'is_champion', required: false, type: Boolean })
  @ApiQuery({ name: 'is_challenger', required: false, type: Boolean })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listVersions(
    @CurrentOrg() organizationId: string,
    @Param('modelId') modelId: string,
    @Query() filters: {
      status?: ModelVersionStatus;
      is_baseline?: boolean;
      is_champion?: boolean;
      is_challenger?: boolean;
      page?: number;
      limit?: number;
    }
  ): Promise<{ versions: ModelVersionEntity[]; total: number }> {
    return this.service.listVersions(organizationId, modelId, filters);
  }

  @Get('versions/:id')
  @Roles('admin', 'ml_engineer', 'data_scientist', 'viewer')
  @ApiOperation({ summary: 'Get a model version by ID' })
  @ApiResponse({ status: 200, type: ModelVersionEntity })
  async getVersion(
    @CurrentOrg() organizationId: string,
    @Param('id') id: string
  ): Promise<ModelVersionEntity> {
    return this.service.getVersion(organizationId, id);
  }

  @Put('versions/:id/status')
  @Roles('admin', 'ml_engineer')
  @ApiOperation({ summary: 'Update model version status' })
  @ApiResponse({ status: 200, type: ModelVersionEntity })
  async updateVersionStatus(
    @CurrentOrg() organizationId: string,
    @Request() req: any,
    @Param('id') id: string,
    @Body() dto: { status: ModelVersionStatus; validation_notes?: string }
  ): Promise<ModelVersionEntity> {
    return this.service.updateVersionStatus(organizationId, id, req.user.id, dto.status, dto.validation_notes);
  }

  // ==================== Artifact Endpoints ====================

  @Post('versions/:versionId/artifacts')
  @Roles('admin', 'ml_engineer', 'data_scientist')
  @ApiOperation({ summary: 'Upload a model artifact' })
  @ApiResponse({ status: 201, type: ModelArtifactEntity })
  async uploadArtifact(
    @CurrentOrg() organizationId: string,
    @Request() req: any,
    @Param('versionId') versionId: string,
    @Body() dto: {
      type: ArtifactType;
      name: string;
      description?: string;
      storage_type: ArtifactStorage;
      storage_path: string;
      file_size_bytes?: number;
      checksum_sha256?: string;
      mime_type?: string;
      metadata?: ModelArtifactEntity['metadata'];
      expires_at?: Date;
    }
  ): Promise<ModelArtifactEntity> {
    return this.service.uploadArtifact(organizationId, req.user.id, versionId, dto);
  }

  @Get('versions/:versionId/artifacts')
  @Roles('admin', 'ml_engineer', 'data_scientist', 'viewer')
  @ApiOperation({ summary: 'Get all artifacts for a version' })
  @ApiResponse({ status: 200, type: [ModelArtifactEntity] })
  async getArtifacts(
    @CurrentOrg() organizationId: string,
    @Param('versionId') versionId: string
  ): Promise<ModelArtifactEntity[]> {
    return this.service.getArtifacts(organizationId, versionId);
  }

  @Delete('artifacts/:id')
  @Roles('admin', 'ml_engineer')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete an artifact' })
  @ApiResponse({ status: 204 })
  async deleteArtifact(
    @CurrentOrg() organizationId: string,
    @Request() req: any,
    @Param('id') id: string
  ): Promise<void> {
    return this.service.deleteArtifact(organizationId, id, req.user.id);
  }

  // ==================== Deployment Endpoints ====================

  @Post('deployments')
  @Roles('admin', 'ml_engineer', 'devops')
  @ApiOperation({ summary: 'Create a new model deployment' })
  @ApiResponse({ status: 201, type: ModelDeploymentEntity })
  async createDeployment(
    @CurrentOrg() organizationId: string,
    @Request() req: any,
    @Body() dto: CreateDeploymentDto
  ): Promise<ModelDeploymentEntity> {
    return this.service.createDeployment(organizationId, req.user.id, dto);
  }

  @Get('deployments')
  @Roles('admin', 'ml_engineer', 'devops', 'viewer')
  @ApiOperation({ summary: 'List model deployments' })
  @ApiResponse({ status: 200, description: 'List of deployments' })
  @ApiQuery({ name: 'model_id', required: false, type: String })
  @ApiQuery({ name: 'version_id', required: false, type: String })
  @ApiQuery({ name: 'status', required: false, enum: DeploymentStatus })
  @ApiQuery({ name: 'target', required: false, enum: DeploymentTarget })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listDeployments(
    @CurrentOrg() organizationId: string,
    @Query() filters: {
      model_id?: string;
      version_id?: string;
      status?: DeploymentStatus;
      target?: DeploymentTarget;
      page?: number;
      limit?: number;
    }
  ): Promise<{ deployments: ModelDeploymentEntity[]; total: number }> {
    return this.service.listDeployments(organizationId, filters);
  }

  @Get('deployments/:id')
  @Roles('admin', 'ml_engineer', 'devops', 'viewer')
  @ApiOperation({ summary: 'Get a deployment by ID' })
  @ApiResponse({ status: 200, type: ModelDeploymentEntity })
  async getDeployment(
    @CurrentOrg() organizationId: string,
    @Param('id') id: string
  ): Promise<ModelDeploymentEntity> {
    return this.service.getDeployment(organizationId, id);
  }

  @Put('deployments/:id/status')
  @Roles('admin', 'ml_engineer', 'devops')
  @ApiOperation({ summary: 'Update deployment status' })
  @ApiResponse({ status: 200, type: ModelDeploymentEntity })
  async updateDeploymentStatus(
    @CurrentOrg() organizationId: string,
    @Request() req: any,
    @Param('id') id: string,
    @Body() dto: { status: DeploymentStatus; error_message?: string; endpoint_url?: string }
  ): Promise<ModelDeploymentEntity> {
    return this.service.updateDeploymentStatus(
      organizationId,
      id,
      req.user.id,
      dto.status,
      dto.error_message,
      dto.endpoint_url
    );
  }

  // ==================== Metrics Endpoints ====================

  @Post('metrics')
  @Roles('admin', 'ml_engineer', 'devops', 'monitoring')
  @ApiOperation({ summary: 'Record model metrics' })
  @ApiResponse({ status: 201, type: [ModelMetricsEntity] })
  async recordMetrics(
    @CurrentOrg() organizationId: string,
    @Request() req: any,
    @Body() dto: RecordMetricsDto
  ): Promise<ModelMetricsEntity[]> {
    return this.service.recordMetrics(organizationId, req.user.id, dto);
  }

  @Get('metrics')
  @Roles('admin', 'ml_engineer', 'data_scientist', 'viewer', 'monitoring')
  @ApiOperation({ summary: 'Query model metrics' })
  @ApiResponse({ status: 200, type: [ModelMetricsEntity] })
  @ApiQuery({ name: 'model_id', required: false, type: String })
  @ApiQuery({ name: 'deployment_id', required: false, type: String })
  @ApiQuery({ name: 'version_id', required: false, type: String })
  @ApiQuery({ name: 'metric_type', required: false, enum: MetricType })
  @ApiQuery({ name: 'metric_name', required: false, type: String })
  @ApiQuery({ name: 'from', required: false, type: Date })
  @ApiQuery({ name: 'to', required: false, type: Date })
  @ApiQuery({ name: 'aggregation', required: false, enum: MetricAggregation })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async getMetrics(
    @CurrentOrg() organizationId: string,
    @Query() filters: {
      model_id?: string;
      deployment_id?: string;
      version_id?: string;
      metric_type?: MetricType;
      metric_name?: string;
      from?: Date;
      to?: Date;
      aggregation?: MetricAggregation;
      limit?: number;
    }
  ): Promise<ModelMetricsEntity[]> {
    return this.service.getMetrics(organizationId, filters);
  }

  @Get('models/:modelId/metrics/aggregated')
  @Roles('admin', 'ml_engineer', 'data_scientist', 'viewer', 'monitoring')
  @ApiOperation({ summary: 'Get aggregated metrics for a model' })
  @ApiResponse({ status: 200 })
  @ApiQuery({ name: 'metric_names', required: true, type: String, description: 'Comma-separated metric names' })
  @ApiQuery({ name: 'from', required: true, type: Date })
  @ApiQuery({ name: 'to', required: true, type: Date })
  @ApiQuery({ name: 'aggregation', required: false, enum: MetricAggregation })
  async getAggregatedMetrics(
    @CurrentOrg() organizationId: string,
    @Param('modelId') modelId: string,
    @Query('metric_names') metricNames: string,
    @Query('from') from: Date,
    @Query('to') to: Date,
    @Query('aggregation') aggregation: MetricAggregation = MetricAggregation.HOUR
  ): Promise<Record<string, Array<{ timestamp: Date; value: number }>>> {
    return this.service.getAggregatedMetrics(
      organizationId,
      modelId,
      metricNames.split(','),
      from,
      to,
      aggregation
    );
  }

  // ==================== Lineage Endpoints ====================

  @Get('models/:modelId/lineage')
  @Roles('admin', 'ml_engineer', 'data_scientist', 'viewer', 'compliance')
  @ApiOperation({ summary: 'Get model lineage graph' })
  @ApiResponse({ status: 200 })
  @ApiQuery({ name: 'direction', required: false, enum: ['upstream', 'downstream', 'both'] })
  @ApiQuery({ name: 'depth', required: false, type: Number })
  async getLineage(
    @CurrentOrg() organizationId: string,
    @Param('modelId') modelId: string,
    @Query('direction') direction: 'upstream' | 'downstream' | 'both' = 'both',
    @Query('depth') depth: number = 10
  ): Promise<{
    nodes: Array<{ id: string; type: LineageType; name: string; version?: string }>;
    edges: Array<{ source: string; target: string; relation: LineageRelation }>;
  }> {
    return this.service.getLineage(organizationId, modelId, direction, depth);
  }
}