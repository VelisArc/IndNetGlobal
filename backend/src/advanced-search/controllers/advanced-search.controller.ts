import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  Request,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';

import { AdvancedSearchService } from '../services/advanced-search.service';
import {
  CreateSearchIndexDto,
  UpdateSearchIndexDto,
  SearchIndexQueryDto,
  ReindexDto,
  BulkIndexDto,
} from '../dto/search-index.dto';
import {
  SearchRequestDto,
  AutocompleteRequestDto,
  SimilarRequestDto,
  GeoSearchRequestDto,
  SearchSuggestionRequestDto,
  MultiSearchRequestDto,
} from '../dto/search-query.dto';
import {
  CreateSearchSuggestionDto,
  UpdateSearchSuggestionDto,
  SearchSuggestionQueryDto,
  BulkSuggestionDto,
} from '../dto/search-suggestion.dto';
import {
  CreateSearchSynonymDto,
  UpdateSearchSynonymDto,
  SearchSynonymQueryDto,
  BulkSynonymDto,
} from '../dto/search-synonym.dto';
import {
  CreateSearchRuleDto,
  UpdateSearchRuleDto,
  SearchRuleQueryDto,
  TestRuleDto,
} from '../dto/search-rule.dto';
import { SearchAnalyticsQueryDto } from '../dto/search-analytics.dto';

@ApiTags('advanced-search')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('api/v1/advanced-search')
export class AdvancedSearchController {
  constructor(private readonly advancedSearchService: AdvancedSearchService) {}

  // ==================== SEARCH INDEX ENDPOINTS ====================

  @Post('indexes')
  @ApiOperation({ summary: 'Create a new search index' })
  @ApiResponse({ status: 201, description: 'Search index created successfully' })
  async createIndex(
    @Request() req: any,
    @Body() dto: CreateSearchIndexDto,
  ) {
    return this.advancedSearchService.createSearchIndex(req.user.organization_id, req.user.id, dto);
  }

  @Get('indexes')
  @ApiOperation({ summary: 'List search indexes' })
  @ApiResponse({ status: 200, description: 'List of search indexes' })
  async getIndexes(
    @Request() req: any,
    @Query() query: SearchIndexQueryDto,
  ) {
    return this.advancedSearchService.getSearchIndexes(req.user.organization_id, query);
  }

  @Get('indexes/:id')
  @ApiOperation({ summary: 'Get search index by ID' })
  @ApiResponse({ status: 200, description: 'Search index details' })
  async getIndex(
    @Request() req: any,
    @Param('id') id: string,
  ) {
    return this.advancedSearchService.getSearchIndex(req.user.organization_id, id);
  }

  @Put('indexes/:id')
  @ApiOperation({ summary: 'Update search index' })
  @ApiResponse({ status: 200, description: 'Search index updated successfully' })
  async updateIndex(
    @Request() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateSearchIndexDto,
  ) {
    return this.advancedSearchService.updateSearchIndex(req.user.organization_id, req.user.id, id, dto);
  }

  @Delete('indexes/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete search index' })
  @ApiResponse({ status: 204, description: 'Search index deleted successfully' })
  async deleteIndex(
    @Request() req: any,
    @Param('id') id: string,
  ) {
    return this.advancedSearchService.deleteSearchIndex(req.user.organization_id, req.user.id, id);
  }

  @Post('indexes/:id/reindex')
  @ApiOperation({ summary: 'Reindex search index' })
  @ApiResponse({ status: 202, description: 'Reindex started' })
  async reindex(
    @Request() req: any,
    @Param('id') id: string,
    @Body() dto: ReindexDto,
  ) {
    return this.advancedSearchService.reindex(req.user.organization_id, req.user.id, id, dto);
  }

  @Post('indexes/:id/bulk-index')
  @ApiOperation({ summary: 'Bulk index documents' })
  @ApiResponse({ status: 202, description: 'Documents indexed' })
  async bulkIndex(
    @Request() req: any,
    @Param('id') id: string,
    @Body() dto: BulkIndexDto,
  ) {
    return this.advancedSearchService.bulkIndex(req.user.organization_id, req.user.id, id, dto);
  }

  // ==================== SEARCH ENDPOINTS ====================

  @Post('search')
  @ApiOperation({ summary: 'Execute search query' })
  @ApiResponse({ status: 200, description: 'Search results' })
  async search(
    @Request() req: any,
    @Body() dto: SearchRequestDto,
  ) {
    return this.advancedSearchService.search(req.user.organization_id, req.user.id, dto);
  }

  @Post('autocomplete')
  @ApiOperation({ summary: 'Get autocomplete suggestions' })
  @ApiResponse({ status: 200, description: 'Autocomplete suggestions' })
  async autocomplete(
    @Request() req: any,
    @Body() dto: AutocompleteRequestDto,
  ) {
    return this.advancedSearchService.autocomplete(req.user.organization_id, dto);
  }

  @Post('similar')
  @ApiOperation({ summary: 'Find similar documents' })
  @ApiResponse({ status: 200, description: 'Similar documents' })
  async similar(
    @Request() req: any,
    @Body() dto: SimilarRequestDto,
  ) {
    return this.advancedSearchService.similar(req.user.organization_id, dto);
  }

  @Post('geo-search')
  @ApiOperation({ summary: 'Execute geo search' })
  @ApiResponse({ status: 200, description: 'Geo search results' })
  async geoSearch(
    @Request() req: any,
    @Body() dto: GeoSearchRequestDto,
  ) {
    return this.advancedSearchService.geoSearch(req.user.organization_id, dto);
  }

  @Post('suggestions')
  @ApiOperation({ summary: 'Get search suggestions' })
  @ApiResponse({ status: 200, description: 'Search suggestions' })
  async getSuggestions(
    @Request() req: any,
    @Body() dto: SearchSuggestionRequestDto,
  ) {
    return this.advancedSearchService.getSuggestions(req.user.organization_id, dto);
  }

  @Post('multi-search')
  @ApiOperation({ summary: 'Execute multiple search queries' })
  @ApiResponse({ status: 200, description: 'Multiple search results' })
  async multiSearch(
    @Request() req: any,
    @Body() dto: MultiSearchRequestDto,
  ) {
    return this.advancedSearchService.multiSearch(req.user.organization_id, req.user.id, dto);
  }

  // ==================== SUGGESTION MANAGEMENT ====================

  @Post('suggestions/manage')
  @ApiOperation({ summary: 'Create search suggestion' })
  @ApiResponse({ status: 201, description: 'Suggestion created' })
  async createSuggestion(
    @Request() req: any,
    @Body() dto: CreateSearchSuggestionDto,
  ) {
    return this.advancedSearchService.createSuggestion(req.user.organization_id, req.user.id, dto);
  }

  @Put('suggestions/manage/:id')
  @ApiOperation({ summary: 'Update search suggestion' })
  @ApiResponse({ status: 200, description: 'Suggestion updated' })
  async updateSuggestion(
    @Request() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateSearchSuggestionDto,
  ) {
    return this.advancedSearchService.updateSuggestion(req.user.organization_id, req.user.id, id, dto);
  }

  @Get('suggestions/manage')
  @ApiOperation({ summary: 'List search suggestions' })
  @ApiResponse({ status: 200, description: 'List of suggestions' })
  async getSuggestionsList(
    @Request() req: any,
    @Query() query: SearchSuggestionQueryDto,
  ) {
    return this.advancedSearchService.getSuggestionsList(req.user.organization_id, query);
  }

  @Post('suggestions/manage/bulk')
  @ApiOperation({ summary: 'Bulk create suggestions' })
  @ApiResponse({ status: 201, description: 'Suggestions created' })
  async bulkCreateSuggestions(
    @Request() req: any,
    @Body() dto: BulkSuggestionDto,
  ) {
    return this.advancedSearchService.bulkCreateSuggestions(req.user.organization_id, req.user.id, dto);
  }

  // ==================== SYNONYM MANAGEMENT ====================

  @Post('synonyms')
  @ApiOperation({ summary: 'Create search synonym' })
  @ApiResponse({ status: 201, description: 'Synonym created' })
  async createSynonym(
    @Request() req: any,
    @Body() dto: CreateSearchSynonymDto,
  ) {
    return this.advancedSearchService.createSynonym(req.user.organization_id, req.user.id, dto);
  }

  @Put('synonyms/:id')
  @ApiOperation({ summary: 'Update search synonym' })
  @ApiResponse({ status: 200, description: 'Synonym updated' })
  async updateSynonym(
    @Request() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateSearchSynonymDto,
  ) {
    return this.advancedSearchService.updateSynonym(req.user.organization_id, req.user.id, id, dto);
  }

  @Get('synonyms')
  @ApiOperation({ summary: 'List search synonyms' })
  @ApiResponse({ status: 200, description: 'List of synonyms' })
  async getSynonyms(
    @Request() req: any,
    @Query() query: SearchSynonymQueryDto,
  ) {
    return this.advancedSearchService.getSynonyms(req.user.organization_id, query);
  }

  @Delete('synonyms/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete search synonym' })
  @ApiResponse({ status: 204, description: 'Synonym deleted' })
  async deleteSynonym(
    @Request() req: any,
    @Param('id') id: string,
  ) {
    return this.advancedSearchService.deleteSynonym(req.user.organization_id, req.user.id, id);
  }

  @Post('synonyms/bulk')
  @ApiOperation({ summary: 'Bulk create synonyms' })
  @ApiResponse({ status: 201, description: 'Synonyms created' })
  async bulkCreateSynonyms(
    @Request() req: any,
    @Body() dto: BulkSynonymDto,
  ) {
    return this.advancedSearchService.bulkCreateSynonyms(req.user.organization_id, req.user.id, dto);
  }

  // ==================== RULE MANAGEMENT ====================

  @Post('rules')
  @ApiOperation({ summary: 'Create search rule' })
  @ApiResponse({ status: 201, description: 'Rule created' })
  async createRule(
    @Request() req: any,
    @Body() dto: CreateSearchRuleDto,
  ) {
    return this.advancedSearchService.createRule(req.user.organization_id, req.user.id, dto);
  }

  @Put('rules/:id')
  @ApiOperation({ summary: 'Update search rule' })
  @ApiResponse({ status: 200, description: 'Rule updated' })
  async updateRule(
    @Request() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateSearchRuleDto,
  ) {
    return this.advancedSearchService.updateRule(req.user.organization_id, req.user.id, id, dto);
  }

  @Get('rules')
  @ApiOperation({ summary: 'List search rules' })
  @ApiResponse({ status: 200, description: 'List of rules' })
  async getRules(
    @Request() req: any,
    @Query() query: SearchRuleQueryDto,
  ) {
    return this.advancedSearchService.getRules(req.user.organization_id, query);
  }

  @Delete('rules/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete search rule' })
  @ApiResponse({ status: 204, description: 'Rule deleted' })
  async deleteRule(
    @Request() req: any,
    @Param('id') id: string,
  ) {
    return this.advancedSearchService.deleteRule(req.user.organization_id, req.user.id, id);
  }

  @Post('rules/test')
  @ApiOperation({ summary: 'Test search rule' })
  @ApiResponse({ status: 200, description: 'Rule test result' })
  async testRule(
    @Request() req: any,
    @Body() dto: TestRuleDto,
  ) {
    return this.advancedSearchService.testRule(req.user.organization_id, dto);
  }

  // ==================== ANALYTICS ENDPOINTS ====================

  @Get('analytics')
  @ApiOperation({ summary: 'Get search analytics' })
  @ApiResponse({ status: 200, description: 'Search analytics data' })
  async getAnalytics(
    @Request() req: any,
    @Query() query: SearchAnalyticsQueryDto,
  ) {
    return this.advancedSearchService.getAnalytics(req.user.organization_id, query);
  }

  @Get('analytics/popular-queries')
  @ApiOperation({ summary: 'Get popular search queries' })
  @ApiResponse({ status: 200, description: 'Popular queries' })
  async getPopularQueries(
    @Request() req: any,
    @Query('indexId') indexId?: string,
    @Query('limit') limit?: number,
  ) {
    return this.advancedSearchService.getPopularQueries(req.user.organization_id, indexId, limit || 10);
  }

  @Get('analytics/no-results')
  @ApiOperation({ summary: 'Get queries with no results' })
  @ApiResponse({ status: 200, description: 'No results queries' })
  async getNoResultsQueries(
    @Request() req: any,
    @Query('indexId') indexId?: string,
    @Query('limit') limit?: number,
  ) {
    return this.advancedSearchService.getNoResultsQueries(req.user.organization_id, indexId, limit || 10);
  }

  @Get('analytics/performance')
  @ApiOperation({ summary: 'Get search performance metrics' })
  @ApiResponse({ status: 200, description: 'Performance metrics' })
  async getPerformance(
    @Request() req: any,
    @Query('indexId') indexId?: string,
  ) {
    return this.advancedSearchService.getSearchPerformance(req.user.organization_id, indexId);
  }
}
