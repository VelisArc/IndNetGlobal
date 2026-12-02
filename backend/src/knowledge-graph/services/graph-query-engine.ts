import { Repository } from 'typeorm';
import { GraphEntity, GraphEntityStatus } from '../entities/graph-entity.entity';
import { GraphRelationship, RelationshipStatus } from '../entities/graph-relationship.entity';
import {
  AggregateFunction,
  GraphQueryError,
  MatchClause,
  NodePattern,
  Operand,
  ParsedGraphQuery,
  PathSegment,
  Predicate,
  RelationshipPattern,
  ReturnExpression,
  ReturnItem,
  gremlinStepName,
  isParamRef,
  parseCypher,
  parseGremlinArguments,
  splitGremlinSteps,
} from './graph-query-parser';

/**
 * In-process execution engine for read-only knowledge graph queries.
 *
 * The engine works directly against the `graph_entities` and
 * `graph_relationships` tables through TypeORM repositories. Every read is
 * constrained by `organization_id`, so a query can never observe another
 * tenant's graph no matter how it is phrased. The engine is intentionally
 * read-only: it has no write path at all, which removes the entire class of
 * data-corruption and privilege-escalation bugs that a graph mutation
 * endpoint would introduce.
 *
 * Two dialects are supported:
 *
 *  - **Cypher** — MATCH / WHERE / RETURN / ORDER BY / SKIP / LIMIT over nodes
 *    and typed relationships, including variable length paths and
 *    aggregation.
 *  - **Gremlin** — a step pipeline covering vertex/edge traversal,
 *    filtering, projection, ordering, labelling and counting.
 */

export type GraphQueryResultType = 'nodes' | 'edges' | 'table' | 'graph' | 'scalar' | 'aggregation';

export interface GraphQueryExecutionOptions {
  organizationId: string;
  query: string;
  parameters?: Record<string, unknown>;
  maxResults?: number;
  timeoutMs?: number;
}

export interface GraphQueryExecutionResult {
  type: GraphQueryResultType;
  columns: string[];
  rows: Record<string, any>[];
  nodesScanned: number;
  edgesTraversed: number;
  resultSizeBytes: number;
  plan: Record<string, any>;
}

interface Scope {
  nodes: Record<string, GraphEntity>;
  edges: Record<string, GraphRelationship>;
}

interface ProjectedRow {
  values: Record<string, unknown>;
  scope: Scope | null;
}

interface QueryContext {
  organizationId: string;
  parameters: Record<string, unknown>;
  entityCache: Map<string, GraphEntity | null>;
  nodesScanned: number;
  edgesTraversed: number;
  deadline: number;
  entityScanLimit: number;
}

type GremlinItemKind = 'node' | 'edge' | 'value';

interface GremlinItem {
  kind: GremlinItemKind;
  value: unknown;
}

const ACTIVE_RELATIONSHIP_STATUSES: RelationshipStatus[] = [
  RelationshipStatus.ACTIVE,
  RelationshipStatus.VERIFIED,
  RelationshipStatus.PROPOSED,
];

const ENTITY_COLUMN_NAMES = new Set<string>([
  'id',
  'organizationId',
  'entityType',
  'name',
  'description',
  'sourceId',
  'sourceSystem',
  'status',
  'confidence',
  'masterEntityId',
  'isMaster',
  'mergeCount',
  'createdAt',
  'updatedAt',
  'degreeCentrality',
  'betweennessCentrality',
  'closenessCentrality',
  'pageRank',
]);

const RELATIONSHIP_COLUMN_NAMES = new Set<string>([
  'id',
  'organizationId',
  'sourceEntityId',
  'targetEntityId',
  'relationshipType',
  'direction',
  'description',
  'weight',
  'confidence',
  'status',
  'sourceId',
  'sourceSystem',
  'verificationCount',
  'inferred',
  'inferenceMethod',
  'inferenceConfidence',
  'createdAt',
  'updatedAt',
]);

export class GraphQueryEngine {
  private static readonly MAX_SCOPES = 50_000;
  private static readonly DEFAULT_MAX_RESULTS = 10_000;
  private static readonly DEFAULT_TIMEOUT_MS = 30_000;
  private static readonly MAX_TIMEOUT_MS = 120_000;
  private static readonly ENTITY_SCAN_LIMIT = 20_000;
  private static readonly MAX_VARIABLE_HOPS = 12;

  constructor(
    private readonly entityRepo: Repository<GraphEntity>,
    private readonly relationshipRepo: Repository<GraphRelationship>,
  ) {}

  // -------------------------------------------------------------------------
  // Public API
  // -------------------------------------------------------------------------

  /**
   * Execute a read-only graph query in the requested dialect.
   */
  async execute(
    language: 'cypher' | 'gremlin',
    options: GraphQueryExecutionOptions,
  ): Promise<GraphQueryExecutionResult> {
    if (!options.organizationId) {
      throw new GraphQueryError('organizationId is required to execute a graph query', 'TENANT_REQUIRED');
    }

    const context = this.createContext(options);

    if (language === 'cypher') {
      return this.executeCypher(options.query, context);
    }

    return this.executeGremlin(options.query, context);
  }

  /**
   * Describe how a query would be executed without running it.
   */
  explain(language: 'cypher' | 'gremlin', options: { query: string }): Record<string, unknown> {
    if (language === 'cypher') {
      return this.describeCypherPlan(parseCypher(options.query));
    }

    const steps = splitGremlinSteps(options.query);
    if (!steps.length) {
      throw new GraphQueryError('Gremlin traversal must not be empty', 'PARSE_ERROR');
    }
    return {
      dialect: 'gremlin',
      steps: steps.map((step) => gremlinStepName(step)),
    };
  }

  private createContext(options: GraphQueryExecutionOptions): QueryContext {
    const timeoutMs = Math.min(
      Math.max(Number(options.timeoutMs) || GraphQueryEngine.DEFAULT_TIMEOUT_MS, 1_000),
      GraphQueryEngine.MAX_TIMEOUT_MS,
    );

    return {
      organizationId: options.organizationId,
      parameters: options.parameters ?? {},
      entityCache: new Map<string, GraphEntity | null>(),
      nodesScanned: 0,
      edgesTraversed: 0,
      deadline: Date.now() + timeoutMs,
      entityScanLimit: GraphQueryEngine.ENTITY_SCAN_LIMIT,
    };
  }

  // -------------------------------------------------------------------------
  // Cypher
  // -------------------------------------------------------------------------

  private async executeCypher(query: string, context: QueryContext): Promise<GraphQueryExecutionResult> {
    const parsed = parseCypher(query);

    let scopes: Scope[] = [{ nodes: {}, edges: {} }];
    for (const clause of parsed.matches) {
      scopes = await this.expandClause(clause, scopes, context);
      if (scopes.length > GraphQueryEngine.MAX_SCOPES) {
        throw new GraphQueryError(
          `Query produced more than ${GraphQueryEngine.MAX_SCOPES} intermediate rows`,
          'LIMIT_EXCEEDED',
        );
      }
    }

    if (parsed.where) {
      const predicate = parsed.where;
      scopes = scopes.filter((scope) => this.evaluatePredicate(predicate, scope, context));
    }

    const projected = this.project(parsed, scopes, context);

    let rows = projected.rows;
    if (parsed.distinct) {
      rows = this.distinctRows(rows);
    }

    rows = this.orderRows(parsed, rows, context);

    const maxResults = Math.max(1, Number(1_000_000));
    const limit = parsed.limit !== null ? Math.min(parsed.limit, maxResults) : maxResults;
    const skip = parsed.skip;
    rows = rows.slice(skip, skip + limit);

    const projectedRows = rows.map((row) => row.values);

    return {
      type: projected.type,
      columns: parsed.returns.map((item) => item.alias),
      rows: projectedRows,
      nodesScanned: context.nodesScanned,
      edgesTraversed: context.edgesTraversed,
      resultSizeBytes: JSON.stringify(projectedRows).length,
      plan: this.describeCypherPlan(parsed),
    };
  }

  private describeCypherPlan(parsed: ParsedGraphQuery): Record<string, unknown> {
    return {
      dialect: 'cypher',
      matchClauses: parsed.matches.map((clause) => ({
        nodes: clause.nodes.map((node) => ({
          variable: node.variable,
          label: node.label ?? null,
          properties: Object.keys(node.properties),
        })),
        segments: clause.segments.map((segment) => ({
          from: segment.from,
          to: segment.to,
          types: segment.relationship.types,
          direction: segment.relationship.direction,
          hops: [segment.relationship.minHops, segment.relationship.maxHops],
        })),
      })),
      predicates: parsed.where ? 1 : 0,
      projections: parsed.returns.map((item) => ({
        alias: item.alias,
        kind: item.expression.kind === 'aggregate' ? 'aggregate' : 'property',
      })),
      distinct: parsed.distinct,
      orderBy: parsed.orderBy.map((item) => item.direction),
      skip: parsed.skip,
      limit: parsed.limit,
    };
  }

  private async expandClause(
    clause: MatchClause,
    baseScopes: Scope[],
    context: QueryContext,
  ): Promise<Scope[]> {
    let scopes = baseScopes;

    for (const segment of clause.segments) {
      const expanded: Scope[] = [];
      for (const scope of scopes) {
        this.assertWithinDeadline(context);
        const results = await this.expandSegment(segment, scope, context);
        expanded.push(...results);
        if (expanded.length > GraphQueryEngine.MAX_SCOPES) {
          throw new GraphQueryError(
            `Query produced more than ${GraphQueryEngine.MAX_SCOPES} intermediate rows`,
            'LIMIT_EXCEEDED',
          );
        }
      }
      scopes = expanded;
    }

    for (const pattern of clause.nodes) {
      const allBound = scopes.length > 0 && scopes.every((scope) => Boolean(scope.nodes[pattern.variable]));
      const candidates = allBound ? [] : await this.findEntities(pattern, context);

      const next: Scope[] = [];
      for (const scope of scopes) {
        if (scope.nodes[pattern.variable]) {
          next.push(scope);
          continue;
        }
        for (const candidate of candidates) {
          next.push(this.extendScope(scope, { nodes: { [pattern.variable]: candidate } }));
        }
      }
      scopes = next;
    }

    return scopes.filter((scope) =>
      clause.nodes.every((pattern) => this.matchesNodePattern(pattern, scope.nodes[pattern.variable], context)),
    );
  }

  private async expandSegment(
    segment: PathSegment,
    scope: Scope,
    context: QueryContext,
  ): Promise<Scope[]> {
    const fromBound = scope.nodes[segment.from];
    const toBound = scope.nodes[segment.to];

    if (segment.relationship.minHops > 1 || segment.relationship.maxHops > 1) {
      return this.expandVariableSegment(segment, scope, context);
    }

    const relationships = await this.findRelationships(segment.relationship, context, fromBound, toBound);
    const results: Scope[] = [];

    for (const relationship of relationships) {
      for (const orientation of this.orientations(segment.relationship, relationship)) {
        if (fromBound && fromBound.id !== orientation.fromId) continue;
        if (toBound && toBound.id !== orientation.toId) continue;

        const fromEntity = fromBound ?? (await this.loadEntity(orientation.fromId, context));
        const toEntity = toBound ?? (await this.loadEntity(orientation.toId, context));
        if (!fromEntity || !toEntity) continue;
        if (!this.matchesRelationshipProperties(relationship, segment.relationship, context)) continue;

        results.push(
          this.extendScope(scope, {
            nodes: { [segment.from]: fromEntity, [segment.to]: toEntity },
            edges: segment.relationship.variable
              ? { [segment.relationship.variable]: relationship }
              : undefined,
          }),
        );
      }
    }

    return results;
  }

  /**
   * Expand a variable length path (`-[r:TYPE*1..3]->`) with a breadth first
   * search from whichever endpoint is already anchored.
   */
  private async expandVariableSegment(
    segment: PathSegment,
    scope: Scope,
    context: QueryContext,
  ): Promise<Scope[]> {
    const fromBound = scope.nodes[segment.from];
    const toBound = scope.nodes[segment.to];
    const maxHops = Math.min(segment.relationship.maxHops, GraphQueryEngine.MAX_VARIABLE_HOPS);

    const results: Scope[] = [];

    const anchor = fromBound ? 'from' : toBound ? 'to' : 'none';
    if (anchor === 'none') {
      // No anchored endpoint: enumerate all relationships of the requested
      // types and seed the search from both sides of each edge.
      const relationships = await this.findRelationships(segment.relationship, context);
      const seen = new Set<string>();
      for (const relationship of relationships) {
        for (const orientation of this.orientations(segment.relationship, relationship)) {
          const fromEntity = await this.loadEntity(orientation.fromId, context);
          const toEntity = await this.loadEntity(orientation.toId, context);
          if (!fromEntity || !toEntity) continue;
          const key = `${fromEntity.id}->${toEntity.id}`;
          if (seen.has(key)) continue;
          seen.add(key);
          results.push(
            this.extendScope(scope, {
              nodes: { [segment.from]: fromEntity, [segment.to]: toEntity },
              edges: segment.relationship.variable
                ? { [segment.relationship.variable]: relationship }
                : undefined,
            }),
          );
        }
      }
      return results;
    }

    const startId = anchor === 'from' ? fromBound!.id : toBound!.id;
    const paths = await this.breadthFirstPaths(startId, segment.relationship, maxHops, context);

    for (const path of paths) {
      if (path.length < segment.relationship.minHops) continue;
      const endId = path[path.length - 1].otherId;

      if (anchor === 'from') {
        if (toBound && toBound.id !== endId) continue;
        const endEntity = toBound ?? (await this.loadEntity(endId, context));
        if (!endEntity) continue;
        const edges: Record<string, GraphRelationship> = {};
        if (segment.relationship.variable) {
          path.forEach((step, index) => {
            edges[`${segment.relationship.variable}_${index}`] = step.relationship;
          });
        }
        results.push(
          this.extendScope(scope, {
            nodes: { [segment.from]: fromBound!, [segment.to]: endEntity },
            edges: Object.keys(edges).length ? edges : undefined,
          }),
        );
      } else {
        if (fromBound && fromBound.id !== endId) continue;
        const endEntity = fromBound ?? (await this.loadEntity(endId, context));
        if (!endEntity) continue;
        const edges: Record<string, GraphRelationship> = {};
        if (segment.relationship.variable) {
          path.forEach((step, index) => {
            edges[`${segment.relationship.variable}_${index}`] = step.relationship;
          });
        }
        results.push(
          this.extendScope(scope, {
            nodes: { [segment.from]: endEntity, [segment.to]: toBound! },
            edges: Object.keys(edges).length ? edges : undefined,
          }),
        );
      }
    }

    return results;
  }

  private async breadthFirstPaths(
    startId: string,
    pattern: RelationshipPattern,
    maxHops: number,
    context: QueryContext,
  ): Promise<Array<Array<{ relationship: GraphRelationship; otherId: string }>>> {
    const paths: Array<Array<{ relationship: GraphRelationship; otherId: string }>> = [];
    const visited = new Set<string>([startId]);
    let frontier: Array<{ relationship: GraphRelationship; otherId: string }>[] = [];

    const seeds = await this.relationshipsForNode(startId, pattern, context);
    for (const seed of seeds) {
      const step = this.stepFrom(seed, startId);
      if (!step) continue;
      frontier.push([step]);
      paths.push([step]);
    }

    for (let depth = 2; depth <= maxHops; depth += 1) {
      const nextFrontier: Array<{ relationship: GraphRelationship; otherId: string }>[] = [];
      for (const path of frontier) {
        const last = path[path.length - 1];
        const neighbours = await this.relationshipsForNode(last.otherId, pattern, context);
        for (const neighbour of neighbours) {
          const step = this.stepFrom(neighbour, last.otherId);
          if (!step) continue;
          if (visited.has(step.otherId)) continue;
          visited.add(step.otherId);
          const extended = [...path, step];
          paths.push(extended);
          nextFrontier.push(extended);
        }
      }
      frontier = nextFrontier;
      if (!frontier.length) break;
      this.assertWithinDeadline(context);
    }

    return paths;
  }

  /**
   * Resolve the neighbour of `nodeId` across `relationship`.
   */
  private stepFrom(
    relationship: GraphRelationship,
    nodeId: string,
  ): { relationship: GraphRelationship; otherId: string } | null {
    if (relationship.sourceEntityId === nodeId) {
      return { relationship, otherId: relationship.targetEntityId };
    }
    if (relationship.targetEntityId === nodeId) {
      return { relationship, otherId: relationship.sourceEntityId };
    }
    return null;
  }

  private async relationshipsForNode(
    nodeId: string,
    pattern: Pick<RelationshipPattern, 'types' | 'direction'>,
    context: QueryContext,
  ): Promise<GraphRelationship[]> {
    const queryBuilder = this.relationshipRepo
      .createQueryBuilder('r')
      .where('r.organizationId = :organizationId', { organizationId: context.organizationId })
      .andWhere('r.status IN (:...statuses)', { statuses: ACTIVE_RELATIONSHIP_STATUSES });

    if (pattern.types.length) {
      queryBuilder.andWhere('LOWER(r.relationshipType) IN (:...types)', {
        types: pattern.types.map((type) => type.toLowerCase()),
      });
    }

    queryBuilder.andWhere('(r.sourceEntityId = :nodeId OR r.targetEntityId = :nodeId)', { nodeId });

    const relationships = await queryBuilder.getMany();
    context.edgesTraversed += relationships.length;
    return relationships;
  }

  private orientations(
    pattern: RelationshipPattern,
    relationship: GraphRelationship,
  ): Array<{ fromId: string; toId: string }> {
    if (pattern.direction === 'out') {
      return [{ fromId: relationship.sourceEntityId, toId: relationship.targetEntityId }];
    }
    if (pattern.direction === 'in') {
      return [{ fromId: relationship.targetEntityId, toId: relationship.sourceEntityId }];
    }
    return [
      { fromId: relationship.sourceEntityId, toId: relationship.targetEntityId },
      { fromId: relationship.targetEntityId, toId: relationship.sourceEntityId },
    ];
  }

  private async findEntities(pattern: NodePattern, context: QueryContext): Promise<GraphEntity[]> {
    const queryBuilder = this.entityRepo
      .createQueryBuilder('e')
      .where('e.organizationId = :organizationId', { organizationId: context.organizationId })
      .andWhere('e.status != :deleted', { deleted: GraphEntityStatus.DELETED });

    if (pattern.label) {
      queryBuilder.andWhere('LOWER(e.entityType) = :label', { label: pattern.label.toLowerCase() });
    }

    for (const [key, rawValue] of Object.entries(pattern.properties)) {
      if (!ENTITY_COLUMN_NAMES.has(key)) continue;
      queryBuilder.andWhere(`e.${key} = :pattern_${key}`, {
        [`pattern_${key}`]: resolveValue(rawValue, context.parameters),
      });
    }

    const entities = await queryBuilder.getMany();
    context.nodesScanned += entities.length;

    const filtered = entities.filter((entity) =>
      Object.entries(pattern.properties).every(([key, rawValue]) => {
        if (ENTITY_COLUMN_NAMES.has(key)) return true;
        const expected = resolveValue(rawValue, context.parameters);
        return valuesEqual(readEntityProperty(entity, [key]), expected);
      }),
    );

    if (filtered.length >= context.entityScanLimit) {
      throw new GraphQueryError(
        `Node pattern '${pattern.variable}' matched more than ${context.entityScanLimit} entities`,
        'LIMIT_EXCEEDED',
      );
    }

    return filtered;
  }

  private async findRelationships(
    pattern: RelationshipPattern,
    context: QueryContext,
    fromBound?: GraphEntity,
    toBound?: GraphEntity,
  ): Promise<GraphRelationship[]> {
    const queryBuilder = this.relationshipRepo
      .createQueryBuilder('r')
      .where('r.organizationId = :organizationId', { organizationId: context.organizationId })
      .andWhere('r.status IN (:...statuses)', { statuses: ACTIVE_RELATIONSHIP_STATUSES });

    if (pattern.types.length) {
      queryBuilder.andWhere('LOWER(r.relationshipType) IN (:...types)', {
        types: pattern.types.map((type) => type.toLowerCase()),
      });
    }

    if (fromBound) {
      if (pattern.direction === 'out') {
        queryBuilder.andWhere('r.sourceEntityId = :fromId', { fromId: fromBound.id });
      } else if (pattern.direction === 'in') {
        queryBuilder.andWhere('r.targetEntityId = :fromId', { fromId: fromBound.id });
      } else {
        queryBuilder.andWhere('(r.sourceEntityId = :fromId OR r.targetEntityId = :fromId)', {
          fromId: fromBound.id,
        });
      }
    }

    if (toBound) {
      if (pattern.direction === 'out') {
        queryBuilder.andWhere('r.targetEntityId = :toId', { toId: toBound.id });
      } else if (pattern.direction === 'in') {
        queryBuilder.andWhere('r.sourceEntityId = :toId', { toId: toBound.id });
      } else {
        queryBuilder.andWhere('(r.sourceEntityId = :toId OR r.targetEntityId = :toId)', {
          toId: toBound.id,
        });
      }
    }

    const relationships = await queryBuilder.getMany();
    context.edgesTraversed += relationships.length;
    return relationships;
  }

  private async loadEntity(id: string, context: QueryContext): Promise<GraphEntity | null> {
    if (context.entityCache.has(id)) {
      return context.entityCache.get(id) ?? null;
    }
    const entity = await this.entityRepo.findOne({
      where: { id, organizationId: context.organizationId },
    });
    context.entityCache.set(id, entity ?? null);
    if (entity) context.nodesScanned += 1;
    return entity ?? null;
  }

  private matchesNodePattern(
    pattern: NodePattern,
    entity: GraphEntity | undefined,
    context: QueryContext,
  ): boolean {
    if (!entity) return false;
    if (pattern.label && entity.entityType?.toLowerCase() !== pattern.label.toLowerCase()) {
      return false;
    }
    return Object.entries(pattern.properties).every(([key, rawValue]) => {
      const expected = resolveValue(rawValue, context.parameters);
      return valuesEqual(readEntityProperty(entity, [key]), expected);
    });
  }

  private matchesRelationshipProperties(
    relationship: GraphRelationship,
    pattern: RelationshipPattern,
    context: QueryContext,
  ): boolean {
    return Object.entries(pattern.properties).every(([key, rawValue]) => {
      const expected = resolveValue(rawValue, context.parameters);
      if (RELATIONSHIP_COLUMN_NAMES.has(key)) {
        return valuesEqual((relationship as unknown as Record<string, unknown>)[key], expected);
      }
      return valuesEqual(readRelationshipProperty(relationship, [key]), expected);
    });
  }

  private extendScope(
    scope: Scope,
    additions: { nodes?: Record<string, GraphEntity>; edges?: Record<string, GraphRelationship> },
  ): Scope {
    return {
      nodes: additions.nodes ? { ...scope.nodes, ...additions.nodes } : scope.nodes,
      edges: additions.edges ? { ...scope.edges, ...additions.edges } : scope.edges,
    };
  }

  // -------------------------------------------------------------------------
  // Projection, aggregation and ordering
  // -------------------------------------------------------------------------

  private project(
    parsed: ParsedGraphQuery,
    scopes: Scope[],
    context: QueryContext,
  ): { rows: ProjectedRow[]; type: GraphQueryResultType } {
    const hasAggregate = parsed.returns.some((item) => item.expression.kind === 'aggregate');

    if (!hasAggregate) {
      const rows = scopes.map((scope) => {
        const values: Record<string, unknown> = {};
        for (const item of parsed.returns) {
          values[item.alias] = this.readOperand(item.expression as Operand, scope, context);
        }
        return { values, scope };
      });
      return { rows, type: this.detectRowType(parsed, rows) };
    }

    const groupItems = parsed.returns.filter((item) => item.expression.kind !== 'aggregate');
    const aggregateItems = parsed.returns.filter(
      (item): item is ReturnItem & { expression: { kind: 'aggregate'; fn: AggregateFunction; operand?: Operand; distinct: boolean } } =>
        item.expression.kind === 'aggregate',
    );

    const groups = new Map<string, { keyValues: Record<string, unknown>; scopes: Scope[] }>();

    if (!groupItems.length) {
      groups.set('__ungrouped__', { keyValues: {}, scopes: [...scopes] });
    } else {
      for (const scope of scopes) {
        const keyValues: Record<string, unknown> = {};
        for (const item of groupItems) {
          keyValues[item.alias] = this.readOperand(item.expression as Operand, scope, context);
        }
        const key = JSON.stringify(keyValues);
        const existing = groups.get(key);
        if (existing) {
          existing.scopes.push(scope);
        } else {
          groups.set(key, { keyValues, scopes: [scope] });
        }
      }
    }

    const rows: ProjectedRow[] = [];
    for (const group of groups.values()) {
      const values: Record<string, unknown> = { ...group.keyValues };
      for (const item of aggregateItems) {
        values[item.alias] = this.computeAggregate(item.expression, group.scopes, context);
      }
      rows.push({ values, scope: group.scopes[0] ?? null });
    }

    return { rows, type: 'aggregation' };
  }

  private detectRowType(parsed: ParsedGraphQuery, rows: ProjectedRow[]): GraphQueryResultType {
    if (!rows.length) return 'table';
    const sample = rows[0].scope;
    if (!sample) return 'table';
    const allNodes = parsed.returns.every(
      (item) => item.expression.kind === 'var' && Boolean(sample.nodes[(item.expression as any).name]),
    );
    if (allNodes) return 'nodes';
    const allEdges = parsed.returns.every(
      (item) => item.expression.kind === 'var' && Boolean(sample.edges[(item.expression as any).name]),
    );
    if (allEdges) return 'edges';
    return 'table';
  }

  private computeAggregate(
    expression: { kind: 'aggregate'; fn: AggregateFunction; operand?: Operand; distinct: boolean },
    scopes: Scope[],
    context: QueryContext,
  ): unknown {
    if (expression.fn === 'count') {
      if (!expression.operand) return scopes.length;
      const values = scopes
        .map((scope) => this.readOperand(expression.operand as Operand, scope, context))
        .filter((value) => value !== null && value !== undefined);
      return expression.distinct ? new Set(values.map((value) => JSON.stringify(value))).size : values.length;
    }

    if (expression.fn === 'countDistinct') {
      const values = scopes
        .map((scope) => this.readOperand(expression.operand as Operand, scope, context))
        .filter((value) => value !== null && value !== undefined);
      return new Set(values.map((value) => JSON.stringify(value))).size;
    }

    if (expression.fn === 'collect') {
      return scopes
        .map((scope) => this.readOperand(expression.operand as Operand, scope, context))
        .filter((value) => value !== null && value !== undefined);
    }

    const numbers = scopes
      .map((scope) => this.readOperand(expression.operand as Operand, scope, context))
      .filter((value): value is number => typeof value === 'number' && Number.isFinite(value));

    switch (expression.fn) {
      case 'sum':
        return numbers.reduce((total, value) => total + value, 0);
      case 'avg':
        return numbers.length ? numbers.reduce((total, value) => total + value, 0) / numbers.length : null;
      case 'min':
        return numbers.length ? numbers.reduce((total, value) => (value < total ? value : total), numbers[0]) : null;
      case 'max':
        return numbers.length ? numbers.reduce((total, value) => (value > total ? value : total), numbers[0]) : null;
      default:
        return null;
    }
  }

  private distinctRows(rows: ProjectedRow[]): ProjectedRow[] {
    const seen = new Set<string>();
    return rows.filter((row) => {
      const key = JSON.stringify(row.values);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }

  private orderRows(parsed: ParsedGraphQuery, rows: ProjectedRow[], context: QueryContext): ProjectedRow[] {
    if (!parsed.orderBy.length) return rows;

    return [...rows].sort((left, right) => {
      for (const item of parsed.orderBy) {
        const leftValue = this.resolveOrderValue(item.expression, left, context);
        const rightValue = this.resolveOrderValue(item.expression, right, context);
        const comparison = compareOrderValues(leftValue, rightValue);
        if (comparison !== 0) {
          return item.direction === 'DESC' ? -comparison : comparison;
        }
      }
      return 0;
    });
  }

  private resolveOrderValue(
    expression: ReturnExpression,
    row: ProjectedRow,
    context: QueryContext,
  ): unknown {
    if (expression.kind === 'aggregate') {
      const alias = aggregateAlias(expression);
      return row.values[alias] ?? null;
    }
    if (expression.kind === 'var') {
      if (Object.prototype.hasOwnProperty.call(row.values, expression.name)) {
        return row.values[expression.name];
      }
    }
    if (expression.kind === 'prop') {
      const alias = `${expression.name}.${expression.path.join('.')}`;
      if (Object.prototype.hasOwnProperty.call(row.values, alias)) {
        return row.values[alias];
      }
    }
    if (row.scope) {
      return this.readOperand(expression, row.scope, context);
    }
    return null;
  }

  // -------------------------------------------------------------------------
  // Operand and predicate evaluation
  // -------------------------------------------------------------------------

  private readOperand(operand: Operand, scope: Scope, context: QueryContext): unknown {
    switch (operand.kind) {
      case 'literal':
        return operand.value;
      case 'param':
        return context.parameters[operand.name] ?? null;
      case 'var': {
        const node = scope.nodes[operand.name];
        if (node) return node;
        const edge = scope.edges[operand.name];
        return edge ?? null;
      }
      case 'prop': {
        const base = scope.nodes[operand.name] ?? scope.edges[operand.name] ?? null;
        return readPath(base, operand.path);
      }
      default:
        return null;
    }
  }

  private evaluatePredicate(predicate: Predicate, scope: Scope, context: QueryContext): boolean {
    switch (predicate.kind) {
      case 'and':
        return (
          this.evaluatePredicate(predicate.left, scope, context) &&
          this.evaluatePredicate(predicate.right, scope, context)
        );
      case 'or':
        return (
          this.evaluatePredicate(predicate.left, scope, context) ||
          this.evaluatePredicate(predicate.right, scope, context)
        );
      case 'not':
        return !this.evaluatePredicate(predicate.expr, scope, context);
      case 'null': {
        const value = this.readOperand(predicate.operand, scope, context);
        const isNull = value === null || value === undefined;
        return predicate.negated ? !isNull : isNull;
      }
      case 'truthy':
        return Boolean(this.readOperand(predicate.operand, scope, context));
      case 'text': {
        const left = this.readOperand(predicate.operand, scope, context);
        const right = this.readOperand(predicate.value, scope, context);
        if (left === null || left === undefined || right === null || right === undefined) return false;
        const haystack = String(left).toLowerCase();
        const needle = String(right).toLowerCase();
        if (predicate.mode === 'contains') return haystack.includes(needle);
        if (predicate.mode === 'starts') return haystack.startsWith(needle);
        return haystack.endsWith(needle);
      }
      case 'in': {
        const left = this.readOperand(predicate.operand, scope, context);
        return predicate.values.some((candidate) =>
          valuesEqual(left, this.readOperand(candidate, scope, context)),
        );
      }
      case 'compare': {
        const left = this.readOperand(predicate.left, scope, context);
        const right = this.readOperand(predicate.right, scope, context);
        return compareValues(left, right, predicate.op);
      }
      default:
        return false;
    }
  }

  private assertWithinDeadline(context: QueryContext): void {
    if (Date.now() > context.deadline) {
      throw new GraphQueryError('Graph query exceeded its execution time budget', 'TIMEOUT');
    }
  }

  // -------------------------------------------------------------------------
  // Gremlin
  // -------------------------------------------------------------------------

  private async executeGremlin(query: string, context: QueryContext): Promise<GraphQueryExecutionResult> {
    const steps = splitGremlinSteps(query);
    if (!steps.length) {
      throw new GraphQueryError('Gremlin traversal must not be empty', 'PARSE_ERROR');
    }

    let index = 0;
    if (steps[0].toLowerCase() === 'g') index = 1;

    const labels = new Map<string, GremlinItem[]>();
    let items: GremlinItem[] = [];
    let kind: GremlinItemKind = 'node';

    for (; index < steps.length; index += 1) {
      this.assertWithinDeadline(context);
      const step = steps[index];
      const name = gremlinStepName(step);
      const args = parseGremlinArguments(step);

      switch (name) {
        case 'V': {
          kind = 'node';
          const entities = await this.loadAllEntities(context);
          items = entities.map((entity) => ({ kind: 'node', value: entity }));
          break;
        }
        case 'E': {
          kind = 'edge';
          const relationships = await this.loadAllRelationships(context);
          items = relationships.map((relationship) => ({ kind: 'edge', value: relationship }));
          break;
        }
        case 'has': {
          items = this.filterByHas(items, args, kind);
          break;
        }
        case 'hasNot': {
          items = this.filterByHasNot(items, args, kind);
          break;
        }
        case 'out':
        case 'in':
        case 'both': {
          items = await this.traverseToVertices(items, name, args, context);
          kind = 'node';
          break;
        }
        case 'outE':
        case 'inE':
        case 'bothE': {
          items = await this.traverseToEdges(items, name, args, context);
          kind = 'edge';
          break;
        }
        case 'values': {
          const key = args[0];
          items = items.map((item) => ({ kind: 'value', value: readPath(this.itemBase(item), [key]) }));
          kind = 'value';
          break;
        }
        case 'valueMap':
        case 'elementMap': {
          items = items.map((item) => ({ kind: 'value', value: this.itemValueMap(item) }));
          kind = 'value';
          break;
        }
        case 'id': {
          items = items.map((item) => ({ kind: 'value', value: this.itemId(item) }));
          kind = 'value';
          break;
        }
        case 'count': {
          items = [{ kind: 'value', value: items.length }];
          kind = 'value';
          break;
        }
        case 'limit': {
          const limit = Number(args[0]);
          if (Number.isFinite(limit) && limit >= 0) {
            items = items.slice(0, limit);
          }
          break;
        }
        case 'dedup': {
          const seen = new Set<string>();
          items = items.filter((item) => {
            const key = JSON.stringify(item.value);
            if (seen.has(key)) return false;
            seen.add(key);
            return true;
          });
          break;
        }
        case 'order': {
          break;
        }
        case 'by': {
          items = this.orderGremlinItems(items, args);
          break;
        }
        case 'as': {
          labels.set(args[0], [...items]);
          break;
        }
        case 'select': {
          items = this.selectGremlinItems(items, args, labels);
          kind = 'value';
          break;
        }
        default:
          throw new GraphQueryError(
            `Unsupported Gremlin step '${name}'. Supported steps are V, E, has, hasNot, out, in, both, outE, inE, bothE, values, valueMap, elementMap, id, count, limit, dedup, order, by, as and select.`,
            'UNSUPPORTED',
          );
      }
    }

    const rows = items.map((item) => this.gremlinItemToRow(item, kind));

    return {
      type: kind === 'node' ? 'nodes' : kind === 'edge' ? 'edges' : 'scalar',
      columns: kind === 'node'
        ? ['id', 'entityType', 'name', 'status', 'properties']
        : kind === 'edge'
          ? ['id', 'relationshipType', 'sourceEntityId', 'targetEntityId', 'weight']
          : ['value'],
      rows,
      nodesScanned: context.nodesScanned,
      edgesTraversed: context.edgesTraversed,
      resultSizeBytes: JSON.stringify(rows).length,
      plan: {
        dialect: 'gremlin',
        steps: steps.map((step) => gremlinStepName(step)),
      },
    };
  }

  private async loadAllEntities(context: QueryContext): Promise<GraphEntity[]> {
    const entities = await this.entityRepo.find({
      where: { organizationId: context.organizationId },
      take: context.entityScanLimit,
    });
    context.nodesScanned += entities.length;
    for (const entity of entities) {
      context.entityCache.set(entity.id, entity);
    }
    return entities;
  }

  private async loadAllRelationships(context: QueryContext): Promise<GraphRelationship[]> {
    const relationships = await this.relationshipRepo.find({
      where: { organizationId: context.organizationId },
      take: context.entityScanLimit,
    });
    context.edgesTraversed += relationships.length;
    return relationships;
  }

  private filterByHas(items: GremlinItem[], args: string[], kind: GremlinItemKind): GremlinItem[] {
    if (args.length === 1) {
      const key = args[0];
      return items.filter((item) => readPath(this.itemBase(item), [key]) !== null);
    }
    if (args.length === 2) {
      const [key, expected] = args;
      return items.filter((item) => valuesEqual(readPath(this.itemBase(item), [key]), expected));
    }
    if (args.length >= 3) {
      const [label, key, expected] = args;
      return items.filter(
        (item) =>
          this.labelMatches(item, label, kind) &&
          valuesEqual(readPath(this.itemBase(item), [key]), expected),
      );
    }
    return items;
  }

  private filterByHasNot(items: GremlinItem[], args: string[], kind: GremlinItemKind): GremlinItem[] {
    if (args.length === 2) {
      const [key, expected] = args;
      return items.filter((item) => !valuesEqual(readPath(this.itemBase(item), [key]), expected));
    }
    if (args.length >= 3) {
      const [label, key, expected] = args;
      return items.filter(
        (item) =>
          !this.labelMatches(item, label, kind) ||
          !valuesEqual(readPath(this.itemBase(item), [key]), expected),
      );
    }
    return items;
  }

  private labelMatches(item: GremlinItem, label: string, kind: GremlinItemKind): boolean {
    const expected = label.toLowerCase();
    if (item.kind === 'node') {
      const entity = item.value as GraphEntity;
      return entity.entityType?.toLowerCase() === expected;
    }
    if (item.kind === 'edge') {
      const relationship = item.value as GraphRelationship;
      return relationship.relationshipType?.toLowerCase() === expected;
    }
    return false;
  }

  private async traverseToVertices(
    items: GremlinItem[],
    direction: 'out' | 'in' | 'both',
    args: string[],
    context: QueryContext,
  ): Promise<GremlinItem[]> {
    const types = args.map((type) => type.toLowerCase());
    const result: GremlinItem[] = [];

    for (const item of items) {
      if (item.kind !== 'node') continue;
      const entity = item.value as GraphEntity;
      const relationships = await this.relationshipsForNode(entity.id, { types, direction: 'out' }, context);

      for (const relationship of relationships) {
        const neighbours: string[] = [];
        if (direction === 'out') {
          neighbours.push(relationship.targetEntityId);
        } else if (direction === 'in') {
          neighbours.push(relationship.sourceEntityId);
        } else {
          if (relationship.sourceEntityId !== entity.id) neighbours.push(relationship.sourceEntityId);
          if (relationship.targetEntityId !== entity.id) neighbours.push(relationship.targetEntityId);
        }

        for (const neighbourId of neighbours) {
          const neighbour = await this.loadEntity(neighbourId, context);
          if (neighbour) result.push({ kind: 'node', value: neighbour });
        }
      }
    }

    return result;
  }

  private async traverseToEdges(
    items: GremlinItem[],
    direction: 'outE' | 'inE' | 'bothE',
    args: string[],
    context: QueryContext,
  ): Promise<GremlinItem[]> {
    const types = args.map((type) => type.toLowerCase());
    const result: GremlinItem[] = [];

    for (const item of items) {
      if (item.kind !== 'node') continue;
      const entity = item.value as GraphEntity;
      const relationships = await this.relationshipsForNode(entity.id, { types, direction: 'out' }, context);

      for (const relationship of relationships) {
        if (direction === 'outE' && relationship.sourceEntityId !== entity.id) continue;
        if (direction === 'inE' && relationship.targetEntityId !== entity.id) continue;
        result.push({ kind: 'edge', value: relationship });
      }
    }

    return result;
  }

  private orderGremlinItems(items: GremlinItem[], args: string[]): GremlinItem[] {
    const key = args[0];
    const direction = (args[1] ?? 'asc').toLowerCase() === 'desc' ? -1 : 1;
    return [...items].sort(
      (left, right) =>
        direction *
        compareOrderValues(
          readPath(this.itemBase(left), [key]),
          readPath(this.itemBase(right), [key]),
        ),
    );
  }

  private selectGremlinItems(
    items: GremlinItem[],
    args: string[],
    labels: Map<string, GremlinItem[]>,
  ): GremlinItem[] {
    if (!args.length) return items;

    const selections = args.map((label) => {
      const selection = labels.get(label);
      if (!selection) {
        throw new GraphQueryError(
          `select() references '${label}' which was never introduced with as('${label}')`,
          'PARSE_ERROR',
        );
      }
      return selection;
    });

    let combinations: GremlinItem[][] = [[]];
    for (const selection of selections) {
      const next: GremlinItem[][] = [];
      for (const combination of combinations) {
        for (const item of selection) {
          next.push([...combination, item]);
        }
      }
      combinations = next;
    }

    return combinations.map((combination) => ({
      kind: 'value',
      value:
        combination.length === 1
          ? combination[0].value
          : combination.map((item) => this.itemBase(item)),
    }));
  }

  private itemBase(item: GremlinItem): unknown {
    if (item.kind === 'node' || item.kind === 'edge') return item.value;
    return item.value;
  }

  private itemValueMap(item: GremlinItem): Record<string, unknown> {
    const base = this.itemBase(item);
    if (!base || typeof base !== 'object') return { value: base ?? null };
    const map: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(base as Record<string, unknown>)) {
      if (value === undefined) continue;
      map[key] = value;
    }
    return map;
  }

  private itemId(item: GremlinItem): string | null {
    if (item.kind === 'node' || item.kind === 'edge') {
      return (item.value as GraphEntity).id ?? null;
    }
    return null;
  }

  private gremlinItemToRow(item: GremlinItem, kind: GremlinItemKind): Record<string, unknown> {
    if (kind === 'node' && item.kind === 'node') {
      const entity = item.value as GraphEntity;
      return {
        id: entity.id,
        entityType: entity.entityType,
        name: entity.name,
        description: entity.description,
        status: entity.status,
        sourceId: entity.sourceId,
        sourceSystem: entity.sourceSystem,
        confidence: entity.confidence,
        properties: entity.properties ?? null,
        attributes: entity.attributes ?? null,
        tags: entity.tags ?? null,
        categories: entity.categories ?? null,
        createdAt: entity.createdAt,
        updatedAt: entity.updatedAt,
      };
    }

    if (kind === 'edge' && item.kind === 'edge') {
      const relationship = item.value as GraphRelationship;
      return {
        id: relationship.id,
        relationshipType: relationship.relationshipType,
        direction: relationship.direction,
        sourceEntityId: relationship.sourceEntityId,
        targetEntityId: relationship.targetEntityId,
        weight: relationship.weight,
        confidence: relationship.confidence,
        status: relationship.status,
        properties: relationship.properties ?? null,
        createdAt: relationship.createdAt,
        updatedAt: relationship.updatedAt,
      };
    }

    return { value: item.value ?? null };
  }
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function aggregateAlias(expression: {
  kind: 'aggregate';
  fn: AggregateFunction;
  operand?: Operand;
  distinct: boolean;
}): string {
  if (expression.fn === 'count' && !expression.operand) return 'count(*)';
  const operand = expression.operand
    ? expression.operand.kind === 'var'
      ? expression.operand.name
      : expression.operand.kind === 'prop'
        ? `${expression.operand.name}.${expression.operand.path.join('.')}`
        : expression.operand.kind === 'param'
          ? `$${expression.operand.name}`
          : JSON.stringify(expression.operand.value ?? null)
    : '*';
  return `${expression.fn}(${operand})`;
}

function resolveValue(value: unknown, parameters: Record<string, unknown>): unknown {
  if (isParamRef(value)) {
    return parameters[value.__param] ?? null;
  }
  return value;
}

function readPath(base: unknown, path: string[]): unknown {
  let current: any = base;
  for (const key of path) {
    if (current === null || current === undefined) return null;
    if (typeof current !== 'object') return null;
    if (key in current) {
      current = current[key];
      continue;
    }
    if (current.properties && typeof current.properties === 'object' && key in current.properties) {
      current = current.properties[key];
      continue;
    }
    if (current.attributes && typeof current.attributes === 'object' && key in current.attributes) {
      current = current.attributes[key];
      continue;
    }
    if (current.customFields && typeof current.customFields === 'object' && key in current.customFields) {
      current = current.customFields[key];
      continue;
    }
    return null;
  }
  return current === undefined ? null : current;
}

function readEntityProperty(entity: GraphEntity, path: string[]): unknown {
  return readPath(entity, path);
}

function readRelationshipProperty(relationship: GraphRelationship, path: string[]): unknown {
  return readPath(relationship, path);
}

function valuesEqual(left: unknown, right: unknown): boolean {
  if (left === null || left === undefined) return right === null || right === undefined;
  if (right === null || right === undefined) return false;
  if (typeof left === 'number' && typeof right === 'number') return left === right;
  if (typeof left === 'number' && typeof right === 'string') {
    const numeric = Number(right);
    return right.trim() !== '' && !Number.isNaN(numeric) && numeric === left;
  }
  if (typeof left === 'string' && typeof right === 'number') return valuesEqual(right, left);
  if (typeof left === 'boolean' || typeof right === 'boolean') return Boolean(left) === Boolean(right);
  if (typeof left === 'object' || typeof right === 'object') {
    return JSON.stringify(left) === JSON.stringify(right);
  }
  return String(left) === String(right);
}

function compareValues(left: unknown, right: unknown, operator: string): boolean {
  switch (operator) {
    case '=':
      return valuesEqual(left, right);
    case '<>':
    case '!=':
      return !valuesEqual(left, right);
    default:
      break;
  }

  if (left === null || left === undefined || right === null || right === undefined) return false;

  const a = left as any;
  const b = right as any;
  switch (operator) {
    case '<':
      return a < b;
    case '<=':
      return a <= b;
    case '>':
      return a > b;
    case '>=':
      return a >= b;
    default:
      return false;
  }
}

function compareOrderValues(left: unknown, right: unknown): number {
  if (left === null || left === undefined) {
    return right === null || right === undefined ? 0 : -1;
  }
  if (right === null || right === undefined) return 1;
  if (typeof left === 'number' && typeof right === 'number') {
    if (left === right) return 0;
    return left < right ? -1 : 1;
  }
  const a = String(left);
  const b = String(right);
  if (a === b) return 0;
  return a < b ? -1 : 1;
}
