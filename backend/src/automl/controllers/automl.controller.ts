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
  ParseUUIDPipe,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { AutoMLService } from '../services/automl.service';
import { CreateAutoMLExperimentDto } from '../dto/create-automl-experiment.dto';
import { UpdateAutoMLExperimentDto } from '../dto/update-automl-experiment.dto';
import { PromoteModelDto, DeployModelDto, ModelExplainabilityRequestDto, ModelComparisonDto } from '../dto/automl-model.dto';
import { AutoMLExperiment } from '../entities/automl-experiment.entity';
import { AutoMLTrial } from '../entities/automl-trial.entity';
import { AutoMLModel } from '../entities/automl-model.entity';
import { AutoMLStatus, AutoMLTaskType } from '../entities/automl-experiment.entity';
import { AutoMLTrialStatus } from '../entities/automl-trial.entity';
import { AutoMLModelStatus, AutoMLModelStage } from '../entities/automl-model.entity';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';

@ApiTags('AutoML')
@ApiBearerAuth()
@Controller('automl')
@UseGuards(JwtAuthGuard)
export class AutoMLController {
  constructor(private readonly automlService: AutoMLService) {}

  @Post('experiments')
  @ApiOperation({ summary: 'Create a new AutoML experiment' })
  @ApiResponse({ status: 201, description: 'Experiment created', type: AutoMLExperiment })
  async createExperiment(
    @Body() dto: CreateAutoMLExperimentDto,
    @CurrentUser('organizationId') organizationId: string,
    @CurrentUser('sub') userId: string,
  ): Promise<AutoMLExperiment> {
    return this.automlService.createExperiment(dto, organizationId, userId);
  }

  @Get('experiments')
  @ApiOperation({ summary: 'List AutoML experiments' })
  @ApiResponse({ status: 200, description: 'List of experiments' })
  @ApiQuery({ name: 'status', required: false, enum: AutoMLStatus })
  @ApiQuery({ name: 'taskType', required: false, enum: AutoMLTaskType })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listExperiments(
    @CurrentUser('organizationId') organizationId: string,
    @Query('status') status?: AutoMLStatus,
    @Query('taskType') taskType?: AutoMLTaskType,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ): Promise<{ data: AutoMLExperiment[]; total: number }> {
    return this.automlService.listExperiments(organizationId, { status, taskType, page, limit });
  }

  @Get('experiments/stats')
  @ApiOperation({ summary: 'Get AutoML experiment statistics' })
  @ApiResponse({ status: 200, description: 'Experiment statistics' })
  async getExperimentStats(
    @CurrentUser('organizationId') organizationId: string,
  ): Promise<any> {
    return this.automlService.getExperimentStats(organizationId);
  }

  @Get('experiments/:id')
  @ApiOperation({ summary: 'Get AutoML experiment by ID' })
  @ApiResponse({ status: 200, description: 'Experiment details', type: AutoMLExperiment })
  async getExperiment(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<AutoMLExperiment> {
    return this.automlService.getExperiment(id);
  }

  @Put('experiments/:id')
  @ApiOperation({ summary: 'Update AutoML experiment' })
  @ApiResponse({ status: 200, description: 'Experiment updated', type: AutoMLExperiment })
  async updateExperiment(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateAutoMLExperimentDto,
    @CurrentUser('sub') userId: string,
  ): Promise<AutoMLExperiment> {
    return this.automlService.updateExperiment(id, dto, userId);
  }

  @Delete('experiments/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete AutoML experiment' })
  @ApiResponse({ status: 204, description: 'Experiment deleted' })
  async deleteExperiment(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.automlService.deleteExperiment(id);
  }

  @Post('experiments/:id/start')
  @ApiOperation({ summary: 'Start AutoML experiment' })
  @ApiResponse({ status: 200, description: 'Experiment started', type: AutoMLExperiment })
  async startExperiment(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('sub') userId: string,
  ): Promise<AutoMLExperiment> {
    return this.automlService.startExperiment(id, userId);
  }

  @Post('experiments/:id/pause')
  @ApiOperation({ summary: 'Pause AutoML experiment' })
  @ApiResponse({ status: 200, description: 'Experiment paused', type: AutoMLExperiment })
  async pauseExperiment(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('sub') userId: string,
  ): Promise<AutoMLExperiment> {
    return this.automlService.pauseExperiment(id, userId);
  }

  @Post('experiments/:id/cancel')
  @ApiOperation({ summary: 'Cancel AutoML experiment' })
  @ApiResponse({ status: 200, description: 'Experiment cancelled', type: AutoMLExperiment })
  async cancelExperiment(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('sub') userId: string,
  ): Promise<AutoMLExperiment> {
    return this.automlService.cancelExperiment(id, userId);
  }

  @Get('experiments/:id/trials')
  @ApiOperation({ summary: 'List trials for an experiment' })
  @ApiResponse({ status: 200, description: 'List of trials' })
  @ApiQuery({ name: 'status', required: false, enum: AutoMLTrialStatus })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listTrials(
    @Param('id', ParseUUIDPipe) experimentId: string,
    @Query('status') status?: AutoMLTrialStatus,
    @Query('page') page = 1,
    @Query('limit') limit = 50,
  ): Promise<{ data: AutoMLTrial[]; total: number }> {
    return this.automlService.listTrials(experimentId, { status, page, limit });
  }

  @Get('experiments/:id/trials/best')
  @ApiOperation({ summary: 'Get best trial for an experiment' })
  @ApiResponse({ status: 200, description: 'Best trial', type: AutoMLTrial })
  async getBestTrial(
    @Param('id', ParseUUIDPipe) experimentId: string,
  ): Promise<AutoMLTrial | null> {
    return this.automlService.getBestTrial(experimentId);
  }

  @Get('experiments/:id/leaderboard')
  @ApiOperation({ summary: 'Get experiment leaderboard' })
  @ApiResponse({ status: 200, description: 'Leaderboard' })
  async getLeaderboard(
    @Param('id', ParseUUIDPipe) experimentId: string,
  ): Promise<any[]> {
    return this.automlService.getLeaderboard(experimentId);
  }

  @Get('trials/:id')
  @ApiOperation({ summary: 'Get trial by ID' })
  @ApiResponse({ status: 200, description: 'Trial details', type: AutoMLTrial })
  async getTrial(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<AutoMLTrial> {
    return this.automlService.getTrial(id);
  }

  @Post('experiments/:experimentId/models')
  @ApiOperation({ summary: 'Create model from trial' })
  @ApiResponse({ status: 201, description: 'Model created', type: AutoMLModel })
  async createModelFromTrial(
    @Param('experimentId', ParseUUIDPipe) experimentId: string,
    @Body() body: { trialId: string; name: string; version: string },
    @CurrentUser('sub') userId: string,
  ): Promise<AutoMLModel> {
    return this.automlService.createModelFromTrial(
      experimentId,
      body.trialId,
      body.name,
      body.version,
      userId,
    );
  }

  @Get('models')
  @ApiOperation({ summary: 'List AutoML models' })
  @ApiResponse({ status: 200, description: 'List of models' })
  @ApiQuery({ name: 'status', required: false, enum: AutoMLModelStatus })
  @ApiQuery({ name: 'stage', required: false, enum: AutoMLModelStage })
  @ApiQuery({ name: 'experimentId', required: false, type: String })
  @ApiQuery({ name: 'isChampion', required: false, type: Boolean })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listModels(
    @CurrentUser('organizationId') organizationId: string,
    @Query('status') status?: AutoMLModelStatus,
    @Query('stage') stage?: AutoMLModelStage,
    @Query('experimentId') experimentId?: string,
    @Query('isChampion') isChampion?: boolean,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ): Promise<{ data: AutoMLModel[]; total: number }> {
    return this.automlService.listModels(organizationId, { status, stage, experimentId, isChampion, page, limit });
  }

  @Get('models/:id')
  @ApiOperation({ summary: 'Get model by ID' })
  @ApiResponse({ status: 200, description: 'Model details', type: AutoMLModel })
  async getModel(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<AutoMLModel> {
    return this.automlService.getModel(id);
  }

  @Post('models/:id/promote')
  @ApiOperation({ summary: 'Promote model to a stage' })
  @ApiResponse({ status: 200, description: 'Model promoted', type: AutoMLModel })
  async promoteModel(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PromoteModelDto,
    @CurrentUser('sub') userId: string,
  ): Promise<AutoMLModel> {
    return this.automlService.promoteModel(id, dto, userId);
  }

  @Post('models/:id/deploy')
  @ApiOperation({ summary: 'Deploy model' })
  @ApiResponse({ status: 200, description: 'Model deployed', type: AutoMLModel })
  async deployModel(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DeployModelDto,
    @CurrentUser('sub') userId: string,
  ): Promise<AutoMLModel> {
    return this.automlService.deployModel(id, dto, userId);
  }

  @Post('models/:id/archive')
  @ApiOperation({ summary: 'Archive model' })
  @ApiResponse({ status: 200, description: 'Model archived', type: AutoMLModel })
  async archiveModel(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('sub') userId: string,
  ): Promise<AutoMLModel> {
    return this.automlService.archiveModel(id, userId);
  }

  @Post('models/explainability')
  @ApiOperation({ summary: 'Generate explainability report for model' })
  @ApiResponse({ status: 200, description: 'Explainability report' })
  async generateExplainabilityReport(
    @Body() dto: ModelExplainabilityRequestDto,
  ): Promise<any> {
    return this.automlService.generateExplainabilityReport(dto);
  }

  @Post('models/compare')
  @ApiOperation({ summary: 'Compare multiple models' })
  @ApiResponse({ status: 200, description: 'Model comparison' })
  async compareModels(
    @Body() dto: ModelComparisonDto,
  ): Promise<any> {
    return this.automlService.compareModels(dto.modelIds);
  }
}