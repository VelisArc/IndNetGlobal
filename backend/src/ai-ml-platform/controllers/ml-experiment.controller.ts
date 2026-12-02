import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  ParseUUIDPipe,
  HttpCode,
  HttpStatus,
  UseGuards,
  Req,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { MLExperimentService } from '../services/ml-experiment.service';
import { CreateMLExperimentDto, UpdateMLExperimentDto, CompleteExperimentDto } from '../dto/create-ml-experiment.dto';
import { CurrentUser } from '../../auth/current-user.decorator';
import { OrganizationContext } from '../../iam/decorators/organization-context.decorator';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { User } from '../../iam/entities/user.entity';

@ApiTags('AI/ML Platform - Experiments')
@ApiBearerAuth()
@Controller(['api/v1/ai-ml-platform/experiments', 'api/v1/private/ai-ml-platform/experiments', 'ai-ml-platform/experiments'])
@UseGuards(JwtAuthGuard)
export class MLExperimentController {
  constructor(private readonly experimentService: MLExperimentService) {}

  // ==================== Experiments CRUD ====================

  @Post()
  @ApiOperation({ summary: 'Create a new ML experiment' })
  @ApiResponse({ status: 201, description: 'Experiment created successfully' })
  async createExperiment(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: User,
    @Body() createExperimentDto: CreateMLExperimentDto,
  ) {
    return this.experimentService.createExperiment(organizationId, user.id, createExperimentDto as any);
  }

  @Get()
  @ApiOperation({ summary: 'List ML experiments with filters' })
  @ApiResponse({ status: 200, description: 'List of experiments' })
  async findExperiments(
    @OrganizationContext() organizationId: string,
    @Query('status') status?: string,
    @Query('experimentType') experimentType?: string,
    @Query('modelId') modelId?: string,
    @Query('search') search?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.experimentService.findExperiments(organizationId, {
      status: status as any,
      experimentType: experimentType as any,
      modelId,
      search,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Get(':experimentId')
  @ApiOperation({ summary: 'Get ML experiment by ID' })
  @ApiResponse({ status: 200, description: 'Experiment details' })
  async findExperimentById(
    @OrganizationContext() organizationId: string,
    @Param('experimentId') experimentId: string,
  ) {
    return this.experimentService.findExperimentById(organizationId, experimentId);
  }

  @Put(':experimentId')
  @ApiOperation({ summary: 'Update ML experiment' })
  @ApiResponse({ status: 200, description: 'Experiment updated successfully' })
  async updateExperiment(
    @OrganizationContext() organizationId: string,
    @Param('experimentId') experimentId: string,
    @Body() updateDto: UpdateMLExperimentDto,
  ) {
    return this.experimentService.updateExperiment(organizationId, experimentId, updateDto as any);
  }

  @Delete(':experimentId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete ML experiment' })
  @ApiResponse({ status: 204, description: 'Experiment deleted successfully' })
  async deleteExperiment(
    @OrganizationContext() organizationId: string,
    @Param('experimentId') experimentId: string,
  ) {
    // Mark as archived instead of delete
    return this.experimentService.failExperiment(
      organizationId,
      experimentId,
      'Experiment deleted',
    );
  }

  // ==================== Experiment Lifecycle ====================

  @Post(':experimentId/start')
  @ApiOperation({ summary: 'Start ML experiment' })
  @ApiResponse({ status: 200, description: 'Experiment started successfully' })
  async startExperiment(
    @OrganizationContext() organizationId: string,
    @Param('experimentId') experimentId: string,
  ) {
    return this.experimentService.startExperiment(organizationId, experimentId);
  }

  @Post(':experimentId/complete')
  @ApiOperation({ summary: 'Complete ML experiment' })
  @ApiResponse({ status: 200, description: 'Experiment completed successfully' })
  async completeExperiment(
    @OrganizationContext() organizationId: string,
    @Param('experimentId') experimentId: string,
    @Body() body: CompleteExperimentDto,
  ) {
    return this.experimentService.completeExperiment(
      organizationId,
      experimentId,
      body as any,
    );
  }

  @Post(':experimentId/fail')
  @ApiOperation({ summary: 'Fail ML experiment' })
  @ApiResponse({ status: 200, description: 'Experiment marked as failed' })
  async failExperiment(
    @OrganizationContext() organizationId: string,
    @Param('experimentId') experimentId: string,
    @Body() body: { error: string },
  ) {
    return this.experimentService.failExperiment(organizationId, experimentId, body.error);
  }

  @Post(':experimentId/pause')
  @ApiOperation({ summary: 'Pause ML experiment' })
  @ApiResponse({ status: 200, description: 'Experiment paused' })
  async pauseExperiment(
    @OrganizationContext() organizationId: string,
    @Param('experimentId') experimentId: string,
  ) {
    return this.experimentService.pauseExperiment(organizationId, experimentId);
  }

  @Post(':experimentId/resume')
  @ApiOperation({ summary: 'Resume ML experiment' })
  @ApiResponse({ status: 200, description: 'Experiment resumed' })
  async resumeExperiment(
    @OrganizationContext() organizationId: string,
    @Param('experimentId') experimentId: string,
  ) {
    return this.experimentService.resumeExperiment(organizationId, experimentId);
  }

  // ==================== Trial Management ====================

  @Post(':experimentId/trials')
  @ApiOperation({ summary: 'Create a new trial for experiment' })
  @ApiResponse({ status: 201, description: 'Trial created successfully' })
  async createTrial(
    @OrganizationContext() organizationId: string,
    @Param('experimentId') experimentId: string,
    @Body() body: { hyperparameters?: Record<string, any>; seed?: number },
  ) {
    return this.experimentService.createTrial(organizationId, experimentId, body);
  }

  @Get(':experimentId/trials')
  @ApiOperation({ summary: 'List trials for experiment' })
  @ApiResponse({ status: 200, description: 'List of trials' })
  async listTrials(
    @OrganizationContext() organizationId: string,
    @Param('experimentId') experimentId: string,
    @Query('status') status?: string,
    @Query('limit') limit?: number,
  ) {
    return this.experimentService.listTrials(organizationId, experimentId, {
      status,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Post('trials/:trialId/complete')
  @ApiOperation({ summary: 'Complete a trial' })
  @ApiResponse({ status: 200, description: 'Trial completed' })
  async completeTrial(
    @OrganizationContext() organizationId: string,
    @Param('trialId', ParseUUIDPipe) trialId: string,
    @Body() body: { metrics: Record<string, number>; artifactPath?: string; status?: 'completed' | 'failed' | 'skipped'; error?: string },
  ) {
    return this.experimentService.completeTrial(organizationId, trialId, body);
  }

  @Get('trials/:trialId')
  @ApiOperation({ summary: 'Get trial details' })
  @ApiResponse({ status: 200, description: 'Trial details' })
  async getTrial(
    @OrganizationContext() organizationId: string,
    @Param('trialId', ParseUUIDPipe) trialId: string,
  ) {
    return this.experimentService.getTrial(organizationId, trialId);
  }

  // ==================== Results & Analysis ====================

  @Get(':experimentId/results')
  @ApiOperation({ summary: 'Get experiment results' })
  @ApiResponse({ status: 200, description: 'Experiment results with summary' })
  async getExperimentResults(
    @OrganizationContext() organizationId: string,
    @Param('experimentId') experimentId: string,
  ) {
    return this.experimentService.getExperimentResults(organizationId, experimentId);
  }

  @Post(':experimentId/compare')
  @ApiOperation({ summary: 'Compare trial results' })
  @ApiResponse({ status: 200, description: 'Comparison results' })
  async compareTrials(
    @OrganizationContext() organizationId: string,
    @Param('experimentId') experimentId: string,
    @Body() body: { trialIds: string[] },
  ) {
    return this.experimentService.compareTrials(organizationId, experimentId, body.trialIds);
  }
}