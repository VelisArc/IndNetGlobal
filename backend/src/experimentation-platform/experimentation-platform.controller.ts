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
import { OrgScopeGuard } from '../guards/org-scope.guard';

import { ExperimentationPlatformService } from './experimentation-platform.service';
import {
  ExperimentEntity,
  ExperimentType,
  ExperimentStatus,
  ExperimentTrafficType,
  AssignmentAlgorithm,
  ExperimentVariantEntity,
  ExperimentAssignmentEntity,
  ExperimentEventEntity,
  ExperimentSegmentEntity,
  ExperimentGoalEntity,
  ExperimentAnalyticsEntity,
  GoalType,
} from './entities/experimentation.entity';

function getOrganizationId(req: any): string {
  return req.user?.organization_id || req.user?.organizationId;
}

function getUserId(req: any): string {
  return req.user?.id || req.user?.sub;
}

@ApiTags('Experimentation Platform')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, OrgScopeGuard)
@Controller('api/v1/private/experimentation-platform')
export class ExperimentationPlatformController {
  constructor(private readonly service: ExperimentationPlatformService) {}

  // ==================== EXPERIMENT ENDPOINTS ====================

  @Post('experiments')
  @ApiOperation({ summary: 'Create a new experiment' })
  @ApiResponse({ status: 201, type: ExperimentEntity })
  async createExperiment(@Request() req: any, @Body() data: any) {
    const organizationId = getOrganizationId(req);
    const userId = getUserId(req);
    return this.service.createExperiment(organizationId, userId, data);
  }

  @Get('experiments')
  @ApiOperation({ summary: 'List experiments' })
  @ApiResponse({ status: 200, description: 'List of experiments with pagination' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'status', required: false, enum: ExperimentStatus })
  @ApiQuery({ name: 'type', required: false, enum: ExperimentType })
  @ApiQuery({ name: 'q', required: false, type: String })
  async getExperiments(@Request() req: any, @Query() query: any) {
    const organizationId = getOrganizationId(req);
    return this.service.getExperiments(organizationId, query);
  }

  @Get('experiments/:id')
  @ApiOperation({ summary: 'Get experiment by ID' })
  @ApiResponse({ status: 200, type: ExperimentEntity })
  async getExperiment(@Request() req: any, @Param('id') id: string) {
    const organizationId = getOrganizationId(req);
    return this.service.getExperiment(organizationId, id);
  }

  @Put('experiments/:id')
  @ApiOperation({ summary: 'Update experiment' })
  @ApiResponse({ status: 200, type: ExperimentEntity })
  async updateExperiment(
    @Request() req: any,
    @Param('id') id: string,
    @Body() data: Partial<ExperimentEntity>,
  ) {
    const organizationId = getOrganizationId(req);
    const userId = getUserId(req);
    return this.service.updateExperiment(organizationId, id, userId, data);
  }

  @Delete('experiments/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete experiment' })
  @ApiResponse({ status: 204 })
  async deleteExperiment(@Request() req: any, @Param('id') id: string) {
    const organizationId = getOrganizationId(req);
    const userId = getUserId(req);
    return this.service.deleteExperiment(organizationId, id, userId);
  }

  @Post('experiments/:id/start')
  @ApiOperation({ summary: 'Start an experiment' })
  @ApiResponse({ status: 200, type: ExperimentEntity })
  async startExperiment(@Request() req: any, @Param('id') id: string) {
    const organizationId = getOrganizationId(req);
    const userId = getUserId(req);
    return this.service.startExperiment(organizationId, id, userId);
  }

  @Post('experiments/:id/pause')
  @ApiOperation({ summary: 'Pause an experiment' })
  @ApiResponse({ status: 200, type: ExperimentEntity })
  async pauseExperiment(@Request() req: any, @Param('id') id: string) {
    const organizationId = getOrganizationId(req);
    const userId = getUserId(req);
    return this.service.pauseExperiment(organizationId, id, userId);
  }

  @Post('experiments/:id/complete')
  @ApiOperation({ summary: 'Complete an experiment' })
  @ApiResponse({ status: 200, type: ExperimentEntity })
  async completeExperiment(@Request() req: any, @Param('id') id: string) {
    const organizationId = getOrganizationId(req);
    const userId = getUserId(req);
    return this.service.completeExperiment(organizationId, id, userId);
  }

  @Get('experiments/:id/results')
  @ApiOperation({ summary: 'Get experiment results' })
  @ApiResponse({ status: 200, description: 'Experiment results with statistical significance' })
  async getExperimentResults(@Request() req: any, @Param('id') id: string) {
    const organizationId = getOrganizationId(req);
    return this.service.getExperimentResults(organizationId, id);
  }

  @Get('experiments/:id/analytics')
  @ApiOperation({ summary: 'Get experiment analytics' })
  @ApiResponse({ status: 200, type: [ExperimentAnalyticsEntity] })
  @ApiQuery({ name: 'startDate', required: true, type: String })
  @ApiQuery({ name: 'endDate', required: true, type: String })
  async getExperimentAnalytics(
    @Request() req: any,
    @Param('id') id: string,
    @Query('startDate') startDate: string,
    @Query('endDate') endDate: string,
  ) {
    const organizationId = getOrganizationId(req);
    return this.service.getExperimentAnalytics(organizationId, id, new Date(startDate), new Date(endDate));
  }

  // ==================== VARIANT ENDPOINTS ====================

  @Get('experiments/:experimentId/variants')
  @ApiOperation({ summary: 'Get experiment variants' })
  @ApiResponse({ status: 200, type: [ExperimentVariantEntity] })
  async getVariants(@Request() req: any, @Param('experimentId') experimentId: string) {
    const organizationId = getOrganizationId(req);
    return this.service.getVariants(experimentId, organizationId);
  }

  @Put('experiments/:experimentId/variants/:variantId')
  @ApiOperation({ summary: 'Update experiment variant' })
  @ApiResponse({ status: 200, type: ExperimentVariantEntity })
  async updateVariant(
    @Request() req: any,
    @Param('experimentId') experimentId: string,
    @Param('variantId') variantId: string,
    @Body() data: Partial<ExperimentVariantEntity>,
  ) {
    const organizationId = getOrganizationId(req);
    const userId = getUserId(req);
    return this.service.updateVariant(organizationId, experimentId, variantId, userId, data);
  }

  // ==================== ASSIGNMENT & EVALUATION ENDPOINTS ====================

  @Post('experiments/:experimentKey/assign')
  @ApiOperation({ summary: 'Get variant assignment for a user' })
  @ApiResponse({ status: 200, description: 'Assignment with experiment, variant, and assignment details' })
  async getAssignment(
    @Request() req: any,
    @Param('experimentKey') experimentKey: string,
    @Body() data: {
      userId: string;
      context?: Record<string, any>;
      sessionId?: string;
    },
  ) {
    const organizationId = getOrganizationId(req);
    return this.service.getAssignment(
      organizationId,
      experimentKey,
      data.userId,
      data.context || {},
      data.sessionId,
    );
  }

  @Post('experiments/:experimentKey/track')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Track a conversion event' })
  @ApiResponse({ status: 204 })
  async trackConversion(
    @Request() req: any,
    @Param('experimentKey') experimentKey: string,
    @Body() data: {
      userId: string;
      eventType: string;
      value?: number;
      goalKey?: string;
      data?: Record<string, any>;
    },
  ) {
    const organizationId = getOrganizationId(req);
    return this.service.trackConversion(organizationId, experimentKey, data.userId, data);
  }

  // ==================== SEGMENT ENDPOINTS ====================

  @Get('experiments/:experimentId/segments')
  @ApiOperation({ summary: 'Get experiment segments' })
  @ApiResponse({ status: 200, type: [ExperimentSegmentEntity] })
  async getSegments(@Request() req: any, @Param('experimentId') experimentId: string) {
    const organizationId = getOrganizationId(req);
    const experiment = await this.service.getExperiment(organizationId, experimentId);
    return experiment.segments || [];
  }

  // ==================== GOAL ENDPOINTS ====================

  @Get('experiments/:experimentId/goals')
  @ApiOperation({ summary: 'Get experiment goals' })
  @ApiResponse({ status: 200, type: [ExperimentGoalEntity] })
  async getGoals(@Request() req: any, @Param('experimentId') experimentId: string) {
    const organizationId = getOrganizationId(req);
    const experiment = await this.service.getExperiment(organizationId, experimentId);
    return experiment.goals || [];
  }
}