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

import { AutonomousSupplyChainService } from '../services/autonomous-supply-chain.service';
import {
  CreateOrchestrationPlanDto,
  UpdateOrchestrationPlanDto,
  CreateDecisionDto,
  DecisionActionDto,
  OptimizationModelDto,
  DigitalTwinScenarioDto,
  SupplyChainStateQueryDto,
  ExecutionTriggerDto,
} from '../dto/autonomous-supply-chain.dto';

@ApiTags('Autonomous Supply Chain Orchestrator')
@ApiBearerAuth()
@Controller('autonomous-supply-chain')
export class AutonomousSupplyChainController {
  constructor(private readonly ascoService: AutonomousSupplyChainService) {}

  // ==================== ORCHESTRATION PLAN ENDPOINTS ====================

  @Post('plans')
  @ApiOperation({ summary: 'Create a new orchestration plan' })
  @ApiResponse({ status: 201, description: 'Plan created successfully' })
  @ApiResponse({ status: 409, description: 'Plan with this name already exists' })
  async createPlan(@Body() dto: CreateOrchestrationPlanDto, @Req() req: any) {
    const userId = req.user?.sub || req.headers['x-user-id'] || 'anonymous';
    return this.ascoService.createPlan(dto, userId);
  }

  @Get('plans')
  @ApiOperation({ summary: 'List orchestration plans' })
  @ApiQuery({ name: 'scope', required: false })
  @ApiQuery({ name: 'status', required: false, enum: ['pending', 'planning', 'executing', 'monitoring', 'completed', 'failed', 'cancelled', 'requires_approval'] })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'offset', required: false, type: Number })
  @ApiResponse({ status: 200, description: 'List of plans' })
  async listPlans(
    @Query('scope') scope?: string,
    @Query('status') status?: string,
    @Query('limit', new DefaultValuePipe(20), ParseIntPipe) limit?: number,
    @Query('offset', new DefaultValuePipe(0), ParseIntPipe) offset?: number,
  ) {
    return this.ascoService.listPlans({ scope, status: status as any, limit, offset });
  }

  @Get('plans/:id')
  @ApiOperation({ summary: 'Get an orchestration plan by ID' })
  @ApiParam({ name: 'id', description: 'Plan ID' })
  @ApiResponse({ status: 200, description: 'Plan details with decisions, actions, executions' })
  @ApiResponse({ status: 404, description: 'Plan not found' })
  async getPlan(@Param('id', ParseUUIDPipe) id: string) {
    return this.ascoService.getPlan(id);
  }

  @Put('plans/:id')
  @ApiOperation({ summary: 'Update an orchestration plan' })
  @ApiParam({ name: 'id', description: 'Plan ID' })
  @ApiResponse({ status: 200, description: 'Plan updated successfully' })
  async updatePlan(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateOrchestrationPlanDto,
    @Req() req: any
  ) {
    const userId = req.user?.sub || req.headers['x-user-id'] || 'anonymous';
    return this.ascoService.updatePlan(id, dto, userId);
  }

  @Post('plans/:id/start')
  @ApiOperation({ summary: 'Start executing an orchestration plan' })
  @ApiParam({ name: 'id', description: 'Plan ID' })
  @ApiResponse({ status: 200, description: 'Plan started successfully' })
  async startPlan(@Param('id', ParseUUIDPipe) id: string, @Req() req: any) {
    const userId = req.user?.sub || req.headers['x-user-id'] || 'anonymous';
    return this.ascoService.startPlan(id, userId);
  }

  @Post('plans/:id/execute')
  @ApiOperation({ summary: 'Trigger plan execution' })
  @ApiParam({ name: 'id', description: 'Plan ID' })
  @ApiResponse({ status: 200, description: 'Execution triggered' })
  async triggerExecution(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { inputParameters?: Record<string, any> }
  ) {
    return this.ascoService.triggerExecution({
      planId: id,
      triggerType: 'manual',
      inputParameters: body.inputParameters,
    });
  }

  // ==================== DECISION ENDPOINTS ====================

  @Post('plans/:planId/decisions')
  @ApiOperation({ summary: 'Create a decision for a plan' })
  @ApiParam({ name: 'planId', description: 'Plan ID' })
  @ApiResponse({ status: 201, description: 'Decision created' })
  async createDecision(
    @Param('planId', ParseUUIDPipe) planId: string,
    @Body() dto: CreateDecisionDto
  ) {
    // This would be called internally during planning
    return { message: 'Decisions are created automatically during planning' };
  }

  @Get('plans/:planId/decisions')
  @ApiOperation({ summary: 'Get decisions for a plan' })
  @ApiParam({ name: 'planId', description: 'Plan ID' })
  @ApiResponse({ status: 200, description: 'List of decisions' })
  async getDecisions(@Param('planId', ParseUUIDPipe) planId: string) {
    const plan = await this.ascoService.getPlan(planId);
    return plan.decisions;
  }

  @Post('decisions/:decisionId/approve')
  @ApiOperation({ summary: 'Approve a decision' })
  @ApiParam({ name: 'decisionId', description: 'Decision ID' })
  @ApiResponse({ status: 200, description: 'Decision approved and actions queued' })
  async approveDecision(
    @Param('decisionId', ParseUUIDPipe) decisionId: string,
    @Body() body: { overrideOptionId?: string },
    @Req() req: any
  ) {
    const userId = req.user?.sub || req.headers['x-user-id'] || 'anonymous';
    const userName = req.user?.name || req.headers['x-user-name'] || 'Anonymous';
    return this.ascoService.approveDecision(decisionId, userId, userName, body.overrideOptionId);
  }

  @Post('decisions/:decisionId/reject')
  @ApiOperation({ summary: 'Reject a decision' })
  @ApiParam({ name: 'decisionId', description: 'Decision ID' })
  @ApiResponse({ status: 200, description: 'Decision rejected' })
  async rejectDecision(
    @Param('decisionId', ParseUUIDPipe) decisionId: string,
    @Body() body: { reason: string },
    @Req() req: any
  ) {
    const userId = req.user?.sub || req.headers['x-user-id'] || 'anonymous';
    const userName = req.user?.name || req.headers['x-user-name'] || 'Anonymous';
    return this.ascoService.rejectDecision(decisionId, userId, userName, body.reason);
  }

  // ==================== ACTION ENDPOINTS ====================

  @Get('plans/:planId/actions')
  @ApiOperation({ summary: 'Get actions for a plan' })
  @ApiParam({ name: 'planId', description: 'Plan ID' })
  @ApiResponse({ status: 200, description: 'List of actions' })
  async getActions(@Param('planId', ParseUUIDPipe) planId: string) {
    const plan = await this.ascoService.getPlan(planId);
    return plan.actions;
  }

  @Post('actions')
  @ApiOperation({ summary: 'Create a manual action' })
  @ApiResponse({ status: 201, description: 'Action created' })
  async createAction(@Body() dto: DecisionActionDto) {
    // Manual action creation
    return { message: 'Manual action created - would execute immediately' };
  }

  // ==================== SUPPLY CHAIN STATE ENDPOINTS ====================

  @Post('state')
  @ApiOperation({ summary: 'Update supply chain entity state' })
  @ApiResponse({ status: 201, description: 'State updated' })
  async updateState(
    @Body() body: { entityType: string; entityId: string; state: Record<string, any>; metrics?: Record<string, number> }
  ) {
    return this.ascoService.updateSupplyChainState(body.entityType, body.entityId, body.state, body.metrics);
  }

  @Get('state')
  @ApiOperation({ summary: 'Query supply chain state' })
  @ApiQuery({ name: 'entityType', required: false })
  @ApiQuery({ name: 'entityId', required: false })
  @ApiQuery({ name: 'since', required: false, type: String })
  @ApiQuery({ name: 'until', required: false, type: String })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiResponse({ status: 200, description: 'Supply chain state history' })
  async getState(
    @Query('entityType') entityType?: string,
    @Query('entityId') entityId?: string,
    @Query('since') since?: string,
    @Query('until') until?: string,
    @Query('limit', new DefaultValuePipe(100), ParseIntPipe) limit?: number,
  ) {
    return this.ascoService.getSupplyChainState({
      entityType,
      entityId,
      since: since ? new Date(since) : undefined,
      until: until ? new Date(until) : undefined,
      limit,
    });
  }

  // ==================== OPTIMIZATION MODEL ENDPOINTS ====================

  @Post('models')
  @ApiOperation({ summary: 'Create an optimization model' })
  @ApiResponse({ status: 201, description: 'Model created' })
  async createModel(@Body() dto: OptimizationModelDto, @Req() req: any) {
    const userId = req.user?.sub || req.headers['x-user-id'] || 'anonymous';
    return this.ascoService.createOptimizationModel(dto, userId);
  }

  @Post('models/:id/train')
  @ApiOperation({ summary: 'Train an optimization model' })
  @ApiParam({ name: 'id', description: 'Model ID' })
  @ApiResponse({ status: 200, description: 'Model trained' })
  async trainModel(@Param('id', ParseUUIDPipe) id: string) {
    return this.ascoService.trainModel(id);
  }

  @Get('models')
  @ApiOperation({ summary: 'List optimization models' })
  @ApiQuery({ name: 'type', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiResponse({ status: 200, description: 'List of models' })
  async listModels(
    @Query('type') type?: string,
    @Query('status') status?: string,
  ) {
    // Would need repository method
    return [];
  }

  // ==================== DIGITAL TWIN SCENARIO ENDPOINTS ====================

  @Post('scenarios')
  @ApiOperation({ summary: 'Create a digital twin scenario' })
  @ApiResponse({ status: 201, description: 'Scenario created' })
  async createScenario(@Body() dto: DigitalTwinScenarioDto) {
    return this.ascoService.createScenario(dto);
  }

  @Post('scenarios/:id/run')
  @ApiOperation({ summary: 'Run a digital twin scenario' })
  @ApiParam({ name: 'id', description: 'Scenario ID' })
  @ApiResponse({ status: 200, description: 'Scenario completed with results' })
  async runScenario(@Param('id', ParseUUIDPipe) id: string) {
    return this.ascoService.runScenario(id);
  }

  @Get('scenarios')
  @ApiOperation({ summary: 'List digital twin scenarios' })
  @ApiQuery({ name: 'type', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiResponse({ status: 200, description: 'List of scenarios' })
  async listScenarios(
    @Query('type') type?: string,
    @Query('status') status?: string,
  ) {
    // Would need repository method
    return [];
  }

  // ==================== EXECUTION ENDPOINTS ====================

  @Get('plans/:planId/executions')
  @ApiOperation({ summary: 'Get executions for a plan' })
  @ApiParam({ name: 'planId', description: 'Plan ID' })
  @ApiResponse({ status: 200, description: 'List of executions' })
  async getExecutions(@Param('planId', ParseUUIDPipe) planId: string) {
    const plan = await this.ascoService.getPlan(planId);
    return plan.executions;
  }
}