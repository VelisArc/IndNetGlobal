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
  UseGuards,
  HttpCode,
  HttpStatus,
  ParseUUIDPipe,
  DefaultValuePipe,
  ParseIntPipe,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery, ApiParam } from '@nestjs/swagger';
import { MlModelDriftService } from '../services/ml-model-drift.service';
import {
  CreateMlModelDto,
  UpdateMlModelDto,
  MlModelResponseDto,
  ListMlModelsDto,
  CreateModelDriftReportDto,
  ModelDriftReportResponseDto,
  ListModelDriftReportsDto,
  CreateDriftAlertDto,
  DriftAlertResponseDto,
  UpdateDriftAlertDto,
  CreateModelPerformanceBaselineDto,
  ModelPerformanceBaselineResponseDto,
  DriftDetectionStatsDto,
  DriftAnalysisResultDto,
} from '../dto';
import { AuthGuard } from '../../guards/auth.guard';
import { PermissionsGuard } from '../../guards/permissions.guard';
import { RequirePermissions } from '../../guards/permissions.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { User } from '../../iam/entities/user.entity';
import {
  MlModel,
  ModelDriftReport,
  DriftAlert,
  ModelPerformanceBaseline,
  ModelType,
  ModelStatus,
  DriftType,
  DriftSeverity,
  AlertStatus,
} from '../entities';

@ApiTags('ML Model Drift Detection')
@ApiBearerAuth()
@Controller('api/v1/private/ml-model-drift-detection')
@UseGuards(AuthGuard, PermissionsGuard)
export class MlModelDriftController {
  constructor(
    private readonly driftService: MlModelDriftService,
  ) {}

  // ==================== MODEL ENDPOINTS ====================

  @Post('models')
  @RequirePermissions('ml_model_drift:write')
  @ApiOperation({ summary: 'Create an ML model' })
  @ApiResponse({ status: 201, description: 'Model created', type: MlModel })
  async createModel(
    @CurrentUser() user: User,
    @Body() createModelDto: CreateMlModelDto,
  ): Promise<MlModel> {
    return this.driftService.createModel(
      user.organization_id,
      createModelDto,
      user.id,
    );
  }

  @Get('models')
  @RequirePermissions('ml_model_drift:read')
  @ApiOperation({ summary: 'List ML models' })
  @ApiQuery({ name: 'status', required: false, enum: Object.values(ModelStatus) })
  @ApiQuery({ name: 'modelType', required: false, enum: Object.values(ModelType) })
  @ApiQuery({ name: 'search', required: false, type: String })
  @ApiQuery({ name: 'page', required: false, type: Number, example: 1 })
  @ApiQuery({ name: 'limit', required: false, type: Number, example: 20 })
  async listModels(
    @CurrentUser() user: User,
    @Query() filters: ListMlModelsDto,
  ): Promise<{ data: MlModel[]; total: number }> {
    return this.driftService.findModels(user.organization_id, filters);
  }

  @Get('models/:modelId')
  @RequirePermissions('ml_model_drift:read')
  @ApiOperation({ summary: 'Get an ML model by ID' })
  @ApiResponse({ status: 200, description: 'Model found', type: MlModel })
  @ApiResponse({ status: 404, description: 'Model not found' })
  @ApiParam({ name: 'modelId', description: 'Model UUID' })
  async getModel(
    @CurrentUser() user: User,
    @Param('modelId', ParseUUIDPipe) modelId: string,
  ): Promise<MlModel> {
    return this.driftService.findModelById(user.organization_id, modelId);
  }

  @Patch('models/:modelId')
  @RequirePermissions('ml_model_drift:write')
  @ApiOperation({ summary: 'Update an ML model' })
  @ApiResponse({ status: 200, description: 'Model updated', type: MlModel })
  @ApiParam({ name: 'modelId', description: 'Model UUID' })
  async updateModel(
    @CurrentUser() user: User,
    @Param('modelId', ParseUUIDPipe) modelId: string,
    @Body() updateModelDto: UpdateMlModelDto,
  ): Promise<MlModel> {
    return this.driftService.updateModel(
      user.organization_id,
      modelId,
      updateModelDto,
      user.id,
    );
  }

  @Delete('models/:modelId')
  @RequirePermissions('ml_model_drift:delete')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete an ML model' })
  @ApiParam({ name: 'modelId', description: 'Model UUID' })
  async deleteModel(
    @CurrentUser() user: User,
    @Param('modelId', ParseUUIDPipe) modelId: string,
  ): Promise<void> {
    return this.driftService.deleteModel(user.organization_id, modelId);
  }

  @Post('models/:modelId/deploy')
  @RequirePermissions('ml_model_drift:write')
  @ApiOperation({ summary: 'Deploy an ML model' })
  @ApiResponse({ status: 200, description: 'Model deployed', type: MlModel })
  @ApiParam({ name: 'modelId', description: 'Model UUID' })
  async deployModel(
    @CurrentUser() user: User,
    @Param('modelId', ParseUUIDPipe) modelId: string,
  ): Promise<MlModel> {
    return this.driftService.deployModel(user.organization_id, modelId, user.id);
  }

  @Post('models/:modelId/deprecate')
  @RequirePermissions('ml_model_drift:write')
  @ApiOperation({ summary: 'Deprecate an ML model' })
  @ApiResponse({ status: 200, description: 'Model deprecated', type: MlModel })
  @ApiParam({ name: 'modelId', description: 'Model UUID' })
  async deprecateModel(
    @CurrentUser() user: User,
    @Param('modelId', ParseUUIDPipe) modelId: string,
  ): Promise<MlModel> {
    return this.driftService.deprecateModel(user.organization_id, modelId, user.id);
  }

  // ==================== DRIFT REPORT ENDPOINTS ====================

  @Post('models/:modelId/drift-reports')
  @RequirePermissions('ml_model_drift:write')
  @ApiOperation({ summary: 'Create a model drift report' })
  @ApiResponse({ status: 201, description: 'Drift report created', type: ModelDriftReport })
  @ApiParam({ name: 'modelId', description: 'Model UUID' })
  async createDriftReport(
    @CurrentUser() user: User,
    @Param('modelId', ParseUUIDPipe) modelId: string,
    @Body() createDriftReportDto: CreateModelDriftReportDto,
  ): Promise<ModelDriftReport> {
    return this.driftService.createDriftReport(
      user.organization_id,
      modelId,
      createDriftReportDto,
    );
  }

  @Get('models/:modelId/drift-reports')
  @RequirePermissions('ml_model_drift:read')
  @ApiOperation({ summary: 'List model drift reports' })
  @ApiQuery({ name: 'driftType', required: false, enum: Object.values(DriftType) })
  @ApiQuery({ name: 'severity', required: false, enum: Object.values(DriftSeverity) })
  @ApiQuery({ name: 'isDriftDetected', required: false, type: Boolean })
  @ApiQuery({ name: 'page', required: false, type: Number, example: 1 })
  @ApiQuery({ name: 'limit', required: false, type: Number, example: 50 })
  @ApiParam({ name: 'modelId', description: 'Model UUID' })
  async listDriftReports(
    @CurrentUser() user: User,
    @Param('modelId', ParseUUIDPipe) modelId: string,
    @Query() filters: ListModelDriftReportsDto,
  ): Promise<{ data: ModelDriftReport[]; total: number }> {
    return this.driftService.findDriftReports(
      user.organization_id,
      modelId,
      filters,
    );
  }

  @Get('models/:modelId/drift-reports/:reportId')
  @RequirePermissions('ml_model_drift:read')
  @ApiOperation({ summary: 'Get a drift report by ID' })
  @ApiResponse({ status: 200, description: 'Drift report found', type: ModelDriftReport })
  @ApiParam({ name: 'modelId', description: 'Model UUID' })
  @ApiParam({ name: 'reportId', description: 'Drift report UUID' })
  async getDriftReport(
    @CurrentUser() user: User,
    @Param('modelId', ParseUUIDPipe) modelId: string,
    @Param('reportId', ParseUUIDPipe) reportId: string,
  ): Promise<ModelDriftReport> {
    return this.driftService.findDriftReportById(user.organization_id, reportId);
  }

  // ==================== ALERT ENDPOINTS ====================

  @Post('models/:modelId/drift-alerts')
  @RequirePermissions('ml_model_drift:write')
  @ApiOperation({ summary: 'Create a drift alert' })
  @ApiResponse({ status: 201, description: 'Alert created', type: DriftAlert })
  @ApiParam({ name: 'modelId', description: 'Model UUID' })
  async createDriftAlert(
    @CurrentUser() user: User,
    @Param('modelId', ParseUUIDPipe) modelId: string,
    @Body() createAlertDto: CreateDriftAlertDto,
  ): Promise<DriftAlert> {
    return this.driftService.createDriftAlert(
      user.organization_id,
      modelId,
      createAlertDto,
    );
  }

  @Get('models/:modelId/drift-alerts')
  @RequirePermissions('ml_model_drift:read')
  @ApiOperation({ summary: 'List drift alerts' })
  @ApiQuery({ name: 'status', required: false, enum: Object.values(AlertStatus) })
  @ApiQuery({ name: 'severity', required: false, enum: Object.values(DriftSeverity) })
  @ApiQuery({ name: 'page', required: false, type: Number, example: 1 })
  @ApiQuery({ name: 'limit', required: false, type: Number, example: 50 })
  @ApiParam({ name: 'modelId', description: 'Model UUID' })
  async listDriftAlerts(
    @CurrentUser() user: User,
    @Param('modelId', ParseUUIDPipe) modelId: string,
    @Query('status') status?: AlertStatus,
    @Query('severity') severity?: DriftSeverity,
    @Query('page', ParseIntPipe, new DefaultValuePipe(1)) page = 1,
    @Query('limit', ParseIntPipe, new DefaultValuePipe(50)) limit = 50,
  ): Promise<{ data: DriftAlert[]; total: number }> {
    return this.driftService.findDriftAlerts(user.organization_id, modelId, {
      status,
      severity,
      page,
      limit,
    });
  }

  @Patch('drift-alerts/:alertId')
  @RequirePermissions('ml_model_drift:write')
  @ApiOperation({ summary: 'Update a drift alert' })
  @ApiResponse({ status: 200, description: 'Alert updated', type: DriftAlert })
  @ApiParam({ name: 'alertId', description: 'Alert UUID' })
  async updateDriftAlert(
    @CurrentUser() user: User,
    @Param('alertId', ParseUUIDPipe) alertId: string,
    @Body() updateAlertDto: UpdateDriftAlertDto,
  ): Promise<DriftAlert> {
    return this.driftService.updateDriftAlert(
      user.organization_id,
      alertId,
      updateAlertDto,
      user.id,
    );
  }

  @Delete('drift-alerts/:alertId')
  @RequirePermissions('ml_model_drift:delete')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a drift alert' })
  @ApiParam({ name: 'alertId', description: 'Alert UUID' })
  async deleteDriftAlert(
    @CurrentUser() user: User,
    @Param('alertId', ParseUUIDPipe) alertId: string,
  ): Promise<void> {
    return this.driftService.deleteDriftAlert(user.organization_id, alertId);
  }

  // ==================== BASELINE ENDPOINTS ====================

  @Post('models/:modelId/baselines')
  @RequirePermissions('ml_model_drift:write')
  @ApiOperation({ summary: 'Create a model performance baseline' })
  @ApiResponse({ status: 201, description: 'Baseline created', type: ModelPerformanceBaseline })
  @ApiParam({ name: 'modelId', description: 'Model UUID' })
  async createBaseline(
    @CurrentUser() user: User,
    @Param('modelId', ParseUUIDPipe) modelId: string,
    @Body() createBaselineDto: CreateModelPerformanceBaselineDto,
  ): Promise<ModelPerformanceBaseline> {
    return this.driftService.createBaseline(
      user.organization_id,
      modelId,
      createBaselineDto,
    );
  }

  @Get('models/:modelId/baselines')
  @RequirePermissions('ml_model_drift:read')
  @ApiOperation({ summary: 'List model performance baselines' })
  @ApiParam({ name: 'modelId', description: 'Model UUID' })
  async listBaselines(
    @CurrentUser() user: User,
    @Param('modelId', ParseUUIDPipe) modelId: string,
  ): Promise<ModelPerformanceBaseline[]> {
    return this.driftService.findBaselines(user.organization_id, modelId);
  }

  // ==================== ANALYSIS & STATS ENDPOINTS ====================

  @Get('stats')
  @RequirePermissions('ml_model_drift:read')
  @ApiOperation({ summary: 'Get drift detection statistics' })
  @ApiResponse({ status: 200, description: 'Drift detection stats', type: DriftDetectionStatsDto })
  async getDriftDetectionStats(
    @CurrentUser() user: User,
  ): Promise<DriftDetectionStatsDto> {
    return this.driftService.getDriftDetectionStats(user.organization_id);
  }

  @Post('models/:modelId/analyze-drift')
  @RequirePermissions('ml_model_drift:read')
  @ApiOperation({ summary: 'Run drift analysis on a model' })
  @ApiResponse({ status: 200, description: 'Drift analysis result', type: DriftAnalysisResultDto })
  @ApiParam({ name: 'modelId', description: 'Model UUID' })
  async analyzeDrift(
    @CurrentUser() user: User,
    @Param('modelId', ParseUUIDPipe) modelId: string,
  ): Promise<DriftAnalysisResultDto> {
    return this.driftService.runDriftAnalysis(user.organization_id, modelId);
  }
}
