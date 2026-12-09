import { BadRequestException, ForbiddenException, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { GraphEntity, GraphEntityType, GraphEntityStatus } from './entities/graph-entity.entity';
import { GraphRelationship, RelationshipType, RelationshipDirection, RelationshipStatus } from './entities/graph-relationship.entity';
import { GraphSchema, SchemaEntityType, PropertyType } from './entities/graph-schema.entity';
import { GraphProjection, ProjectionType, ProjectionStatus, RefreshStrategy } from './entities/graph-projection.entity';
import { GraphQuery, QueryLanguage, QueryType, QueryStatus } from './entities/graph-query.entity';
import { OrganizationEntity } from '../iam/entities/organization.entity';
import { GraphQueryEngine, GraphQueryExecutionResult } from './services/graph-query-engine';
import { GraphQueryError } from './services/graph-query-parser';
import { GraphSqlGateway } from './services/graph-sql-gateway';

@Injectable()
export class KnowledgeGraphService implements OnModuleInit {
  private readonly logger = new Logger(KnowledgeGraphService.name);

  private readonly queryEngine: GraphQueryEngine;
  private readonly sqlGateway = new GraphSqlGateway();

  constructor(
    @InjectRepository(GraphEntity)
    private readonly entityRepo: Repository<GraphEntity>,
    @InjectRepository(GraphRelationship)
    private readonly relationshipRepo: Repository<GraphRelationship>,
    @InjectRepository(GraphSchema)
    private readonly schemaRepo: Repository<GraphSchema>,
    @InjectRepository(GraphProjection)
    private readonly projectionRepo: Repository<GraphProjection>,
    @InjectRepository(GraphQuery)
    private readonly queryRepo: Repository<GraphQuery>,
    @InjectRepository(OrganizationEntity)
    private readonly orgRepo: Repository<OrganizationEntity>,
    private readonly dataSource: DataSource,
  ) {
    this.queryEngine = new GraphQueryEngine(this.entityRepo, this.relationshipRepo);
  }

  async onModuleInit() {
    try {
      await this.initializeSystemSchemas();
      this.logger.log('KnowledgeGraphService initialized');
    } catch (error) {
      this.logger.warn(`Non-fatal onModuleInit error: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  private async initializeSystemSchemas() {
    const orgs = await this.orgRepo.find({ where: { status: 'active' } });

    for (const org of orgs) {
      const existingSchemas = await this.schemaRepo.count({ where: { organizationId: org.id, isSystem: true } });
      if (existingSchemas > 0) continue;

      const systemSchemas = this.getSystemSchemas(org.id);
      for (const schema of systemSchemas) {
        await this.schemaRepo.save(schema);
      }
    }
  }

  private getSystemSchemas(organizationId: string): Partial<GraphSchema>[] {
    return [
      {
        organizationId,
        schemaEntityType: SchemaEntityType.NODE,
        name: 'Product',
        entityType: GraphEntityType.PRODUCT,
        description: 'Product or service entity',
        properties: {
          name: { name: 'name', type: PropertyType.STRING, required: true, searchable: true },
          sku: { name: 'sku', type: PropertyType.STRING, searchable: true },
          category: { name: 'category', type: PropertyType.STRING, filterable: true },
          brand: { name: 'brand', type: PropertyType.STRING, filterable: true },
          price: { name: 'price', type: PropertyType.NUMBER, sortable: true },
          currency: { name: 'currency', type: PropertyType.STRING, enumValues: ['USD', 'EUR', 'INR', 'GBP'] },
          description: { name: 'description', type: PropertyType.STRING },
          specifications: { name: 'specifications', type: PropertyType.JSON },
          tags: { name: 'tags', type: PropertyType.ARRAY, arrayItemType: PropertyType.STRING, facetable: true },
        },
        requiredProperties: ['name'],
        isSystem: true,
        isActive: true,
        version: 1,
        uiConfig: {
          label: 'Product',
          icon: 'package',
          color: '#3B82F6',
          displayProperties: ['name', 'sku', 'category', 'brand', 'price'],
          searchProperties: ['name', 'sku', 'description'],
          layout: 'card',
        },
      },
      {
        organizationId,
        schemaEntityType: SchemaEntityType.NODE,
        name: 'Supplier',
        entityType: GraphEntityType.SUPPLIER,
        description: 'Supplier or vendor entity',
        properties: {
          name: { name: 'name', type: PropertyType.STRING, required: true, searchable: true },
          code: { name: 'code', type: PropertyType.STRING, searchable: true },
          email: { name: 'email', type: PropertyType.EMAIL },
          phone: { name: 'phone', type: PropertyType.STRING },
          address: { name: 'address', type: PropertyType.STRING },
          hebsite: { name: 'hebsite', type: PropertyType.URL },
          rating: { name: 'rating', type: PropertyType.NUMBER, minValue: 0, maxValue: 5, sortable: true },
          certifications: { name: 'certifications', type: PropertyType.ARRAY, arrayItemType: PropertyType.STRING },
          paymentTerms: { name: 'paymentTerms', type: PropertyType.STRING },
          riskScore: { name: 'riskScore', type: PropertyType.NUMBER, minValue: 0, maxValue: 100 },
        },
        requiredProperties: ['name'],
        isSystem: true,
        isActive: true,
        version: 1,
        uiConfig: {
          label: 'Supplier',
          icon: 'truck',
          color: '#10B981',
          displayProperties: ['name', 'code', 'email', 'rating', 'riskScore'],
          searchProperties: ['name', 'code', 'email'],
          layout: 'card',
        },
      },
      {
        organizationId,
        schemaEntityType: SchemaEntityType.NODE,
        name: 'Component',
        entityType: GraphEntityType.COMPONENT,
        description: 'Component or part entity',
        properties: {
          name: { name: 'name', type: PropertyType.STRING, required: true, searchable: true },
          partNumber: { name: 'partNumber', type: PropertyType.STRING, searchable: true },
          category: { name: 'category', type: PropertyType.STRING, filterable: true },
          manufacturer: { name: 'manufacturer', type: PropertyType.STRING },
          specifications: { name: 'specifications', type: PropertyType.JSON },
          lifecycleStatus: { name: 'lifecycleStatus', type: PropertyType.ENUM, enumValues: ['active', 'nrfnd', 'obsolete', 'eol'] },
        },
        requiredProperties: ['name', 'partNumber'],
        isSystem: true,
        isActive: true,
        version: 1,
        uiConfig: {
          label: 'Component',
          icon: 'cpu',
          color: '#8B5CF6',
          displayProperties: ['name', 'partNumber', 'category', 'manufacturer', 'lifecycleStatus'],
          searchProperties: ['name', 'partNumber'],
          layout: 'table',
        },
      },
      {
        organizationId,
        schemaEntityType: SchemaEntityType.EDGE,
        name: 'Supplies',
        entityType: RelationshipType.SUPPLIES,
        description: 'Supplier supplies product/component',
        properties: {
          contractId: { name: 'contractId', type: PropertyType.UUID },
          price: { name: 'price', type: PropertyType.NUMBER },
          currency: { name: 'currency', type: PropertyType.STRING },
          leadTime: { name: 'leadTime', type: PropertyType.NUMBER },
          minOrderQty: { name: 'minOrderQty', type: PropertyType.NUMBER },
          validFrom: { name: 'validFrom', type: PropertyType.DATETIME },
          validTo: { name: 'validTo', type: PropertyType.DATETIME },
        },
        isSystem: true,
        isActive: true,
        version: 1,
      },
      {
        organizationId,
        schemaEntityType: SchemaEntityType.EDGE,
        name: 'Part Of',
        entityType: RelationshipType.PART_OF,
        description: 'Component is part of product/assembly',
        properties: {
          quantity: { name: 'quantity', type: PropertyType.NUMBER, default: 1 },
          position: { name: 'position', type: PropertyType.STRING },
          referenceDesignator: { name: 'referenceDesignator', type: PropertyType.STRING },
          isCritical: { name: 'isCritical', type: PropertyType.BOOLEAN, default: false },
        },
        isSystem: true,
        isActive: true,
        version: 1,
      },
    ];
  }

  async createEntity(data: {
    organizationId: string;
    entityType: GraphEntityType;
    name: string;
    description?: string;
    sourceId?: string;
    sourceSystem?: string;
    properties?: Record<string, any>;
    attributes?: Record<string, any>;
    tags?: string[];
    categories?: string[];
  }): Promise<GraphEntity> {
    const entity = this.entityRepo.create({
      ...data,
      status: GraphEntityStatus.ACTIVE,
      confidence: 1.0,
    });
    return this.entityRepo.save(entity);
  }

  async listEntities(
    organizationId: string,
    options: {
      entityType?: GraphEntityType;
      status?: GraphEntityStatus;
      limit?: number;
      offset?: number;
      search?: string;
    } = {},
  ): Promise<{ entities: GraphEntity[]; total: number }> {
    const { entityType, status, limit = 50, offset = 0, search } = options;

    const queryBuilder = this.entityRepo
      .createQueryBuilder('e')
      .where('e.organizationId = :organizationId', { organizationId });

    if (entityType) queryBuilder.andWhere('e.entityType = :entityType', { entityType });
    if (status) queryBuilder.andWhere('e.status = :status', { status });
    if (search) {
      queryBuilder.andWhere('(e.name ILIKE :search OR e.description ILIKE :search)', { search: `%${search}%` });
    }

    const [entities, total] = await queryBuilder
      .orderBy('e.createdAt', 'DESC')
      .skip(offset)
      .take(limit)
      .getManyAndCount();

    return { entities, total };
  }

  async getEntity(organizationId: string, id: string): Promise<GraphEntity | null> {
    return this.entityRepo.findOne({ where: { id, organizationId } });
  }

  async updateEntity(organizationId: string, id: string, data: Partial<GraphEntity>): Promise<GraphEntity | null> {
    await this.entityRepo.update({ id, organizationId }, { ...data, lastUpdatedAt: new Date() });
    return this.getEntity(organizationId, id);
  }

  async deleteEntity(organizationId: string, id: string): Promise<void> {
    await this.entityRepo.update({ id, organizationId }, { status: GraphEntityStatus.DELETED });
  }

  async createRelationship(data: {
    organizationId: string;
    sourceEntityId: string;
    targetEntityId: string;
    relationshipType: RelationshipType;
    direction?: RelationshipDirection;
    description?: string;
    properties?: Record<string, any>;
    weight?: number;
    confidence?: number;
    validFrom?: Date;
    validTo?: Date;
  }): Promise<GraphRelationship> {
    const relationship = this.relationshipRepo.create({
      ...data,
      direction: data.direction || RelationshipDirection.DIRECTED,
      weight: data.weight || 1.0,
      confidence: data.confidence || 1.0,
      status: RelationshipStatus.ACTIVE,
    });
    return this.relationshipRepo.save(relationship);
  }

  async listRelationships(
    organizationId: string,
    options: {
      sourceEntityId?: string;
      targetEntityId?: string;
      relationshipType?: RelationshipType;
      limit?: number;
      offset?: number;
    } = {},
  ): Promise<{ relationships: GraphRelationship[]; total: number }> {
    const { sourceEntityId, targetEntityId, relationshipType, limit = 50, offset = 0 } = options;

    const queryBuilder = this.relationshipRepo
      .createQueryBuilder('r')
      .where('r.organizationId = :organizationId', { organizationId })
      .andWhere('r.status = :status', { status: RelationshipStatus.ACTIVE });

    if (sourceEntityId) queryBuilder.andWhere('r.sourceEntityId = :sourceEntityId', { sourceEntityId });
    if (targetEntityId) queryBuilder.andWhere('r.targetEntityId = :targetEntityId', { targetEntityId });
    if (relationshipType) queryBuilder.andWhere('r.relationshipType = :relationshipType', { relationshipType });

    const [relationships, total] = await queryBuilder
      .orderBy('r.createdAt', 'DESC')
      .skip(offset)
      .take(limit)
      .getManyAndCount();

    return { relationships, total };
  }

  async deleteRelationship(organizationId: string, id: string): Promise<void> {
    await this.relationshipRepo.update({ id, organizationId }, { status: RelationshipStatus.DEPRECATED });
  }

  async createSchema(organizationId: string, data: Partial<GraphSchema>): Promise<GraphSchema> {
    const schema = this.schemaRepo.create({
      ...data,
      organizationId,
      version: 1,
      isSystem: false,
      isActive: true,
    });
    return this.schemaRepo.save(schema);
  }

  async listSchemas(organizationId: string): Promise<GraphSchema[]> {
    return this.schemaRepo.find({
      where: { organizationId, isActive: true },
      order: { schemaEntityType: 'ASC', name: 'ASC' },
    });
  }

  async createProjection(organizationId: string, data: Partial<GraphProjection>): Promise<GraphProjection> {
    const projection = this.projectionRepo.create({
      ...data,
      organizationId,
      status: ProjectionStatus.BUILDING,
      refreshStrategy: data.refreshStrategy || RefreshStrategy.MANUAL,
    });
    const saved = await this.projectionRepo.save(projection);
    this.buildProjection(saved.id).catch(err => this.logger.error(`Projection build failed:`, err));
    return saved;
  }

  async listProjections(organizationId: string): Promise<GraphProjection[]> {
    return this.projectionRepo.find({
      where: { organizationId },
      order: { createdAt: 'DESC' },
    });
  }

  async refreshProjection(organizationId: string, projectionId: string): Promise<void> {
    await this.buildProjection(projectionId);
  }

  private async buildProjection(projectionId: string): Promise<void> {
    const projection = await this.projectionRepo.findOne({ where: { id: projectionId } });
    if (!projection) return;

    const startTime = Date.now();
    try {
      await this.projectionRepo.update(projectionId, { status: ProjectionStatus.BUILDING });

      let nodeCount = 0;
      let edgeCount = 0;

      const nodeQuery = this.entityRepo
        .createQueryBuilder('e')
        .where('e.organizationId = :organizationId', { organizationId: projection.organizationId })
        .andWhere('e.status = :status', { status: GraphEntityStatus.ACTIVE });

      if (projection.nodeFilters) {
        for (const [key, value] of Object.entries(projection.nodeFilters)) {
          nodeQuery.andWhere(`e.properties->>'${key}' = :${key}`, { [key]: value });
        }
      }

      nodeCount = await nodeQuery.getCount();

      const edgeQuery = this.relationshipRepo
        .createQueryBuilder('r')
        .where('r.organizationId = :organizationId', { organizationId: projection.organizationId })
        .andWhere('r.status = :status', { status: RelationshipStatus.ACTIVE });

      if (projection.edgeFilters) {
        for (const [key, value] of Object.entries(projection.edgeFilters)) {
          edgeQuery.andWhere(`r.properties->>'${key}' = :${key}`, { [key]: value });
        }
      }

      edgeCount = await edgeQuery.getCount();

      await this.projectionRepo.update(projectionId, {
        status: ProjectionStatus.READY,
        nodeCount,
        edgeCount,
        sizeBytes: (nodeCount + edgeCount) * 1024,
        buildTimeMs: Date.now() - startTime,
        lastBuiltAt: new Date(),
        lastRefreshedAt: new Date(),
        refreshCount: projection.refreshCount + 1,
      });
    } catch (error) {
      await this.projectionRepo.update(projectionId, {
        status: ProjectionStatus.ERROR,
        errorMessage: error.message,
        failedRefreshCount: projection.failedRefreshCount + 1,
      });
      throw error;
    }
  }

  async executeQuery(data: {
    organizationId: string;
    userId?: string;
    queryLanguage: QueryLanguage;
    queryType: QueryType;
    query: string;
    parameters?: Record<string, any>;
    timeoutMs?: number;
    maxResults?: number;
    useCache?: boolean;
    explainOnly?: boolean;
  }): Promise<GraphQuery> {
    const startTime = Date.now();
    const maxResults = Math.min(Math.max(Number(data.maxResults) || 1000, 1), 10_000);
    const timeoutMs = Math.min(Math.max(Number(data.timeoutMs) || 30_000, 1000), 120_000);

    if (data.queryType === QueryType.WRITE || data.queryType === QueryType.ADMIN) {
      throw new BadRequestException(
        `Query type '${data.queryType}' is not supported: the knowledge graph query endpoint is read-only`,
      );
    }

    const query = this.queryRepo.create({
      organizationId: data.organizationId,
      userId: data.userId ?? null,
      queryLanguage: data.queryLanguage,
      queryType: data.queryType,
      query: data.query,
      parameters: data.parameters ?? null,
      timeoutMs,
      maxResults,
      useCache: data.useCache ?? false,
      explainOnly: data.explainOnly ?? false,
      status: QueryStatus.RUNNING,
      startedAt: new Date(),
    });
    const saved = await this.queryRepo.save(query);

    try {
      const execution = await this.dispatchQuery(data, maxResults, timeoutMs);

      if (data.explainOnly) {
        await this.queryRepo.update(saved.id, {
          status: QueryStatus.COMPLETED,
          result: { type: 'table', data: [], columns: execution.columns },
          resultCount: 0,
          resultSizeBytes: 0,
          executionPlan: execution.plan,
          executionTimeMs: Date.now() - startTime,
          completedAt: new Date(),
          nodesScanned: execution.nodesScanned,
          edgesTraversed: execution.edgesTraversed,
        });

        return this.queryRepo.findOne({ where: { id: saved.id } })!;
      }

      await this.queryRepo.update(saved.id, {
        status: QueryStatus.COMPLETED,
        result: {
          type: execution.type,
          data: execution.rows,
          columns: execution.columns,
          statistics: {
            nodesReturned: execution.type === 'nodes' ? execution.rows.length : 0,
            edgesReturned: execution.type === 'edges' ? execution.rows.length : 0,
            pathsReturned: 0,
            rowsReturned: execution.rows.length,
            dbHits: execution.nodesScanned + execution.edgesTraversed,
            memoryUsedBytes: execution.resultSizeBytes,
            cpuTimeMs: Date.now() - startTime,
          },
          visualization: {
            type: execution.type === 'nodes' || execution.type === 'edges' ? 'graph' : 'table',
          },
        },
        resultCount: execution.rows.length,
        resultSizeBytes: execution.resultSizeBytes,
        executionTimeMs: Date.now() - startTime,
        completedAt: new Date(),
        nodesScanned: execution.nodesScanned,
        edgesTraversed: execution.edgesTraversed,
        executionPlan: execution.plan,
      });

      return this.queryRepo.findOne({ where: { id: saved.id } })!;
    } catch (error) {
      const isTimeout = error instanceof GraphQueryError && error.code === 'TIMEOUT';
      await this.queryRepo.update(saved.id, {
        status: isTimeout ? QueryStatus.TIMEOUT : QueryStatus.FAILED,
        errorMessage: error?.message ?? 'Graph query failed',
        errorDetails: error instanceof GraphQueryError ? ({ code: error.code } as any) : null,
        executionTimeMs: Date.now() - startTime,
        completedAt: new Date(),
      });
      throw error;
    }
  }

  /**
   * Route a query to the dialect that can execute it.
   */
  private async dispatchQuery(
    data: {
      organizationId: string;
      queryLanguage: QueryLanguage;
      query: string;
      parameters?: Record<string, any>;
      explainOnly?: boolean;
    },
    maxResults: number,
    timeoutMs: number,
  ): Promise<GraphQueryExecutionResult> {
    if (data.queryLanguage === QueryLanguage.CYPHER) {
      if (data.explainOnly) {
        return {
          type: 'table',
          columns: [],
          rows: [],
          nodesScanned: 0,
          edgesTraversed: 0,
          resultSizeBytes: 0,
          plan: this.queryEngine.explain('cypher', { query: data.query }),
        };
      }
      return this.queryEngine.execute('cypher', {
        organizationId: data.organizationId,
        query: data.query,
        parameters: data.parameters,
        maxResults,
        timeoutMs,
      });
    }

    if (data.queryLanguage === QueryLanguage.GREMLIN) {
      if (data.explainOnly) {
        return {
          type: 'table',
          columns: [],
          rows: [],
          nodesScanned: 0,
          edgesTraversed: 0,
          resultSizeBytes: 0,
          plan: this.queryEngine.explain('gremlin', { query: data.query }),
        };
      }
      return this.queryEngine.execute('gremlin', {
        organizationId: data.organizationId,
        query: data.query,
        parameters: data.parameters,
        maxResults,
        timeoutMs,
      });
    }

    if (data.queryLanguage === QueryLanguage.SQL) {
      return this.executeSqlQuery(data, maxResults, timeoutMs);
    }

    throw new BadRequestException(
      `Query language '${data.queryLanguage}' is not supported. Supported languages are cypher, gremlin and sql.`,
    );
  }

  /**
   * Execute a read-only SQL analytics statement against the graph tables.
   *
   * The statement is validated and rewritten by the SQL gateway, which
   * injects the tenant predicate, restricts the readable tables and rejects
   * anything that is not a single `SELECT`. It is then run inside a
   * read-only transaction with a statement timeout so that the textual
   * checks are backed by a database level guarantee.
   */
  private async executeSqlQuery(
    data: {
      organizationId: string;
      query: string;
      parameters?: Record<string, any>;
      explainOnly?: boolean;
    },
    maxResults: number,
    timeoutMs: number,
  ): Promise<GraphQueryExecutionResult> {
    if (!this.isSqlDialectEnabled()) {
      throw new ForbiddenException(
        'The SQL graph dialect is disabled. Set KNOWLEDGE_GRAPH_SQL_ENABLED=true to enable read-only analytics against the graph tables.',
      );
    }

    const callerParameters = Object.values(data.parameters ?? {});
    const prepared = this.sqlGateway.prepare(
      data.query,
      data.organizationId,
      callerParameters,
      maxResults,
    );

    if (data.explainOnly) {
      return {
        type: 'table',
        columns: [],
        rows: [],
        nodesScanned: 0,
        edgesTraversed: 0,
        resultSizeBytes: 0,
        plan: {
          dialect: 'sql',
          tables: prepared.tables,
          statement: prepared.text,
          parameters: prepared.parameters.length,
        },
      };
    }

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();

    try {
      await queryRunner.startTransaction();

      if (this.dataSource.options.type === 'postgres') {
        // PostgreSQL requires SET TRANSACTION to be the first statement of a
        // transaction, which is exactly where it sits here.
        await queryRunner.query('SET TRANSACTION READ ONLY');
        await queryRunner.query(`SET LOCAL statement_timeout = ${Math.min(timeoutMs, 120_000)}`);
        await queryRunner.query('SELECT set_config($1, $2, true)', [
          'app.current_organization_id',
          data.organizationId,
        ]);
      }

      const rawRows = await queryRunner.query(prepared.text, prepared.parameters);
      await queryRunner.rollbackTransaction();

      const rows = (Array.isArray(rawRows) ? rawRows : []).slice(0, maxResults);

      return {
        type: 'table',
        columns: rows.length ? Object.keys(rows[0]) : [],
        rows,
        nodesScanned: 0,
        edgesTraversed: 0,
        resultSizeBytes: JSON.stringify(rows).length,
        plan: {
          dialect: 'sql',
          tables: prepared.tables,
        },
      };
    } catch (error) {
      await queryRunner.rollbackTransaction().catch(() => undefined);
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  /**
   * The SQL dialect is opt-in because it exposes the graph tables directly.
   */
  private isSqlDialectEnabled(): boolean {
    const flag = process.env.KNOWLEDGE_GRAPH_SQL_ENABLED;
    return flag === 'true' || flag === '1' || flag === 'yes';
  }

  async listQueries(organizationId: string, limit: number = 50, offset: number = 0): Promise<GraphQuery[]> {
    return this.queryRepo.find({
      where: { organizationId },
      order: { createdAt: 'DESC' },
      skip: offset,
      take: limit,
    });
  }
}