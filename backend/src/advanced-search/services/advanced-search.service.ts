import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, In, Between, Like, ILike } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ConfigService } from '@nestjs/config';

import {
  SearchIndex,
  SearchIndexType,
  SearchIndexStatus,
  SearchEngine,
} from '../entities/search-index.entity';
import {
  SearchQuery,
  SearchQueryType,
  SearchQueryStatus,
} from '../entities/search-query.entity';
import {
  SearchAnalytics,
  AnalyticsPeriod,
  AnalyticsMetricType,
} from '../entities/search-analytics.entity';
import {
  SearchSuggestion,
  SuggestionType,
  SuggestionSource,
} from '../entities/search-suggestion.entity';
import { SearchSynonym, SynonymType } from '../entities/search-synonym.entity';
import {
  SearchRule,
  SearchRuleType,
  SearchRuleConditionType,
  SearchRuleActionType,
} from '../entities/search-rule.entity';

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
  RuleTestResultDto,
} from '../dto/search-rule.dto';
import { SearchAnalyticsQueryDto } from '../dto/search-analytics.dto';

import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { AuditService } from '../../audit/audit.service';
import { CacheService } from '../../cache/cache.service';
import { AiMlService } from '../../ai-ml/ai-ml.service';
import { DocumentService } from '../../document/document.service';
import { ElasticsearchAdapterService } from './elasticsearch-adapter.service';
import { MeilisearchAdapterService } from './meilisearch-adapter.service';
import { TypesenseAdapterService } from './typesense-adapter.service';
import { OpenSearchAdapterService } from './opensearch-adapter.service';
import { PostgresFtsAdapterService } from './postgres-fts-adapter.service';
import { SearchAdapterRequest, SearchEngineAdapter, SearchResult } from '../interfaces/search-engine-adapter.interface';

@Injectable()
export class AdvancedSearchService {
  private readonly logger = new Logger(AdvancedSearchService.name);
  private readonly engineAdapters: Map<SearchEngine, SearchEngineAdapter> = new Map();

  constructor(
    @InjectRepository(SearchIndex)
    private readonly searchIndexRepository: Repository<SearchIndex>,
    @InjectRepository(SearchQuery)
    private readonly searchQueryRepository: Repository<SearchQuery>,
    @InjectRepository(SearchAnalytics)
    private readonly searchAnalyticsRepository: Repository<SearchAnalytics>,
    @InjectRepository(SearchSuggestion)
    private readonly searchSuggestionRepository: Repository<SearchSuggestion>,
    @InjectRepository(SearchSynonym)
    private readonly searchSynonymRepository: Repository<SearchSynonym>,
    @InjectRepository(SearchRule)
    private readonly searchRuleRepository: Repository<SearchRule>,
    @InjectRepository(Organization)
    private readonly organizationRepository: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly dataSource: DataSource,
    private readonly eventEmitter: EventEmitter2,
    private readonly configService: ConfigService,
    private readonly auditService: AuditService,
    private readonly cacheService: CacheService,
    @Inject(forwardRef(() => AiMlService))
    private readonly aiMlService: AiMlService,
    @Inject(forwardRef(() => DocumentService))
    private readonly documentService: DocumentService,
    private readonly elasticsearchAdapter: ElasticsearchAdapterService,
    private readonly meilisearchAdapter: MeilisearchAdapterService,
    private readonly typesenseAdapter: TypesenseAdapterService,
    private readonly opensearchAdapter: OpenSearchAdapterService,
    private readonly postgresFtsAdapter: PostgresFtsAdapterService,
  ) {
    this.initializeEngineAdapters();
  }

  private initializeEngineAdapters(): void {
    this.engineAdapters.set(SearchEngine.POSTGRESQL_FTS, this.postgresFtsAdapter);
    this.engineAdapters.set(SearchEngine.ELASTICSEARCH, this.elasticsearchAdapter);
    this.engineAdapters.set(SearchEngine.MEILISEARCH, this.meilisearchAdapter);
    this.engineAdapters.set(SearchEngine.TYPESENSE, this.typesenseAdapter);
    this.engineAdapters.set(SearchEngine.OPENSEARCH, this.opensearchAdapter);
  }

  private getAdapter(engine: SearchEngine): SearchEngineAdapter {
    const adapter = this.engineAdapters.get(engine);
    if (!adapter) {
      throw new BadRequestException(`Search engine ${engine} not supported`);
    }
    return adapter;
  }

  // ==================== SEARCH INDEX METHODS ====================

  async createSearchIndex(
    organizationId: string,
    userId: string,
    dto: CreateSearchIndexDto,
  ): Promise<SearchIndex> {
    const organization = await this.organizationRepository.findOneByOrFail({ id: organizationId });
    const user = await this.userRepository.findOneByOrFail({ id: userId });

    const existingIndex = await this.searchIndexRepository.findOne({
      where: { organizationId, name: dto.name },
    });
    if (existingIndex) {
      throw new BadRequestException('Search index with this name already exists');
    }

    const index = this.searchIndexRepository.create({
      ...dto,
      organization,
      createdBy: user,
      updatedBy: user,
      status: SearchIndexStatus.BUILDING,
    });

    const savedIndex = await this.searchIndexRepository.save(index);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'SEARCH_INDEX_CREATED',
      resource_type: 'search_index',
      resource_id: savedIndex.id,
      metadata: { name: savedIndex.name, type: savedIndex.type, engine: savedIndex.engine },
    });

    // Initialize index asynchronously
    this.initializeIndex(savedIndex.id).catch(err =>
      this.logger.error(`Failed to initialize index ${savedIndex.id}`, err),
    );

    return savedIndex;
  }

  private async initializeIndex(indexId: string): Promise<void> {
    const index = await this.searchIndexRepository.findOneByOrFail({ id: indexId });
    const adapter = this.getAdapter(index.engine);

    try {
      await adapter.updateSettings(index, index.settings || {});
      index.status = SearchIndexStatus.ACTIVE;
      await this.searchIndexRepository.save(index);

      this.eventEmitter.emit('search.index.initialized', { indexId, engine: index.engine });
    } catch (error) {
      index.status = SearchIndexStatus.ERROR;
      index.lastError = { message: error.message, stack: error.stack };
      await this.searchIndexRepository.save(index);
      throw error;
    }
  }

  async updateSearchIndex(
    organizationId: string,
    userId: string,
    indexId: string,
    dto: UpdateSearchIndexDto,
  ): Promise<SearchIndex> {
    const index = await this.searchIndexRepository.findOne({
      where: { id: indexId, organizationId },
    });

    if (!index) {
      throw new NotFoundException('Search index not found');
    }

    const user = await this.userRepository.findOneByOrFail({ id: userId });

    Object.assign(index, dto, { updatedBy: user });
    const savedIndex = await this.searchIndexRepository.save(index);

    // Apply settings changes if engine settings changed
    if (dto.settings || dto.mapping || dto.analysisConfig) {
      const adapter = this.getAdapter(index.engine);
      try {
        index.status = SearchIndexStatus.UPDATING;
        await this.searchIndexRepository.save(index);

        await adapter.updateSettings(savedIndex, savedIndex.settings || {});
        savedIndex.status = SearchIndexStatus.ACTIVE;
        await this.searchIndexRepository.save(savedIndex);
      } catch (error) {
        savedIndex.status = SearchIndexStatus.ERROR;
        savedIndex.lastError = { message: error.message, stack: error.stack };
        await this.searchIndexRepository.save(savedIndex);
        throw error;
      }
    }

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'SEARCH_INDEX_UPDATED',
      resource_type: 'search_index',
      resource_id: indexId,
      metadata: { changes: Object.keys(dto) },
    });

    return savedIndex;
  }

  async getSearchIndex(organizationId: string, indexId: string): Promise<SearchIndex> {
    const index = await this.searchIndexRepository.findOne({
      where: { id: indexId, organizationId },
      relations: ['organization', 'createdBy', 'updatedBy'],
    });

    if (!index) {
      throw new NotFoundException('Search index not found');
    }

    return index;
  }

  async getSearchIndexes(organizationId: string, query: SearchIndexQueryDto): Promise<{ data: SearchIndex[]; total: number }> {
    const qb = this.searchIndexRepository
      .createQueryBuilder('index')
      .leftJoinAndSelect('index.organization', 'organization')
      .leftJoinAndSelect('index.createdBy', 'createdBy')
      .leftJoinAndSelect('index.updatedBy', 'updatedBy')
      .where('index.organizationId = :organizationId', { organizationId });

    if (query.search) {
      qb.andWhere('(index.name ILIKE :search OR index.description ILIKE :search)', {
        search: `%${query.search}%`,
      });
    }

    if (query.type) {
      qb.andWhere('index.type = :type', { type: query.type });
    }

    if (query.engine) {
      qb.andWhere('index.engine = :engine', { engine: query.engine });
    }

    if (query.status) {
      qb.andWhere('index.status = :status', { status: query.status });
    }

    if (query.isRealtime !== undefined) {
      qb.andWhere('index.isRealtime = :isRealtime', { isRealtime: query.isRealtime });
    }

    if (query.createdById) {
      qb.andWhere('index.createdById = :createdById', { createdById: query.createdById });
    }

    const total = await qb.getCount();

    qb.orderBy(`index.${query.sortBy || 'createdAt'}`, query.sortOrder || 'DESC')
      .skip((query.page - 1) * query.limit)
      .take(query.limit);

    const data = await qb.getMany();

    return { data, total };
  }

  async deleteSearchIndex(organizationId: string, userId: string, indexId: string): Promise<void> {
    const index = await this.searchIndexRepository.findOne({
      where: { id: indexId, organizationId },
    });

    if (!index) {
      throw new NotFoundException('Search index not found');
    }

    await this.searchIndexRepository.remove(index);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'SEARCH_INDEX_DELETED',
      resource_type: 'search_index',
      resource_id: indexId,
    });

    this.eventEmitter.emit('search.index.deleted', { indexId, organizationId });
  }

  async reindex(organizationId: string, userId: string, indexId: string, dto: ReindexDto): Promise<void> {
    const index = await this.searchIndexRepository.findOne({
      where: { id: indexId, organizationId },
    });

    if (!index) {
      throw new NotFoundException('Search index not found');
    }

    if (index.status === SearchIndexStatus.BUILDING || index.status === SearchIndexStatus.UPDATING) {
      throw new BadRequestException('Index is already being built or updated');
    }

    index.status = SearchIndexStatus.BUILDING;
    await this.searchIndexRepository.save(index);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'SEARCH_INDEX_REINDEX_STARTED',
      resource_type: 'search_index',
      resource_id: indexId,
      metadata: { fullReindex: dto.fullReindex },
    });

    this.performReindex(index, dto).catch(err => {
      this.logger.error(`Reindex failed for index ${indexId}`, err);
      index.status = SearchIndexStatus.ERROR;
      index.lastError = { message: err.message, stack: err.stack };
      this.searchIndexRepository.save(index);
    });
  }

  private async performReindex(index: SearchIndex, dto: ReindexDto): Promise<void> {
    const adapter = this.getAdapter(index.engine);

    try {
      if (dto.fullReindex) {
        // Full reindex - delete all and reindex
        await this.deleteAllDocuments(index);
        await this.indexAllDocuments(index);
      } else if (dto.documentIds && dto.documentIds.length > 0) {
        // Partial reindex specific documents
        await this.indexDocuments(index, dto.documentIds);
      } else if (dto.filters) {
        // Reindex documents matching filters
        await this.indexDocumentsByFilter(index, dto.filters);
      }

      index.status = SearchIndexStatus.ACTIVE;
      index.lastSyncedAt = new Date();
      await this.searchIndexRepository.save(index);

      this.eventEmitter.emit('search.index.reindexed', { indexId: index.id });
    } catch (error) {
      index.status = SearchIndexStatus.ERROR;
      index.lastError = { message: error.message, stack: error.stack };
      await this.searchIndexRepository.save(index);
      throw error;
    }
  }

  async bulkIndex(organizationId: string, userId: string, indexId: string, dto: BulkIndexDto): Promise<void> {
    const index = await this.searchIndexRepository.findOne({
      where: { id: indexId, organizationId },
    });

    if (!index) {
      throw new NotFoundException('Search index not found');
    }

    const adapter = this.getAdapter(index.engine);
    await adapter.indexDocuments(index, dto.documents);

    index.documentCount += dto.documents.length;
    await this.searchIndexRepository.save(index);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'SEARCH_INDEX_BULK_INDEXED',
      resource_type: 'search_index',
      resource_id: indexId,
      metadata: { count: dto.documents.length },
    });
  }

  private async deleteAllDocuments(index: SearchIndex): Promise<void> {
    const adapter = this.getAdapter(index.engine);
    // Implementation depends on engine
    this.logger.log(`Deleting all documents for index ${index.id}`);
  }

  private async indexAllDocuments(index: SearchIndex): Promise<void> {
    this.logger.log(`Indexing all documents for index ${index.id}`);
    // Implementation would fetch from source systems based on index.type
  }

  private async indexDocuments(index: SearchIndex, documentIds: string[]): Promise<void> {
    this.logger.log(`Indexing ${documentIds.length} documents for index ${index.id}`);
  }

  private async indexDocumentsByFilter(index: SearchIndex, filters: Record<string, any>): Promise<void> {
    this.logger.log(`Indexing documents by filter for index ${index.id}`);
  }

  // ==================== SEARCH METHODS ====================

  async search(organizationId: string, userId: string | null, request: SearchRequestDto): Promise<SearchResult> {
    const startTime = Date.now();

    // Apply rules before search
    let modifiedRequest = await this.applyRules(organizationId, request);

    // Determine index to search
    let index: SearchIndex;
    if (modifiedRequest.indexId) {
      index = await this.searchIndexRepository.findOne({
        where: { id: modifiedRequest.indexId, organizationId },
      });
      if (!index) {
        throw new NotFoundException('Search index not found');
      }
    } else {
      // Use default index for organization
      index = await this.searchIndexRepository.findOne({
        where: { organizationId, status: SearchIndexStatus.ACTIVE, isRealtime: true },
        order: { priority: 'DESC' },
      });
      if (!index) {
        throw new NotFoundException('No active search index found');
      }
    }

    // Check cache
    const cacheKey = this.generateCacheKey(organizationId, index.id, modifiedRequest);
    if (modifiedRequest.useCache !== false) {
      const cached = await this.cacheService.get<SearchResult>(cacheKey);
      if (cached) {
        return { ...cached, tookMs: Date.now() - startTime };
      }
    }

    // Execute search
    const adapter = this.getAdapter(index.engine);
    let result: SearchResult;

    try {
      result = await adapter.search(index, this.toAdapterRequest(modifiedRequest));
    } catch (error) {
      this.logger.error('Search failed', error);
      throw new BadRequestException(`Search failed: ${error.message}`);
    }

    // Apply rules after search (for result manipulation)
    result = await this.applyPostSearchRules(organizationId, modifiedRequest, result);

    // Cache result
    if (modifiedRequest.useCache !== false) {
      await this.cacheService.set(cacheKey, result, 300); // 5 minutes
    }

    // Log query for analytics
    this.logQuery(organizationId, userId, index, modifiedRequest, result, Date.now() - startTime);

    return result;
  }

  async autocomplete(organizationId: string, request: AutocompleteRequestDto): Promise<string[]> {
    const index = request.indexId
      ? await this.searchIndexRepository.findOne({ where: { id: request.indexId, organizationId } })
      : await this.searchIndexRepository.findOne({
          where: { organizationId, status: SearchIndexStatus.ACTIVE, type: SearchIndexType.PRODUCTS },
        });

    if (!index) {
      return [];
    }

    const cacheKey = `autocomplete:${organizationId}:${index.id}:${request.q}:${request.limit}`;
    const cached = await this.cacheService.get<string[]>(cacheKey);
    if (cached) {
      return cached;
    }

    const suggestions = await this.getAutocompleteSuggestions(index, request.q, request.limit || 10, request.filters);
    await this.cacheService.set(cacheKey, suggestions, 600); // 10 minutes

    return suggestions;
  }

  private toAdapterRequest(request: SearchRequestDto): SearchAdapterRequest {
    const filters: Record<string, any> = {};
    if (Array.isArray(request.filters)) {
      for (const filter of request.filters) {
        if (filter.operator === 'in' && Array.isArray(filter.value)) {
          filters[filter.field] = filter.value;
        } else if (['gt', 'gte', 'lt', 'lte', 'range'].includes(filter.operator)) {
          filters[filter.field] = typeof filter.value === 'object' && filter.value !== null
            ? filter.value
            : { [filter.operator]: filter.value };
        } else {
          filters[filter.field] = filter.value;
        }
      }
    } else if (request.filters) {
      Object.assign(filters, request.filters);
    }

    const facets = Array.isArray(request.facets)
      ? Object.fromEntries(request.facets.map(facet => [facet.field, { size: facet.size, subFacets: facet.subFacets }]))
      : request.facets || {};
    return {
      q: request.q,
      type: request.type,
      vector: request.vector,
      filters,
      facets,
      sort: request.sort?.map(item => ({ field: item.field, order: item.order })),
      page: request.page,
      limit: request.limit,
      highlight: Boolean(request.highlight),
      searchFields: request.searchFields || request.searchableAttributes,
      attributesToHighlight: request.attributesToHighlight || request.highlight?.fields,
      attributesToRetrieve: request.attributesToRetrieve,
      useCache: request.useCache,
      indexId: request.indexId,
      typoTolerance: request.typoTolerance,
      context: request.context,
    };
  }

  async similar(organizationId: string, request: SimilarRequestDto): Promise<any[]> {
    const index = request.indexId
      ? await this.searchIndexRepository.findOne({ where: { id: request.indexId, organizationId } })
      : await this.searchIndexRepository.findOne({
          where: { organizationId, status: SearchIndexStatus.ACTIVE },
        });

    if (!index) {
      throw new NotFoundException('Search index not found');
    }

    // Use vector search or more-like-this query
    const adapter = this.getAdapter(index.engine);
    // Implementation would use engine-specific similar document search
    return [];
  }

  async geoSearch(organizationId: string, request: GeoSearchRequestDto): Promise<any[]> {
    const index = request.indexId
      ? await this.searchIndexRepository.findOne({ where: { id: request.indexId, organizationId } })
      : await this.searchIndexRepository.findOne({
          where: { organizationId, status: SearchIndexStatus.ACTIVE, type: SearchIndexType.CUSTOM },
        });

    if (!index) {
      throw new NotFoundException('Search index not found');
    }

    // Implementation would use geo-distance queries
    return [];
  }

  async getSuggestions(organizationId: string, request: SearchSuggestionRequestDto): Promise<SearchSuggestion[]> {
    const qb = this.searchSuggestionRepository
      .createQueryBuilder('suggestion')
      .where('suggestion.organizationId = :organizationId', { organizationId })
      .andWhere('suggestion.isActive = true')
      .andWhere('(suggestion.expiresAt IS NULL OR suggestion.expiresAt > :now)', { now: new Date() });

    if (request.indexId) {
      qb.andWhere('suggestion.indexId = :indexId', { indexId: request.indexId });
    }

    if (request.types && request.types.length > 0) {
      qb.andWhere('suggestion.type IN (:...types)', { types: request.types });
    }

    // Text search on suggestions
    if (request.q) {
      qb.andWhere('suggestion.text ILIKE :q', { q: `${request.q}%` });
    }

    qb.orderBy('suggestion.score', 'DESC')
      .addOrderBy('suggestion.frequency', 'DESC')
      .take(request.limit || 10);

    return qb.getMany();
  }

  async multiSearch(organizationId: string, userId: string | null, request: MultiSearchRequestDto): Promise<SearchResult[]> {
    const results = await Promise.all(
      request.searches.map(search => this.search(organizationId, userId, search)),
    );
    return results;
  }

  // ==================== SUGGESTION MANAGEMENT ====================

  async createSuggestion(
    organizationId: string,
    userId: string,
    dto: CreateSearchSuggestionDto,
  ): Promise<SearchSuggestion> {
    const organization = await this.organizationRepository.findOneByOrFail({ id: organizationId });
    const user = await this.userRepository.findOneByOrFail({ id: userId });

    let index: SearchIndex | null = null;
    if (dto.indexId) {
      index = await this.searchIndexRepository.findOne({
        where: { id: dto.indexId, organizationId },
      });
      if (!index) {
        throw new NotFoundException('Search index not found');
      }
    }

    const suggestion = this.searchSuggestionRepository.create({
      ...dto,
      organization,
      index,
      createdBy: user,
      updatedBy: user,
    });

    const savedSuggestion = await this.searchSuggestionRepository.save(suggestion);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'SEARCH_SUGGESTION_CREATED',
      resource_type: 'search_suggestion',
      resource_id: savedSuggestion.id,
    });

    return savedSuggestion;
  }

  async updateSuggestion(
    organizationId: string,
    userId: string,
    suggestionId: string,
    dto: UpdateSearchSuggestionDto,
  ): Promise<SearchSuggestion> {
    const suggestion = await this.searchSuggestionRepository.findOne({
      where: { id: suggestionId, organizationId },
    });

    if (!suggestion) {
      throw new NotFoundException('Suggestion not found');
    }

    const user = await this.userRepository.findOneByOrFail({ id: userId });
    Object.assign(suggestion, dto, { updatedBy: user });

    const savedSuggestion = await this.searchSuggestionRepository.save(suggestion);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'SEARCH_SUGGESTION_UPDATED',
      resource_type: 'search_suggestion',
      resource_id: suggestionId,
    });

    return savedSuggestion;
  }

  async getSuggestionsList(organizationId: string, query: SearchSuggestionQueryDto): Promise<{ data: SearchSuggestion[]; total: number }> {
    const qb = this.searchSuggestionRepository
      .createQueryBuilder('suggestion')
      .leftJoinAndSelect('suggestion.index', 'index')
      .leftJoinAndSelect('suggestion.createdBy', 'createdBy')
      .leftJoinAndSelect('suggestion.updatedBy', 'updatedBy')
      .where('suggestion.organizationId = :organizationId', { organizationId });

    if (query.search) {
      qb.andWhere('(suggestion.text ILIKE :search OR suggestion.displayText ILIKE :search)', {
        search: `%${query.search}%`,
      });
    }

    if (query.type) {
      qb.andWhere('suggestion.type = :type', { type: query.type });
    }

    if (query.source) {
      qb.andWhere('suggestion.source = :source', { source: query.source });
    }

    if (query.indexId) {
      qb.andWhere('suggestion.indexId = :indexId', { indexId: query.indexId });
    }

    if (query.isActive !== undefined) {
      qb.andWhere('suggestion.isActive = :isActive', { isActive: query.isActive });
    }

    const total = await qb.getCount();

    qb.orderBy(`suggestion.${query.sortBy || 'score'}`, query.sortOrder || 'DESC')
      .skip((query.page - 1) * query.limit)
      .take(query.limit);

    const data = await qb.getMany();

    return { data, total };
  }

  async bulkCreateSuggestions(
    organizationId: string,
    userId: string,
    dto: BulkSuggestionDto,
  ): Promise<SearchSuggestion[]> {
    const suggestions = await Promise.all(
      dto.suggestions.map(s => this.createSuggestion(organizationId, userId, s)),
    );

    if (dto.replaceExisting) {
      // Delete old suggestions of same type
      const types = [...new Set(dto.suggestions.map(s => s.type))];
      await this.searchSuggestionRepository.delete({
        organizationId,
        type: In(types),
        source: SuggestionSource.MANUAL,
      });
    }

    return suggestions;
  }

  // ==================== SYNONYM MANAGEMENT ====================

  async createSynonym(
    organizationId: string,
    userId: string,
    dto: CreateSearchSynonymDto,
  ): Promise<SearchSynonym> {
    const organization = await this.organizationRepository.findOneByOrFail({ id: organizationId });
    const user = await this.userRepository.findOneByOrFail({ id: userId });

    let index: SearchIndex | null = null;
    if (dto.indexId) {
      index = await this.searchIndexRepository.findOne({
        where: { id: dto.indexId, organizationId },
      });
      if (!index) {
        throw new NotFoundException('Search index not found');
      }
    }

    const synonym = this.searchSynonymRepository.create({
      ...dto,
      organization,
      index,
      createdBy: user,
      updatedBy: user,
    });

    const savedSynonym = await this.searchSynonymRepository.save(synonym);

    // Apply to search engine
    await this.applySynonymToEngine(savedSynonym);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'SEARCH_SYNONYM_CREATED',
      resource_type: 'search_synonym',
      resource_id: savedSynonym.id,
    });

    return savedSynonym;
  }

  async updateSynonym(
    organizationId: string,
    userId: string,
    synonymId: string,
    dto: UpdateSearchSynonymDto,
  ): Promise<SearchSynonym> {
    const synonym = await this.searchSynonymRepository.findOne({
      where: { id: synonymId, organizationId },
    });

    if (!synonym) {
      throw new NotFoundException('Synonym not found');
    }

    const user = await this.userRepository.findOneByOrFail({ id: userId });
    const oldInput = synonym.input;
    Object.assign(synonym, dto, { updatedBy: user });

    const savedSynonym = await this.searchSynonymRepository.save(synonym);

    // Update in search engine
    await this.removeSynonymFromEngine(synonym, oldInput);
    await this.applySynonymToEngine(savedSynonym);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'SEARCH_SYNONYM_UPDATED',
      resource_type: 'search_synonym',
      resource_id: synonymId,
    });

    return savedSynonym;
  }

  async getSynonyms(organizationId: string, query: SearchSynonymQueryDto): Promise<{ data: SearchSynonym[]; total: number }> {
    const qb = this.searchSynonymRepository
      .createQueryBuilder('synonym')
      .leftJoinAndSelect('synonym.index', 'index')
      .leftJoinAndSelect('synonym.createdBy', 'createdBy')
      .leftJoinAndSelect('synonym.updatedBy', 'updatedBy')
      .where('synonym.organizationId = :organizationId', { organizationId });

    if (query.search) {
      qb.andWhere('synonym.input ILIKE :search', { search: `%${query.search}%` });
    }

    if (query.type) {
      qb.andWhere('synonym.type = :type', { type: query.type });
    }

    if (query.indexId) {
      qb.andWhere('synonym.indexId = :indexId', { indexId: query.indexId });
    }

    if (query.isActive !== undefined) {
      qb.andWhere('synonym.isActive = :isActive', { isActive: query.isActive });
    }

    const total = await qb.getCount();

    qb.orderBy(`synonym.${query.sortBy || 'createdAt'}`, query.sortOrder || 'DESC')
      .skip((query.page - 1) * query.limit)
      .take(query.limit);

    const data = await qb.getMany();

    return { data, total };
  }

  async deleteSynonym(organizationId: string, userId: string, synonymId: string): Promise<void> {
    const synonym = await this.searchSynonymRepository.findOne({
      where: { id: synonymId, organizationId },
    });

    if (!synonym) {
      throw new NotFoundException('Synonym not found');
    }

    await this.removeSynonymFromEngine(synonym, synonym.input);
    await this.searchSynonymRepository.remove(synonym);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'SEARCH_SYNONYM_DELETED',
      resource_type: 'search_synonym',
      resource_id: synonymId,
    });
  }

  async bulkCreateSynonyms(
    organizationId: string,
    userId: string,
    dto: BulkSynonymDto,
  ): Promise<SearchSynonym[]> {
    const synonyms = await Promise.all(
      dto.synonyms.map(s => this.createSynonym(organizationId, userId, s)),
    );

    if (dto.replaceExisting) {
      await this.searchSynonymRepository.delete({ organizationId });
    }

    return synonyms;
  }

  private async applySynonymToEngine(synonym: SearchSynonym): Promise<void> {
    if (!synonym.indexId || !synonym.isActive) return;

    const index = await this.searchIndexRepository.findOneBy({ id: synonym.indexId });
    if (!index) return;

    const adapter = this.getAdapter(index.engine);
    // Engine-specific synonym application
    this.logger.log(`Applying synonym ${synonym.input} -> ${synonym.synonyms.join(', ')} to index ${index.id}`);
  }

  private async removeSynonymFromEngine(synonym: SearchSynonym, input: string): Promise<void> {
    if (!synonym.indexId) return;

    const index = await this.searchIndexRepository.findOneBy({ id: synonym.indexId });
    if (!index) return;

    this.logger.log(`Removing synonym ${input} from index ${index.id}`);
  }

  // ==================== RULE MANAGEMENT ====================

  async createRule(
    organizationId: string,
    userId: string,
    dto: CreateSearchRuleDto,
  ): Promise<SearchRule> {
    const organization = await this.organizationRepository.findOneByOrFail({ id: organizationId });
    const user = await this.userRepository.findOneByOrFail({ id: userId });

    let index: SearchIndex | null = null;
    if (dto.indexId) {
      index = await this.searchIndexRepository.findOne({
        where: { id: dto.indexId, organizationId },
      });
      if (!index) {
        throw new NotFoundException('Search index not found');
      }
    }

    const rule = this.searchRuleRepository.create({
      ...dto,
      organization,
      index,
      createdBy: user,
      updatedBy: user,
    });

    const savedRule = await this.searchRuleRepository.save(rule);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'SEARCH_RULE_CREATED',
      resource_type: 'search_rule',
      resource_id: savedRule.id,
    });

    return savedRule;
  }

  async updateRule(
    organizationId: string,
    userId: string,
    ruleId: string,
    dto: UpdateSearchRuleDto,
  ): Promise<SearchRule> {
    const rule = await this.searchRuleRepository.findOne({
      where: { id: ruleId, organizationId },
    });

    if (!rule) {
      throw new NotFoundException('Rule not found');
    }

    const user = await this.userRepository.findOneByOrFail({ id: userId });
    Object.assign(rule, dto, { updatedBy: user });

    const savedRule = await this.searchRuleRepository.save(rule);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'SEARCH_RULE_UPDATED',
      resource_type: 'search_rule',
      resource_id: ruleId,
    });

    return savedRule;
  }

  async getRules(organizationId: string, query: SearchRuleQueryDto): Promise<{ data: SearchRule[]; total: number }> {
    const qb = this.searchRuleRepository
      .createQueryBuilder('rule')
      .leftJoinAndSelect('rule.index', 'index')
      .leftJoinAndSelect('rule.createdBy', 'createdBy')
      .leftJoinAndSelect('rule.updatedBy', 'updatedBy')
      .where('rule.organizationId = :organizationId', { organizationId });

    if (query.search) {
      qb.andWhere('(rule.name ILIKE :search OR rule.description ILIKE :search)', {
        search: `%${query.search}%`,
      });
    }

    if (query.type) {
      qb.andWhere('rule.type = :type', { type: query.type });
    }

    if (query.indexId) {
      qb.andWhere('rule.indexId = :indexId', { indexId: query.indexId });
    }

    if (query.isActive !== undefined) {
      qb.andWhere('rule.isActive = :isActive', { isActive: query.isActive });
    }

    const total = await qb.getCount();

    qb.orderBy(`rule.${query.sortBy || 'priority'}`, query.sortOrder || 'DESC')
      .skip((query.page - 1) * query.limit)
      .take(query.limit);

    const data = await qb.getMany();

    return { data, total };
  }

  async deleteRule(organizationId: string, userId: string, ruleId: string): Promise<void> {
    const rule = await this.searchRuleRepository.findOne({
      where: { id: ruleId, organizationId },
    });

    if (!rule) {
      throw new NotFoundException('Rule not found');
    }

    await this.searchRuleRepository.remove(rule);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'SEARCH_RULE_DELETED',
      resource_type: 'search_rule',
      resource_id: ruleId,
    });
  }

  async testRule(organizationId: string, dto: TestRuleDto): Promise<RuleTestResultDto> {
    const rules = await this.searchRuleRepository.find({
      where: { organizationId, isActive: true },
      order: { priority: 'DESC' },
    });

    let modifiedQuery = dto.query;
    let modifiedFilters: Record<string, any> = {};
    let modifiedSort: any[] = [];
    let redirectUrl: string | undefined;
    const matchedConditions: any[] = [];
    const actionsToExecute: any[] = [];

    for (const rule of rules) {
      const matches = this.evaluateConditions(rule.conditions, dto.query, dto.context || {});
      if (matches) {
        rule.matchCount++;
        rule.lastMatchedAt = new Date();
        await this.searchRuleRepository.save(rule);

        matchedConditions.push(...rule.conditions);
        actionsToExecute.push(...rule.actions);

        // Apply actions
        for (const action of rule.actions) {
          const result = this.applyAction(action, modifiedQuery, modifiedFilters, modifiedSort);
          if (result.query) modifiedQuery = result.query;
          if (result.filters) modifiedFilters = { ...modifiedFilters, ...result.filters };
          if (result.sort) modifiedSort = result.sort;
          if (result.redirectUrl) redirectUrl = result.redirectUrl;
        }
      }
    }

    return {
      matched: matchedConditions.length > 0,
      matchedConditions,
      actionsToExecute,
      modifiedQuery: modifiedQuery !== dto.query ? modifiedQuery : undefined,
      modifiedFilters: Object.keys(modifiedFilters).length > 0 ? modifiedFilters : undefined,
      modifiedSort: modifiedSort.length > 0 ? modifiedSort : undefined,
      redirectUrl,
    };
  }

  private evaluateConditions(conditions: any[], query: string, context: Record<string, any>): boolean {
    return conditions.every(condition => {
      switch (condition.type) {
        case SearchRuleConditionType.QUERY_MATCHES:
          return new RegExp(`^${condition.value}$`, 'i').test(query);
        case SearchRuleConditionType.QUERY_CONTAINS:
          return query.toLowerCase().includes(condition.value.toLowerCase());
        case SearchRuleConditionType.QUERY_STARTS_WITH:
          return query.toLowerCase().startsWith(condition.value.toLowerCase());
        case SearchRuleConditionType.QUERY_ENDS_WITH:
          return query.toLowerCase().endsWith(condition.value.toLowerCase());
        case SearchRuleConditionType.QUERY_REGEX:
          return new RegExp(condition.value, 'i').test(query);
        case SearchRuleConditionType.USER_SEGMENT:
          return context.userSegment === condition.value;
        case SearchRuleConditionType.USER_ROLE:
          return context.userRoles?.includes(condition.value);
        case SearchRuleConditionType.GEO_LOCATION:
          return context.geoLocation?.country === condition.value;
        case SearchRuleConditionType.DEVICE_TYPE:
          return context.deviceType === condition.value;
        case SearchRuleConditionType.TIME_OF_DAY: {
          const hour = new Date().getHours();
          return hour >= condition.value.start && hour <= condition.value.end;
        }
        case SearchRuleConditionType.DATE_RANGE: {
          const now = new Date();
          return now >= new Date(condition.value.start) && now <= new Date(condition.value.end);
        }
        default:
          return false;
      }
    });
  }

  private applyAction(
    action: any,
    query: string,
    filters: Record<string, any>,
    sort: any[],
  ): { query?: string; filters?: Record<string, any>; sort?: any[]; redirectUrl?: string } {
    switch (action.type) {
      case SearchRuleActionType.BOOST_RESULTS:
        filters.boost = { ...filters.boost, ...action.parameters };
        break;
      case SearchRuleActionType.BURY_RESULTS:
        filters.bury = { ...filters.bury, ...action.parameters };
        break;
      case SearchRuleActionType.PIN_RESULTS:
        filters.pin = action.parameters;
        break;
      case SearchRuleActionType.HIDE_RESULTS:
        filters.hide = action.parameters;
        break;
      case SearchRuleActionType.REDIRECT_TO:
        return { redirectUrl: action.parameters.url };
      case SearchRuleActionType.ADD_FILTER:
        filters[action.parameters.field] = action.parameters.value;
        break;
      case SearchRuleActionType.REMOVE_FILTER:
        delete filters[action.parameters.field];
        break;
      case SearchRuleActionType.SET_FACET:
        filters.facets = action.parameters;
        break;
      case SearchRuleActionType.SET_SORT:
        return { sort: action.parameters };
      case SearchRuleActionType.REWRITE_QUERY:
        return { query: action.parameters.query };
      default:
        break;
    }
    return {};
  }

  private async applyRules(organizationId: string, request: SearchRequestDto): Promise<SearchRequestDto> {
    const rules = await this.searchRuleRepository.find({
      where: { organizationId, isActive: true },
      order: { priority: 'DESC' },
    });

    let modifiedRequest = { ...request };

    for (const rule of rules) {
      const matches = this.evaluateConditions(rule.conditions, request.q, request.context || {});
      if (matches) {
        for (const action of rule.actions) {
          const result = this.applyAction(action, modifiedRequest.q, modifiedRequest.filters || {}, modifiedRequest.sort || []);
          if (result.query) modifiedRequest.q = result.query;
          if (result.filters) modifiedRequest.filters = { ...modifiedRequest.filters, ...result.filters };
          if (result.sort) modifiedRequest.sort = result.sort;
        }
      }
    }

    return modifiedRequest;
  }

  private async applyPostSearchRules(
    organizationId: string,
    request: SearchRequestDto,
    result: SearchResult,
  ): Promise<SearchResult> {
    // Post-search rules can modify results (pin, hide, boost)
    return result;
  }

  // ==================== ANALYTICS ====================

  async getAnalytics(organizationId: string, query: SearchAnalyticsQueryDto): Promise<any[]> {
    const qb = this.searchAnalyticsRepository
      .createQueryBuilder('analytics')
      .where('analytics.organizationId = :organizationId', { organizationId });

    if (query.indexId) {
      qb.andWhere('analytics.indexId = :indexId', { indexId: query.indexId });
    }

    if (query.period) {
      qb.andWhere('analytics.period = :period', { period: query.period });
    }

    if (query.metricTypes && query.metricTypes.length > 0) {
      qb.andWhere('analytics.metricType IN (:...metricTypes)', { metricTypes: query.metricTypes });
    }

    if (query.from) {
      qb.andWhere('analytics.periodStart >= :from', { from: query.from });
    }

    if (query.to) {
      qb.andWhere('analytics.periodEnd <= :to', { to: query.to });
    }

    qb.orderBy('analytics.periodStart', query.sortOrder || 'ASC')
      .take(query.limit || 100);

    return qb.getMany();
  }

  async getPopularQueries(organizationId: string, indexId: string | null, limit: number = 10): Promise<any[]> {
    const qb = this.searchQueryRepository
      .createQueryBuilder('query')
      .select('query.queryText', 'query')
      .addSelect('COUNT(*)', 'count')
      .addSelect('SUM(CASE WHEN query.clicked = true THEN 1 ELSE 0 END)', 'clicks')
      .where('query.organizationId = :organizationId', { organizationId })
      .andWhere('query.createdAt >= :since', { since: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) })
      .groupBy('query.queryText')
      .orderBy('count', 'DESC')
      .take(limit);

    if (indexId) {
      qb.andWhere('query.indexId = :indexId', { indexId });
    }

    return qb.getRawMany();
  }

  async getNoResultsQueries(organizationId: string, indexId: string | null, limit: number = 10): Promise<any[]> {
    const qb = this.searchQueryRepository
      .createQueryBuilder('query')
      .select('query.queryText', 'query')
      .addSelect('COUNT(*)', 'count')
      .where('query.organizationId = :organizationId', { organizationId })
      .andWhere('query.totalHits = 0')
      .andWhere('query.createdAt >= :since', { since: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) })
      .groupBy('query.queryText')
      .orderBy('count', 'DESC')
      .take(limit);

    if (indexId) {
      qb.andWhere('query.indexId = :indexId', { indexId });
    }

    return qb.getRawMany();
  }

  async getSearchPerformance(organizationId: string, indexId: string | null): Promise<any> {
    const qb = this.searchQueryRepository
      .createQueryBuilder('query')
      .where('query.organizationId = :organizationId', { organizationId })
      .andWhere('query.createdAt >= :since', { since: new Date(Date.now() - 24 * 60 * 60 * 1000) });

    if (indexId) {
      qb.andWhere('query.indexId = :indexId', { indexId });
    }

    const results = await qb.getMany();

    const latencies = results.map(r => r.tookMs).sort((a, b) => a - b);
    const errors = results.filter(r => r.status === SearchQueryStatus.FAILED).length;

    return {
      avgLatency: latencies.reduce((a, b) => a + b, 0) / latencies.length || 0,
      p50Latency: latencies[Math.floor(latencies.length * 0.5)] || 0,
      p95Latency: latencies[Math.floor(latencies.length * 0.95)] || 0,
      p99Latency: latencies[Math.floor(latencies.length * 0.99)] || 0,
      errorRate: results.length > 0 ? errors / results.length : 0,
      cacheHitRate: results.filter(r => r.status === SearchQueryStatus.CACHED).length / results.length || 0,
      totalQueries: results.length,
    };
  }

  // ==================== PRIVATE HELPERS ====================

  private async logQuery(
    organizationId: string,
    userId: string | null,
    index: SearchIndex,
    request: SearchRequestDto,
    result: SearchResult,
    tookMs: number,
  ): Promise<void> {
    const query = this.searchQueryRepository.create({
      organizationId,
      userId,
      indexId: index.id,
      queryText: request.q,
      parsedQuery: request,
      filters: request.filters,
      facets: request.facets,
      sort: request.sort,
      vector: request.vector,
      queryType: request.type,
      resultsCount: result.hits.length,
      totalHits: result.totalHits,
      tookMs,
      page: request.page,
      limit: request.limit,
      status: SearchQueryStatus.COMPLETED,
      suggestions: result.suggestions,
      corrections: result.corrections,
      highlights: result.highlights,
      aggregations: result.facets,
      context: request.context,
      sessionId: request.context?.sessionId,
      requestId: request.context?.requestId,
    });

    await this.searchQueryRepository.save(query);

    // Update analytics asynchronously
    this.updateAnalytics(organizationId, index.id, request, result).catch(err =>
      this.logger.error('Failed to update analytics', err),
    );
  }

  private async updateAnalytics(
    organizationId: string,
    indexId: string,
    request: SearchRequestDto,
    result: SearchResult,
  ): Promise<void> {
    const now = new Date();
    const periodStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const periodEnd = new Date(periodStart.getTime() + 24 * 60 * 60 * 1000);

    const metrics = [
      { type: AnalyticsMetricType.QUERIES, value: 1 },
      { type: AnalyticsMetricType.RESULTS, value: result.totalHits },
      { type: AnalyticsMetricType.AVG_LATENCY, value: result.tookMs },
    ];

    for (const metric of metrics) {
      await this.searchAnalyticsRepository
        .createQueryBuilder()
        .insert()
        .into(SearchAnalytics)
        .values({
          organizationId,
          indexId,
          period: AnalyticsPeriod.DAILY,
          periodStart,
          periodEnd,
          metricType: metric.type,
          value: metric.value,
        })
        .onConflict('(organizationId, indexId, period, periodStart, metricType) DO UPDATE SET value = SearchAnalytics.value + EXCLUDED.value')
        .execute();
    }
  }

  private generateCacheKey(organizationId: string, indexId: string, request: SearchRequestDto): string {
    const key = `${organizationId}:${indexId}:${JSON.stringify(request)}`;
    return `search:${Buffer.from(key).toString('base64').substring(0, 100)}`;
  }

  private async getAutocompleteSuggestions(
    index: SearchIndex,
    query: string,
    limit: number,
    filters?: Record<string, any>,
  ): Promise<string[]> {
    // Implementation would use engine-specific autocomplete
    return [];
  }

  // ==================== SCHEDULED TASKS ====================

  @Cron(CronExpression.EVERY_HOUR)
  async syncIndexes(): Promise<void> {
    const indexes = await this.searchIndexRepository.find({
      where: { status: SearchIndexStatus.ACTIVE, isRealtime: true },
    });

    for (const index of indexes) {
      try {
        // Perform incremental sync
        this.logger.debug(`Syncing index ${index.id}`);
      } catch (error) {
        this.logger.error(`Failed to sync index ${index.id}`, error);
      }
    }
  }

  @Cron(CronExpression.EVERY_DAY_AT_2AM)
  async optimizeIndexes(): Promise<void> {
    const indexes = await this.searchIndexRepository.find({
      where: { status: SearchIndexStatus.ACTIVE },
    });

    for (const index of indexes) {
      try {
        const adapter = this.getAdapter(index.engine);
        // Engine-specific optimization
        index.lastOptimizedAt = new Date();
        await this.searchIndexRepository.save(index);
      } catch (error) {
        this.logger.error(`Failed to optimize index ${index.id}`, error);
      }
    }
  }

  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  async generateSuggestions(): Promise<void> {
    // Generate suggestions from query logs
    this.logger.log('Generating search suggestions from query logs');
  }
}
