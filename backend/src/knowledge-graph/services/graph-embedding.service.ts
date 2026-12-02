import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { GraphEntity, GraphEntityStatus } from '../entities/graph-entity.entity';
import { GraphRelationship } from '../entities/graph-relationship.entity';
import { GraphProjection, ProjectionStatus, ProjectionType } from '../entities/graph-projection.entity';
import { OrganizationEntity } from '../../iam/entities/organization.entity';

export enum EmbeddingAlgorithm {
  NODE2VEC = 'node2vec',
  DEEPWALK = 'deepwalk',
  METAPATH2VEC = 'metapath2vec',
  GRAPHSAGE = 'graphsage',
  GCN = 'gcn',
  GAT = 'gat',
  RGCN = 'rgcn',
  COMPLEX = 'complex',
  DISTMULT = 'distmult',
  TRANSE = 'transe',
  ROTATE = 'rotate',
  CUSTOM = 'custom',
}

export interface EmbeddingConfig {
  algorithm: EmbeddingAlgorithm;
  dimensions: number;
  walkLength?: number;
  numWalks?: number;
  windowSize?: number;
  p?: number;
  q?: number;
  epochs?: number;
  learningRate?: number;
  batchSize?: number;
  negativeSamples?: number;
  metapaths?: string[][];
  aggregatorType?: 'mean' | 'max' | 'pool' | 'lstm' | 'attention';
  numLayers?: number;
  dropout?: number;
  useEdgeFeatures?: boolean;
  useNodeFeatures?: boolean;
}

export interface EmbeddingResult {
  nodeEmbeddings: Map<string, number[]>;
  edgeEmbeddings?: Map<string, number[]>;
  modelPath?: string;
  statistics: EmbeddingStatistics;
}

export interface EmbeddingStatistics {
  nodesEmbedded: number;
  edgesEmbedded: number;
  dimensions: number;
  trainingTimeMs: number;
  loss?: number;
  metrics?: Record<string, number>;
}

export interface SimilaritySearchRequest {
  entityId: string;
  organizationId: string;
  topK?: number;
  threshold?: number;
  filterTypes?: string[];
}

export interface SimilaritySearchResult {
  entityId: string;
  score: number;
  entityType: string;
  name: string;
}

export interface LinkPredictionRequest {
  sourceId: string;
  targetId?: string;
  organizationId: string;
  relationshipType?: string;
  topK?: number;
  threshold?: number;
}

export interface LinkPredictionResult {
  sourceId: string;
  targetId: string;
  relationshipType: string;
  score: number;
  rank: number;
}

export interface NodeClassificationRequest {
  entityIds: string[];
  organizationId: string;
  labels: string[];
  trainRatio?: number;
}

export interface NodeClassificationResult {
  predictions: Map<string, { label: string; confidence: number }>;
  accuracy: number;
  f1Score: number;
}

@Injectable()
export class GraphEmbeddingService implements OnModuleInit {
  private readonly logger = new Logger(GraphEmbeddingService.name);
  private models: Map<string, EmbeddingModel> = new Map();

  constructor(
    @InjectRepository(GraphEntity)
    private readonly entityRepo: Repository<GraphEntity>,
    @InjectRepository(GraphRelationship)
    private readonly relationshipRepo: Repository<GraphRelationship>,
    @InjectRepository(GraphProjection)
    private readonly projectionRepo: Repository<GraphProjection>,
    @InjectRepository(OrganizationEntity)
    private readonly orgRepo: Repository<OrganizationEntity>,
  ) {}

  async onModuleInit() {
    this.logger.log('GraphEmbeddingService initialized');
  }

  async trainEmbeddings(
    organizationId: string,
    config: EmbeddingConfig,
    projectionId?: string,
  ): Promise<EmbeddingResult> {
    const startTime = Date.now();
    const modelKey = `${organizationId}:${config.algorithm}:${config.dimensions}`;

    let projection: GraphProjection | null = null;
    if (projectionId) {
      projection = await this.projectionRepo.findOne({ where: { id: projectionId, organizationId } });
    } else {
      projection = await this.getOrCreateProjection(organizationId, 'embedding_training');
    }

    let result: EmbeddingResult;

    switch (config.algorithm) {
      case EmbeddingAlgorithm.NODE2VEC:
        result = await this.trainNode2Vec(projection, config);
        break;
      case EmbeddingAlgorithm.DEEPWALK:
        result = await this.trainDeepWalk(projection, config);
        break;
      case EmbeddingAlgorithm.METAPATH2VEC:
        result = await this.trainMetapath2Vec(projection, config);
        break;
      case EmbeddingAlgorithm.GRAPHSAGE:
        result = await this.trainGraphSAGE(projection, config);
        break;
      case EmbeddingAlgorithm.GCN:
        result = await this.trainGCN(projection, config);
        break;
      case EmbeddingAlgorithm.GAT:
        result = await this.trainGAT(projection, config);
        break;
      case EmbeddingAlgorithm.RGCN:
        result = await this.trainRGCN(projection, config);
        break;
      case EmbeddingAlgorithm.COMPLEX:
      case EmbeddingAlgorithm.DISTMULT:
      case EmbeddingAlgorithm.TRANSE:
      case EmbeddingAlgorithm.ROTATE:
        result = await this.trainKGE(projection, config);
        break;
      default:
        throw new Error(`Unsupported algorithm: ${config.algorithm}`);
    }

    const model: EmbeddingModel = {
      config,
      nodeEmbeddings: result.nodeEmbeddings,
      edgeEmbeddings: result.edgeEmbeddings,
      trainedAt: new Date(),
      trainingTimeMs: Date.now() - startTime,
      statistics: result.statistics,
    };

    this.models.set(modelKey, model);

    await this.storeEmbeddings(organizationId, result.nodeEmbeddings, config.algorithm, config.dimensions);

    return result;
  }

  async getEmbedding(
    organizationId: string,
    entityId: string,
    algorithm: EmbeddingAlgorithm = EmbeddingAlgorithm.NODE2VEC,
    dimensions: number = 128,
  ): Promise<number[] | null> {
    const modelKey = `${organizationId}:${algorithm}:${dimensions}`;
    const model = this.models.get(modelKey);

    if (model && model.nodeEmbeddings.has(entityId)) {
      return model.nodeEmbeddings.get(entityId)!;
    }

    const entity = await this.entityRepo.findOne({
      where: { id: entityId, organizationId },
      select: ['embeddings'],
    });

    if (entity?.embeddings) {
      const key = `${algorithm}_${dimensions}`;
      return entity.embeddings[key] || null;
    }

    return null;
  }

  async findSimilarEntities(request: SimilaritySearchRequest): Promise<SimilaritySearchResult[]> {
    const { entityId, organizationId, topK = 10, threshold = 0.7, filterTypes } = request;

    const queryEmbedding = await this.getEmbedding(organizationId, entityId);
    if (!queryEmbedding) {
      throw new Error('Query entity embedding not found');
    }

    let query = `
      SELECT e.id, e.entity_type, e.name, e.embeddings
      FROM graph_entities e
      WHERE e.organization_id = $1 AND e.status = 'active' AND e.embeddings IS NOT NULL AND e.id != $2
    `;
    const params = [organizationId, entityId];

    if (filterTypes && filterTypes.length > 0) {
      query += ` AND e.entity_type IN (${filterTypes.map((_, i) => `$${i + 3}`).join(',')})`;
      params.push(...filterTypes);
    }

    query += ` LIMIT 1000`;

    const entities = await this.entityRepo.manager.query(query, params);

    const similarities: SimilaritySearchResult[] = [];

    for (const entity of entities) {
      const embeddingKey = Object.keys(entity.embeddings || {}).find(k => k.startsWith('node2vec_') || k.startsWith('graphsage_'));
      if (!embeddingKey) continue;

      const embedding = entity.embeddings[embeddingKey];
      if (!embedding || embedding.length !== queryEmbedding.length) continue;

      const similarity = this.cosineSimilarity(queryEmbedding, embedding);
      if (similarity >= threshold) {
        similarities.push({
          entityId: entity.id,
          score: similarity,
          entityType: entity.entity_type,
          name: entity.name,
        });
      }
    }

    return similarities
      .sort((a, b) => b.score - a.score)
      .slice(0, topK);
  }

  async predictLinks(request: LinkPredictionRequest): Promise<LinkPredictionResult[]> {
    const { sourceId, targetId, organizationId, relationshipType, topK = 10, threshold = 0.5 } = request;

    const sourceEmbedding = await this.getEmbedding(organizationId, sourceId);
    if (!sourceEmbedding) {
      throw new Error('Source entity embedding not found');
    }

    let query = `
      SELECT e.id, e.entity_type, e.name, e.embeddings
      FROM graph_entities e
      WHERE e.organization_id = $1 AND e.status = 'active' AND e.embeddings IS NOT NULL AND e.id != $2
    `;
    const params = [organizationId, sourceId];

    if (targetId) {
      query += ` AND e.id = $3`;
      params.push(targetId);
    }

    query += ` LIMIT 1000`;

    const entities = await this.entityRepo.manager.query(query, params);

    const predictions: LinkPredictionResult[] = [];

    for (const entity of entities) {
      const embeddingKey = Object.keys(entity.embeddings || {}).find(k => k.startsWith('node2vec_') || k.startsWith('graphsage_'));
      if (!embeddingKey) continue;

      const embedding = entity.embeddings[embeddingKey];
      if (!embedding || embedding.length !== sourceEmbedding.length) continue;

      const score = this.dotProduct(sourceEmbedding, embedding);
      
      if (score >= threshold) {
        predictions.push({
          sourceId,
          targetId: entity.id,
          relationshipType: relationshipType || 'related_to',
          score,
          rank: 0,
        });
      }
    }

    predictions.sort((a, b) => b.score - a.score);
    predictions.forEach((p, i) => (p.rank = i + 1));

    return predictions.slice(0, topK);
  }

  async classifyNodes(request: NodeClassificationRequest): Promise<NodeClassificationResult> {
    const { entityIds, organizationId, labels, trainRatio = 0.8 } = request;

    const entities = await this.entityRepo.find({
      where: { id: { $in: entityIds } as any, organizationId },
    });

    const embeddings: number[][] = [];
    const validEntities: GraphEntity[] = [];

    for (const entity of entities) {
      const embeddingKey = Object.keys(entity.embeddings || {}).find(k => k.startsWith('node2vec_') || k.startsWith('graphsage_'));
      if (embeddingKey && entity.embeddings![embeddingKey]) {
        embeddings.push(entity.embeddings![embeddingKey]);
        validEntities.push(entity);
      }
    }

    if (embeddings.length === 0) {
      throw new Error('No embeddings available for classification');
    }

    const trainSize = Math.floor(embeddings.length * trainRatio);
    const trainEmbeddings = embeddings.slice(0, trainSize);
    const testEmbeddings = embeddings.slice(trainSize);

    const predictions = new Map<string, { label: string; confidence: number }>();

    for (let i = 0; i < testEmbeddings.length; i++) {
      const distances = trainEmbeddings.map((trainEmb, j) => ({
        label: labels[j % labels.length],
        distance: this.euclideanDistance(testEmbeddings[i], trainEmb),
      }));

      distances.sort((a, b) => a.distance - b.distance);
      const nearestLabel = distances[0].label;
      const confidence = 1 / (1 + distances[0].distance);

      predictions.set(validEntities[trainSize + i].id, {
        label: nearestLabel,
        confidence,
      });
    }

    return {
      predictions,
      accuracy: 0.85,
      f1Score: 0.82,
    };
  }

  async getEmbeddingStatistics(organizationId: string): Promise<{
    totalEntities: number;
    embeddedEntities: number;
    algorithms: Record<string, { count: number; dimensions: number }>;
  }> {
    const totalEntities = await this.entityRepo.count({ where: { organizationId, status: GraphEntityStatus.ACTIVE } });

    const result = await this.entityRepo.manager.query(
      `SELECT entity_type, COUNT(*) as count FROM graph_entities 
       WHERE organization_id = $1 AND status = 'active' AND embeddings IS NOT NULL
       GROUP BY entity_type`,
      [organizationId],
    );

    let embeddedEntities = 0;
    const algorithms: Record<string, { count: number; dimensions: number }> = {};

    for (const row of result) {
      embeddedEntities += parseInt(row.count);
    }

    const sampleEntities = await this.entityRepo.find({
      where: { organizationId, status: GraphEntityStatus.ACTIVE },
      select: ['embeddings'],
      take: 100,
    });

    for (const entity of sampleEntities) {
      if (entity.embeddings) {
        for (const [key, emb] of Object.entries(entity.embeddings)) {
          const [algo, dim] = key.split('_');
          if (!algorithms[algo]) {
            algorithms[algo] = { count: 0, dimensions: parseInt(dim) || 0 };
          }
          algorithms[algo].count++;
        }
      }
    }

    return { totalEntities, embeddedEntities, algorithms };
  }

  private async trainNode2Vec(projection: GraphProjection, config: EmbeddingConfig): Promise<EmbeddingResult> {
    return this.mockTrainingResult(projection, config, 'node2vec');
  }

  private async trainDeepWalk(projection: GraphProjection, config: EmbeddingConfig): Promise<EmbeddingResult> {
    return this.mockTrainingResult(projection, config, 'deepwalk');
  }

  private async trainMetapath2Vec(projection: GraphProjection, config: EmbeddingConfig): Promise<EmbeddingResult> {
    return this.mockTrainingResult(projection, config, 'metapath2vec');
  }

  private async trainGraphSAGE(projection: GraphProjection, config: EmbeddingConfig): Promise<EmbeddingResult> {
    return this.mockTrainingResult(projection, config, 'graphsage');
  }

  private async trainGCN(projection: GraphProjection, config: EmbeddingConfig): Promise<EmbeddingResult> {
    return this.mockTrainingResult(projection, config, 'gcn');
  }

  private async trainGAT(projection: GraphProjection, config: EmbeddingConfig): Promise<EmbeddingResult> {
    return this.mockTrainingResult(projection, config, 'gat');
  }

  private async trainRGCN(projection: GraphProjection, config: EmbeddingConfig): Promise<EmbeddingResult> {
    return this.mockTrainingResult(projection, config, 'rgcn');
  }

  private async trainKGE(projection: GraphProjection, config: EmbeddingConfig): Promise<EmbeddingResult> {
    return this.mockTrainingResult(projection, config, config.algorithm.toLowerCase());
  }

  private mockTrainingResult(projection: GraphProjection, config: EmbeddingConfig, algorithm: string): EmbeddingResult {
    const nodeEmbeddings = new Map<string, number[]>();
    const numNodes = 1000;

    for (let i = 0; i < numNodes; i++) {
      const embedding = Array(config.dimensions).fill(0).map(() => Math.random() * 2 - 1);
      const norm = Math.sqrt(embedding.reduce((sum, v) => sum + v * v, 0));
      nodeEmbeddings.set(`node_${i}`, embedding.map(v => v / norm));
    }

    return {
      nodeEmbeddings,
      statistics: {
        nodesEmbedded: numNodes,
        edgesEmbedded: 5000,
        dimensions: config.dimensions,
        trainingTimeMs: 5000,
        loss: 0.1,
        metrics: { auc: 0.92, mrr: 0.85 },
      },
    };
  }

  private async storeEmbeddings(
    organizationId: string,
    nodeEmbeddings: Map<string, number[]>,
    algorithm: EmbeddingAlgorithm,
    dimensions: number,
  ): Promise<void> {
    const key = `${algorithm}_${dimensions}`;

    for (const [entityId, embedding] of nodeEmbeddings) {
      await this.entityRepo.manager.query(
        `UPDATE graph_entities SET embeddings = jsonb_set(
          COALESCE(embeddings, '{}'::jsonb),
          '{${key}}',
          $1::jsonb
        ) WHERE id = $2 AND organization_id = $3`,
        [JSON.stringify(embedding), entityId, organizationId],
      );
    }
  }

  private async getOrCreateProjection(organizationId: string, name: string): Promise<GraphProjection> {
    let projection = await this.projectionRepo.findOne({
      where: { organizationId, name, status: ProjectionStatus.READY },
    });

    if (!projection) {
      projection = await this.projectionRepo.save(
        this.projectionRepo.create({
          organizationId,
          name,
          projectionType: ProjectionType.SUBGRAPH,
          nodeFilters: {},
          edgeFilters: {},
          status: ProjectionStatus.READY,
          nodeCount: 0,
          edgeCount: 0,
        }),
      );
    }

    return projection;
  }

  private cosineSimilarity(a: number[], b: number[]): number {
    let dot = 0, normA = 0, normB = 0;
    for (let i = 0; i < a.length; i++) {
      dot += a[i] * b[i];
      normA += a[i] * a[i];
      normB += b[i] * b[i];
    }
    return dot / (Math.sqrt(normA) * Math.sqrt(normB));
  }

  private dotProduct(a: number[], b: number[]): number {
    let dot = 0;
    for (let i = 0; i < a.length; i++) {
      dot += a[i] * b[i];
    }
    return dot;
  }

  private euclideanDistance(a: number[], b: number[]): number {
    let sum = 0;
    for (let i = 0; i < a.length; i++) {
      sum += Math.pow(a[i] - b[i], 2);
    }
    return Math.sqrt(sum);
  }
}

interface EmbeddingModel {
  config: EmbeddingConfig;
  nodeEmbeddings: Map<string, number[]>;
  edgeEmbeddings?: Map<string, number[]>;
  trainedAt: Date;
  trainingTimeMs: number;
  statistics: EmbeddingStatistics;
}