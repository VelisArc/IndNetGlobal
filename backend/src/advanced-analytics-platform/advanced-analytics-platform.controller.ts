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
  Req,
  ParseUUIDPipe,
  DefaultValuePipe,
  ParseIntPipe,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { PredictiveAnalyticsService } from './services/predictive-analytics.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../ai-intelligence/ai-intelligence.controller';
import {
  PredictiveModelType,
  PredictiveModelStatus,
  ForecastConfig,
  TrainingConfig,
} from './entities/advanced-analytics.entity';

@ApiTags('Advanced Analytics Platform')
@ApiBearerAuth()
@Controller('api/v1/private/advanced-analytics')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class AdvancedAnalyticsPlatformController {
  constructor(private readonly predictiveService: PredictiveAnalyticsService) {}

  // ==================== MODEL MANAGEMENT ====================

  @Post('models')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Create a new predictive model' })
  @ApiResponse({ status: 201, description: 'Model created' })
  async createModel(
    @Req() req: any,
    @CurrentUser() user: any,
    @Body() body: {
      name: string;
      description?: string;
      type: PredictiveModelType;
      targetEntityType: string;
      targetField: string;
      features: string[];
      config?: Partial<ForecastConfig>;
      trainingConfig?: Partial<TrainingConfig>;
      tags?: string[];
    },
  ) {
    return this.predictiveService.createPredictiveModel(req.orgId, user.id, {
      ...body,
      config: body.config || {},
      trainingConfig: body.trainingConfig
        ? {
            trainSplit: body.trainingConfig.trainSplit ?? 0.7,
            valSplit: body.trainingConfig.valSplit ?? 0.15,
            testSplit: body.trainingConfig.testSplit ?? 0.15,
            crossValidation: body.trainingConfig.crossValidation ?? true,
            cvFolds: body.trainingConfig.cvFolds ?? 5,
          }
        : undefined,
    });
  }

  @Get('models')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'List predictive models' })
  @ApiQuery({ name: 'type', required: false, enum: Object.values(PredictiveModelType) })
  @ApiQuery({ name: 'status', required: false, enum: Object.values(PredictiveModelStatus) })
  @ApiQuery({ name: 'entityType', required: false, type: String })
  async getModels(
    @Req() req: any,
    @Query('type') type?: PredictiveModelType,
    @Query('status') status?: PredictiveModelStatus,
    @Query('entityType') entityType?: string,
  ) {
    return this.predictiveService.getModels(req.orgId, { type, status, entityType });
  }

  @Get('models/:id')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get model by ID' })
  async getModel(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.predictiveService.getModelById(req.orgId, id);
  }

  @Post('models/:id/train')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Train a predictive model' })
  @ApiResponse({ status: 200, description: 'Training started' })
  async trainModel(
    @Req() req: any,
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { trainingData: Array<{ timestamp: string; value: number; metadata?: Record<string, any> }> },
  ) {
    const trainingData = body.trainingData.map(d => ({
      timestamp: new Date(d.timestamp),
      value: d.value,
      metadata: d.metadata,
    }));
    return this.predictiveService.trainModel(req.orgId, id, user.id, trainingData);
  }

  // ==================== FORECASTING ====================

  @Post('models/:id/forecast')
  @Roles('owner', 'admin', 'member')
  @ApiOperation({ summary: 'Generate forecast' })
  @ApiResponse({ status: 200, description: 'Forecast result' })
  async forecast(
    @Req() req: any,
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: {
      entityId: string;
      entityType: string;
      horizon: number;
      frequency: 'hourly' | 'daily' | 'weekly' | 'monthly' | 'quarterly';
      confidenceLevel?: number;
      includeHistory?: boolean;
      historyLength?: number;
      exogenousVariables?: Record<string, number[]>;
    },
  ) {
    return this.predictiveService.forecast({
      organizationId: req.orgId,
      modelId: id,
      entityId: body.entityId,
      entityType: body.entityType,
      horizon: body.horizon,
      frequency: body.frequency,
      confidenceLevel: body.confidenceLevel,
      exogenousVariables: body.exogenousVariables,
    }, user.id);
  }

  // ==================== ANOMALY DETECTION ====================

  @Post('models/:id/detect-anomalies')
  @Roles('owner', 'admin', 'member')
  @ApiOperation({ summary: 'Detect anomalies in time series data' })
  @ApiResponse({ status: 200, description: 'Anomaly detection results' })
  async detectAnomalies(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: {
      entityId: string;
      entityType: string;
      dataPoints: Array<{ timestamp: string; value: number; metadata?: Record<string, any> }>;
      config?: {
        threshold?: number;
        windowSize?: number;
        method?: 'zscore' | 'iqr' | 'isolation_forest' | 'autoencoder' | 'custom';
        sensitivity?: 'low' | 'medium' | 'high';
      };
    },
  ) {
    const dataPoints = body.dataPoints.map(d => ({
      timestamp: new Date(d.timestamp),
      value: d.value,
      metadata: d.metadata,
    }));
    return this.predictiveService.detectAnomalies({
      organizationId: req.orgId,
      modelId: id,
      entityId: body.entityId,
      entityType: body.entityType,
      dataPoints,
      config: body.config as any,
    });
  }

  // ==================== SCENARIO ANALYSIS ====================

  @Post('models/:id/scenario-analysis')
  @Roles('owner', 'admin', 'member')
  @ApiOperation({ summary: 'Run scenario analysis' })
  @ApiResponse({ status: 200, description: 'Scenario analysis results' })
  async analyzeScenarios(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: {
      baseScenario: Record<string, number>;
      scenarios: Array<{
        name: string;
        changes: Record<string, number>;
        probability?: number;
      }>;
      horizon: number;
      config?: {
        numSimulations?: number;
        confidenceLevel?: number;
        riskMetrics?: ('var' | 'cvar' | 'max_drawdown' | 'volatility' | 'sharpe')[];
      };
    },
  ) {
    return this.predictiveService.analyzeScenarios({
      organizationId: req.orgId,
      modelId: id,
      baseScenario: body.baseScenario,
      scenarios: body.scenarios,
      horizon: body.horizon,
      config: body.config,
    });
  }

  // ==================== MODEL EXPLANATION ====================

  @Post('models/:id/explain')
  @Roles('owner', 'admin', 'member')
  @ApiOperation({ summary: 'Explain model prediction' })
  @ApiResponse({ status: 200, description: 'Model explanation' })
  async explainPrediction(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: {
      entityId: string;
      entityType: string;
      predictionId?: string;
      features: Record<string, number>;
      method: 'shap' | 'lime' | 'permutation' | 'integrated_gradients';
      topK?: number;
    },
  ) {
    return this.predictiveService.explainPrediction({
      organizationId: req.orgId,
      modelId: id,
      entityId: body.entityId,
      entityType: body.entityType,
      predictionId: body.predictionId,
      features: body.features,
      method: body.method,
      topK: body.topK,
    });
  }

  // ==================== MODEL TYPES & METADATA ====================

  @Get('model-types')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get available model types' })
  getModelTypes(): { value: PredictiveModelType; label: string; description: string; category: string; bestFor: string[] }[] {
    return [
      { value: PredictiveModelType.ARIMA, label: 'ARIMA', description: 'AutoRegressive Integrated Moving Average', category: 'Statistical', bestFor: ['Univariate time series', 'Short-term forecasting', 'Seasonal data'] },
      { value: PredictiveModelType.PROPHET, label: 'Prophet', description: 'Facebook Prophet for time series', category: 'Statistical', bestFor: ['Business time series', 'Multiple seasonality', 'Holiday effects'] },
      { value: PredictiveModelType.LSTM, label: 'LSTM', description: 'Long Short-Term Memory neural network', category: 'Deep Learning', bestFor: ['Complex sequences', 'Long-term dependencies', 'Multivariate data'] },
      { value: PredictiveModelType.TRANSFORMER, label: 'Transformer', description: 'Attention-based sequence model', category: 'Deep Learning', bestFor: ['Long sequences', 'Parallel processing', 'Complex patterns'] },
      { value: PredictiveModelType.XGBOOST, label: 'XGBoost', description: 'Extreme Gradient Boosting', category: 'Gradient Boosting', bestFor: ['Tabular data', 'Feature importance', 'Competition winning'] },
      { value: PredictiveModelType.LIGHTGBM, label: 'LightGBM', description: 'Light Gradient Boosting Machine', category: 'Gradient Boosting', bestFor: ['Large datasets', 'Fast training', 'Categorical features'] },
      { value: PredictiveModelType.ENSEMBLE, label: 'Ensemble', description: 'Combined multiple models', category: 'Meta Learning', bestFor: ['Robust predictions', 'Reduced variance', 'Best accuracy'] },
      { value: PredictiveModelType.LINEAR_REGRESSION, label: 'Linear Regression', description: 'Simple linear model', category: 'Statistical', bestFor: ['Baseline', 'Interpretability', 'Linear relationships'] },
      { value: PredictiveModelType.RANDOM_FOREST, label: 'Random Forest', description: 'Ensemble of decision trees', category: 'Ensemble', bestFor: ['Non-linear patterns', 'Feature interactions', 'Outlier robustness'] },
      { value: PredictiveModelType.GRADIENT_BOOSTING, label: 'Gradient Boosting', description: 'Sequential ensemble learning', category: 'Ensemble', bestFor: ['High accuracy', 'Complex patterns', 'Structured data'] },
      { value: PredictiveModelType.ANOMALY_DETECTION, label: 'Anomaly Detection', description: 'General anomaly detection', category: 'Unsupervised', bestFor: ['Outlier detection', 'Fraud detection', 'System monitoring'] },
      { value: PredictiveModelType.ISOLATION_FOREST, label: 'Isolation Forest', description: 'Tree-based anomaly detection', category: 'Unsupervised', bestFor: ['High-dimensional data', 'Fast inference', 'Unsupervised'] },
      { value: PredictiveModelType.AUTO_ENCODER, label: 'Autoencoder', description: 'Neural network for anomaly detection', category: 'Deep Learning', bestFor: ['Complex anomalies', 'Reconstruction error', 'Unsupervised learning'] },
      { value: PredictiveModelType.ENSEMBLE, label: 'Ensemble Model', description: 'Ensemble of multiple models', category: 'Ensemble', bestFor: ['Specialized algorithms', 'Domain-specific', 'Research models'] },
    ];
  }

  @Get('frequencies')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get supported forecasting frequencies' })
  getFrequencies(): { value: string; label: string; description: string }[] {
    return [
      { value: 'hourly', label: 'Hourly', description: 'Hourly forecasts for operational planning' },
      { value: 'daily', label: 'Daily', description: 'Daily forecasts for business planning' },
      { value: 'weekly', label: 'Weekly', description: 'Weekly forecasts for medium-term planning' },
      { value: 'monthly', label: 'Monthly', description: 'Monthly forecasts for strategic planning' },
      { value: 'quarterly', label: 'Quarterly', description: 'Quarterly forecasts for long-term planning' },
    ];
  }

  @Get('explanation-methods')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get available explanation methods' })
  getExplanationMethods(): { value: string; label: string; description: string; pros: string[]; cons: string[] }[] {
    return [
      { value: 'shap', label: 'SHAP', description: 'SHapley Additive exPlanations', pros: ['Theoretically grounded', 'Consistent', 'Global & local'], cons: ['Computationally expensive', 'Approximate for complex models'] },
      { value: 'lime', label: 'LIME', description: 'Local Interpretable Model-agnostic Explanations', pros: ['Fast', 'Model agnostic', 'Local fidelity'], cons: ['Unstable', 'Local only', 'Random sampling'] },
      { value: 'permutation', label: 'Permutation Importance', description: 'Feature permutation importance', pros: ['Simple', 'Model agnostic', 'Global'], cons: ['Correlated features bias', 'No directionality', 'Computational cost'] },
      { value: 'integrated_gradients', label: 'Integrated Gradients', description: 'Path integral gradients', pros: ['Theoretically grounded', 'Attribution to input'], cons: ['Requires gradients', 'Neural networks only', 'Path dependence'] },
    ];
  }
}
