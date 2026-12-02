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
  UnauthorizedException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { KnowledgeGraphService } from './knowledge-graph.service';
import { EntityResolutionService } from './services/entity-resolution.service';
import { GraphTraversalService } from './services/graph-traversal.service';
import { GraphEmbeddingService } from './services/graph-embedding.service';
import { GraphAnalyticsService } from './services/graph-analytics.service';
import { GraphEntity, GraphEntityType, GraphEntityStatus } from './entities/graph-entity.entity';
import { GraphRelationship, RelationshipType, RelationshipDirection } from './entities/graph-relationship.entity';
import { GraphSchema } from './entities/graph-schema.entity';
import { GraphProjection, ProjectionType, ProjectionStatus } from './entities/graph-projection.entity';
import { GraphQuery, QueryLanguage, QueryType } from './entities/graph-query.entity';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';

/**
 * Roles permitted to use the raw SQL graph dialect. The Cypher and Gremlin
 * dialects are safe for every contributor because the engine only exposes
 * graph reads that it scopes itself; the SQL dialect reaches the graph
 * tables directly and is therefore reserved for workspace administrators.
 */
const SQL_ADMIN_ROLES = [
  'owner',
  'workspace_owner',
  'org_admin',
  'admin',
  'super_admin',
  'platform_admin',
];

@ApiTags('Knowledge Graph')
@ApiBearerAuth()
@Controller('api/v1/private/knowledge-graph')
@UseGuards(JwtAuthGuard, RolesGuard)
export class KnowledgeGraphController {
  constructor(
    private readonly knowledgeGraphService: KnowledgeGraphService,
    private readonly entityResolutionService: EntityResolutionService,
    private readonly graphTraversalService: GraphTraversalService,
    private readonly graphEmbeddingService: GraphEmbeddingService,
    private readonly graphAnalyticsService: GraphAnalyticsService,
  ) {}

  /**
   * Resolve the tenant of the current request.
   *
   * The authenticated principal carries the organization as
   * `organization_id`. Reading `organizationId` instead would silently
   * yield `undefined`, and an `undefined` tenant filter is dropped by the
   * query builder rather than rejected — which would expose one tenant's
   * graph to another. The tenant is therefore resolved defensively and the
   * request is refused when it cannot be determined.
   */
  private resolveOrganizationId(req: any): string {
    const organizationId =
      req?.user?.organization_id ??
      req?.user?.organizationId ??
      req?.headers?.['x-org-id'] ??
      null;

    if (!organizationId) {
      throw new UnauthorizedException(
        'No organization context is associated with the authenticated principal',
      );
    }

    return organizationId;
  }

  @Post('entities')
  @Roles('admin', 'manager', 'user')
  @ApiOperation({ summary: 'Create a new graph entity' })
  @ApiResponse({ status: 201, description: 'Entity created successfully' })
  async createEntity(@Request() req: any, @Body() body: any) {
    const organizationId = this.resolveOrganizationId(req);
    return this.knowledgeGraphService.createEntity({
      organizationId,
      entityType: body.entityType,
      name: body.name,
      description: body.description,
      sourceId: body.sourceId,
      sourceSystem: body.sourceSystem,
      properties: body.properties,
      attributes: body.attributes,
      tags: body.tags,
      categories: body.categories,
    });
  }

  @Get('entities')
  @Roles('admin', 'manager', 'user', 'viewer')
  @ApiOperation({ summary: 'List graph entities' })
  @ApiResponse({ status: 200, description: 'List of entities' })
  async listEntities(
    @Request() req: any,
    @Query('entityType') entityType?: GraphEntityType,
    @Query('status') status?: GraphEntityStatus,
    @Query('limit') limit: number = 50,
    @Query('offset') offset: number = 0,
    @Query('search') search?: string,
  ) {
    const organizationId = this.resolveOrganizationId(req);
    return this.knowledgeGraphService.listEntities(organizationId, {
      entityType,
      status,
      limit,
      offset,
      search,
    });
  }

  @Get('entities/:id')
  @Roles('admin', 'manager', 'user', 'viewer')
  @ApiOperation({ summary: 'Get entity details' })
  @ApiResponse({ status: 200, description: 'Entity details' })
  async getEntity(@Request() req: any, @Param('id') id: string) {
    const organizationId = this.resolveOrganizationId(req);
    return this.knowledgeGraphService.getEntity(organizationId, id);
  }

  @Put('entities/:id')
  @Roles('admin', 'manager', 'user')
  @ApiOperation({ summary: 'Update entity' })
  @ApiResponse({ status: 200, description: 'Entity updated' })
  async updateEntity(@Request() req: any, @Param('id') id: string, @Body() body: any) {
    const organizationId = this.resolveOrganizationId(req);
    return this.knowledgeGraphService.updateEntity(organizationId, id, body);
  }

  @Delete('entities/:id')
  @Roles('admin', 'manager')
  @ApiOperation({ summary: 'Delete entity' })
  @ApiResponse({ status: 200, description: 'Entity deleted' })
  async deleteEntity(@Request() req: any, @Param('id') id: string) {
    const organizationId = this.resolveOrganizationId(req);
    await this.knowledgeGraphService.deleteEntity(organizationId, id);
    return { success: true };
  }

  @Post('entities/resolve')
  @Roles('admin', 'manager')
  @ApiOperation({ summary: 'Resolve entity against existing entities' })
  @ApiResponse({ status: 200, description: 'Resolution result' })
  async resolveEntity(@Request() req: any, @Body() body: any) {
    const organizationId = this.resolveOrganizationId(req);
    return this.entityResolutionService.resolveEntity({ ...body, organizationId });
  }

  @Post('entities/merge')
  @Roles('admin', 'manager')
  @ApiOperation({ summary: 'Merge duplicate entities' })
  @ApiResponse({ status: 200, description: 'Entities merged' })
  async mergeEntities(
    @Request() req: any,
    @Body() body: { masterId: string; duplicateIds: string[] },
  ) {
    const organizationId = this.resolveOrganizationId(req);
    return this.entityResolutionService.mergeEntities(
      body.masterId,
      body.duplicateIds,
      organizationId,
      req.user.id,
    );
  }

  @Get('entities/duplicates')
  @Roles('admin', 'manager')
  @ApiOperation({ summary: 'Find potential duplicate entities' })
  @ApiResponse({ status: 200, description: 'Potential duplicates' })
  async findDuplicates(
    @Request() req: any,
    @Query('entityType') entityType?: GraphEntityType,
    @Query('limit') limit: number = 100,
  ) {
    const organizationId = this.resolveOrganizationId(req);
    return this.entityResolutionService.findPotentialDuplicates(organizationId, entityType, limit);
  }

  @Post('relationships')
  @Roles('admin', 'manager', 'user')
  @ApiOperation({ summary: 'Create a new relationship' })
  @ApiResponse({ status: 201, description: 'Relationship created' })
  async createRelationship(@Request() req: any, @Body() body: any) {
    const organizationId = this.resolveOrganizationId(req);
    return this.knowledgeGraphService.createRelationship({
      organizationId,
      sourceEntityId: body.sourceEntityId,
      targetEntityId: body.targetEntityId,
      relationshipType: body.relationshipType,
      direction: body.direction,
      description: body.description,
      properties: body.properties,
      weight: body.weight,
      confidence: body.confidence,
      validFrom: body.validFrom,
      validTo: body.validTo,
    });
  }

  @Get('relationships')
  @Roles('admin', 'manager', 'user', 'viewer')
  @ApiOperation({ summary: 'List relationships' })
  @ApiResponse({ status: 200, description: 'List of relationships' })
  async listRelationships(
    @Request() req: any,
    @Query('sourceEntityId') sourceEntityId?: string,
    @Query('targetEntityId') targetEntityId?: string,
    @Query('relationshipType') relationshipType?: RelationshipType,
    @Query('limit') limit: number = 50,
    @Query('offset') offset: number = 0,
  ) {
    const organizationId = this.resolveOrganizationId(req);
    return this.knowledgeGraphService.listRelationships(organizationId, {
      sourceEntityId,
      targetEntityId,
      relationshipType,
      limit,
      offset,
    });
  }

  @Delete('relationships/:id')
  @Roles('admin', 'manager')
  @ApiOperation({ summary: 'Delete relationship' })
  @ApiResponse({ status: 200, description: 'Relationship deleted' })
  async deleteRelationship(@Request() req: any, @Param('id') id: string) {
    const organizationId = this.resolveOrganizationId(req);
    await this.knowledgeGraphService.deleteRelationship(organizationId, id);
    return { success: true };
  }

  @Post('traversal/bfs')
  @Roles('admin', 'manager', 'user', 'viewer')
  @ApiOperation({ summary: 'Breadth-first traversal' })
  @ApiResponse({ status: 200, description: 'Traversal result' })
  async bfsTraversal(@Request() req: any, @Body() body: any) {
    const organizationId = this.resolveOrganizationId(req);
    return this.graphTraversalService.bfs(body.startNodeId, organizationId, body.options);
  }

  @Post('traversal/dfs')
  @Roles('admin', 'manager', 'user', 'viewer')
  @ApiOperation({ summary: 'Depth-first traversal' })
  @ApiResponse({ status: 200, description: 'Traversal result' })
  async dfsTraversal(@Request() req: any, @Body() body: any) {
    const organizationId = this.resolveOrganizationId(req);
    return this.graphTraversalService.dfs(body.startNodeId, organizationId, body.options);
  }

  @Post('traversal/shortest-path')
  @Roles('admin', 'manager', 'user', 'viewer')
  @ApiOperation({ summary: 'Find shortest path' })
  @ApiResponse({ status: 200, description: 'Shortest path result' })
  async shortestPath(@Request() req: any, @Body() body: any) {
    const organizationId = this.resolveOrganizationId(req);
    return this.graphTraversalService.shortestPath({ ...body, organizationId });
  }

  @Post('traversal/subgraph')
  @Roles('admin', 'manager', 'user', 'viewer')
  @ApiOperation({ summary: 'Get subgraph around node' })
  @ApiResponse({ status: 200, description: 'Subgraph result' })
  async subgraph(@Request() req: any, @Body() body: any) {
    const organizationId = this.resolveOrganizationId(req);
    return this.graphTraversalService.getSubgraph({ ...body, organizationId });
  }

  @Post('traversal/communities')
  @Roles('admin', 'manager', 'user', 'viewer')
  @ApiOperation({ summary: 'Detect communities' })
  @ApiResponse({ status: 200, description: 'Community detection result' })
  async detectCommunities(@Request() req: any, @Body() body: any) {
    const organizationId = this.resolveOrganizationId(req);
    return this.graphTraversalService.detectCommunities(organizationId, body.options);
  }

  @Post('traversal/centrality')
  @Roles('admin', 'manager', 'user', 'viewer')
  @ApiOperation({ summary: 'Calculate centrality' })
  @ApiResponse({ status: 200, description: 'Centrality result' })
  async calculateCentrality(@Request() req: any, @Body() body: any) {
    const organizationId = this.resolveOrganizationId(req);
    return this.graphTraversalService.calculateCentrality(organizationId, body.options);
  }

  @Post('traversal/pattern-match')
  @Roles('admin', 'manager', 'user', 'viewer')
  @ApiOperation({ summary: 'Pattern matching' })
  @ApiResponse({ status: 200, description: 'Pattern match result' })
  async patternMatch(@Request() req: any, @Body() body: any) {
    const organizationId = this.resolveOrganizationId(req);
    return this.graphTraversalService.matchPattern({ ...body, organizationId });
  }

  @Post('embeddings/train')
  @Roles('admin', 'manager')
  @ApiOperation({ summary: 'Train graph embeddings' })
  @ApiResponse({ status: 200, description: 'Training started' })
  async trainEmbeddings(@Request() req: any, @Body() body: any) {
    const organizationId = this.resolveOrganizationId(req);
    return this.graphEmbeddingService.trainEmbeddings(organizationId, body.config, body.projectionId);
  }

  @Get('embeddings/:entityId')
  @Roles('admin', 'manager', 'user', 'viewer')
  @ApiOperation({ summary: 'Get entity embedding' })
  @ApiResponse({ status: 200, description: 'Entity embedding' })
  async getEmbedding(
    @Request() req: any,
    @Param('entityId') entityId: string,
    @Query('algorithm') algorithm?: string,
    @Query('dimensions') dimensions?: number,
  ) {
    const organizationId = this.resolveOrganizationId(req);
    return this.graphEmbeddingService.getEmbedding(organizationId, entityId, algorithm as any, dimensions);
  }

  @Post('embeddings/similar')
  @Roles('admin', 'manager', 'user', 'viewer')
  @ApiOperation({ summary: 'Find similar entities' })
  @ApiResponse({ status: 200, description: 'Similar entities' })
  async findSimilar(@Request() req: any, @Body() body: any) {
    const organizationId = this.resolveOrganizationId(req);
    return this.graphEmbeddingService.findSimilarEntities({ ...body, organizationId });
  }

  @Post('embeddings/link-prediction')
  @Roles('admin', 'manager', 'user', 'viewer')
  @ApiOperation({ summary: 'Predict links' })
  @ApiResponse({ status: 200, description: 'Link predictions' })
  async predictLinks(@Request() req: any, @Body() body: any) {
    const organizationId = this.resolveOrganizationId(req);
    return this.graphEmbeddingService.predictLinks({ ...body, organizationId });
  }

  @Post('embeddings/classify')
  @Roles('admin', 'manager', 'user', 'viewer')
  @ApiOperation({ summary: 'Classify nodes' })
  @ApiResponse({ status: 200, description: 'Classification result' })
  async classifyNodes(@Request() req: any, @Body() body: any) {
    const organizationId = this.resolveOrganizationId(req);
    return this.graphEmbeddingService.classifyNodes({ ...body, organizationId });
  }

  @Get('embeddings/stats')
  @Roles('admin', 'manager', 'user', 'viewer')
  @ApiOperation({ summary: 'Get embedding statistics' })
  @ApiResponse({ status: 200, description: 'Embedding statistics' })
  async getEmbeddingStats(@Request() req: any) {
    const organizationId = this.resolveOrganizationId(req);
    return this.graphEmbeddingService.getEmbeddingStatistics(organizationId);
  }

  @Get('analytics/metrics')
  @Roles('admin', 'manager', 'user', 'viewer')
  @ApiOperation({ summary: 'Get graph metrics' })
  @ApiResponse({ status: 200, description: 'Graph metrics' })
  async getMetrics(@Request() req: any, @Query('projectionId') projectionId?: string) {
    const organizationId = this.resolveOrganizationId(req);
    return this.graphAnalyticsService.computeGraphMetrics(organizationId, projectionId);
  }

  @Get('analytics/degree-distribution')
  @Roles('admin', 'manager', 'user', 'viewer')
  @ApiOperation({ summary: 'Get degree distribution' })
  @ApiResponse({ status: 200, description: 'Degree distribution' })
  async getDegreeDistribution(@Request() req: any, @Query('projectionId') projectionId?: string) {
    const organizationId = this.resolveOrganizationId(req);
    return this.graphAnalyticsService.computeDegreeDistribution(organizationId, projectionId);
  }

  @Get('analytics/centrality/:type')
  @Roles('admin', 'manager', 'user', 'viewer')
  @ApiOperation({ summary: 'Get centrality distribution' })
  @ApiResponse({ status: 200, description: 'Centrality distribution' })
  async getCentrality(
    @Request() req: any,
    @Param('type') type: string,
    @Query('projectionId') projectionId?: string,
  ) {
    const organizationId = this.resolveOrganizationId(req);
    return this.graphAnalyticsService.computeCentralityDistribution(organizationId, type as any, projectionId);
  }

  @Post('analytics/communities')
  @Roles('admin', 'manager', 'user', 'viewer')
  @ApiOperation({ summary: 'Analyze communities' })
  @ApiResponse({ status: 200, description: 'Community analysis' })
  async analyzeCommunities(@Request() req: any, @Body() body: any) {
    const organizationId = this.resolveOrganizationId(req);
    return this.graphAnalyticsService.analyzeCommunities(organizationId, body.projectionId, body.algorithm);
  }

  @Post('analytics/temporal')
  @Roles('admin', 'manager', 'user', 'viewer')
  @ApiOperation({ summary: 'Temporal analysis' })
  @ApiResponse({ status: 200, description: 'Temporal analysis' })
  async temporalAnalysis(@Request() req: any, @Body() body: any) {
    const organizationId = this.resolveOrganizationId(req);
    return this.graphAnalyticsService.temporalAnalysis(
      organizationId,
      new Date(body.startDate),
      new Date(body.endDate),
      body.interval,
    );
  }

  @Post('analytics/subgraph')
  @Roles('admin', 'manager', 'user', 'viewer')
  @ApiOperation({ summary: 'Analyze subgraph' })
  @ApiResponse({ status: 200, description: 'Subgraph analysis' })
  async analyzeSubgraph(@Request() req: any, @Body() body: any) {
    const organizationId = this.resolveOrganizationId(req);
    return this.graphAnalyticsService.analyzeSubgraph(organizationId, body.nodeIds);
  }

  @Post('analytics/influence')
  @Roles('admin', 'manager', 'user', 'viewer')
  @ApiOperation({ summary: 'Influence analysis' })
  @ApiResponse({ status: 200, description: 'Influence analysis' })
  async analyzeInfluence(@Request() req: any, @Body() body: any) {
    const organizationId = this.resolveOrganizationId(req);
    return this.graphAnalyticsService.analyzeInfluence(organizationId, body.sourceNodes, body.maxDepth, body.threshold);
  }

  @Post('analytics/compare')
  @Roles('admin', 'manager', 'user', 'viewer')
  @ApiOperation({ summary: 'Compare graphs' })
  @ApiResponse({ status: 200, description: 'Graph comparison' })
  async compareGraphs(@Request() req: any, @Body() body: any) {
    const organizationId = this.resolveOrganizationId(req);
    return this.graphAnalyticsService.compareGraphs(organizationId, body.graphAProjectionId, body.graphBProjectionId);
  }

  @Post('analytics/anomalies')
  @Roles('admin', 'manager', 'user', 'viewer')
  @ApiOperation({ summary: 'Detect anomalies' })
  @ApiResponse({ status: 200, description: 'Anomaly detection result' })
  async detectAnomalies(@Request() req: any, @Body() body: any) {
    const organizationId = this.resolveOrganizationId(req);
    return this.graphAnalyticsService.detectAnomalies(organizationId, body.projectionId, body.sensitivity);
  }

  @Post('schemas')
  @Roles('admin', 'manager')
  @ApiOperation({ summary: 'Create graph schema' })
  @ApiResponse({ status: 201, description: 'Schema created' })
  async createSchema(@Request() req: any, @Body() body: any) {
    const organizationId = this.resolveOrganizationId(req);
    return this.knowledgeGraphService.createSchema(organizationId, body);
  }

  @Get('schemas')
  @Roles('admin', 'manager', 'user', 'viewer')
  @ApiOperation({ summary: 'List schemas' })
  @ApiResponse({ status: 200, description: 'List of schemas' })
  async listSchemas(@Request() req: any) {
    const organizationId = this.resolveOrganizationId(req);
    return this.knowledgeGraphService.listSchemas(organizationId);
  }

  @Post('projections')
  @Roles('admin', 'manager')
  @ApiOperation({ summary: 'Create graph projection' })
  @ApiResponse({ status: 201, description: 'Projection created' })
  async createProjection(@Request() req: any, @Body() body: any) {
    const organizationId = this.resolveOrganizationId(req);
    return this.knowledgeGraphService.createProjection(organizationId, body);
  }

  @Get('projections')
  @Roles('admin', 'manager', 'user', 'viewer')
  @ApiOperation({ summary: 'List projections' })
  @ApiResponse({ status: 200, description: 'List of projections' })
  async listProjections(@Request() req: any) {
    const organizationId = this.resolveOrganizationId(req);
    return this.knowledgeGraphService.listProjections(organizationId);
  }

  @Post('projections/:id/refresh')
  @Roles('admin', 'manager')
  @ApiOperation({ summary: 'Refresh projection' })
  @ApiResponse({ status: 200, description: 'Projection refresh started' })
  async refreshProjection(@Request() req: any, @Param('id') id: string) {
    const organizationId = this.resolveOrganizationId(req);
    await this.knowledgeGraphService.refreshProjection(organizationId, id);
    return { success: true };
  }

  @Post('queries')
  @Roles('admin', 'manager', 'user')
  @ApiOperation({ summary: 'Execute graph query' })
  @ApiResponse({ status: 200, description: 'Query result' })
  async executeQuery(@Request() req: any, @Body() body: any) {
    const organizationId = this.resolveOrganizationId(req);

    const queryLanguage = String(body?.queryLanguage ?? '').toLowerCase();
    if (!Object.values(QueryLanguage).includes(queryLanguage as QueryLanguage)) {
      throw new BadRequestException(
        `Unsupported query language '${body?.queryLanguage}'. Supported languages are cypher, gremlin and sql.`,
      );
    }

    const queryType = String(body?.queryType ?? '').toLowerCase();
    if (!Object.values(QueryType).includes(queryType as QueryType)) {
      throw new BadRequestException(
        `Unsupported query type '${body?.queryType}'. Supported types are ${Object.values(QueryType).join(', ')}.`,
      );
    }

    if (typeof body?.query !== 'string' || !body.query.trim()) {
      throw new BadRequestException('A graph query must be supplied as a non-empty string');
    }

    // The SQL dialect reads the graph tables directly, so it is restricted to
    // workspace administrators even though the graph dialects themselves are
    // available to every contributor.
    if (queryLanguage === QueryLanguage.SQL) {
      const role = String(req?.user?.role ?? '').toLowerCase();
      if (!SQL_ADMIN_ROLES.includes(role)) {
        throw new ForbiddenException(
          'The SQL graph dialect is restricted to workspace administrators',
        );
      }
    }

    return this.knowledgeGraphService.executeQuery({
      organizationId,
      userId: req.user.id,
      queryLanguage: queryLanguage as QueryLanguage,
      queryType: queryType as QueryType,
      query: body.query,
      parameters: body.parameters,
      timeoutMs: body.timeoutMs,
      maxResults: body.maxResults,
      useCache: body.useCache,
      explainOnly: body.explainOnly,
    });
  }

  @Get('queries')
  @Roles('admin', 'manager', 'user', 'viewer')
  @ApiOperation({ summary: 'List query history' })
  @ApiResponse({ status: 200, description: 'Query history' })
  async listQueries(
    @Request() req: any,
    @Query('limit') limit: number = 50,
    @Query('offset') offset: number = 0,
  ) {
    const organizationId = this.resolveOrganizationId(req);
    return this.knowledgeGraphService.listQueries(organizationId, limit, offset);
  }
}