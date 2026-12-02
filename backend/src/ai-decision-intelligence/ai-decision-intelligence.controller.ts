import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  Req,
  ParseUUIDPipe,
  HttpCode,
  HttpStatus,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';

import { AiDecisionIntelligenceService } from './ai-decision-intelligence.service';
import {
  DecisionModel,
  DecisionModelType,
  DecisionModelStatus,
  DecisionModelProvider,
  ModelConfig,
  ModelPermissions,
} from './entities/decision-model.entity';
import {
  DecisionContext,
  DecisionContextType,
  DecisionContextStatus,
  DecisionUrgency,
} from './entities/decision-context.entity';
import {
  DecisionOutcome,
  DecisionOutcomeStatus,
} from './entities/decision-outcome.entity';
import {
  IntelligenceInsight,
  InsightType,
  InsightSeverity,
  InsightStatus,
  InsightSource,
} from './entities/intelligence-insight.entity';
import {
  ScenarioSimulation,
  SimulationType,
  SimulationStatus,
} from './entities/scenario-simulation.entity';
import {
  OptimizationJob,
  OptimizationType,
  OptimizationStatus,
  OptimizationDomain,
} from './entities/optimization-job.entity';
import {
  CrossModuleSignal,
  SignalSourceModule,
  SignalType,
  SignalPriority,
  SignalStatus,
} from './entities/cross-module-signal.entity';
import { DecisionAuditLog, AuditEventType, AuditSeverity } from './entities/decision-audit.entity';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { User } from '../iam/entities/user.entity';

@ApiTags('AI Decision Intelligence')
@Controller('api/v1/private/ai-decision-intelligence')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class AiDecisionIntelligenceController {
  constructor(private readonly service: AiDecisionIntelligenceService) {}

  // ==================== DECISION MODELS ====================

  @Post('models')
  @Roles('owner', 'admin', 'ai_admin')
  @ApiOperation({ summary: 'Create a new decision model' })
  @ApiResponse({ status: 201, type: DecisionModel })
  async createModel(
    @CurrentUser() user: User,
    @Body() data: {
      name: string;
      description?: string;
      type: DecisionModelType;
      provider?: DecisionModelProvider;
      modelId?: string;
      version?: string;
      config?: Partial<ModelConfig>;
      deployment?: any;
      monitoring?: any;
      pricing?: any;
      limits?: any;
      metadata?: any;
      tags?: string[];
      permissions?: Partial<ModelPermissions>;
    },
  ): Promise<DecisionModel> {
    return this.service.createModel(user.organization_id, user.id, data);
  }

  @Get('models')
  @Roles('owner', 'admin', 'member', 'viewer', 'ai_admin')
  @ApiOperation({ summary: 'List decision models' })
  @ApiResponse({ status: 200 })
  @ApiQuery({ name: 'status', required: false, enum: [...Object.values(DecisionModelStatus), 'all'] })
  @ApiQuery({ name: 'type', required: false, enum: DecisionModelType })
  @ApiQuery({ name: 'provider', required: false, enum: DecisionModelProvider })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'sortBy', required: false, enum: ['name', 'created_at', 'updated_at', 'inference_count'] })
  @ApiQuery({ name: 'sortOrder', required: false, enum: ['ASC', 'DESC'] })
  async getModels(
    @CurrentUser() user: User,
    @Query('status') status?: DecisionModelStatus | 'all',
    @Query('type') type?: DecisionModelType,
    @Query('provider') provider?: DecisionModelProvider,
    @Query('search') search?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
    @Query('sortBy') sortBy?: 'name' | 'created_at' | 'updated_at' | 'inference_count',
    @Query('sortOrder') sortOrder?: 'ASC' | 'DESC',
  ) {
    return this.service.getModels(user.organization_id, { status, type, provider, search, page, limit, sortBy, sortOrder });
  }

  @Get('models/:id')
  @Roles('owner', 'admin', 'member', 'viewer', 'ai_admin')
  @ApiOperation({ summary: 'Get decision model by ID' })
  @ApiResponse({ status: 200, type: DecisionModel })
  async getModel(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string): Promise<DecisionModel> {
    const models = await this.service.getModels(user.organization_id, { search: id });
    const model = models.data.find(m => m.id === id);
    if (!model) throw new Error('Model not found');
    return model;
  }

  @Put('models/:id/deploy')
  @Roles('owner', 'admin', 'ai_admin')
  @ApiOperation({ summary: 'Deploy a decision model' })
  @ApiResponse({ status: 200, type: DecisionModel })
  async deployModel(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string): Promise<DecisionModel> {
    return this.service.deployModel(user.organization_id, id, user.id);
  }

  // ==================== DECISION CONTEXTS ====================

  @Post('contexts')
  @Roles('owner', 'admin', 'member', 'procurement_manager', 'supply_chain_manager', 'finance_manager')
  @ApiOperation({ summary: 'Create a new decision context' })
  @ApiResponse({ status: 201, type: DecisionContext })
  async createDecisionContext(
    @CurrentUser() user: User,
    @Body() data: {
      type: DecisionContextType;
      title: string;
      description?: string;
      urgency?: DecisionUrgency;
      model_id?: string;
      reference_id?: string;
      reference_type?: string;
      context_data?: any;
      objectives?: any;
      constraints?: any;
      assigned_to?: string;
      due_date?: Date;
    },
  ): Promise<DecisionContext> {
    return this.service.createDecisionContext(user.organization_id, user.id, data);
  }

  @Get('contexts')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'List decision contexts' })
  @ApiResponse({ status: 200 })
  @ApiQuery({ name: 'status', required: false, enum: [...Object.values(DecisionContextStatus), 'all'] })
  @ApiQuery({ name: 'type', required: false, enum: DecisionContextType })
  @ApiQuery({ name: 'model_id', required: false })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async getDecisionContexts(
    @CurrentUser() user: User,
    @Query('status') status?: DecisionContextStatus | 'all',
    @Query('type') type?: DecisionContextType,
    @Query('model_id') model_id?: string,
    @Query('search') search?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.service.getDecisionContexts(user.organization_id, { status, type, model_id, search, page, limit });
  }

  @Get('contexts/:id')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get decision context by ID' })
  @ApiResponse({ status: 200, type: DecisionContext })
  async getDecisionContext(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string): Promise<DecisionContext> {
    return this.service.getDecisionContext(user.organization_id, id);
  }

  @Post('contexts/:id/generate-recommendation')
  @Roles('owner', 'admin', 'member', 'procurement_manager', 'supply_chain_manager')
  @ApiOperation({ summary: 'Generate AI recommendation for a decision context' })
  @ApiResponse({ status: 200, type: DecisionOutcome })
  async generateRecommendation(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<DecisionOutcome> {
    return this.service.generateRecommendation(user.organization_id, id, user.id);
  }

  // ==================== DECISION OUTCOMES ====================

  @Get('outcomes')
  listOutcomes(@Req() req: any, @Query() query: any) {
    return this.service.listDecisionOutcomes(req.user.organization_id, query || {});
  }

  @Get('outcomes/:id')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get decision outcome by ID' })
  @ApiResponse({ status: 200, type: DecisionOutcome })
  async getDecisionOutcome(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string): Promise<DecisionOutcome> {
    return this.service.getDecisionOutcome(user.organization_id, id);
  }

  @Put('outcomes/:id/approve')
  @Roles('owner', 'admin', 'approver')
  @ApiOperation({ summary: 'Approve a decision outcome' })
  @ApiResponse({ status: 200, type: DecisionOutcome })
  async approveOutcome(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() data: { comments?: string },
  ): Promise<DecisionOutcome> {
    return this.service.approveOutcome(user.organization_id, id, user.id, data.comments);
  }

  @Put('outcomes/:id/implement')
  @Roles('owner', 'admin', 'member', 'procurement_manager', 'supply_chain_manager')
  @ApiOperation({ summary: 'Mark decision outcome as implemented' })
  @ApiResponse({ status: 200, type: DecisionOutcome })
  async implementOutcome(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() implementation: any,
  ): Promise<DecisionOutcome> {
    return this.service.implementOutcome(user.organization_id, id, user.id, implementation);
  }

  // ==================== INSIGHTS ====================

  @Post('insights')
  @Roles('owner', 'admin', 'ai_admin')
  @ApiOperation({ summary: 'Create a new intelligence insight' })
  @ApiResponse({ status: 201, type: IntelligenceInsight })
  async createInsight(
    @CurrentUser() user: User,
    @Body() data: {
      type: InsightType;
      severity: InsightSeverity;
      title: string;
      description: string;
      source?: InsightSource;
      source_model_id?: string;
      entity_type?: string;
      entity_id?: string;
      evidence?: any;
      impact?: any;
      confidence?: number;
      tags?: string[];
      assigned_to?: string;
      expires_at?: Date;
    },
  ): Promise<IntelligenceInsight> {
    return this.service.createInsight(user.organization_id, user.id, data);
  }

  @Get('insights')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'List intelligence insights' })
  @ApiResponse({ status: 200 })
  @ApiQuery({ name: 'status', required: false, enum: [...Object.values(InsightStatus), 'all'] })
  @ApiQuery({ name: 'type', required: false, enum: InsightType })
  @ApiQuery({ name: 'severity', required: false, enum: InsightSeverity })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async getInsights(
    @CurrentUser() user: User,
    @Query('status') status?: InsightStatus | 'all',
    @Query('type') type?: InsightType,
    @Query('severity') severity?: InsightSeverity,
    @Query('search') search?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.service.getInsights(user.organization_id, { status, type, severity, search, page, limit });
  }

  @Put('insights/:id/status')
  @Roles('owner', 'admin', 'member')
  @ApiOperation({ summary: 'Update insight status' })
  @ApiResponse({ status: 200, type: IntelligenceInsight })
  async updateInsightStatus(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() data: { status: InsightStatus; notes?: string },
  ): Promise<IntelligenceInsight> {
    return this.service.updateInsightStatus(user.organization_id, id, data.status, user.id, data.notes);
  }

  // ==================== SCENARIO SIMULATIONS ====================

  @Post('simulations')
  @Roles('owner', 'admin', 'ai_admin', 'analyst')
  @ApiOperation({ summary: 'Create a new scenario simulation' })
  @ApiResponse({ status: 201, type: ScenarioSimulation })
  async createSimulation(
    @CurrentUser() user: User,
    @Body() data: {
      type: SimulationType;
      name: string;
      description?: string;
      model_id?: string;
      parameters: any;
      tags?: string[];
    },
  ): Promise<ScenarioSimulation> {
    return this.service.createSimulation(user.organization_id, user.id, data);
  }

  @Post('simulations/:id/run')
  @Roles('owner', 'admin', 'ai_admin', 'analyst')
  @ApiOperation({ summary: 'Run a scenario simulation' })
  @ApiResponse({ status: 200, type: ScenarioSimulation })
  async runSimulation(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ScenarioSimulation> {
    return this.service.runSimulation(user.organization_id, id, user.id);
  }

  @Get('simulations')
  @Roles('owner', 'admin', 'member', 'viewer', 'analyst')
  @ApiOperation({ summary: 'List scenario simulations' })
  @ApiResponse({ status: 200 })
  @ApiQuery({ name: 'status', required: false, enum: [...Object.values(SimulationStatus), 'all'] })
  @ApiQuery({ name: 'type', required: false, enum: SimulationType })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async getSimulations(
    @CurrentUser() user: User,
    @Query('status') status?: SimulationStatus | 'all',
    @Query('type') type?: SimulationType,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    // Reuse getInsights pattern but for simulations
    const qb = this.service['simulationRepo'].createQueryBuilder('sim')
      .where('sim.organization_id = :organizationId', { organizationId: user.organization_id });
    if (status && status !== 'all') qb.andWhere('sim.status = :status', { status });
    if (type) qb.andWhere('sim.type = :type', { type });
    const total = await qb.getCount();
    qb.orderBy('sim.created_at', 'DESC').skip((page - 1) * (limit || 20)).take(limit || 20);
    return { data: await qb.getMany(), total, page: page || 1, limit: limit || 20 };
  }

  // ==================== OPTIMIZATION JOBS ====================

  @Post('optimizations')
  @Roles('owner', 'admin', 'ai_admin', 'analyst', 'supply_chain_manager')
  @ApiOperation({ summary: 'Create a new optimization job' })
  @ApiResponse({ status: 201, type: OptimizationJob })
  async createOptimization(
    @CurrentUser() user: User,
    @Body() data: {
      type: OptimizationType;
      domain: OptimizationDomain;
      name: string;
      description?: string;
      model_id?: string;
      problem: any;
      solver_config?: any;
      tags?: string[];
    },
  ): Promise<OptimizationJob> {
    return this.service.createOptimization(user.organization_id, user.id, data);
  }

  @Post('optimizations/:id/run')
  @Roles('owner', 'admin', 'ai_admin', 'analyst', 'supply_chain_manager')
  @ApiOperation({ summary: 'Run an optimization job' })
  @ApiResponse({ status: 200, type: OptimizationJob })
  async runOptimization(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<OptimizationJob> {
    return this.service.runOptimization(user.organization_id, id, user.id);
  }

  @Get('optimizations')
  @Roles('owner', 'admin', 'member', 'viewer', 'analyst')
  @ApiOperation({ summary: 'List optimization jobs' })
  @ApiResponse({ status: 200 })
  @ApiQuery({ name: 'status', required: false, enum: [...Object.values(OptimizationStatus), 'all'] })
  @ApiQuery({ name: 'type', required: false, enum: OptimizationType })
  @ApiQuery({ name: 'domain', required: false, enum: OptimizationDomain })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async getOptimizations(
    @CurrentUser() user: User,
    @Query('status') status?: OptimizationStatus | 'all',
    @Query('type') type?: OptimizationType,
    @Query('domain') domain?: OptimizationDomain,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    const qb = this.service['optimizationRepo'].createQueryBuilder('opt')
      .where('opt.organization_id = :organizationId', { organizationId: user.organization_id });
    if (status && status !== 'all') qb.andWhere('opt.status = :status', { status });
    if (type) qb.andWhere('opt.type = :type', { type });
    if (domain) qb.andWhere('opt.domain = :domain', { domain });
    const total = await qb.getCount();
    qb.orderBy('opt.created_at', 'DESC').skip((page - 1) * (limit || 20)).take(limit || 20);
    return { data: await qb.getMany(), total, page: page || 1, limit: limit || 20 };
  }

  // ==================== CROSS-MODULE SIGNALS ====================

  @Post('signals')
  @Roles('owner', 'admin', 'member', 'system')
  @ApiOperation({ summary: 'Emit a cross-module signal' })
  @ApiResponse({ status: 201, type: CrossModuleSignal })
  async emitSignal(
    @CurrentUser() user: User,
    @Body() data: {
      source_module: SignalSourceModule;
      signal_type: SignalType;
      priority: SignalPriority;
      title: string;
      description?: string;
      source_entity_type?: string;
      source_entity_id?: string;
      payload?: any;
      tags?: string[];
      expires_at?: Date;
    },
  ): Promise<CrossModuleSignal> {
    return this.service.emitSignal(user.organization_id, data);
  }

  @Get('signals')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'List cross-module signals' })
  @ApiResponse({ status: 200 })
  @ApiQuery({ name: 'status', required: false, enum: [...Object.values(SignalStatus), 'all'] })
  @ApiQuery({ name: 'source_module', required: false, enum: SignalSourceModule })
  @ApiQuery({ name: 'signal_type', required: false, enum: SignalType })
  @ApiQuery({ name: 'priority', required: false, enum: SignalPriority })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async getSignals(
    @CurrentUser() user: User,
    @Query('status') status?: SignalStatus | 'all',
    @Query('source_module') source_module?: SignalSourceModule,
    @Query('signal_type') signal_type?: SignalType,
    @Query('priority') priority?: SignalPriority,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.service.getSignals(user.organization_id, { status, source_module, signal_type, priority, page, limit });
  }

  // ==================== ANALYTICS & DASHBOARD ====================

  @Get('dashboard')
  @Roles('owner', 'admin', 'member', 'viewer', 'executive')
  @ApiOperation({ summary: 'Get AI Decision Intelligence dashboard stats' })
  @ApiResponse({ status: 200 })
  async getDashboard(@CurrentUser() user: User) {
    return this.service.getDashboardStats(user.organization_id);
  }

  @Get('correlations')
  @Roles('owner', 'admin', 'member', 'viewer', 'analyst')
  @ApiOperation({ summary: 'Get cross-module correlations' })
  @ApiResponse({ status: 200 })
  @ApiQuery({ name: 'timeRangeHours', required: false, type: Number })
  async getCorrelations(
    @CurrentUser() user: User,
    @Query('timeRangeHours') timeRangeHours?: number,
  ) {
    return this.service.getCrossModuleCorrelations(user.organization_id, timeRangeHours || 24);
  }

  // ==================== AUDIT LOGS ====================

  @Get('audit')
  @Roles('owner', 'admin', 'auditor', 'compliance')
  @ApiOperation({ summary: 'Get decision audit logs' })
  @ApiResponse({ status: 200 })
  @ApiQuery({ name: 'event_type', required: false, enum: AuditEventType })
  @ApiQuery({ name: 'severity', required: false, enum: AuditSeverity })
  @ApiQuery({ name: 'user_id', required: false })
  @ApiQuery({ name: 'resource_type', required: false })
  @ApiQuery({ name: 'resource_id', required: false })
  @ApiQuery({ name: 'date_from', required: false })
  @ApiQuery({ name: 'date_to', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async getAuditLogs(
    @CurrentUser() user: User,
    @Query('event_type') event_type?: AuditEventType,
    @Query('severity') severity?: AuditSeverity,
    @Query('user_id') user_id?: string,
    @Query('resource_type') resource_type?: string,
    @Query('resource_id') resource_id?: string,
    @Query('date_from') date_from?: Date,
    @Query('date_to') date_to?: Date,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.service.getAuditLogs(user.organization_id, { event_type, severity, user_id, resource_type, resource_id, date_from, date_to, page, limit });
  }
}