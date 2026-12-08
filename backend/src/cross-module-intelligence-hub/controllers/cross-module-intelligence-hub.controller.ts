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
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { User } from '../../iam/entities/user.entity';

import { CrossModuleIntelligenceHubService } from '../services/cross-module-intelligence-hub.service';
import {
  InsightType,
  InsightStatus,
  InsightSeverity,
  IntelligenceInsight,
  CorrelationRule,
  CrossModuleQuery,
  KnowledgeGraph,
  GraphEntity,
  GraphRelationship,
  Signal,
} from '../entities';

@ApiTags('Cross-Module Intelligence Hub')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('cross-module-intelligence-hub')
export class CrossModuleIntelligenceHubController {
  constructor(private readonly service: CrossModuleIntelligenceHubService) {}

  // ============================================================
  // Intelligence Insights Endpoints
  // ============================================================

  @Post('insights')
  @ApiOperation({ summary: 'Create a new intelligence insight' })
  @ApiResponse({ status: 201, description: 'Insight created successfully' })
  async createInsight(
    @CurrentUser() user: User,
    @Body() data: Partial<IntelligenceInsight>,
  ) {
    return this.service.createInsight(user.organizationId, user.id, data);
  }

  @Get('insights')
  @ApiOperation({ summary: 'List intelligence insights' })
  @ApiResponse({ status: 200, description: 'List of insights' })
  async listInsights(
    @CurrentUser() user: User,
    @Query('type') type?: InsightType,
    @Query('status') status?: InsightStatus,
    @Query('severity') severity?: InsightSeverity,
    @Query('sourceModule') sourceModule?: string,
    @Query('entityType') entityType?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.service.listInsights(user.organizationId, {
      type,
      status,
      severity,
      sourceModule,
      entityType,
      page,
      limit,
    });
  }

  @Get('insights/:id')
  @ApiOperation({ summary: 'Get insight by ID' })
  @ApiResponse({ status: 200, description: 'Insight details' })
  async getInsight(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.findInsight(id, user.organizationId);
  }

  @Put('insights/:id/status')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Update insight status' })
  @ApiResponse({ status: 200, description: 'Insight status updated' })
  async updateInsightStatus(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body('status') status: InsightStatus,
  ) {
    return this.service.updateInsightStatus(id, user.organizationId, status, user.id);
  }

  // ============================================================
  // Correlation Rules Endpoints
  // ============================================================

  @Post('correlation-rules')
  @ApiOperation({ summary: 'Create a new correlation rule' })
  @ApiResponse({ status: 201, description: 'Correlation rule created' })
  async createCorrelationRule(
    @CurrentUser() user: User,
    @Body() data: Partial<CorrelationRule>,
  ) {
    return this.service.createCorrelationRule(user.organizationId, user.id, data);
  }

  @Get('correlation-rules')
  @ApiOperation({ summary: 'List correlation rules' })
  @ApiResponse({ status: 200, description: 'List of correlation rules' })
  async listCorrelationRules(
    @CurrentUser() user: User,
    @Query('enabled') enabled?: boolean,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.service.listCorrelationRules(user.organizationId, { enabled, page, limit });
  }

  @Get('correlation-rules/:id')
  @ApiOperation({ summary: 'Get correlation rule by ID' })
  @ApiResponse({ status: 200, description: 'Correlation rule details' })
  async getCorrelationRule(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.findCorrelationRule(id, user.organizationId);
  }

  // ============================================================
  // Cross-Module Queries Endpoints
  // ============================================================

  @Post('queries')
  @ApiOperation({ summary: 'Create a new cross-module query' })
  @ApiResponse({ status: 201, description: 'Query created' })
  async createCrossModuleQuery(
    @CurrentUser() user: User,
    @Body() data: Partial<CrossModuleQuery>,
  ) {
    return this.service.createCrossModuleQuery(user.organizationId, user.id, data);
  }

  @Get('queries')
  @ApiOperation({ summary: 'List cross-module queries' })
  @ApiResponse({ status: 200, description: 'List of queries' })
  async listCrossModuleQueries(
    @CurrentUser() user: User,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    // Implementation would query the repository
    return { data: [], total: 0 };
  }

  @Get('queries/:id')
  @ApiOperation({ summary: 'Get cross-module query by ID' })
  @ApiResponse({ status: 200, description: 'Query details' })
  async getCrossModuleQuery(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.findCrossModuleQuery(id, user.organizationId);
  }

  @Post('queries/:id/execute')
  @ApiOperation({ summary: 'Execute a cross-module query' })
  @ApiResponse({ status: 200, description: 'Query executed' })
  async executeCrossModuleQuery(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body('parameters') parameters: Record<string, any>,
  ) {
    return this.service.executeCrossModuleQuery(id, user.organizationId, parameters);
  }

  // ============================================================
  // Knowledge Graph Endpoints
  // ============================================================

  @Post('knowledge-graphs')
  @ApiOperation({ summary: 'Create a new knowledge graph' })
  @ApiResponse({ status: 201, description: 'Knowledge graph created' })
  async createKnowledgeGraph(
    @CurrentUser() user: User,
    @Body() data: Partial<KnowledgeGraph>,
  ) {
    return this.service.createKnowledgeGraph(user.organizationId, user.id, data);
  }

  @Post('knowledge-graphs/:graphId/entities')
  @ApiOperation({ summary: 'Add entity to knowledge graph' })
  @ApiResponse({ status: 201, description: 'Entity added' })
  async addGraphEntity(
    @CurrentUser() user: User,
    @Param('graphId', ParseUUIDPipe) graphId: string,
    @Body() data: Partial<GraphEntity>,
  ) {
    return this.service.addGraphEntity(graphId, user.organizationId, data);
  }

  @Post('knowledge-graphs/:graphId/relationships')
  @ApiOperation({ summary: 'Add relationship to knowledge graph' })
  @ApiResponse({ status: 201, description: 'Relationship added' })
  async addGraphRelationship(
    @CurrentUser() user: User,
    @Param('graphId', ParseUUIDPipe) graphId: string,
    @Body() data: Partial<GraphRelationship>,
  ) {
    return this.service.addGraphRelationship(graphId, user.organizationId, data);
  }

  // ============================================================
  // Signals Endpoints
  // ============================================================

  @Post('signals')
  @ApiOperation({ summary: 'Create a new signal' })
  @ApiResponse({ status: 201, description: 'Signal created' })
  async createSignal(
    @CurrentUser() user: User,
    @Body() data: Partial<Signal>,
  ) {
    return this.service.createSignal(user.organizationId, data);
  }

  @Get('signals')
  @ApiOperation({ summary: 'List signals' })
  @ApiResponse({ status: 200, description: 'List of signals' })
  async listSignals(
    @CurrentUser() user: User,
    @Query('sourceModule') sourceModule?: string,
    @Query('entityType') entityType?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.service.listSignals(user.organizationId, { sourceModule, entityType, page, limit });
  }

  @Get('signals/:id')
  @ApiOperation({ summary: 'Get signal by ID' })
  @ApiResponse({ status: 200, description: 'Signal details' })
  async getSignal(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.findSignal(id, user.organizationId);
  }
}