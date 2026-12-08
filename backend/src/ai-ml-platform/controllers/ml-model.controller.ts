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
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { MLModelService } from '../services/ml-model.service';
import { CreateMLModelDto, MLPipelineRunDto, GetFeatureValuesDto } from '../dto/create-ml-model.dto';
import { UpdateMLModelDto } from '../dto/update-ml-model.dto';
import { CreateMLModelVersionDto } from '../dto/create-ml-model-version.dto';
import { CreateMLExperimentDto } from '../dto/create-ml-experiment.dto';
import { CreateMLPipelineDto } from '../dto/create-ml-pipeline.dto';
import { CreateMLFeatureGroupDto } from '../dto/create-ml-feature-group.dto';
import { CreateMLFeatureDto } from '../dto/create-ml-feature.dto';
import { CurrentUser } from '../../auth/current-user.decorator';
import { OrganizationContext } from '../../iam/decorators/organization-context.decorator';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { User } from '../../iam/entities/user.entity';

@ApiTags('AI/ML Platform - Models')
@ApiBearerAuth()
@Controller(['api/v1/ai-ml-platform/models', 'api/v1/private/ai-ml-platform/models', 'ai-ml-platform/models'])
@UseGuards(JwtAuthGuard)
export class MLModelController {
  constructor(private readonly mlModelService: MLModelService) {}

  // ==================== ML Models ====================

  @Post()
  @ApiOperation({ summary: 'Create a new ML model' })
  @ApiResponse({ status: 201, description: 'Model created successfully' })
  async createModel(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: User,
    @Body() createModelDto: CreateMLModelDto,
  ) {
    return this.mlModelService.createModel(organizationId, user.id, createModelDto);
  }

  @Get()
  @ApiOperation({ summary: 'List ML models with filters' })
  @ApiResponse({ status: 200, description: 'List of models' })
  async findModels(
    @OrganizationContext() organizationId: string,
    @Query('status') status?: string,
    @Query('modelType') modelType?: string,
    @Query('framework') framework?: string,
    @Query('search') search?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.mlModelService.findModels(organizationId, {
      status: status as any,
      modelType: modelType as any,
      framework: framework as any,
      search,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Get(':modelId')
  @ApiOperation({ summary: 'Get ML model by ID' })
  @ApiResponse({ status: 200, description: 'Model details' })
  async findModelById(
    @OrganizationContext() organizationId: string,
    @Param('modelId') modelId: string,
  ) {
    return this.mlModelService.findModelById(organizationId, modelId);
  }

  @Put(':modelId')
  @ApiOperation({ summary: 'Update ML model' })
  @ApiResponse({ status: 200, description: 'Model updated successfully' })
  async updateModel(
    @OrganizationContext() organizationId: string,
    @Param('modelId') modelId: string,
    @CurrentUser() user: User,
    @Body() updateModelDto: UpdateMLModelDto,
  ) {
    return this.mlModelService.updateModel(organizationId, modelId, user.id, updateModelDto);
  }

  @Delete(':modelId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete ML model' })
  @ApiResponse({ status: 204, description: 'Model deleted successfully' })
  async deleteModel(
    @OrganizationContext() organizationId: string,
    @Param('modelId') modelId: string,
  ) {
    return this.mlModelService.deleteModel(organizationId, modelId);
  }

  @Post(':modelId/deploy')
  @ApiOperation({ summary: 'Deploy ML model' })
  @ApiResponse({ status: 200, description: 'Model deployed successfully' })
  async deployModel(
    @OrganizationContext() organizationId: string,
    @Param('modelId') modelId: string,
    @CurrentUser() user: User,
    @Body() deploymentConfig: Record<string, any>,
  ) {
    return this.mlModelService.deployModel(organizationId, modelId, user.id, deploymentConfig);
  }

  @Post(':modelId/archive')
  @ApiOperation({ summary: 'Archive ML model' })
  @ApiResponse({ status: 200, description: 'Model archived successfully' })
  async archiveModel(
    @OrganizationContext() organizationId: string,
    @Param('modelId') modelId: string,
    @CurrentUser() user: User,
  ) {
    return this.mlModelService.archiveModel(organizationId, modelId, user.id);
  }

  // ==================== Model Versions ====================

  @Post(':modelId/versions')
  @ApiOperation({ summary: 'Create a new model version' })
  @ApiResponse({ status: 201, description: 'Model version created successfully' })
  async createModelVersion(
    @OrganizationContext() organizationId: string,
    @Param('modelId') modelId: string,
    @CurrentUser() user: User,
    @Body() createVersionDto: CreateMLModelVersionDto,
  ) {
    return this.mlModelService.createModelVersion(organizationId, modelId, user.id, createVersionDto);
  }

  @Get(':modelId/versions')
  @ApiOperation({ summary: 'List model versions' })
  @ApiResponse({ status: 200, description: 'List of model versions' })
  async findModelVersions(
    @OrganizationContext() organizationId: string,
    @Param('modelId') modelId: string,
    @Query('status') status?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.mlModelService.findModelVersions(organizationId, modelId, {
      status: status as any,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Get('versions/:versionId')
  @ApiOperation({ summary: 'Get model version by ID' })
  @ApiResponse({ status: 200, description: 'Model version details' })
  async findModelVersionById(
    @OrganizationContext() organizationId: string,
    @Param('versionId') versionId: string,
  ) {
    return this.mlModelService.findModelVersionById(organizationId, versionId);
  }

  @Post('versions/:versionId/approve')
  @ApiOperation({ summary: 'Approve model version' })
  @ApiResponse({ status: 200, description: 'Model version approved successfully' })
  async approveModelVersion(
    @OrganizationContext() organizationId: string,
    @Param('versionId') versionId: string,
    @CurrentUser() user: User,
    @Body('notes') notes?: string,
  ) {
    return this.mlModelService.approveModelVersion(organizationId, versionId, user.id, notes);
  }

  @Post('versions/:versionId/deploy')
  @ApiOperation({ summary: 'Deploy model version' })
  @ApiResponse({ status: 200, description: 'Model version deployed successfully' })
  async deployModelVersion(
    @OrganizationContext() organizationId: string,
    @Param('versionId') versionId: string,
    @CurrentUser() user: User,
    @Body() deploymentConfig: Record<string, any>,
  ) {
    return this.mlModelService.deployModelVersion(organizationId, versionId, user.id, deploymentConfig);
  }

  // ==================== Experiments ====================

  @Post('experiments')
  @ApiOperation({ summary: 'Create a new ML experiment' })
  @ApiResponse({ status: 201, description: 'Experiment created successfully' })
  async createExperiment(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: User,
    @Body() createExperimentDto: CreateMLExperimentDto,
  ) {
    return this.mlModelService.createExperiment(organizationId, user.id, createExperimentDto);
  }

  @Get('experiments')
  @ApiOperation({ summary: 'List ML experiments' })
  @ApiResponse({ status: 200, description: 'List of experiments' })
  async findExperiments(
    @OrganizationContext() organizationId: string,
    @Query('status') status?: string,
    @Query('experimentType') experimentType?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.mlModelService.findExperiments(organizationId, {
      status: status as any,
      experimentType: experimentType as any,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Post('experiments/:experimentId/start')
  @ApiOperation({ summary: 'Start ML experiment' })
  @ApiResponse({ status: 200, description: 'Experiment started successfully' })
  async startExperiment(
    @OrganizationContext() organizationId: string,
    @Param('experimentId') experimentId: string,
  ) {
    return this.mlModelService.startExperiment(organizationId, experimentId);
  }

  @Post('experiments/:experimentId/complete')
  @ApiOperation({ summary: 'Complete ML experiment' })
  @ApiResponse({ status: 200, description: 'Experiment completed successfully' })
  async completeExperiment(
    @OrganizationContext() organizationId: string,
    @Param('experimentId') experimentId: string,
    @Body() body: { bestTrial: Record<string, any>; bestMetrics: Record<string, any>; bestHyperparameters: Record<string, any> },
  ) {
    return this.mlModelService.completeExperiment(
      organizationId,
      experimentId,
      body.bestTrial,
      body.bestMetrics,
      body.bestHyperparameters,
    );
  }

  // ==================== Pipelines ====================

  @Post('pipelines')
  @ApiOperation({ summary: 'Create a new ML pipeline' })
  @ApiResponse({ status: 201, description: 'Pipeline created successfully' })
  async createPipeline(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: User,
    @Body() createPipelineDto: CreateMLPipelineDto,
  ) {
    return this.mlModelService.createPipeline(organizationId, user.id, createPipelineDto);
  }

  @Get('pipelines')
  @ApiOperation({ summary: 'List ML pipelines' })
  @ApiResponse({ status: 200, description: 'List of pipelines' })
  async findPipelines(
    @OrganizationContext() organizationId: string,
    @Query('status') status?: string,
    @Query('pipelineType') pipelineType?: string,
    @Query('isTemplate') isTemplate?: boolean,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.mlModelService.findPipelines(organizationId, {
      status: status as any,
      pipelineType: pipelineType as any,
      isTemplate,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Post('pipelines/:pipelineId/run')
  @ApiOperation({ summary: 'Run ML pipeline' })
  @ApiResponse({ status: 201, description: 'Pipeline run started successfully' })
  async runPipeline(
    @OrganizationContext() organizationId: string,
    @Param('pipelineId') pipelineId: string,
    @CurrentUser() user: User,
    @Body() runDto: MLPipelineRunDto,
  ) {
    return this.mlModelService.runPipeline(
      organizationId,
      pipelineId,
      user.id,
      runDto.parameters,
      runDto.triggerType,
    );
  }

  // ==================== Feature Store ====================

  @Post('feature-groups')
  @ApiOperation({ summary: 'Create a new feature group' })
  @ApiResponse({ status: 201, description: 'Feature group created successfully' })
  async createFeatureGroup(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: User,
    @Body() createFeatureGroupDto: CreateMLFeatureGroupDto,
  ) {
    return this.mlModelService.createFeatureGroup(organizationId, user.id, createFeatureGroupDto);
  }

  @Post('features')
  @ApiOperation({ summary: 'Create a new feature' })
  @ApiResponse({ status: 201, description: 'Feature created successfully' })
  async createFeature(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: User,
    @Body() createFeatureDto: CreateMLFeatureDto,
  ) {
    return this.mlModelService.createFeature(organizationId, user.id, createFeatureDto);
  }

  @Get('features')
  @ApiOperation({ summary: 'List features with filters' })
  @ApiResponse({ status: 200, description: 'List of features' })
  async findFeatures(
    @OrganizationContext() organizationId: string,
    @Query('featureGroupId') featureGroupId?: string,
    @Query('entityType') entityType?: string,
    @Query('status') status?: string,
    @Query('search') search?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.mlModelService.findFeatures(organizationId, {
      featureGroupId,
      entityType,
      status: status as any,
      search,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Post('feature-groups/:featureGroupId/values')
  @ApiOperation({ summary: 'Get feature values for entities' })
  @ApiResponse({ status: 200, description: 'Feature values retrieved successfully' })
  async getFeatureValues(
    @OrganizationContext() organizationId: string,
    @Param('featureGroupId') featureGroupId: string,
    @Body() getFeatureValuesDto: GetFeatureValuesDto,
  ) {
    return this.mlModelService.getFeatureValues(
      organizationId,
      featureGroupId,
      getFeatureValuesDto.entityIds,
      getFeatureValuesDto.eventTimestamp,
    );
  }

  @Post('features/:featureId/promote')
  @ApiOperation({ summary: 'Promote feature to active' })
  @ApiResponse({ status: 200, description: 'Feature promoted successfully' })
  async promoteFeature(
    @OrganizationContext() organizationId: string,
    @Param('featureId') featureId: string,
    @CurrentUser() user: User,
  ) {
    return this.mlModelService.promoteFeature(organizationId, featureId, user.id);
  }
}
