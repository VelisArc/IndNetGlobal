import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  Request,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { AuthGuard } from '@nestjs/passport';
import { ChaosEngineeringService } from '../services/chaos-engineering.service';
import {
  CreateChaosExperimentDto,
  UpdateChaosExperimentDto,
  ApproveChaosExperimentDto,
  TriggerChaosExperimentDto,
  ChaosExperimentFilterDto,
  CreateGameDayDto,
  UpdateGameDayDto,
  GameDayFilterDto,
  AddGameDayExperimentDto,
  CreateEnvironmentDto,
  UpdateEnvironmentDto,
  CreateSafetyRuleDto,
  UpdateSafetyRuleDto,
  SafetyRuleFilterDto,
  BlastRadiusAnalysisDto,
  RecordMetricsDto,
} from '../dto/chaos-engineering.dto';

@ApiTags('Chaos Engineering')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'))
@Controller('chaos-engineering')
export class ChaosEngineeringController {
  constructor(private readonly chaosEngineeringService: ChaosEngineeringService) {}

  // ==================== CHAOS EXPERIMENTS ====================

  @Post('experiments')
  @ApiOperation({ summary: 'Create a new chaos experiment' })
  @ApiResponse({ status: 201, description: 'Experiment created successfully' })
  async createExperiment(
    @Request() req: any,
    @Body() dto: CreateChaosExperimentDto,
  ) {
    return this.chaosEngineeringService.createExperiment(req.user.organizationId, req.user.id, dto);
  }

  @Get('experiments')
  @ApiOperation({ summary: 'Get chaos experiments with filters' })
  @ApiResponse({ status: 200, description: 'Experiments retrieved successfully' })
  async getExperiments(
    @Request() req: any,
    @Query() filter: ChaosExperimentFilterDto,
  ) {
    return this.chaosEngineeringService.getExperiments(req.user.organizationId, filter);
  }

  @Get('experiments/:id')
  @ApiOperation({ summary: 'Get a chaos experiment by ID' })
  @ApiResponse({ status: 200, description: 'Experiment retrieved successfully' })
  @ApiResponse({ status: 404, description: 'Experiment not found' })
  async getExperimentById(@Request() req: any, @Param('id') id: string) {
    return this.chaosEngineeringService.getExperimentById(id, req.user.organizationId);
  }

  @Put('experiments/:id')
  @ApiOperation({ summary: 'Update a chaos experiment' })
  @ApiResponse({ status: 200, description: 'Experiment updated successfully' })
  @ApiResponse({ status: 404, description: 'Experiment not found' })
  @ApiResponse({ status: 400, description: 'Cannot update running/completed experiment' })
  async updateExperiment(
    @Request() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateChaosExperimentDto,
  ) {
    return this.chaosEngineeringService.updateExperiment(id, req.user.organizationId, dto);
  }

  @Post('experiments/:id/approve')
  @ApiOperation({ summary: 'Approve a chaos experiment' })
  @ApiResponse({ status: 200, description: 'Experiment approved successfully' })
  @ApiResponse({ status: 400, description: 'Only draft experiments can be approved' })
  @ApiResponse({ status: 404, description: 'Experiment not found' })
  async approveExperiment(
    @Request() req: any,
    @Param('id') id: string,
    @Body() dto: ApproveChaosExperimentDto,
  ) {
    return this.chaosEngineeringService.approveExperiment(id, req.user.organizationId, dto);
  }

  @Post('experiments/:id/trigger')
  @ApiOperation({ summary: 'Trigger a chaos experiment' })
  @ApiResponse({ status: 201, description: 'Experiment triggered successfully' })
  @ApiResponse({ status: 400, description: 'Experiment cannot be triggered' })
  @ApiResponse({ status: 404, description: 'Experiment not found' })
  async triggerExperiment(
    @Request() req: any,
    @Param('id') id: string,
    @Body() dto: TriggerChaosExperimentDto,
  ) {
    return this.chaosEngineeringService.triggerExperiment(id, req.user.organizationId, dto);
  }

  @Post('experiments/runs/:runId/abort')
  @ApiOperation({ summary: 'Abort a running experiment run' })
  @ApiResponse({ status: 200, description: 'Experiment run aborted successfully' })
  @ApiResponse({ status: 400, description: 'Can only abort running experiments' })
  @ApiResponse({ status: 404, description: 'Experiment run not found' })
  async abortExperimentRun(
    @Request() req: any,
    @Param('runId') runId: string,
  ) {
    return this.chaosEngineeringService.abortExperimentRun(runId, req.user.organizationId);
  }

  @Get('experiments/:id/runs')
  @ApiOperation({ summary: 'Get experiment runs for an experiment' })
  @ApiResponse({ status: 200, description: 'Experiment runs retrieved successfully' })
  async getExperimentRuns(
    @Request() req: any,
    @Param('id') id: string,
  ) {
    return this.chaosEngineeringService.getExperimentRuns(id, req.user.organizationId);
  }

  @Delete('experiments/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a chaos experiment' })
  @ApiResponse({ status: 204, description: 'Experiment deleted successfully' })
  @ApiResponse({ status: 400, description: 'Cannot delete running experiment' })
  @ApiResponse({ status: 404, description: 'Experiment not found' })
  async deleteExperiment(@Request() req: any, @Param('id') id: string) {
    return this.chaosEngineeringService.deleteExperiment(id, req.user.organizationId);
  }

  // ==================== GAME DAYS ====================

  @Post('game-days')
  @ApiOperation({ summary: 'Create a new game day' })
  @ApiResponse({ status: 201, description: 'Game day created successfully' })
  async createGameDay(
    @Request() req: any,
    @Body() dto: CreateGameDayDto,
  ) {
    return this.chaosEngineeringService.createGameDay(req.user.organizationId, req.user.id, dto);
  }

  @Get('game-days')
  @ApiOperation({ summary: 'Get game days with filters' })
  @ApiResponse({ status: 200, description: 'Game days retrieved successfully' })
  async getGameDays(
    @Request() req: any,
    @Query() filter: GameDayFilterDto,
  ) {
    return this.chaosEngineeringService.getGameDays(req.user.organizationId, filter);
  }

  @Get('game-days/:id')
  @ApiOperation({ summary: 'Get a game day by ID' })
  @ApiResponse({ status: 200, description: 'Game day retrieved successfully' })
  @ApiResponse({ status: 404, description: 'Game day not found' })
  async getGameDayById(@Request() req: any, @Param('id') id: string) {
    return this.chaosEngineeringService.getGameDayById(id, req.user.organizationId);
  }

  @Put('game-days/:id')
  @ApiOperation({ summary: 'Update a game day' })
  @ApiResponse({ status: 200, description: 'Game day updated successfully' })
  @ApiResponse({ status: 404, description: 'Game day not found' })
  async updateGameDay(
    @Request() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateGameDayDto,
  ) {
    return this.chaosEngineeringService.updateGameDay(id, req.user.organizationId, dto);
  }

  @Post('game-days/:id/start')
  @ApiOperation({ summary: 'Start a game day' })
  @ApiResponse({ status: 200, description: 'Game day started successfully' })
  @ApiResponse({ status: 400, description: 'Game day must be scheduled or in planning' })
  @ApiResponse({ status: 404, description: 'Game day not found' })
  async startGameDay(
    @Request() req: any,
    @Param('id') id: string,
  ) {
    return this.chaosEngineeringService.startGameDay(id, req.user.organizationId, req.user.id);
  }

  @Post('game-days/:id/complete')
  @ApiOperation({ summary: 'Complete a game day' })
  @ApiResponse({ status: 200, description: 'Game day completed successfully' })
  @ApiResponse({ status: 400, description: 'Game day must be in progress' })
  @ApiResponse({ status: 404, description: 'Game day not found' })
  async completeGameDay(
    @Request() req: any,
    @Param('id') id: string,
  ) {
    return this.chaosEngineeringService.completeGameDay(id, req.user.organizationId);
  }

  @Post('game-days/:id/experiments')
  @ApiOperation({ summary: 'Add an experiment to a game day' })
  @ApiResponse({ status: 201, description: 'Experiment added to game day successfully' })
  @ApiResponse({ status: 404, description: 'Game day or experiment not found' })
  async addGameDayExperiment(
    @Request() req: any,
    @Param('id') id: string,
    @Body() dto: AddGameDayExperimentDto,
  ) {
    return this.chaosEngineeringService.addGameDayExperiment(id, req.user.organizationId, dto);
  }

  @Delete('game-days/:id/experiments/:experimentId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remove an experiment from a game day' })
  @ApiResponse({ status: 204, description: 'Experiment removed from game day successfully' })
  @ApiResponse({ status: 404, description: 'Game day experiment not found' })
  async removeGameDayExperiment(
    @Request() req: any,
    @Param('id') id: string,
    @Param('experimentId') experimentId: string,
  ) {
    return this.chaosEngineeringService.removeGameDayExperiment(id, req.user.organizationId, experimentId);
  }

  @Delete('game-days/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a game day' })
  @ApiResponse({ status: 204, description: 'Game day deleted successfully' })
  @ApiResponse({ status: 400, description: 'Cannot delete in-progress game day' })
  @ApiResponse({ status: 404, description: 'Game day not found' })
  async deleteGameDay(@Request() req: any, @Param('id') id: string) {
    return this.chaosEngineeringService.deleteGameDay(id, req.user.organizationId);
  }

  // ==================== ENVIRONMENTS ====================

  @Post('environments')
  @ApiOperation({ summary: 'Create a new chaos environment' })
  @ApiResponse({ status: 201, description: 'Environment created successfully' })
  async createEnvironment(
    @Request() req: any,
    @Body() dto: CreateEnvironmentDto,
  ) {
    return this.chaosEngineeringService.createEnvironment(req.user.organizationId, req.user.id, dto);
  }

  @Get('environments')
  @ApiOperation({ summary: 'Get all chaos environments' })
  @ApiResponse({ status: 200, description: 'Environments retrieved successfully' })
  async getEnvironments(@Request() req: any) {
    return this.chaosEngineeringService.getEnvironments(req.user.organizationId);
  }

  @Get('environments/:id')
  @ApiOperation({ summary: 'Get a chaos environment by ID' })
  @ApiResponse({ status: 200, description: 'Environment retrieved successfully' })
  @ApiResponse({ status: 404, description: 'Environment not found' })
  async getEnvironmentById(@Request() req: any, @Param('id') id: string) {
    return this.chaosEngineeringService.getEnvironmentById(id, req.user.organizationId);
  }

  @Put('environments/:id')
  @ApiOperation({ summary: 'Update a chaos environment' })
  @ApiResponse({ status: 200, description: 'Environment updated successfully' })
  @ApiResponse({ status: 404, description: 'Environment not found' })
  async updateEnvironment(
    @Request() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateEnvironmentDto,
  ) {
    return this.chaosEngineeringService.updateEnvironment(id, req.user.organizationId, dto);
  }

  @Delete('environments/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a chaos environment' })
  @ApiResponse({ status: 204, description: 'Environment deleted successfully' })
  @ApiResponse({ status: 404, description: 'Environment not found' })
  async deleteEnvironment(@Request() req: any, @Param('id') id: string) {
    return this.chaosEngineeringService.deleteEnvironment(id, req.user.organizationId);
  }

  // ==================== SAFETY RULES ====================

  @Post('safety-rules')
  @ApiOperation({ summary: 'Create a new safety rule' })
  @ApiResponse({ status: 201, description: 'Safety rule created successfully' })
  async createSafetyRule(
    @Request() req: any,
    @Body() dto: CreateSafetyRuleDto,
  ) {
    return this.chaosEngineeringService.createSafetyRule(req.user.organizationId, dto);
  }

  @Get('safety-rules')
  @ApiOperation({ summary: 'Get safety rules with filters' })
  @ApiResponse({ status: 200, description: 'Safety rules retrieved successfully' })
  async getSafetyRules(
    @Request() req: any,
    @Query() filter: SafetyRuleFilterDto,
  ) {
    return this.chaosEngineeringService.getSafetyRules(req.user.organizationId, filter);
  }

  @Put('safety-rules/:id')
  @ApiOperation({ summary: 'Update a safety rule' })
  @ApiResponse({ status: 200, description: 'Safety rule updated successfully' })
  @ApiResponse({ status: 404, description: 'Safety rule not found' })
  async updateSafetyRule(
    @Request() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateSafetyRuleDto,
  ) {
    return this.chaosEngineeringService.updateSafetyRule(id, req.user.organizationId, dto);
  }

  @Delete('safety-rules/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a safety rule' })
  @ApiResponse({ status: 204, description: 'Safety rule deleted successfully' })
  @ApiResponse({ status: 404, description: 'Safety rule not found' })
  async deleteSafetyRule(@Request() req: any, @Param('id') id: string) {
    return this.chaosEngineeringService.deleteSafetyRule(id, req.user.organizationId);
  }

  // ==================== BLAST RADIUS ANALYSIS ====================

  @Post('blast-radius/analyze')
  @ApiOperation({ summary: 'Analyze blast radius for a target' })
  @ApiResponse({ status: 201, description: 'Blast radius analysis completed' })
  async analyzeBlastRadius(
    @Request() req: any,
    @Body() dto: BlastRadiusAnalysisDto,
  ) {
    return this.chaosEngineeringService.analyzeBlastRadius(req.user.organizationId, req.user.id, dto);
  }

  @Get('blast-radius')
  @ApiOperation({ summary: 'Get blast radius analyses' })
  @ApiResponse({ status: 200, description: 'Blast radius analyses retrieved successfully' })
  async getBlastRadiusAnalyses(
    @Request() req: any,
    @Query('targetType') targetType?: string,
    @Query('targetId') targetId?: string,
  ) {
    return this.chaosEngineeringService.getBlastRadiusAnalyses(req.user.organizationId, targetType, targetId);
  }

  // ==================== METRICS ====================

  @Post('metrics')
  @ApiOperation({ summary: 'Record experiment metrics' })
  @ApiResponse({ status: 201, description: 'Metrics recorded successfully' })
  async recordMetrics(
    @Request() req: any,
    @Body() dto: RecordMetricsDto,
  ) {
    return this.chaosEngineeringService.recordMetrics(req.user.organizationId, dto);
  }

  @Get('runs/:runId/metrics')
  @ApiOperation({ summary: 'Get metrics for an experiment run' })
  @ApiResponse({ status: 200, description: 'Metrics retrieved successfully' })
  async getMetrics(
    @Param('runId') runId: string,
    @Query('metricName') metricName?: string,
  ) {
    return this.chaosEngineeringService.getMetrics(runId, metricName);
  }

  // ==================== RELIABILITY SCORES ====================

  @Get('reliability-scores')
  @ApiOperation({ summary: 'Get reliability scores' })
  @ApiQuery({ name: 'serviceId', required: false, type: String })
  @ApiQuery({ name: 'days', required: false, type: Number })
  @ApiResponse({ status: 200, description: 'Reliability scores retrieved successfully' })
  async getReliabilityScores(
    @Request() req: any,
    @Query('serviceId') serviceId?: string,
    @Query('days') days?: number,
  ) {
    return this.chaosEngineeringService.getReliabilityScores(req.user.organizationId, serviceId, days || 30);
  }

  // ==================== WORKER ENDPOINTS ====================

  @Post('worker/runs/:runId/complete')
  @ApiOperation({ summary: 'Complete an experiment run (worker endpoint)' })
  @ApiResponse({ status: 200, description: 'Experiment run completed successfully' })
  async completeRun(
    @Param('runId') runId: string,
    @Body() body: { results: any; metrics: any; findings: any[]; recommendations: any[] },
  ) {
    // This would need organizationId - in real implementation, get from run
    // For now, we'll need to pass it
    return { success: true, message: 'Use proper endpoint with organization context' };
  }

  @Post('worker/runs/:runId/fail')
  @ApiOperation({ summary: 'Fail an experiment run (worker endpoint)' })
  @ApiResponse({ status: 200, description: 'Experiment run marked as failed' })
  async failRun(
    @Param('runId') runId: string,
    @Body() body: { errorMessage: string; errorDetails: any },
  ) {
    return { success: true, message: 'Use proper endpoint with organization context' };
  }
}