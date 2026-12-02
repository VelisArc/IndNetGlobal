// @ts-nocheck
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
import { CurrentUser, CurrentOrg } from '../../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';
import { MLAnalyticsService } from '../services/ml-analytics.service';
import {
  MLModel,
  MLModelType,
  MLModelStatus,
  MLModelFramework,
  MLTrainingJob,
  MLPrediction,
  MLAnomalyAlert,
  MLFeature,
  MLFeatureValue,
} from '../entities/ml-model.entity';
import { User } from '../../iam/entities/user.entity';
import { Organization } from '../../iam/entities/organization.entity';

@ApiTags('ML Analytics')
@ApiBearerAuth()
@Controller('api/v1/private/ml-analytics')
@UseGuards(JwtAuthGuard, RolesGuard)
export class MLAnalyticsController {
  constructor(private readonly mlService: MLAnalyticsService) {}

  // ==================== MODEL MANAGEMENT ====================

  @Post('models')
  @Roles('admin', 'data_scientist')
  @ApiOperation({ summary: 'Create a new ML model' })
  @ApiResponse({ status: 201, type: MLModel })
  async createModel(
    @CurrentOrg() org: Organization,
    @CurrentUser() user: User,
    @Body()
    data: {
      name: string;
      description?: string;
      type: MLModelType;
      framework: MLModelFramework;
      hyperparameters?: Record<string, any>;
      featureConfig?: Record<string, any>;
      trainingConfig?: Record<string, any>;
      isAutoRetrain?: boolean;
      retrainIntervalDays?: number;
    },
  ): Promise<MLModel> {
    return this.mlService.createModel(org.id, user.id, data);
  }

  @Get('models')
  @Roles('admin', 'data_scientist', 'analyst', 'viewer')
  @ApiOperation({ summary: 'List ML models' })
  @ApiResponse({ status: 200, type: [MLModel] })
  async listModels(
    @CurrentOrg() org: Organization,
    @Query('type') type?: MLModelType,
    @Query('status') status?: MLModelStatus,
  ): Promise<MLModel[]> {
    return this.mlService.listModels(org.id, { type, status });
  }

  @Get('models/:id')
  @Roles('admin', 'data_scientist', 'analyst', 'viewer')
  @ApiOperation({ summary: 'Get ML model by ID' })
  @ApiResponse({ status: 200, type: MLModel })
  async getModel(@CurrentOrg() org: Organization, @Param('id') id: string): Promise<MLModel> {
    return this.mlService.getModel(id, org.id);
  }

  @Put('models/:id')
  @Roles('admin', 'data_scientist')
  @ApiOperation({ summary: 'Update ML model' })
  @ApiResponse({ status: 200, type: MLModel })
  async updateModel(
    @CurrentOrg() org: Organization,
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body()
    data: Partial<Pick<MLModel, 'name' | 'description' | 'hyperparameters' | 'featureConfig' | 'trainingConfig' | 'isAutoRetrain' | 'retrainIntervalDays'>>,
  ): Promise<MLModel> {
    return this.mlService.updateModel(id, org.id, user.id, data);
  }

  @Delete('models/:id')
  @Roles('admin', 'data_scientist')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete ML model' })
  async deleteModel(@CurrentOrg() org: Organization, @CurrentUser() user: User, @Param('id') id: string): Promise<void> {
    return this.mlService.deleteModel(id, org.id, user.id);
  }

  // ==================== TRAINING ====================

  @Post('models/:id/train')
  @Roles('admin', 'data_scientist')
  @ApiOperation({ summary: 'Start model training' })
  @ApiResponse({ status: 201, type: MLTrainingJob })
  async startTraining(
    @CurrentOrg() org: Organization,
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body()
    data: {
      trainingDataQuery: {
        entityType: string;
        entityIds?: string[];
        dateRange?: { start: string; end: string };
        filters?: Record<string, any>;
        limit?: number;
      };
      hyperparameters?: Record<string, any>;
    },
  ): Promise<MLTrainingJob> {
    return this.mlService.startTraining(id, org.id, user.id, data.trainingDataQuery, data.hyperparameters);
  }

  @Get('models/:id/training-jobs')
  @Roles('admin', 'data_scientist', 'analyst', 'viewer')
  @ApiOperation({ summary: 'List training jobs for a model' })
  @ApiResponse({ status: 200, type: [MLTrainingJob] })
  async listTrainingJobs(
    @CurrentOrg() org: Organization,
    @Param('id') id: string,
    @Query('status') status?: string,
  ): Promise<MLTrainingJob[]> {
    return this.mlService.listTrainingJobs(org.id, id, status);
  }

  @Get('training-jobs/:jobId')
  @Roles('admin', 'data_scientist', 'analyst', 'viewer')
  @ApiOperation({ summary: 'Get training job details' })
  @ApiResponse({ status: 200, type: MLTrainingJob })
  async getTrainingJob(@CurrentOrg() org: Organization, @Param('jobId') jobId: string): Promise<MLTrainingJob> {
    return this.mlService.getTrainingJob(jobId, org.id);
  }

  // ==================== DEPLOYMENT ====================

  @Post('models/:id/deploy')
  @Roles('admin', 'data_scientist')
  @ApiOperation({ summary: 'Deploy trained model' })
  @ApiResponse({ status: 200, type: MLModel })
  async deployModel(@CurrentOrg() org: Organization, @CurrentUser() user: User, @Param('id') id: string): Promise<MLModel> {
    return this.mlService.deployModel(id, org.id, user.id);
  }

  @Post('models/:id/deprecate')
  @Roles('admin', 'data_scientist')
  @ApiOperation({ summary: 'Deprecate deployed model' })
  @ApiResponse({ status: 200, type: MLModel })
  async deprecateModel(@CurrentOrg() org: Organization, @CurrentUser() user: User, @Param('id') id: string): Promise<MLModel> {
    return this.mlService.deprecateModel(id, org.id, user.id);
  }

  // ==================== PREDICTION ====================

  @Post('predict')
  @Roles('admin', 'data_scientist', 'analyst', 'operator')
  @ApiOperation({ summary: 'Make a single prediction' })
  @ApiResponse({ status: 200, type: MLPrediction })
  async predict(
    @CurrentOrg() org: Organization,
    @Body()
    request: {
      modelId: string;
      entityType: string;
      entityId: string;
      features?: Record<string, any>;
      explain?: boolean;
    },
  ): Promise<MLPrediction> {
    return this.mlService.predict(request, org.id);
  }

  @Post('predict/batch')
  @Roles('admin', 'data_scientist', 'analyst', 'operator')
  @ApiOperation({ summary: 'Make batch predictions' })
  @ApiResponse({ status: 200, type: [MLPrediction] })
  async batchPredict(
    @CurrentOrg() org: Organization,
    @Body()
    request: {
      modelId: string;
      entityType: string;
      entityIds: string[];
      features?: Record<string, Record<string, any>>;
    },
  ): Promise<MLPrediction[]> {
    return this.mlService.batchPredict(request, org.id);
  }

  // ==================== ANOMALY DETECTION ====================

  @Get('anomaly-alerts')
  @Roles('admin', 'data_scientist', 'analyst', 'operator', 'viewer')
  @ApiOperation({ summary: 'Get anomaly alerts' })
  @ApiResponse({ status: 200, type: [MLAnomalyAlert] })
  async getAnomalyAlerts(
    @CurrentOrg() org: Organization,
    @Query('status') status?: string,
    @Query('severity') severity?: string,
    @Query('modelId') modelId?: string,
    @Query('entityType') entityType?: string,
    @Query('entityId') entityId?: string,
  ): Promise<MLAnomalyAlert[]> {
    return this.mlService.getAnomalyAlerts(org.id, { status, severity, modelId, entityType, entityId });
  }

  @Put('anomaly-alerts/:id/resolve')
  @Roles('admin', 'data_scientist', 'operator')
  @ApiOperation({ summary: 'Resolve anomaly alert' })
  @ApiResponse({ status: 200, type: MLAnomalyAlert })
  async resolveAnomalyAlert(
    @CurrentOrg() org: Organization,
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body()
    data: {
      resolutionNotes: string;
      status?: 'resolved' | 'false_positive' | 'suppressed';
    },
  ): Promise<MLAnomalyAlert> {
    return this.mlService.resolveAnomalyAlert(id, org.id, user.id, data.resolutionNotes, data.status);
  }

  // ==================== DRIFT DETECTION ====================

  @Post('models/:id/drift-check')
  @Roles('admin', 'data_scientist')
  @ApiOperation({ summary: 'Check model for drift' })
  async detectDrift(@CurrentOrg() org: Organization, @Param('id') id: string) {
    return this.mlService.detectDrift(id, org.id);
  }

  // ==================== FEATURE MANAGEMENT ====================

  @Post('features')
  @Roles('admin', 'data_scientist')
  @ApiOperation({ summary: 'Create ML feature' })
  @ApiResponse({ status: 201, type: MLFeature })
  async createFeature(
    @CurrentOrg() org: Organization,
    @CurrentUser() user: User,
    @Body()
    data: {
      name: string;
      entityType: string;
      featureGroup?: string;
      dataType: string;
      description?: string;
      transformation?: Record<string, any>;
      validationRules?: Record<string, any>;
    },
  ): Promise<MLFeature> {
    return this.mlService.createFeature(org.id, user.id, data);
  }

  @Get('features')
  @Roles('admin', 'data_scientist', 'analyst', 'viewer')
  @ApiOperation({ summary: 'List ML features' })
  @ApiResponse({ status: 200, type: [MLFeature] })
  async getFeatures(@CurrentOrg() org: Organization, @Query('entityType') entityType?: string): Promise<MLFeature[]> {
    return this.mlService.getFeatures(org.id, entityType);
  }

  @Post('features/compute')
  @Roles('admin', 'data_scientist')
  @ApiOperation({ summary: 'Compute feature values for entities' })
  @ApiResponse({ status: 200, type: [MLFeatureValue] })
  async computeFeatureValues(
    @CurrentOrg() org: Organization,
    @Body()
    data: {
      entityType: string;
      entityIds: string[];
      featureNames?: string[];
    },
  ): Promise<MLFeatureValue[]> {
    return this.mlService.computeFeatureValues(org.id, data.entityType, data.entityIds, data.featureNames);
  }

  // ==================== PERFORMANCE MONITORING ====================

  @Get('models/:id/performance')
  @Roles('admin', 'data_scientist', 'analyst', 'viewer')
  @ApiOperation({ summary: 'Get model performance metrics' })
  async getModelPerformance(
    @CurrentOrg() org: Organization,
    @Param('id') id: string,
    @Query('days') days?: number,
  ) {
    return this.mlService.getModelPerformance(id, org.id, days || 30);
  }
}