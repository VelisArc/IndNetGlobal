import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { OrgScopeGuard } from '../../guards/org-scope.guard';
import { OrganizationContext } from '../../iam/decorators/organization-context.decorator';
import { CrossModuleGraphService } from '../services/cross-module-graph.service';

@ApiTags('Cross-Module Intelligence Workspace')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
@Controller('api/v1/private/cross-module-intelligence')
export class PrivateCrossModuleIntelligenceController {
  constructor(private readonly graphService: CrossModuleGraphService) {}

  @Get('dashboard/stats')
  @ApiOperation({ summary: 'Get cross-module intelligence dashboard KPIs' })
  getDashboardStats(@OrganizationContext() organizationId: string) {
    return this.graphService.getDashboardStats(organizationId);
  }

  @Get('dashboard/signal-trends')
  @ApiOperation({ summary: 'Get cross-module signal trends over N days' })
  getSignalTrends(
    @OrganizationContext() organizationId: string,
    @Query('days') days?: string,
  ) {
    return this.graphService.getSignalTrends(
      organizationId,
      days ? Number(days) : 14,
    );
  }

  @Get('dashboard/correlation-network')
  @ApiOperation({ summary: 'Get module-to-module correlation network graph' })
  getCorrelationNetwork(
    @OrganizationContext() organizationId: string,
    @Query('minConfidence') minConfidence?: string,
  ) {
    return this.graphService.getCorrelationNetwork(
      organizationId,
      minConfidence ? Number(minConfidence) : 0.5,
    );
  }

  @Get('signals')
  @ApiOperation({ summary: 'List cross-module signals' })
  listSignals(
    @OrganizationContext() organizationId: string,
    @Query('sourceModule') sourceModule?: string,
    @Query('severity') severity?: string,
    @Query('status') status?: string,
    @Query('search') search?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.graphService.listSignals(organizationId, {
      sourceModule,
      severity,
      status,
      search,
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 20,
    });
  }

  @Patch('signals/:id/acknowledge')
  @ApiOperation({ summary: 'Acknowledge a cross-module signal' })
  acknowledgeSignal(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.graphService.acknowledgeSignal(organizationId, id, user?.id);
  }

  @Patch('signals/:id/resolve')
  @ApiOperation({ summary: 'Resolve a cross-module signal' })
  resolveSignal(
    @OrganizationContext() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { notes?: string },
  ) {
    return this.graphService.resolveSignal(organizationId, id, body?.notes);
  }

  @Post('signals/batch-correlation')
  @ApiOperation({ summary: 'Run batch signal correlation within time window' })
  runBatchCorrelation(
    @OrganizationContext() organizationId: string,
    @Query('timeWindowHours') timeWindowHours?: string,
  ) {
    return this.graphService.runBatchCorrelation(
      organizationId,
      timeWindowHours ? Number(timeWindowHours) : 24,
    );
  }

  @Get('correlations')
  @ApiOperation({ summary: 'List signal correlations' })
  listCorrelations(
    @OrganizationContext() organizationId: string,
    @Query('status') status?: string,
    @Query('correlationType') correlationType?: string,
    @Query('minConfidence') minConfidence?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.graphService.listCorrelations(organizationId, {
      status,
      correlationType,
      minConfidence: minConfidence ? Number(minConfidence) : undefined,
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 20,
    });
  }

  @Patch('correlations/:id/validate')
  @ApiOperation({ summary: 'Validate or reject a signal correlation' })
  validateCorrelation(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { status: string },
  ) {
    return this.graphService.validateCorrelation(
      organizationId,
      id,
      body.status,
      user?.id,
    );
  }

  @Get('insights')
  @ApiOperation({ summary: 'List cross-module insights' })
  listInsights(
    @OrganizationContext() organizationId: string,
    @Query('status') status?: string,
    @Query('priority') priority?: string,
    @Query('category') category?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.graphService.listInsights(organizationId, {
      status,
      priority,
      category,
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 20,
    });
  }

  @Post('insights/generate')
  @ApiOperation({ summary: 'Generate cross-module insights from correlations' })
  generateInsights(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
    @Body() body: { correlationIds?: string[] },
  ) {
    return this.graphService.generateInsights(
      organizationId,
      body?.correlationIds || [],
      user?.id,
    );
  }

  @Patch('insights/:id/status')
  @ApiOperation({ summary: 'Update insight lifecycle status' })
  updateInsightStatus(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { status: string; notes?: string },
  ) {
    return this.graphService.updateInsightStatus(
      organizationId,
      id,
      body.status,
      body.notes,
      user?.id,
    );
  }

  @Get('knowledge-graph')
  @ApiOperation({ summary: 'Query knowledge graph nodes and edges' })
  getKnowledgeGraph(
    @OrganizationContext() organizationId: string,
    @Query('nodeType') nodeType?: string,
    @Query('limit') limit?: string,
  ) {
    return this.graphService.getKnowledgeGraph(organizationId, {
      nodeType,
      limit: limit ? Number(limit) : 100,
    });
  }

  @Post('knowledge-graph/rebuild')
  @ApiOperation({ summary: 'Rebuild knowledge graph from signals & correlations' })
  rebuildKnowledgeGraph(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
  ) {
    return this.graphService.rebuildKnowledgeGraph(organizationId, user?.id);
  }

  @Post('knowledge-graph/path')
  @ApiOperation({ summary: 'Compute shortest path between two graph nodes' })
  findPath(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
    @Body() body: { sourceNodeId: string; targetNodeId: string },
  ) {
    return this.graphService.findShortestPath(
      organizationId,
      body.sourceNodeId,
      body.targetNodeId,
      user?.id,
    );
  }

  @Get('knowledge-graph/centrality')
  @ApiOperation({ summary: 'Compute degree centrality rankings on the knowledge graph' })
  computeCentrality(@OrganizationContext() organizationId: string) {
    return this.graphService.computeCentrality(organizationId);
  }
}
