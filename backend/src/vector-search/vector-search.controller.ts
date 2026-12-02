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
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { VectorSearchService } from './vector-search.service';
import { VectorIndexService } from './services/vector-index.service';
import { EmbeddingService } from './services/embedding.service';
import { SemanticSearchService } from './services/semantic-search.service';
import { HybridSearchService } from './services/hybrid-search.service';
import { VectorSearchEntity, VectorContentType } from './entities/vector-search.entity';
import { EmbeddingModelEntity, EmbeddingProvider, EmbeddingStatus } from './entities/embedding-model.entity';
import { VectorIndexEntity, IndexType, IndexStatus, IndexMetric } from './entities/vector-index.entity';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';

@ApiTags('Vector Search')
@ApiBearerAuth()
@Controller('api/v1/private/vector-search')
@UseGuards(JwtAuthGuard, RolesGuard)
export class VectorSearchController {
  constructor(
    private readonly vectorSearchService: VectorSearchService,
    private readonly vectorIndexService: VectorIndexService,
    private readonly embeddingService: EmbeddingService,
    private readonly semanticSearchService: SemanticSearchService,
    private readonly hybridSearchService: HybridSearchService,
  ) {}

  @Post('search')
  @Roles('admin', 'manager', 'user', 'viewer')
  @ApiOperation({ summary: 'Perform semantic/hybrid search' })
  @ApiResponse({ status: 200, description: 'Search results returned' })
  async search(@Request() req: any, @Body() body: any) {
    const organization_id = req.user.organization_id;
    return this.vectorSearchService.search({
      query: body.query,
      organization_id,
      userId: req.user.id,
      sessionId: body.sessionId,
      contentTypes: body.contentTypes,
      topK: body.topK,
      similarityThreshold: body.similarityThreshold,
      filters: body.filters,
      searchType: body.searchType || 'semantic',
      enableReranking: body.enableReranking !== false,
      enableQueryRewrite: body.enableQueryRewrite !== false,
      context: body.context,
    });
  }

  @Post('search/similar')
  @Roles('admin', 'manager', 'user', 'viewer')
  @ApiOperation({ summary: 'Find similar documents to a given entity' })
  @ApiResponse({ status: 200, description: 'Similar documents returned' })
  async findSimilar(
    @Request() req: any,
    @Body() body: { entity_id: string; entity_type: string; content_type: VectorContentType; topK?: number },
  ) {
    const organizationId = req.user.organization_id;
    return this.vectorSearchService.findSimilar(
      organizationId,
      body.entity_id,
      body.entity_type,
      body.content_type,
      body.topK,
    );
  }

  @Post('documents')
  @Roles('admin', 'manager', 'user')
  @ApiOperation({ summary: 'Index a single document' })
  @ApiResponse({ status: 201, description: 'Document indexed successfully' })
  async indexDocument(@Request() req: any, @Body() body: any) {
    const organizationId = req.user.organization_id;
    return this.vectorSearchService.indexDocument({
      organization_id: organizationId,
      content_type: body.content_type,
      entity_id: body.entity_id,
      entity_type: body.entity_type,
      content: body.content,
      metadata: body.metadata,
      filters: body.filters,
      custom_fields: body.custom_fields,
    });
  }

  @Post('documents/bulk')
  @Roles('admin', 'manager')
  @ApiOperation({ summary: 'Bulk index documents' })
  @ApiResponse({ status: 201, description: 'Documents indexed successfully' })
  async bulkIndexDocuments(@Request() req: any, @Body() body: { documents: any[]; batchSize?: number }) {
    const organization_id = req.user.organization_id;
    const documents = body.documents.map(d => ({ ...d, organization_id }));
    return this.vectorSearchService.bulkIndexDocuments({ documents, batchSize: body.batchSize });
  }

  @Delete('documents/:content_type/:entity_type/:entity_id')
  @Roles('admin', 'manager')
  @ApiOperation({ summary: 'Delete a document from the index' })
  @ApiResponse({ status: 200, description: 'Document deleted successfully' })
  async deleteDocument(
    @Request() req: any,
    @Param('content_type') content_type: VectorContentType,
    @Param('entity_type') entity_type: string,
    @Param('entity_id') entity_id: string,
  ) {
    const organizationId = req.user.organization_id;
    await this.vectorSearchService.deleteDocument(organizationId, entity_id, entity_type, content_type);
    return { success: true };
  }

  @Post('indexes')
  @Roles('admin', 'manager')
  @ApiOperation({ summary: 'Create a new vector index' })
  @ApiResponse({ status: 201, description: 'Index created successfully' })
  async createIndex(@Request() req: any, @Body() body: any) {
    const organizationId = req.user.organization_id;
    return this.vectorIndexService.createIndex(organizationId, {
      name: body.name,
      contentType: body.content_type,
      embeddingModelId: body.embeddingModelId,
      indexType: body.indexType,
      metric: body.metric,
      config: body.config,
      filterableFields: body.filterableFields,
      sortableFields: body.sortableFields,
      isDefault: body.isDefault,
    });
  }

  @Get('indexes')
  @Roles('admin', 'manager', 'user', 'viewer')
  @ApiOperation({ summary: 'List all vector indexes' })
  @ApiResponse({ status: 200, description: 'List of indexes' })
  async listIndexes(@Request() req: any, @Query('content_type') content_type?: string) {
    const organizationId = req.user.organization_id;
    return this.vectorIndexService.listIndexes(organizationId, content_type);
  }

  @Get('indexes/:id')
  @Roles('admin', 'manager', 'user', 'viewer')
  @ApiOperation({ summary: 'Get index details' })
  @ApiResponse({ status: 200, description: 'Index details' })
  async getIndex(@Request() req: any, @Param('id') id: string) {
    const organization_id = req.user.organization_id;
    const index = await this.vectorIndexService.listIndexes(organization_id);
    return index.find(i => i.id === id);
  }

  @Post('indexes/:id/build')
  @Roles('admin', 'manager')
  @ApiOperation({ summary: 'Build or rebuild an index' })
  @ApiResponse({ status: 200, description: 'Index build started' })
  async buildIndex(@Request() req: any, @Param('id') id: string, @Body() body: any) {
    await this.vectorIndexService.buildIndex(id, body);
    return { success: true, message: 'Index build started' };
  }

  @Post('indexes/:id/optimize')
  @Roles('admin', 'manager')
  @ApiOperation({ summary: 'Optimize an index' })
  @ApiResponse({ status: 200, description: 'Index optimized' })
  async optimizeIndex(@Request() req: any, @Param('id') id: string) {
    await this.vectorIndexService.optimizeIndex(id);
    return { success: true, message: 'Index optimized' };
  }

  @Delete('indexes/:id')
  @Roles('admin')
  @ApiOperation({ summary: 'Delete an index' })
  @ApiResponse({ status: 200, description: 'Index deleted' })
  async deleteIndex(@Request() req: any, @Param('id') id: string) {
    await this.vectorIndexService.deleteIndex(id);
    return { success: true };
  }

  @Get('indexes/:id/stats')
  @Roles('admin', 'manager', 'user', 'viewer')
  @ApiOperation({ summary: 'Get index statistics' })
  @ApiResponse({ status: 200, description: 'Index statistics' })
  async getIndexStats(@Request() req: any, @Param('id') id: string) {
    return this.vectorIndexService.getIndexStats(id);
  }

  @Post('embeddings/models')
  @Roles('admin', 'manager')
  @ApiOperation({ summary: 'Create a new embedding model configuration' })
  @ApiResponse({ status: 201, description: 'Model created' })
  async createEmbeddingModel(@Request() req: any, @Body() body: any) {
    const organizationId = req.user.organization_id;
    return this.embeddingService.createModel(organizationId, body);
  }

  @Get('embeddings/models')
  @Roles('admin', 'manager', 'user', 'viewer')
  @ApiOperation({ summary: 'List embedding models' })
  @ApiResponse({ status: 200, description: 'List of models' })
  async listEmbeddingModels(@Request() req: any) {
    const organization_id = req.user.organization_id;
    return this.embeddingService.getAvailableModels(organization_id);
  }

  @Put('embeddings/models/:id')
  @Roles('admin', 'manager')
  @ApiOperation({ summary: 'Update embedding model' })
  @ApiResponse({ status: 200, description: 'Model updated' })
  async updateEmbeddingModel(@Request() req: any, @Param('id') id: string, @Body() body: any) {
    return this.embeddingService.updateModel(id, body);
  }

  @Delete('embeddings/models/:id')
  @Roles('admin')
  @ApiOperation({ summary: 'Delete embedding model' })
  @ApiResponse({ status: 200, description: 'Model deleted' })
  async deleteEmbeddingModel(@Request() req: any, @Param('id') id: string) {
    await this.embeddingService.deleteModel(id);
    return { success: true };
  }

  @Post('embeddings/models/:id/default')
  @Roles('admin', 'manager')
  @ApiOperation({ summary: 'Set model as default' })
  @ApiResponse({ status: 200, description: 'Default model set' })
  async setDefaultEmbeddingModel(@Request() req: any, @Param('id') id: string) {
    const organizationId = req.user.organization_id;
    await this.embeddingService.setDefaultModel(organizationId, id);
    return { success: true };
  }

  @Post('embeddings/generate')
  @Roles('admin', 'manager', 'user')
  @ApiOperation({ summary: 'Generate embeddings for texts' })
  @ApiResponse({ status: 200, description: 'Embeddings generated' })
  async generateEmbeddings(@Request() req: any, @Body() body: { texts: string[]; modelId?: string }) {
    const organizationId = req.user.organization_id;
    return this.embeddingService.generateEmbeddings({
      texts: body.texts,
      modelId: body.modelId,
      organizationId,
      userId: req.user.id,
    });
  }

  @Get('embeddings/models/:id/health')
  @Roles('admin', 'manager')
  @ApiOperation({ summary: 'Check embedding model health' })
  @ApiResponse({ status: 200, description: 'Health check result' })
  async checkModelHealth(@Request() req: any, @Param('id') id: string) {
    return this.embeddingService.healthCheck(id);
  }

  @Get('suggestions')
  @Roles('admin', 'manager', 'user', 'viewer')
  @ApiOperation({ summary: 'Get search suggestions' })
  @ApiResponse({ status: 200, description: 'Search suggestions' })
  async getSuggestions(
    @Request() req: any,
    @Query('q') partialQuery: string,
    @Query('limit') limit: number = 10,
  ) {
    const organizationId = req.user.organization_id;
    return this.vectorSearchService.getSearchSuggestions(organizationId, partialQuery, limit);
  }

  @Get('popular')
  @Roles('admin', 'manager', 'user', 'viewer')
  @ApiOperation({ summary: 'Get popular searches' })
  @ApiResponse({ status: 200, description: 'Popular searches' })
  async getPopularSearches(
    @Request() req: any,
    @Query('hours') hours: number = 24,
    @Query('limit') limit: number = 20,
  ) {
    const organizationId = req.user.organization_id;
    return this.vectorSearchService.getPopularSearches(organizationId, hours, limit);
  }

  @Post('analytics/click')
  @Roles('admin', 'manager', 'user', 'viewer')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Record search result click' })
  @ApiResponse({ status: 200, description: 'Click recorded' })
  async recordClick(@Body() body: { analyticsId: string; resultIndex: number; resultId: string }) {
    await this.vectorSearchService.recordClick(body.analyticsId, body.resultIndex, body.resultId);
    return { success: true };
  }

  @Post('analytics/conversion')
  @Roles('admin', 'manager', 'user', 'viewer')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Record search conversion' })
  @ApiResponse({ status: 200, description: 'Conversion recorded' })
  async recordConversion(@Body() body: { analyticsId: string }) {
    await this.vectorSearchService.recordConversion(body.analyticsId);
    return { success: true };
  }

  @Post('analytics/feedback')
  @Roles('admin', 'manager', 'user', 'viewer')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Record search feedback' })
  @ApiResponse({ status: 200, description: 'Feedback recorded' })
  async recordFeedback(@Body() body: { analyticsId: string; feedback: Record<string, any> }) {
    await this.vectorSearchService.recordFeedback(body.analyticsId, body.feedback);
    return { success: true };
  }

  @Get('health')
  @Roles('admin', 'manager')
  @ApiOperation({ summary: 'Vector search health check' })
  @ApiResponse({ status: 200, description: 'Health status' })
  async healthCheck() {
    return this.vectorSearchService.healthCheck();
  }

  @Get('stats')
  @Roles('admin', 'manager', 'user', 'viewer')
  @ApiOperation({ summary: 'Get indexed document stats' })
  @ApiResponse({ status: 200, description: 'Document statistics' })
  async getStats(@Request() req: any, @Query('content_type') content_type?: VectorContentType) {
    const organizationId = req.user.organization_id;
    const count = await this.vectorSearchService.getIndexedCount(organizationId, content_type);
    return { organizationId, content_type, count };
  }

  @Post('reindex/:content_type')
  @Roles('admin', 'manager')
  @ApiOperation({ summary: 'Reindex all documents of a content type' })
  @ApiResponse({ status: 200, description: 'Reindex started' })
  async reindexContentType(@Request() req: any, @Param('content_type') content_type: VectorContentType) {
    const organizationId = req.user.organization_id;
    await this.vectorSearchService.reindexContentType(organizationId, content_type);
    return { success: true, message: `Reindex started for ${content_type}` };
  }
}