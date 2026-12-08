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
  DefaultValuePipe,
  ParseIntPipe,
  Req,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiParam, ApiQuery } from '@nestjs/swagger';

import { ChaosEngineeringService } from '../services/chaos-engineering.service';
import {
  CreateExperimentDto,
  UpdateExperimentDto,
  RunExperimentDto,
  CreateGameDayDto,
  CreateChaosTargetDto,
  CreateSafetyPolicyDto,
} from '../dto/chaos-engineering.dto';

@ApiTags('Chaos Engineering Framework')
@ApiBearerAuth()
@Controller('chaos-engineering')
export class ChaosEngineeringController {
  constructor(private readonly cefService: ChaosEngineeringService) {}

  // ==================== EXPERIMENT ENDPOINTS ====================

  @Post('experiments')
  @ApiOperation({ summary: 'Create a new chaos experiment' })
  @ApiResponse({ status: 201, description: 'Experiment created successfully' })
  async createExperiment(@Body() dto: CreateExperimentDto, @Req() req: any) {
    const userId = req.user?.sub || req.headers['x-user-id'] || 'anonymous';
    return this.cefService.createExperiment(dto, userId);
  }

  @Get('experiments')
  @ApiOperation({ summary: 'List chaos experiments' })
  @ApiQuery({ name: 'status', required: false, enum: ['draft', 'scheduled', 'running', 'paused', 'completed', 'failed', 'aborted', 'analyzing'] })
  @ApiQuery({ name: 'type', required: false, enum: ['network_latency', 'network_partition', 'network_packet_loss', 'network_bandwidth', 'cpu_stress', 'memory_stress', 'disk_stress', 'disk_fill', 'process_kill', 'process_crash', 'dependency_failure', 'dependency_latency', 'dependency_timeout', 'clock_skew', 'dns_failure', 'certificate_expiry', 'configuration_change', 'database_connection_failure', 'database_slow_query', 'cache_failure', 'message_queue_failure', 'custom'] })
  @ApiQuery({ name: 'owner', required: false })
  @ApiQuery({ name: 'environment', required: false })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'offset', required: false, type: Number })
  @ApiResponse({ status: 200, description: 'List of experiments' })
  async listExperiments(
    @Query('status') status?: string,
    @Query('type') type?: string,
    @Query('owner') owner?: string,
    @Query('environment') environment?: string,
    @Query('limit', new DefaultValuePipe(20), ParseIntPipe) limit?: number,
    @Query('offset', new DefaultValuePipe(0), ParseIntPipe) offset?: number,
  ) {
    return this.cefService.listExperiments({ status: status as any, type: type as any, owner, environment, limit, offset });
  }

  @Get('experiments/:id')
  @ApiOperation({ summary: 'Get an experiment by ID' })
  @ApiParam({ name: 'id', description: 'Experiment ID' })
  @ApiResponse({ status: 200, description: 'Experiment details with runs and actions' })
  async getExperiment(@Param('id', ParseUUIDPipe) id: string) {
    return this.cefService.getExperiment(id);
  }

  @Put('experiments/:id')
  @ApiOperation({ summary: 'Update an experiment' })
  @ApiParam({ name: 'id', description: 'Experiment ID' })
  @ApiResponse({ status: 200, description: 'Experiment updated successfully' })
  async updateExperiment(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateExperimentDto,
    @Req() req: any
  ) {
    const userId = req.user?.sub || req.headers['x-user-id'] || 'anonymous';
    return this.cefService.updateExperiment(id, dto, userId);
  }

  @Post('experiments/:id/approve')
  @ApiOperation({ summary: 'Approve an experiment for execution' })
  @ApiParam({ name: 'id', description: 'Experiment ID' })
  @ApiResponse({ status: 200, description: 'Experiment approved' })
  async approveExperiment(@Param('id', ParseUUIDPipe) id: string, @Req() req: any) {
    const userId = req.user?.sub || req.headers['x-user-id'] || 'anonymous';
    return this.cefService.approveExperiment(id, userId);
  }

  @Post('experiments/run')
  @ApiOperation({ summary: 'Run a chaos experiment' })
  @ApiResponse({ status: 201, description: 'Experiment run started' })
  async runExperiment(@Body() dto: RunExperimentDto, @Req() req: any) {
    const userId = req.user?.sub || req.headers['x-user-id'] || 'anonymous';
    return this.cefService.runExperiment(dto, userId);
  }

  @Get('experiments/:id/runs')
  @ApiOperation({ summary: 'Get experiment runs' })
  @ApiParam({ name: 'id', description: 'Experiment ID' })
  @ApiResponse({ status: 200, description: 'List of experiment runs' })
  async getExperimentRuns(@Param('id', ParseUUIDPipe) id: string) {
    const experiment = await this.cefService.getExperiment(id);
    return experiment.runs;
  }

  @Get('runs/:id')
  @ApiOperation({ summary: 'Get experiment run details' })
  @ApiParam({ name: 'id', description: 'Run ID' })
  @ApiResponse({ status: 200, description: 'Run details with results' })
  async getRun(@Param('id', ParseUUIDPipe) id: string) {
    // Would need repository method
    return { message: 'Run details endpoint - implement with run repository' };
  }

  // ==================== GAME DAY ENDPOINTS ====================

  @Post('game-days')
  @ApiOperation({ summary: 'Create a new game day' })
  @ApiResponse({ status: 201, description: 'Game day created successfully' })
  async createGameDay(@Body() dto: CreateGameDayDto, @Req() req: any) {
    const userId = req.user?.sub || req.headers['x-user-id'] || 'anonymous';
    return this.cefService.createGameDay(dto, userId);
  }

  @Post('game-days/:id/start')
  @ApiOperation({ summary: 'Start a game day' })
  @ApiParam({ name: 'id', description: 'Game Day ID' })
  @ApiResponse({ status: 200, description: 'Game day started' })
  async startGameDay(@Param('id', ParseUUIDPipe) id: string) {
    return this.cefService.startGameDay(id);
  }

  @Get('game-days')
  @ApiOperation({ summary: 'List game days' })
  @ApiQuery({ name: 'status', required: false, enum: ['planned', 'scheduled', 'in_progress', 'completed', 'cancelled'] })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'offset', required: false, type: Number })
  @ApiResponse({ status: 200, description: 'List of game days' })
  async listGameDays(
    @Query('status') status?: string,
    @Query('limit', new DefaultValuePipe(20), ParseIntPipe) limit?: number,
    @Query('offset', new DefaultValuePipe(0), ParseIntPipe) offset?: number,
  ) {
    // Would need repository method
    return [];
  }

  @Get('game-days/:id')
  @ApiOperation({ summary: 'Get a game day by ID' })
  @ApiParam({ name: 'id', description: 'Game Day ID' })
  @ApiResponse({ status: 200, description: 'Game day details' })
  async getGameDay(@Param('id', ParseUUIDPipe) id: string) {
    // Would need repository method
    return { message: 'Game day details endpoint - implement with game day repository' };
  }

  // ==================== CHAOS TARGETS ====================

  @Post('targets')
  @ApiOperation({ summary: 'Create a chaos target' })
  @ApiResponse({ status: 201, description: 'Target created successfully' })
  async createTarget(@Body() dto: CreateChaosTargetDto) {
    return this.cefService.createTarget(dto);
  }

  @Post('targets/:id/health-check')
  @ApiOperation({ summary: 'Perform health check on a target' })
  @ApiParam({ name: 'id', description: 'Target ID' })
  @ApiResponse({ status: 200, description: 'Health check completed' })
  async healthCheckTarget(@Param('id', ParseUUIDPipe) id: string) {
    return this.cefService.healthCheckTarget(id);
  }

  @Get('targets')
  @ApiOperation({ summary: 'List chaos targets' })
  @ApiQuery({ name: 'type', required: false })
  @ApiQuery({ name: 'environment', required: false })
  @ApiQuery({ name: 'region', required: false })
  @ApiResponse({ status: 200, description: 'List of targets' })
  async listTargets(
    @Query('type') type?: string,
    @Query('environment') environment?: string,
    @Query('region') region?: string,
  ) {
    // Would need repository method
    return [];
  }

  // ==================== SAFETY POLICIES ====================

  @Post('safety-policies')
  @ApiOperation({ summary: 'Create a safety policy' })
  @ApiResponse({ status: 201, description: 'Policy created successfully' })
  async createSafetyPolicy(@Body() dto: CreateSafetyPolicyDto) {
    return this.cefService.createSafetyPolicy(dto);
  }

  @Get('safety-policies')
  @ApiOperation({ summary: 'List safety policies' })
  @ApiQuery({ name: 'environment', required: false })
  @ApiResponse({ status: 200, description: 'List of safety policies' })
  async listSafetyPolicies(@Query('environment') environment?: string) {
    // Would need repository method
    return [];
  }
}