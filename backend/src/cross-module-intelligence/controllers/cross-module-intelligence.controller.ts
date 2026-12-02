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
  HttpCode,
  HttpStatus,
  UseGuards,
  Request,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';

import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { User } from '../../iam/entities/user.entity';

import { CrossModuleIntelligenceService } from '../services/cross-module-intelligence.service';

import {
  EmitSignalDto,
  SignalFiltersDto,
  AcknowledgeSignalDto,
  ResolveSignalDto,
  CorrelationFiltersDto,
  ValidateCorrelationDto,
  CreateCorrelationRuleDto,
  InsightFiltersDto,
  UpdateInsightStatusDto,
  CreateInsightActionDto,
  KnowledgeGraphQueryDto,
  FindPathDto,
  CreatePredictiveModelDto,
  TrainModelDto,
  DeployModelDto,
  GeneratePredictionsDto,
  CreateScenarioDto,
  CreateOptimizationJobDto,
  CreateAgentDto,
  DeployAgentDto,
  ExecuteAgentDto,
  CreateAgentChainDto,
  RecordLearningEventDto,
  DashboardStatsResponseDto,
  SignalTrendResponseDto,
  CorrelationNetworkResponseDto,
} from '../dto/cross-module-intelligence.dto';

import {
  SignalSourceModule,
  SignalType,
  SignalSeverity,
  SignalStatus,
} from '../entities/cross-module-signal.entity';

import {
  CorrelationType,
  CorrelationStatus,
} from '../entities/signal-correlation.entity';

import {
  InsightType,
  InsightCategory,
  InsightPriority,
  InsightStatus,
} from '../entities/cross-module-insight.entity';

import {
  GraphNodeType,
  GraphEdgeType,
} from '../entities/knowledge-graph.entity';

import {
  PredictiveModelType,
  PredictiveModelFramework,
  PredictiveModelStatus,
  PredictionHorizon,
  PredictionGranularity,
} from '../entities/predictive-intelligence.entity';

import {
  AgentType,
  AgentCapability,
  AgentTriggerType,
  AgentStatus,
  AgentExecutionStatus,
} from '../entities/autonomous-agent.entity';

@ApiTags('Cross-Module Intelligence')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('api/v1/private/cross-module-intelligence')
export class CrossModuleIntelligenceController {
  constructor(private readonly service: CrossModuleIntelligenceService) {}

  // ============================================================
  // Signal Endpoints
  // ============================================================

  @Post('signals')
  @Roles('admin', 'procurement_manager', 'operations_manager', 'analyst')
  @ApiOperation({ summary: 'Emit a new cross-module signal' })
  @ApiResponse({ status: 201, description: 'Signal created successfully' })
  async emitSignal(
    @Body() dto: EmitSignalDto,
    @CurrentUser() user: User,
  ) {
    return this.service.emitSignal(dto, user.organization_id);
  }

  @Get('signals')
  @Roles('admin', 'procurement_manager', 'operations_manager', 'analyst', 'viewer')
  @ApiOperation({ summary: 'Get signals with filters' })
  @ApiResponse({ status: 200, description: 'List of signals' })
  async getSignals(
    @Query() filters: SignalFiltersDto,
    @CurrentUser() user: User,
  ) {
    return this.service.getSignals(user.organization_id, filters);
  }

  @Get('signals/:id')
  @Roles('admin', 'procurement_manager', 'operations_manager', 'analyst', 'viewer')
  @ApiOperation({ summary: 'Get signal by ID' })
  @ApiResponse({ status: 200, description: 'Signal details' })
  async getSignal(
    @Param('id') id: string,
    @CurrentUser() user: User,
  ) {
    const signals = await this.service.getSignals(user.organization_id, { limit: 1 });
    return signals.signals.find(s => s.id === id);
  }

  @Patch('signals/:id/acknowledge')
  @Roles('admin', 'procurement_manager', 'operations_manager', 'analyst')
  @ApiOperation({ summary: 'Acknowledge a signal' })
  @ApiResponse({ status: 200, description: 'Signal acknowledged' })
  async acknowledgeSignal(
    @Param('id') id: string,
    @Body() dto: AcknowledgeSignalDto,
    @CurrentUser() user: User,
  ) {
    return this.service.acknowledgeSignal(id, user.id, user.organization_id);
  }

  @Patch('signals/:id/resolve')
  @Roles('admin', 'procurement_manager', 'operations_manager', 'analyst')
  @ApiOperation({ summary: 'Resolve a signal' })
  @ApiResponse({ status: 200, description: 'Signal resolved' })
  async resolveSignal(
    @Param('id') id: string,
    @Body() dto: ResolveSignalDto,
    @CurrentUser() user: User,
  ) {
    return this.service.resolveSignal(id, user.id, user.organization_id);
  }

  @Post('signals/batch-correlation')
  @Roles('admin', 'analyst')
  @ApiOperation({ summary: 'Run batch correlation analysis' })
  @ApiResponse({ status: 200, description: 'Correlation analysis completed' })
  async runBatchCorrelation(
    @Query('timeWindowHours') timeWindowHours: number = 24,
    @CurrentUser() user: User,
  ) {
    return this.service.runBatchCorrelationAnalysis(user.organization_id, timeWindowHours);
  }

  // ============================================================
  // Correlation Endpoints
  // ============================================================

  @Get('correlations')
  @Roles('admin', 'procurement_manager', 'operations_manager', 'analyst', 'viewer')
  @ApiOperation({ summary: 'Get correlations with filters' })
  @ApiResponse({ status: 200, description: 'List of correlations' })
  async getCorrelations(
    @Query() filters: CorrelationFiltersDto,
    @CurrentUser() user: User,
  ) {
    return this.service.getCorrelations(user.organization_id, filters);
  }

  @Get('correlations/:id')
  @Roles('admin', 'procurement_manager', 'operations_manager', 'analyst', 'viewer')
  @ApiOperation({ summary: 'Get correlation by ID' })
  @ApiResponse({ status: 200, description: 'Correlation details' })
  async getCorrelation(
    @Param('id') id: string,
    @CurrentUser() user: User,
  ) {
    const correlations = await this.service.getCorrelations(user.organization_id, { limit: 1 });
    return correlations.correlations.find(c => c.id === id);
  }

  @Patch('correlations/:id/validate')
  @Roles('admin', 'analyst')
  @ApiOperation({ summary: 'Validate or reject a correlation' })
  @ApiResponse({ status: 200, description: 'Correlation validated' })
  async validateCorrelation(
    @Param('id') id: string,
    @Body() dto: ValidateCorrelationDto,
    @CurrentUser() user: User,
  ) {
    return this.service.validateCorrelation(id, user.id, user.organization_id, dto.status);
  }

  @Post('correlation-rules')
  @Roles('admin')
  @ApiOperation({ summary: 'Create a correlation rule' })
  @ApiResponse({ status: 201, description: 'Correlation rule created' })
  async createCorrelationRule(
    @Body() dto: CreateCorrelationRuleDto,
    @CurrentUser() user: User,
  ) {
    // In production, save to database
    return { success: true, rule: dto };
  }

  // ============================================================
  // Insight Endpoints
  // ============================================================

  @Post('insights/generate')
  @Roles('admin', 'analyst')
  @ApiOperation({ summary: 'Generate insights from correlations' })
  @ApiResponse({ status: 200, description: 'Insights generated' })
  async generateInsights(
    @Body('correlationIds') correlationIds: string[] = [],
    @CurrentUser() user: User,
  ) {
    return this.service.generateInsights(user.organization_id, correlationIds);
  }

  @Get('insights')
  @Roles('admin', 'procurement_manager', 'operations_manager', 'analyst', 'viewer')
  @ApiOperation({ summary: 'Get insights with filters' })
  @ApiResponse({ status: 200, description: 'List of insights' })
  async getInsights(
    @Query() filters: InsightFiltersDto,
    @CurrentUser() user: User,
  ) {
    return this.service.getInsights(user.organization_id, filters);
  }

  @Get('insights/:id')
  @Roles('admin', 'procurement_manager', 'operations_manager', 'analyst', 'viewer')
  @ApiOperation({ summary: 'Get insight by ID' })
  @ApiResponse({ status: 200, description: 'Insight details' })
  async getInsight(
    @Param('id') id: string,
    @CurrentUser() user: User,
  ) {
    const insights = await this.service.getInsights(user.organization_id, { limit: 1 });
    return insights.insights.find(i => i.id === id);
  }

  @Patch('insights/:id/status')
  @Roles('admin', 'procurement_manager', 'operations_manager', 'analyst')
  @ApiOperation({ summary: 'Update insight status' })
  @ApiResponse({ status: 200, description: 'Insight status updated' })
  async updateInsightStatus(
    @Param('id') id: string,
    @Body() dto: UpdateInsightStatusDto,
    @CurrentUser() user: User,
  ) {
    return this.service.updateInsightStatus(id, dto.status, user.id, user.organization_id, dto.notes);
  }

  @Post('insights/:id/actions')
  @Roles('admin', 'procurement_manager', 'operations_manager', 'analyst')
  @ApiOperation({ summary: 'Create an action for an insight' })
  @ApiResponse({ status: 201, description: 'Action created' })
  async createInsightAction(
    @Param('id') insightId: string,
    @Body() dto: Omit<CreateInsightActionDto, 'insightId'>,
    @CurrentUser() user: User,
  ) {
    return this.service.createInsightAction(insightId, { ...dto, createdByUserId: user.id }, user.organization_id);
  }

  // ============================================================
  // Knowledge Graph Endpoints
  // ============================================================

  @Post('knowledge-graph/rebuild')
  @Roles('admin')
  @ApiOperation({ summary: 'Rebuild knowledge graph' })
  @ApiResponse({ status: 200, description: 'Knowledge graph rebuild initiated' })
  async rebuildKnowledgeGraph(
    @CurrentUser() user: User,
    @Query('organizationId') organizationId?: string,
  ) {
    await this.service.rebuildKnowledgeGraph(organizationId || user.organization_id);
    return { success: true, message: 'Knowledge graph rebuild completed' };
  }

  @Get('knowledge-graph')
  @Roles('admin', 'procurement_manager', 'operations_manager', 'analyst', 'viewer')
  @ApiOperation({ summary: 'Get knowledge graph' })
  @ApiResponse({ status: 200, description: 'Knowledge graph nodes and edges' })
  async getKnowledgeGraph(
    @Query() query: KnowledgeGraphQueryDto,
    @CurrentUser() user: User,
  ) {
    return this.service.getKnowledgeGraph(user.organization_id, query);
  }

  @Post('knowledge-graph/path')
  @Roles('admin', 'procurement_manager', 'operations_manager', 'analyst', 'viewer')
  @ApiOperation({ summary: 'Find path between nodes' })
  @ApiResponse({ status: 200, description: 'Path found' })
  async findPath(
    @Body() dto: FindPathDto,
    @CurrentUser() user: User,
  ) {
    return this.service.findPath(user.organization_id, dto.sourceNodeId, dto.targetNodeId, dto.algorithm);
  }

  @Get('knowledge-graph/centrality')
  @Roles('admin', 'analyst')
  @ApiOperation({ summary: 'Compute node centrality (PageRank)' })
  @ApiResponse({ status: 200, description: 'Centrality scores' })
  async computeCentrality(
    @CurrentUser() user: User,
  ) {
    return this.service.computeCentrality(user.organization_id);
  }

  // ============================================================
  // Predictive Intelligence Endpoints
  // ============================================================

  @Post('predictive/models')
  @Roles('admin', 'analyst')
  @ApiOperation({ summary: 'Create a predictive model' })
  @ApiResponse({ status: 201, description: 'Model created' })
  async createPredictiveModel(
    @Body() dto: CreatePredictiveModelDto,
    @CurrentUser() user: User,
  ) {
    return this.service.createPredictiveModel(user.organization_id, dto, user.id);
  }

  @Get('predictive/models')
  @Roles('admin', 'analyst', 'viewer')
  @ApiOperation({ summary: 'Get predictive models' })
  @ApiResponse({ status: 200, description: 'List of models' })
  async getPredictiveModels(
    @CurrentUser() user: User,
    @Query('status') status?: PredictiveModelStatus,
    @Query('modelType') modelType?: PredictiveModelType,
    @Query('limit') limit: number = 50,
    @Query('offset') offset: number = 0,
  ) {
    // Implementation would query model repository
    return { models: [], total: 0 };
  }

  @Post('predictive/models/:id/train')
  @Roles('admin', 'analyst')
  @ApiOperation({ summary: 'Train a predictive model' })
  @ApiResponse({ status: 200, description: 'Training started' })
  async trainModel(
    @Param('id') modelId: string,
    @CurrentUser() user: User,
  ) {
    return this.service.trainModel(modelId, user.id, user.organization_id);
  }

  @Post('predictive/models/:id/deploy')
  @Roles('admin', 'analyst')
  @ApiOperation({ summary: 'Deploy a predictive model' })
  @ApiResponse({ status: 200, description: 'Model deployed' })
  async deployModel(
    @Param('id') modelId: string,
    @CurrentUser() user: User,
  ) {
    return this.service.deployModel(modelId, user.id, user.organization_id);
  }

  @Post('predictive/predictions')
  @Roles('admin', 'analyst', 'procurement_manager', 'operations_manager')
  @ApiOperation({ summary: 'Generate predictions' })
  @ApiResponse({ status: 200, description: 'Predictions generated' })
  async generatePredictions(
    @Body() dto: GeneratePredictionsDto,
    @CurrentUser() user: User,
  ) {
    return this.service.generatePredictions(dto.modelId, dto.inputs, user.organization_id, user.id);
  }

  @Post('predictive/scenarios')
  @Roles('admin', 'analyst')
  @ApiOperation({ summary: 'Create and run a prediction scenario' })
  @ApiResponse({ status: 200, description: 'Scenario executed' })
  async runScenario(
    @Body() dto: CreateScenarioDto,
    @CurrentUser() user: User,
  ) {
    return this.service.runScenario(dto.modelId, dto, user.id, user.organization_id);
  }

  @Post('predictive/optimization')
  @Roles('admin', 'analyst')
  @ApiOperation({ summary: 'Run an optimization job' })
  @ApiResponse({ status: 200, description: 'Optimization started' })
  async runOptimization(
    @Body() dto: CreateOptimizationJobDto,
    @CurrentUser() user: User,
  ) {
    return this.service.runOptimization(user.organization_id, dto, user.id);
  }

  // ============================================================
  // Autonomous Agent Endpoints
  // ============================================================

  @Post('agents')
  @Roles('admin')
  @ApiOperation({ summary: 'Create an autonomous agent' })
  @ApiResponse({ status: 201, description: 'Agent created' })
  async createAgent(
    @Body() dto: CreateAgentDto,
    @CurrentUser() user: User,
  ) {
    return this.service.createAgent(user.organization_id, dto, user.id);
  }

  @Get('agents')
  @Roles('admin', 'analyst')
  @ApiOperation({ summary: 'Get autonomous agents' })
  @ApiResponse({ status: 200, description: 'List of agents' })
  async getAgents(
    @CurrentUser() user: User,
    @Query('status') status?: AgentStatus,
    @Query('agentType') agentType?: AgentType,
    @Query('limit') limit: number = 50,
    @Query('offset') offset: number = 0,
  ) {
    // Implementation would query agent repository
    return { agents: [], total: 0 };
  }

  @Post('agents/:id/deploy')
  @Roles('admin')
  @ApiOperation({ summary: 'Deploy an autonomous agent' })
  @ApiResponse({ status: 200, description: 'Agent deployed' })
  async deployAgent(
    @Param('id') agentId: string,
    @CurrentUser() user: User,
  ) {
    return this.service.deployAgent(agentId, user.id, user.organization_id);
  }

  @Post('agents/execute')
  @Roles('admin', 'analyst', 'procurement_manager', 'operations_manager')
  @ApiOperation({ summary: 'Execute an autonomous agent' })
  @ApiResponse({ status: 200, description: 'Agent execution started' })
  async executeAgent(
    @Body() dto: ExecuteAgentDto,
    @CurrentUser() user: User,
  ) {
    return this.service.executeAgent(dto.agentId, {
      type: dto.triggerType,
      payload: dto.payload,
      triggerId: dto.triggerId,
    }, user.organization_id, user.id);
  }

  @Post('agent-chains')
  @Roles('admin')
  @ApiOperation({ summary: 'Create an agent chain' })
  @ApiResponse({ status: 201, description: 'Agent chain created' })
  async createAgentChain(
    @Body() dto: CreateAgentChainDto,
    @CurrentUser() user: User,
  ) {
    return this.service.createAgentChain(user.organization_id, dto, user.id);
  }

  @Post('learning-events')
  @Roles('admin', 'analyst')
  @ApiOperation({ summary: 'Record a learning event for an agent' })
  @ApiResponse({ status: 201, description: 'Learning event recorded' })
  async recordLearningEvent(
    @Body() dto: RecordLearningEventDto,
    @CurrentUser() user: User,
  ) {
    return this.service.recordLearningEvent(user.organization_id, { ...dto, providedByUserId: user.id });
  }

  // ============================================================
  // Dashboard Endpoints
  // ============================================================

  @Get('dashboard/stats')
  @Roles('admin', 'procurement_manager', 'operations_manager', 'analyst', 'viewer')
  @ApiOperation({ summary: 'Get dashboard statistics' })
  @ApiResponse({ status: 200, description: 'Dashboard stats', type: DashboardStatsResponseDto })
  async getDashboardStats(
    @CurrentUser() user: User,
  ) {
    return this.service.getDashboardStats(user.organization_id);
  }

  @Get('dashboard/signal-trends')
  @Roles('admin', 'procurement_manager', 'operations_manager', 'analyst', 'viewer')
  @ApiOperation({ summary: 'Get signal trends over time' })
  @ApiResponse({ status: 200, description: 'Signal trends', type: [SignalTrendResponseDto] })
  async getSignalTrends(
    @Query('days') days: number = 30,
    @CurrentUser() user: User,
  ) {
    return this.service.getSignalTrends(user.organization_id, days);
  }

  @Get('dashboard/correlation-network')
  @Roles('admin', 'procurement_manager', 'operations_manager', 'analyst', 'viewer')
  @ApiOperation({ summary: 'Get correlation network visualization' })
  @ApiResponse({ status: 200, description: 'Correlation network', type: CorrelationNetworkResponseDto })
  async getCorrelationNetwork(
    @Query('minConfidence') minConfidence: number = 0.7,
    @CurrentUser() user: User,
  ) {
    return this.service.getCorrelationNetwork(user.organization_id, minConfidence);
  }
}