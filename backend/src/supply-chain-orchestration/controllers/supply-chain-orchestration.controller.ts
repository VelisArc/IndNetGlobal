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
import { SupplyChainOrchestrationService } from '../services/supply-chain-orchestration.service';
import {
  CreateSupplyChainNodeDto,
  CreateSupplyChainEdgeDto,
  CreateSupplyChainOrchestrationDto,
  CreateSupplyChainEventDto,
} from '../dto';
import { AuthGuard } from '../../guards/auth.guard';
import { PermissionsGuard } from '../../guards/permissions.guard';
import { RequirePermissions } from '../../guards/permissions.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { User } from '../../iam/entities/user.entity';
import {
  SupplyChainNode,
  NodeType,
  NodeStatus,
} from '../entities/supply-chain-node.entity';
import {
  SupplyChainEdge,
  EdgeType,
  EdgeStatus,
} from '../entities/supply-chain-edge.entity';
import {
  SupplyChainEvent,
  EventType,
  EventPriority,
} from '../entities/supply-chain-event.entity';
import {
  SupplyChainOrchestration,
  OrchestrationStatus,
} from '../entities/supply-chain-orchestration.entity';

@ApiTags('Supply Chain Orchestration')
@ApiBearerAuth()
@Controller('api/v1/private/supply-chain')
@UseGuards(AuthGuard, PermissionsGuard)
export class SupplyChainOrchestrationController {
  constructor(
    private readonly supplyChainService: SupplyChainOrchestrationService,
  ) {}

  // ==================== NODE ENDPOINTS ====================

  @Post('nodes')
  @RequirePermissions('supply_chain:write')
  @ApiOperation({ summary: 'Create a supply chain node' })
  @ApiResponse({ status: 201, description: 'Node created', type: SupplyChainNode })
  async createNode(
    @CurrentUser() user: User,
    @Body() createNodeDto: CreateSupplyChainNodeDto,
  ): Promise<SupplyChainNode> {
    return this.supplyChainService.createNode(
      user.organization_id,
      createNodeDto,
      user.id,
    );
  }

  @Get('nodes')
  @RequirePermissions('supply_chain:read')
  @ApiOperation({ summary: 'List supply chain nodes' })
  @ApiQuery({ name: 'nodeType', required: false, enum: Object.values(NodeType) })
  @ApiQuery({ name: 'status', required: false, enum: Object.values(NodeStatus) })
  @ApiQuery({ name: 'search', required: false, type: String })
  @ApiQuery({ name: 'tierLevel', required: false, type: Number })
  @ApiQuery({ name: 'riskLevel', required: false, type: String })
  @ApiQuery({ name: 'page', required: false, type: Number, example: 1 })
  @ApiQuery({ name: 'limit', required: false, type: Number, example: 50 })
  async listNodes(
    @CurrentUser() user: User,
    @Query('nodeType') nodeType?: NodeType,
    @Query('status') status?: NodeStatus,
    @Query('search') search?: string,
    @Query('tierLevel', new ParseIntPipe({ optional: true })) tierLevel?: number,
    @Query('riskLevel') riskLevel?: string,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page = 1,
    @Query('limit', new DefaultValuePipe(50), ParseIntPipe) limit = 50,
  ): Promise<{ data: SupplyChainNode[]; total: number }> {
    return this.supplyChainService.findNodes(user.organization_id, {
      nodeType,
      status,
      search,
      tierLevel,
      riskLevel,
      page,
      limit,
    });
  }

  @Get('nodes/:nodeId')
  @RequirePermissions('supply_chain:read')
  @ApiOperation({ summary: 'Get a supply chain node by ID' })
  @ApiResponse({ status: 200, description: 'Node found', type: SupplyChainNode })
  @ApiResponse({ status: 404, description: 'Node not found' })
  @ApiParam({ name: 'nodeId', description: 'Node UUID' })
  async getNode(
    @CurrentUser() user: User,
    @Param('nodeId', ParseUUIDPipe) nodeId: string,
  ): Promise<SupplyChainNode> {
    return this.supplyChainService.findNodeById(user.organization_id, nodeId);
  }

  @Get('nodes/:nodeId/nodeId')
  @RequirePermissions('supply_chain:read')
  @ApiOperation({ summary: 'Get a supply chain node by nodeId' })
  @ApiResponse({ status: 200, description: 'Node found', type: SupplyChainNode })
  @ApiResponse({ status: 404, description: 'Node not found' })
  @ApiParam({ name: 'nodeId', description: 'Node identifier' })
  async getNodeByNodeId(
    @CurrentUser() user: User,
    @Param('nodeId') nodeId: string,
  ): Promise<SupplyChainNode> {
    return this.supplyChainService.findNodeByNodeId(user.organization_id, nodeId);
  }

  @Patch('nodes/:nodeId')
  @RequirePermissions('supply_chain:write')
  @ApiOperation({ summary: 'Update a supply chain node' })
  @ApiResponse({ status: 200, description: 'Node updated', type: SupplyChainNode })
  @ApiParam({ name: 'nodeId', description: 'Node UUID' })
  async updateNode(
    @CurrentUser() user: User,
    @Param('nodeId', ParseUUIDPipe) nodeId: string,
    @Body() updateNodeDto: Partial<CreateSupplyChainNodeDto>,
  ): Promise<SupplyChainNode> {
    return this.supplyChainService.updateNode(
      user.organization_id,
      nodeId,
      updateNodeDto,
      user.id,
    );
  }

  @Delete('nodes/:nodeId')
  @RequirePermissions('supply_chain:delete')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a supply chain node' })
  @ApiParam({ name: 'nodeId', description: 'Node UUID' })
  async deleteNode(
    @CurrentUser() user: User,
    @Param('nodeId', ParseUUIDPipe) nodeId: string,
  ): Promise<void> {
    return this.supplyChainService.deleteNode(user.organization_id, nodeId);
  }

  @Get('nodes/:nodeId/hierarchy')
  @RequirePermissions('supply_chain:read')
  @ApiOperation({ summary: 'Get node hierarchy' })
  @ApiQuery({ name: 'maxDepth', required: false, type: Number, example: 5 })
  @ApiParam({ name: 'nodeId', description: 'Root Node UUID' })
  async getNodeHierarchy(
    @CurrentUser() user: User,
    @Param('nodeId', ParseUUIDPipe) nodeId: string,
    @Query('maxDepth', new DefaultValuePipe(5), ParseIntPipe) maxDepth = 5,
  ): Promise<{ nodes: SupplyChainNode[]; edges: SupplyChainEdge[] }> {
    return this.supplyChainService.getNodeHierarchy(
      user.organization_id,
      nodeId,
      maxDepth,
    );
  }

  // ==================== EDGE ENDPOINTS ====================

  @Post('edges')
  @RequirePermissions('supply_chain:write')
  @ApiOperation({ summary: 'Create a supply chain edge' })
  @ApiResponse({ status: 201, description: 'Edge created', type: SupplyChainEdge })
  async createEdge(
    @CurrentUser() user: User,
    @Body() createEdgeDto: CreateSupplyChainEdgeDto,
  ): Promise<SupplyChainEdge> {
    return this.supplyChainService.createEdge(
      user.organization_id,
      createEdgeDto,
      user.id,
    );
  }

  @Get('edges')
  @RequirePermissions('supply_chain:read')
  @ApiOperation({ summary: 'List supply chain edges' })
  @ApiQuery({ name: 'fromNodeId', required: false, type: String })
  @ApiQuery({ name: 'toNodeId', required: false, type: String })
  @ApiQuery({ name: 'edgeType', required: false, enum: Object.values(EdgeType) })
  @ApiQuery({ name: 'status', required: false, enum: Object.values(EdgeStatus) })
  @ApiQuery({ name: 'page', required: false, type: Number, example: 1 })
  @ApiQuery({ name: 'limit', required: false, type: Number, example: 50 })
  async listEdges(
    @CurrentUser() user: User,
    @Query('fromNodeId') fromNodeId?: string,
    @Query('toNodeId') toNodeId?: string,
    @Query('edgeType') edgeType?: EdgeType,
    @Query('status') status?: EdgeStatus,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page = 1,
    @Query('limit', new DefaultValuePipe(50), ParseIntPipe) limit = 50,
  ): Promise<{ data: SupplyChainEdge[]; total: number }> {
    return this.supplyChainService.findEdges(user.organization_id, {
      fromNodeId,
      toNodeId,
      edgeType,
      status,
      page,
      limit,
    });
  }

  @Get('edges/:edgeId')
  @RequirePermissions('supply_chain:read')
  @ApiOperation({ summary: 'Get a supply chain edge by ID' })
  @ApiResponse({ status: 200, description: 'Edge found', type: SupplyChainEdge })
  @ApiResponse({ status: 404, description: 'Edge not found' })
  @ApiParam({ name: 'edgeId', description: 'Edge UUID' })
  async getEdge(
    @CurrentUser() user: User,
    @Param('edgeId', ParseUUIDPipe) edgeId: string,
  ): Promise<SupplyChainEdge> {
    return this.supplyChainService.findEdgeById(user.organization_id, edgeId);
  }

  @Patch('edges/:edgeId')
  @RequirePermissions('supply_chain:write')
  @ApiOperation({ summary: 'Update a supply chain edge' })
  @ApiResponse({ status: 200, description: 'Edge updated', type: SupplyChainEdge })
  @ApiParam({ name: 'edgeId', description: 'Edge UUID' })
  async updateEdge(
    @CurrentUser() user: User,
    @Param('edgeId', ParseUUIDPipe) edgeId: string,
    @Body() updateEdgeDto: Partial<CreateSupplyChainEdgeDto>,
  ): Promise<SupplyChainEdge> {
    return this.supplyChainService.updateEdge(
      user.organization_id,
      edgeId,
      updateEdgeDto,
    );
  }

  @Delete('edges/:edgeId')
  @RequirePermissions('supply_chain:delete')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a supply chain edge' })
  @ApiParam({ name: 'edgeId', description: 'Edge UUID' })
  async deleteEdge(
    @CurrentUser() user: User,
    @Param('edgeId', ParseUUIDPipe) edgeId: string,
  ): Promise<void> {
    return this.supplyChainService.deleteEdge(user.organization_id, edgeId);
  }

  // ==================== EVENT ENDPOINTS ====================

  @Post('events')
  @RequirePermissions('supply_chain:write')
  @ApiOperation({ summary: 'Create a supply chain event' })
  @ApiResponse({ status: 201, description: 'Event created', type: SupplyChainEvent })
  async createEvent(
    @CurrentUser() user: User,
    @Body() createEventDto: CreateSupplyChainEventDto,
  ): Promise<SupplyChainEvent> {
    return this.supplyChainService.createEvent(
      user.organization_id,
      createEventDto,
      user.id,
    );
  }

  @Get('events')
  @RequirePermissions('supply_chain:read')
  @ApiOperation({ summary: 'List supply chain events' })
  @ApiQuery({ name: 'eventType', required: false, enum: Object.values(EventType) })
  @ApiQuery({ name: 'priority', required: false, enum: Object.values(EventPriority) })
  @ApiQuery({ name: 'status', required: false, enum: ['open', 'acknowledged', 'resolved', 'escalated', 'closed'] })
  @ApiQuery({ name: 'sourceNodeId', required: false, type: String })
  @ApiQuery({ name: 'page', required: false, type: Number, example: 1 })
  @ApiQuery({ name: 'limit', required: false, type: Number, example: 50 })
  async listEvents(
    @CurrentUser() user: User,
    @Query('eventType') eventType?: EventType,
    @Query('priority') priority?: EventPriority,
    @Query('status') status?: string,
    @Query('sourceNodeId') sourceNodeId?: string,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page = 1,
    @Query('limit', new DefaultValuePipe(50), ParseIntPipe) limit = 50,
  ): Promise<{ data: SupplyChainEvent[]; total: number }> {
    return this.supplyChainService.findEvents(user.organization_id, {
      eventType,
      priority,
      status,
      sourceNodeId,
      page,
      limit,
    });
  }

  @Get('events/:eventId')
  @RequirePermissions('supply_chain:read')
  @ApiOperation({ summary: 'Get a supply chain event by ID' })
  @ApiResponse({ status: 200, description: 'Event found', type: SupplyChainEvent })
  @ApiResponse({ status: 404, description: 'Event not found' })
  @ApiParam({ name: 'eventId', description: 'Event UUID' })
  async getEvent(
    @CurrentUser() user: User,
    @Param('eventId', ParseUUIDPipe) eventId: string,
  ): Promise<SupplyChainEvent> {
    return this.supplyChainService.findEventById(user.organization_id, eventId);
  }

  @Patch('events/:eventId/acknowledge')
  @RequirePermissions('supply_chain:write')
  @ApiOperation({ summary: 'Acknowledge a supply chain event' })
  @ApiResponse({ status: 200, description: 'Event acknowledged', type: SupplyChainEvent })
  @ApiParam({ name: 'eventId', description: 'Event UUID' })
  async acknowledgeEvent(
    @CurrentUser() user: User,
    @Param('eventId', ParseUUIDPipe) eventId: string,
  ): Promise<SupplyChainEvent> {
    return this.supplyChainService.acknowledgeEvent(
      user.organization_id,
      eventId,
      user.id,
    );
  }

  @Patch('events/:eventId/resolve')
  @RequirePermissions('supply_chain:write')
  @ApiOperation({ summary: 'Resolve a supply chain event' })
  @ApiResponse({ status: 200, description: 'Event resolved', type: SupplyChainEvent })
  @ApiParam({ name: 'eventId', description: 'Event UUID' })
  async resolveEvent(
    @CurrentUser() user: User,
    @Param('eventId', ParseUUIDPipe) eventId: string,
    @Body() body: { resolutionNotes?: string },
  ): Promise<SupplyChainEvent> {
    return this.supplyChainService.resolveEvent(
      user.organization_id,
      eventId,
      user.id,
      body.resolutionNotes || '',
    );
  }

  // ==================== ORCHESTRATION ENDPOINTS ====================

  @Post('orchestrations')
  @RequirePermissions('supply_chain:write')
  @ApiOperation({ summary: 'Create a supply chain orchestration' })
  @ApiResponse({ status: 201, description: 'Orchestration created', type: SupplyChainOrchestration })
  async createOrchestration(
    @CurrentUser() user: User,
    @Body() createOrchestrationDto: CreateSupplyChainOrchestrationDto,
  ): Promise<SupplyChainOrchestration> {
    return this.supplyChainService.createOrchestration(
      user.organization_id,
      createOrchestrationDto,
      user.id,
    );
  }

  @Get('orchestrations')
  @RequirePermissions('supply_chain:read')
  @ApiOperation({ summary: 'List supply chain orchestrations' })
  @ApiQuery({ name: 'status', required: false, enum: Object.values(OrchestrationStatus) })
  @ApiQuery({ name: 'search', required: false, type: String })
  @ApiQuery({ name: 'page', required: false, type: Number, example: 1 })
  @ApiQuery({ name: 'limit', required: false, type: Number, example: 20 })
  async listOrchestrations(
    @CurrentUser() user: User,
    @Query('status') status?: OrchestrationStatus,
    @Query('search') search?: string,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page = 1,
    @Query('limit', new DefaultValuePipe(20), ParseIntPipe) limit = 20,
  ): Promise<{ data: SupplyChainOrchestration[]; total: number }> {
    return this.supplyChainService.findOrchestrations(user.organization_id, {
      status,
      search,
      page,
      limit,
    });
  }

  @Get('orchestrations/:orchestrationId')
  @RequirePermissions('supply_chain:read')
  @ApiOperation({ summary: 'Get a supply chain orchestration by ID' })
  @ApiResponse({ status: 200, description: 'Orchestration found', type: SupplyChainOrchestration })
  @ApiResponse({ status: 404, description: 'Orchestration not found' })
  @ApiParam({ name: 'orchestrationId', description: 'Orchestration UUID' })
  async getOrchestration(
    @CurrentUser() user: User,
    @Param('orchestrationId', ParseUUIDPipe) orchestrationId: string,
  ): Promise<SupplyChainOrchestration> {
    return this.supplyChainService.findOrchestrationById(
      user.organization_id,
      orchestrationId,
    );
  }

  @Post('orchestrations/:orchestrationId/start')
  @RequirePermissions('supply_chain:write')
  @ApiOperation({ summary: 'Start a supply chain orchestration' })
  @ApiResponse({ status: 200, description: 'Orchestration started', type: SupplyChainOrchestration })
  @ApiParam({ name: 'orchestrationId', description: 'Orchestration UUID' })
  async startOrchestration(
    @CurrentUser() user: User,
    @Param('orchestrationId', ParseUUIDPipe) orchestrationId: string,
  ): Promise<SupplyChainOrchestration> {
    return this.supplyChainService.startOrchestration(
      user.organization_id,
      orchestrationId,
      user.id,
    );
  }

  @Post('orchestrations/:orchestrationId/stop')
  @RequirePermissions('supply_chain:write')
  @ApiOperation({ summary: 'Stop a supply chain orchestration' })
  @ApiResponse({ status: 200, description: 'Orchestration stopped', type: SupplyChainOrchestration })
  @ApiParam({ name: 'orchestrationId', description: 'Orchestration UUID' })
  async stopOrchestration(
    @CurrentUser() user: User,
    @Param('orchestrationId', ParseUUIDPipe) orchestrationId: string,
    @Body() body: { reason?: string },
  ): Promise<SupplyChainOrchestration> {
    return this.supplyChainService.stopOrchestration(
      user.organization_id,
      orchestrationId,
      user.id,
      body.reason,
    );
  }

  @Post('orchestrations/:orchestrationId/pause')
  @RequirePermissions('supply_chain:write')
  @ApiOperation({ summary: 'Pause a supply chain orchestration' })
  @ApiResponse({ status: 200, description: 'Orchestration paused', type: SupplyChainOrchestration })
  @ApiParam({ name: 'orchestrationId', description: 'Orchestration UUID' })
  async pauseOrchestration(
    @CurrentUser() user: User,
    @Param('orchestrationId', ParseUUIDPipe) orchestrationId: string,
  ): Promise<SupplyChainOrchestration> {
    return this.supplyChainService.pauseOrchestration(
      user.organization_id,
      orchestrationId,
    );
  }

  @Post('orchestrations/:orchestrationId/complete')
  @RequirePermissions('supply_chain:write')
  @ApiOperation({ summary: 'Complete a supply chain orchestration' })
  @ApiResponse({ status: 200, description: 'Orchestration completed', type: SupplyChainOrchestration })
  @ApiParam({ name: 'orchestrationId', description: 'Orchestration UUID' })
  async completeOrchestration(
    @CurrentUser() user: User,
    @Param('orchestrationId', ParseUUIDPipe) orchestrationId: string,
  ): Promise<SupplyChainOrchestration> {
    return this.supplyChainService.completeOrchestration(
      user.organization_id,
      orchestrationId,
    );
  }
}