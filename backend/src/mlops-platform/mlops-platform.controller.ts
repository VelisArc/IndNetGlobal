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

import { MLOpsPlatformService } from './mlops-platform.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { User } from '../iam/entities/user.entity';

import {
  MLModelType,
  MLFramework,
  ModelStatus,
  ExperimentStatus,
  RunStatus,
  DeploymentTarget,
  FeatureType,
  PipelineStatus,
  TriggerType,
  ArtifactType,
} from './entities';

@ApiTags('MLOps Platform')
@ApiBearerAuth()
@Controller('api/v1/private/mlops')
@UseGuards(JwtAuthGuard, RolesGuard)
export class MLOpsPlatformController {
  constructor(private readonly service: MLOpsPlatformService) {}

  // ==================== MODEL REGISTRY ====================

  @Post('models')
  @Roles('owner', 'admin', 'ml_admin', 'ml_engineer')
  @ApiOperation({ summary: 'Register a new ML model' })
  async registerModel(
    @CurrentUser() user: User,
    @Body()
    data: {
      name: string;
      version: string;
      description?: string;
      modelType: MLModelType;
      framework: MLFramework;
      frameworkVersion?: string;
      hyperparameters: Record<string, any>;
      trainingConfig?: any;
      modelArtifact: any;
      preprocessingPipeline?: any;
      postprocessingPipeline?: any;
      dataSchema?: any;
      driftConfig?: any;
      abTestConfig?: any;
      deploymentConfig?: any;
      tags?: string[];
      labels?: Record<string, string>;
      parentModelId?: string;
      experimentId?: string;
      runId?: string;
    },
  ) {
    return this.service.registerModel(user.organization_id, user.id, data);
  }

  @Get('models')
  @Roles('owner', 'admin', 'ml_admin', 'ml_engineer', 'ml_viewer')
  @ApiOperation({ summary: 'List ML models' })
  async getModels(
    @CurrentUser() user: User,
    @Query('status') status?: ModelStatus,
    @Query('modelType') modelType?: MLModelType,
    @Query('framework') framework?: MLFramework,
    @Query('isRegistered') isRegistered?: string,
    @Query('search') search?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.service.getModels(user.organization_id, {
      status,
      modelType,
      framework,
      isRegistered: isRegistered !== undefined ? isRegistered === 'true' : undefined,
      search,
      page: page ? parseInt(page) : undefined,
      limit: limit ? parseInt(limit) : undefined,
    });
  }

  @Get('models/:id')
  @Roles('owner', 'admin', 'ml_admin', 'ml_engineer', 'ml_viewer')
  @ApiOperation({ summary: 'Get model by ID' })
  async getModelById(@CurrentUser() user: User, @Param('id') id: string) {
    return this.service.getModelById(user.organization_id, id);
  }

  @Put('models/:id/status')
  @Roles('owner', 'admin', 'ml_admin')
  @ApiOperation({ summary: 'Update model status' })
  async updateModelStatus(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body('status') status: ModelStatus,
  ) {
    return this.service.updateModelStatus(user.organization_id, user.id, id, status);
  }

  @Post('models/:id/promote')
  @Roles('owner', 'admin', 'ml_admin')
  @ApiOperation({ summary: 'Promote model to stage' })
  async promoteModel(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body()
    data: {
      targetStage: 'staging' | 'production' | 'archived';
      reason?: string;
    },
  ) {
    return this.service.promoteModel(user.organization_id, user.id, id, data.targetStage, data.reason);
  }

  // ==================== EXPERIMENTS ====================

  @Post('experiments')
  @Roles('owner', 'admin', 'ml_admin', 'ml_engineer')
  @ApiOperation({ summary: 'Create experiment' })
  async createExperiment(
    @CurrentUser() user: User,
    @Body()
    data: {
      name: string;
      description?: string;
      tags?: string;
      config?: any;
      searchSpace?: any;
    },
  ) {
    return this.service.createExperiment(user.organization_id, user.id, data);
  }

  @Get('experiments')
  @Roles('owner', 'admin', 'ml_admin', 'ml_engineer', 'ml_viewer')
  @ApiOperation({ summary: 'List experiments' })
  async getExperiments(
    @CurrentUser() user: User,
    @Query('status') status?: ExperimentStatus,
    @Query('search') search?: string,
  ) {
    return this.service.getExperiments(user.organization_id, { status, search });
  }

  @Post('runs')
  @Roles('owner', 'admin', 'ml_admin', 'ml_engineer')
  @ApiOperation({ summary: 'Create ML run' })
  async createRun(
    @CurrentUser() user: User,
    @Body()
    data: {
      experimentId?: string;
      modelId?: string;
      name: string;
      description?: string;
      parameters: Record<string, any>;
      tags?: Record<string, string>;
      gitInfo?: any;
      environment?: any;
    },
  ) {
    return this.service.createRun(user.organization_id, user.id, data);
  }

  @Put('runs/:id/metrics')
  @Roles('owner', 'admin', 'ml_admin', 'ml_engineer')
  @ApiOperation({ summary: 'Update run metrics' })
  async updateRunMetrics(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body('metrics') metrics: Record<string, number>,
  ) {
    return this.service.updateRunMetrics(user.organization_id, id, metrics);
  }

  @Post('runs/:id/complete')
  @Roles('owner', 'admin', 'ml_admin', 'ml_engineer')
  @ApiOperation({ summary: 'Complete run' })
  async completeRun(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body()
    data: {
      status: 'completed' | 'failed';
      metrics?: Record<string, number>;
      artifacts?: any;
      systemMetrics?: any;
      errorMessage?: string;
      errorDetails?: any;
    },
  ) {
    return this.service.completeRun(user.organization_id, id, data);
  }

  @Post('experiments/:id/complete')
  @Roles('owner', 'admin', 'ml_admin', 'ml_engineer')
  @ApiOperation({ summary: 'Complete experiment' })
  async completeExperiment(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body('status') status: 'completed' | 'failed' | 'stopped',
  ) {
    return this.service.completeExperiment(user.organization_id, id, status);
  }

  // ==================== DEPLOYMENTS ====================

  @Post('deployments')
  @Roles('owner', 'admin', 'ml_admin', 'ml_engineer')
  @ApiOperation({ summary: 'Create model deployment' })
  async createDeployment(
    @CurrentUser() user: User,
    @Body()
    data: {
      modelId: string;
      name: string;
      description?: string;
      target: DeploymentTarget;
      config: any;
      rollbackConfig?: any;
    },
  ) {
    return this.service.createDeployment(user.organization_id, user.id, data);
  }

  @Get('deployments')
  @Roles('owner', 'admin', 'ml_admin', 'ml_engineer', 'ml_viewer')
  @ApiOperation({ summary: 'List deployments' })
  async getDeployments(
    @CurrentUser() user: User,
    @Query('modelId') modelId?: string,
    @Query('status') status?: string,
    @Query('target') target?: DeploymentTarget,
  ) {
    return this.service.getDeployments(user.organization_id, { modelId, status, target });
  }

  @Get('deployments/:id')
  @Roles('owner', 'admin', 'ml_admin', 'ml_engineer', 'ml_viewer')
  @ApiOperation({ summary: 'Get deployment by ID' })
  async getDeploymentById(@CurrentUser() user: User, @Param('id') id: string) {
    return this.service.getDeploymentById(user.organization_id, id);
  }

  @Post('deployments/:id/stop')
  @Roles('owner', 'admin', 'ml_admin')
  @ApiOperation({ summary: 'Stop deployment' })
  async stopDeployment(@CurrentUser() user: User, @Param('id') id: string) {
    return this.service.stopDeployment(user.organization_id, user.id, id);
  }

  @Post('deployments/:id/rollback')
  @Roles('owner', 'admin', 'ml_admin')
  @ApiOperation({ summary: 'Rollback deployment' })
  async rollbackDeployment(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body('targetDeploymentId') targetDeploymentId?: string,
  ) {
    return this.service.rollbackDeployment(user.organization_id, user.id, id, targetDeploymentId);
  }

  // ==================== FEATURE STORE ====================

  @Post('feature-stores')
  @Roles('owner', 'admin', 'ml_admin', 'ml_engineer')
  @ApiOperation({ summary: 'Create feature store' })
  async createFeatureStore(
    @CurrentUser() user: User,
    @Body()
    data: {
      name: string;
      version: string;
      description?: string;
      entityType: string;
      features: any;
      featureGroups?: any;
      storageConfig: any;
      registryConfig?: any;
    },
  ) {
    return this.service.createFeatureStore(user.organization_id, user.id, data);
  }

  @Get('feature-stores')
  @Roles('owner', 'admin', 'ml_admin', 'ml_engineer', 'ml_viewer')
  @ApiOperation({ summary: 'List feature stores' })
  async getFeatureStores(
    @CurrentUser() user: User,
    @Query('entityType') entityType?: string,
    @Query('isActive') isActive?: string,
  ) {
    return this.service.getFeatureStores(user.organization_id, {
      entityType,
      isActive: isActive !== undefined ? isActive === 'true' : undefined,
    });
  }

  @Post('feature-stores/:id/materialize')
  @Roles('owner', 'admin', 'ml_admin', 'ml_engineer')
  @ApiOperation({ summary: 'Materialize features' })
  @HttpCode(HttpStatus.OK)
  async materializeFeatures(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body('featureNames') featureNames?: string[],
  ) {
    return this.service.materializeFeatures(user.organization_id, id, featureNames);
  }

  @Post('feature-stores/:id/online-features')
  @Roles('owner', 'admin', 'ml_admin', 'ml_engineer', 'ml_viewer')
  @ApiOperation({ summary: 'Get online features' })
  async getOnlineFeatures(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body()
    data: {
      entityIds: string[];
      featureNames?: string[];
    },
  ) {
    return this.service.getOnlineFeatures(user.organization_id, id, data.entityIds, data.featureNames);
  }

  // ==================== PIPELINES ====================

  @Post('pipelines')
  @Roles('owner', 'admin', 'ml_admin', 'ml_engineer')
  @ApiOperation({ summary: 'Create ML pipeline' })
  async createPipeline(
    @CurrentUser() user: User,
    @Body()
    data: {
      name: string;
      description?: string;
      definition: any;
      defaultParameters?: Record<string, any>;
      notifications?: any;
    },
  ) {
    return this.service.createPipeline(user.organization_id, user.id, data);
  }

  @Post('pipelines/:id/run')
  @Roles('owner', 'admin', 'ml_admin', 'ml_engineer')
  @ApiOperation({ summary: 'Run pipeline' })
  async runPipeline(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body()
    data: {
      name?: string;
      parameters?: Record<string, any>;
      triggerType?: TriggerType;
      triggerData?: Record<string, any>;
    },
  ) {
    return this.service.runPipeline(user.organization_id, user.id, id, data);
  }

  @Get('pipelines')
  @Roles('owner', 'admin', 'ml_admin', 'ml_engineer', 'ml_viewer')
  @ApiOperation({ summary: 'List pipelines' })
  async getPipelines(
    @CurrentUser() user: User,
    @Query('status') status?: PipelineStatus,
    @Query('search') search?: string,
  ) {
    return this.service.getPipelines(user.organization_id, { status, search });
  }

  @Get('pipelines/:id/runs')
  @Roles('owner', 'admin', 'ml_admin', 'ml_engineer', 'ml_viewer')
  @ApiOperation({ summary: 'Get pipeline runs' })
  async getPipelineRuns(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Query('status') status?: string,
    @Query('triggerType') triggerType?: TriggerType,
  ) {
    return this.service.getPipelineRuns(user.organization_id, id, { status, triggerType });
  }

  // ==================== MONITORING ====================

  @Post('monitoring')
  @Roles('owner', 'admin', 'ml_admin', 'ml_engineer', 'system')
  @ApiOperation({ summary: 'Record monitoring metrics' })
  @HttpCode(HttpStatus.OK)
  async recordMonitoringMetrics(
    @CurrentUser() user: User,
    @Body()
    data: {
      modelId: string;
      deploymentId?: string;
      timestamp: Date;
      predictions: any;
      dataDrift?: any;
      conceptDrift?: any;
      performance?: any;
      featureStats?: any;
      predictionDistribution?: any;
    },
  ) {
    return this.service.recordMonitoringMetrics(user.organization_id, data);
  }

  @Get('monitoring/:modelId')
  @Roles('owner', 'admin', 'ml_admin', 'ml_engineer', 'ml_viewer')
  @ApiOperation({ summary: 'Get monitoring metrics' })
  async getMonitoringMetrics(
    @CurrentUser() user: User,
    @Param('modelId') modelId: string,
    @Query('fromDate') fromDate: string,
    @Query('toDate') toDate: string,
  ) {
    return this.service.getMonitoringMetrics(
      user.organization_id,
      modelId,
      new Date(fromDate),
      new Date(toDate),
    );
  }

  // ==================== A/B TESTING ====================

  @Post('ab-tests')
  @Roles('owner', 'admin', 'ml_admin', 'ml_engineer')
  @ApiOperation({ summary: 'Create A/B test' })
  async createABTest(
    @CurrentUser() user: User,
    @Body()
    data: {
      name: string;
      description?: string;
      modelAId: string;
      modelBId: string;
      config: any;
    },
  ) {
    return this.service.createABTest(user.organization_id, user.id, data);
  }

  @Post('ab-tests/:id/start')
  @Roles('owner', 'admin', 'ml_admin')
  @ApiOperation({ summary: 'Start A/B test' })
  async startABTest(@CurrentUser() user: User, @Param('id') id: string) {
    return this.service.startABTest(user.organization_id, id, user.id);
  }

  @Post('ab-tests/:id/complete')
  @Roles('owner', 'admin', 'ml_admin')
  @ApiOperation({ summary: 'Complete A/B test' })
  async completeABTest(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body('results') results: any,
  ) {
    return this.service.completeABTest(user.organization_id, id, results);
  }

  @Get('ab-tests')
  @Roles('owner', 'admin', 'ml_admin', 'ml_engineer', 'ml_viewer')
  @ApiOperation({ summary: 'List A/B tests' })
  async getABTests(
    @CurrentUser() user: User,
    @Query('status') status?: string,
    @Query('modelAId') modelAId?: string,
    @Query('modelBId') modelBId?: string,
  ) {
    return this.service.getABTests(user.organization_id, { status, modelAId, modelBId });
  }

  // ==================== COMPUTE RESOURCES ====================

  @Post('compute-resources')
  @Roles('owner', 'admin', 'ml_admin')
  @ApiOperation({ summary: 'Register compute resource' })
  async registerComputeResource(
    @CurrentUser() user: User,
    @Body()
    data: {
      name: string;
      description?: string;
      type: 'kubernetes' | 'vm' | 'serverless' | 'bare_metal' | 'hybrid';
      config: any;
      quotas?: any;
    },
  ) {
    return this.service.registerComputeResource(user.organization_id, user.id, data);
  }

  @Get('compute-resources')
  @Roles('owner', 'admin', 'ml_admin', 'ml_engineer', 'ml_viewer')
  @ApiOperation({ summary: 'List compute resources' })
  async getComputeResources(@CurrentUser() user: User) {
    return this.service.getComputeResources(user.organization_id);
  }

  @Put('compute-resources/:id/usage')
  @Roles('owner', 'admin', 'ml_admin', 'system')
  @ApiOperation({ summary: 'Update compute resource usage' })
  @HttpCode(HttpStatus.OK)
  async updateComputeResourceUsage(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body('usage') usage: any,
  ) {
    return this.service.updateComputeResourceUsage(user.organization_id, id, usage);
  }
}