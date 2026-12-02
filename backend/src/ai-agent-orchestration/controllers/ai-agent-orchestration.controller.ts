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
  DefaultValuePipe,
  ParseIntPipe,
  HttpCode,
  HttpStatus,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery, ApiParam } from '@nestjs/swagger';
import { AiAgentOrchestrationService } from '../services/ai-agent-orchestration.service';
import {
  CreateAgentDto,
  UpdateAgentDto,
  ExecuteAgentDto,
  CreateWorkflowDto,
  UpdateWorkflowDto,
  ExecuteWorkflowDto,
  CreateConversationDto,
  SendMessageDto,
  AgentResponseDto,
  ExecutionResponseDto,
  WorkflowResponseDto,
  ConversationResponseDto,
  MessageResponseDto,
  AgentQueryDto,
  ExecutionQueryDto,
  AnalyticsQueryDto,
  AnalyticsResponseDto,
  PaginatedResponseDto,
} from '../dto/ai-agent.dto';
import { AiAgentStatus, AiAgentConversationStatus, AiAgentMessageRole } from '../entities';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../../guards/org-scope.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';

@ApiTags('AI Agent Orchestration')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
@Controller('api/v1/private/agents')
export class AiAgentOrchestrationController {
  constructor(private readonly orchestrationService: AiAgentOrchestrationService) {}

  // ==================== AGENT ENDPOINTS ====================

  @Post()
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Create a new AI agent' })
  @ApiResponse({ status: 201, type: AgentResponseDto })
  async createAgent(
    @Req() req: any,
    @Body() body: CreateAgentDto,
  ): Promise<AgentResponseDto> {
    return this.orchestrationService.createAgent(body, req.orgId, req.user?.id);
  }

  @Get()
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'type', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'sortBy', required: false })
  @ApiQuery({ name: 'sortOrder', required: false })
  async getAgents(
    @Req() req: any,
    @Query() query: AgentQueryDto,
  ): Promise<PaginatedResponseDto<AgentResponseDto>> {
    return this.orchestrationService.getAgents(query, req.orgId);
  }

  @Get(':id')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get agent by ID' })
  @ApiResponse({ status: 200, type: AgentResponseDto })
  async getAgent(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<AgentResponseDto> {
    return this.orchestrationService.getAgent(id, req.orgId);
  }

  @Put(':id')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Update agent' })
  @ApiResponse({ status: 200, type: AgentResponseDto })
  async updateAgent(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateAgentDto,
  ): Promise<AgentResponseDto> {
    return this.orchestrationService.updateAgent(id, body, req.orgId, req.user?.id);
  }

  @Delete(':id')
  @Roles('owner', 'admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete agent' })
  async deleteAgent(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    await this.orchestrationService.deleteAgent(id, req.orgId, req.user?.id);
  }

  @Post(':id/activate')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Activate agent' })
  @ApiResponse({ status: 200, type: AgentResponseDto })
  async activateAgent(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<AgentResponseDto> {
    return this.orchestrationService.activateAgent(id, req.orgId, req.user?.id);
  }

  @Post(':id/deactivate')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Deactivate agent' })
  @ApiResponse({ status: 200, type: AgentResponseDto })
  async deactivateAgent(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<AgentResponseDto> {
    return this.orchestrationService.deactivateAgent(id, req.orgId, req.user?.id);
  }

  // ==================== AGENT EXECUTION ENDPOINTS ====================

  @Post(':id/execute')
  @Roles('owner', 'admin', 'member')
  @ApiOperation({ summary: 'Execute agent' })
  @ApiResponse({ status: 200, type: ExecutionResponseDto })
  async executeAgent(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: ExecuteAgentDto,
  ): Promise<ExecutionResponseDto> {
    return this.orchestrationService.executeAgent(
      id,
      { ...body, conversationId: body.conversationId, workflowId: body.workflowId },
      req.orgId,
      req.user?.id,
    );
  }

  @Get('executions/:id')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get execution by ID' })
  @ApiResponse({ status: 200, type: ExecutionResponseDto })
  async getExecution(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ExecutionResponseDto> {
    return this.orchestrationService.getExecution(id, req.orgId);
  }

  @Get('executions')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiQuery({ name: 'agentId', required: false })
  @ApiQuery({ name: 'conversationId', required: false })
  @ApiQuery({ name: 'workflowId', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'startDate', required: false })
  @ApiQuery({ name: 'endDate', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async getExecutions(
    @Req() req: any,
    @Query() query: ExecutionQueryDto,
  ): Promise<PaginatedResponseDto<ExecutionResponseDto>> {
    return this.orchestrationService.getExecutions(query, req.orgId);
  }

  // ==================== WORKFLOW ENDPOINTS ====================

  @Post(':id/workflows')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Create workflow for agent' })
  @ApiResponse({ status: 201, type: WorkflowResponseDto })
  async createWorkflow(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) agentId: string,
    @Body() body: CreateWorkflowDto,
  ): Promise<WorkflowResponseDto> {
    return this.orchestrationService.createWorkflow(agentId, body, req.orgId, req.user?.id);
  }

  @Get(':agentId/workflows')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get workflows for agent' })
  async getWorkflows(
    @Req() req: any,
    @Param('agentId', ParseUUIDPipe) agentId: string,
  ): Promise<WorkflowResponseDto[]> {
    return this.orchestrationService.getWorkflows(agentId, req.orgId);
  }

  @Get('workflows/:id')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get workflow by ID' })
  @ApiResponse({ status: 200, type: WorkflowResponseDto })
  async getWorkflow(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<WorkflowResponseDto> {
    return this.orchestrationService.getWorkflow(id, req.orgId);
  }

  @Put('workflows/:id')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Update workflow' })
  @ApiResponse({ status: 200, type: WorkflowResponseDto })
  async updateWorkflow(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateWorkflowDto,
  ): Promise<WorkflowResponseDto> {
    return this.orchestrationService.updateWorkflow(id, body, req.orgId, req.user?.id);
  }

  @Delete('workflows/:id')
  @Roles('owner', 'admin')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Delete workflow' })
  async deleteWorkflow(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.orchestrationService.deleteWorkflow(id, req.orgId, req.user?.id);
  }

  @Post('workflows/:id/execute')
  @Roles('owner', 'admin', 'member')
  @ApiOperation({ summary: 'Execute workflow' })
  @ApiResponse({ status: 200, type: ExecutionResponseDto })
  async executeWorkflow(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: ExecuteWorkflowDto,
  ): Promise<ExecutionResponseDto> {
    return this.orchestrationService.executeWorkflow(
      id,
      { ...body, input: body.input, variables: body.variables },
      req.orgId,
      req.user?.id,
    );
  }

  // ==================== CONVERSATION ENDPOINTS ====================

  @Post('conversations')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Create conversation' })
  @ApiResponse({ status: 201, type: ConversationResponseDto })
  async createConversation(
    @Req() req: any,
    @Body() body: CreateConversationDto,
  ): Promise<ConversationResponseDto> {
    return this.orchestrationService.createConversation(body, req.orgId, req.user?.id);
  }

  @Get('conversations')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiQuery({ name: 'agentId', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async getConversations(
    @Req() req: any,
    @Query('agentId') agentId?: string,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page = 1,
    @Query('limit', new DefaultValuePipe(20), ParseIntPipe) limit = 20,
  ): Promise<PaginatedResponseDto<ConversationResponseDto>> {
    return this.orchestrationService.getConversations(
      req.orgId,
      req.user?.id,
      agentId,
      page,
      limit,
    );
  }

  @Get('conversations/:id')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get conversation by ID' })
  @ApiResponse({ status: 200, type: ConversationResponseDto })
  async getConversation(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ConversationResponseDto> {
    return this.orchestrationService.getConversation(id, req.orgId);
  }

  @Post('conversations/:id/messages')
  @Roles('owner', 'admin', 'member')
  @ApiOperation({ summary: 'Send message in conversation' })
  @ApiResponse({ status: 200, type: MessageResponseDto })
  async sendMessage(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) conversationId: string,
    @Body() body: SendMessageDto,
  ): Promise<MessageResponseDto> {
    return this.orchestrationService.sendMessage(conversationId, body, req.orgId, req.user?.id);
  }

  @Get('conversations/:id/messages')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async getMessages(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) conversationId: string,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page = 1,
    @Query('limit', new DefaultValuePipe(50), ParseIntPipe) limit = 50,
  ): Promise<PaginatedResponseDto<MessageResponseDto>> {
    return this.orchestrationService.getMessages(conversationId, req.orgId, page, limit);
  }

  // ==================== ANALYTICS ENDPOINTS ====================

  @Get('analytics')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiQuery({ name: 'agentId', required: false })
  @ApiQuery({ name: 'startDate', required: false })
  @ApiQuery({ name: 'endDate', required: false })
  @ApiQuery({ name: 'granularity', required: false })
  async getAnalytics(
    @Req() req: any,
    @Query() query: AnalyticsQueryDto,
  ): Promise<AnalyticsResponseDto[]> {
    return this.orchestrationService.getAnalytics(query, req.orgId);
  }

  @Get('agents/:id/summary')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get agent summary with stats' })
  async getAgentSummary(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<any> {
    return this.orchestrationService.getAgentSummary(id, req.orgId);
  }

  // ==================== TEMPLATE ENDPOINTS ====================

  @Post('templates')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Create prompt template' })
  @ApiResponse({ status: 201 })
  async createTemplate(
    @Req() req: any,
    @Body() body: any,
  ): Promise<any> {
    return this.orchestrationService.createTemplate(body, req.orgId, req.user?.id);
  }

  @Get('templates')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiQuery({ name: 'category', required: false })
  @ApiQuery({ name: 'isPublic', required: false, type: Boolean })
  async getTemplates(
    @Req() req: any,
    @Query('category') category?: string,
    @Query('isPublic', new DefaultValuePipe(false)) isPublic?: boolean,
  ): Promise<any[]> {
    return this.orchestrationService.getTemplates(req.orgId, category, isPublic);
  }

  @Post('templates/:id/use')
  @Roles('owner', 'admin', 'member')
  @ApiParam({ name: 'id', type: String })
  @ApiOperation({ summary: 'Use template' })
  async useTemplate(
    @Req() req: any,
    @Param('id') templateId: string,
  ): Promise<AgentResponseDto> {
    return this.orchestrationService.useTemplate(templateId, req.orgId, req.user?.id);
  }

  // ==================== COLLABORATION ENDPOINTS ====================

  @Post('collaboration')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Create collaboration session' })
  async createCollaboration(
    @Req() req: any,
    @Body() body: any,
  ): Promise<any> {
    return this.orchestrationService.createCollaboration({
      participant1Id: req.user?.id,
      participant2Id: body.participant2Id,
      organizationId: req.orgId,
    });
  }

  @Get('collaboration/:sessionId')
  @Roles('owner', 'admin', 'member')
  @ApiOperation({ summary: 'Get collaboration session' })
  async getCollaboration(
    @Req() req: any,
    @Param('sessionId') sessionId: string,
  ): Promise<any> {
    return this.orchestrationService.getCollaboration(sessionId, req.orgId);
  }
}
