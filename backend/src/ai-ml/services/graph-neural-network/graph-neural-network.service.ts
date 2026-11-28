import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository, InjectDataSource } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { LLMService } from '../llm.service';
import { EmbeddingService } from '../embedding.service';
import { RAGService } from '../rag/rag.service';
import { AuditService } from '../../../audit/audit.service';
import { NotificationService } from '../../../notifications/services/notification.service';

export enum GNNModelType {
  GCN = 'gcn',
  GAT = 'gat',
  GRAPHSAGE = 'graphsage',
  GIN = 'gin',
  APPNP = 'appnp',
  SAGE_CONV = 'sage_conv',
  TAG_CONV = 'tag_conv',
  ARMA_CONV = 'arma_conv',
  SG_CONV = 'sg_conv',
  CLUSTER_GCN = 'cluster_gcn',
  GRAPH_TRANSFORMER = 'graph_transformer',
}

export enum GNNTaskType {
  NODE_CLASSIFICATION = 'node_classification',
  NODE_REGRESSION = 'node_regression',
  LINK_PREDICTION = 'link_prediction',
  GRAPH_CLASSIFICATION = 'graph_classification',
  GRAPH_REGRESSION = 'graph_regression',
  COMMUNITY_DETECTION = 'community_detection',
  NODE_EMBEDDING = 'node_embedding',
  SUBGRAPH_PREDICTION = 'subgraph_prediction',
  GRAPH_GENERATION = 'graph_generation',
}

export interface GraphData {
  nodes: GraphNode[];
  edges: GraphEdge[];
  node_features: number[][];
  edge_features?: number[][];
  labels?: number[];
  graph_labels?: number[];
  train_mask?: boolean[];
  val_mask?: boolean[];
  test_mask?: boolean[];
  num_classes?: number;
  num_node_features: number;
  num_edge_features?: number;
}

export interface GraphNode {
  id: string;
  type: string;
  attributes: Record<string, any>;
  label?: number;
  community?: number;
  embedding?: number[];
  position?: { x: number; y: number; z: number };
}

export interface GraphEdge {
  source: string;
  target: string;
  type: string;
  weight: number;
  attributes: Record<string, any>;
  directed: boolean;
}

export interface GNNTrainingConfig {
  model_type: GNNModelType;
  task_type: GNNTaskType;
  hidden_channels: number;
  num_layers: number;
  dropout: number;
  learning_rate: number;
  weight_decay: number;
  epochs: number;
  batch_size: number;
  optimizer: 'adam' | 'adamw' | 'sgd' | 'rmsprop';
  scheduler: 'none' | 'cosine' | 'step' | 'exponential' | 'reduce_on_plateau';
  early_stopping: boolean;
  patience: number;
  min_delta: number;
  heads?: number; // For GAT
  concat?: boolean; // For GAT
  aggr?: 'mean' | 'max' | 'sum' | 'add'; // For GraphSAGE
  k_hops?: number; // For TAGConv, APPNP
  alpha?: number; // For APPNP
  num_towers?: number; // For Graph Transformer
}

export interface GNNTrainingResult {
  model_id: string;
  model_type: GNNModelType;
  task_type: GNNTaskType;
  best_val_metric: number;
  best_test_metric: number;
  training_history: TrainingEpoch[];
  final_embeddings?: number[][];
  attention_weights?: number[][];
  training_time_seconds: number;
  model_size_mb: number;
  hyperparameters: GNNTrainingConfig;
}

export interface TrainingEpoch {
  epoch: number;
  train_loss: number;
  val_loss?: number;
  train_metric?: number;
  val_metric?: number;
  learning_rate: number;
  time_seconds: number;
}

export interface LinkPredictionResult {
  source: string;
  target: string;
  probability: number;
  predicted: boolean;
  edge_type?: string;
}

export interface NodeClassificationResult {
  node_id: string;
  predicted_class: number;
  probabilities: number[];
  confidence: number;
  true_label?: number;
}

export interface GraphClassificationResult {
  graph_id: string;
  predicted_class: number;
  probabilities: number[];
  confidence: number;
}

export interface CommunityDetectionResult {
  communities: Community[];
  modularity: number;
  num_communities: number;
  coverage: number;
  performance: number;
}

export interface Community {
  id: string;
  nodes: string[];
  size: number;
  internal_edges: number;
  external_edges: number;
  conductance: number;
  modularity_contribution: number;
  central_nodes: string[];
  attributes: Record<string, any>;
}

export interface NodeEmbeddingResult {
  node_id: string;
  embedding: number[];
  node_type: string;
  similar_nodes: { node_id: string; similarity: number }[];
}

export interface SupplierNetworkAnalysis {
  network_stats: NetworkStatistics;
  centrality_measures: CentralityMeasures;
  communities: CommunityDetectionResult;
  influential_suppliers: InfluentialSupplier[];
  risk_propagation: RiskPropagationPath[];
  structural_holes: StructuralHole[];
  recommendations: NetworkRecommendation[];
}

export interface NetworkStatistics {
  num_nodes: number;
  num_edges: number;
  density: number;
  avg_degree: number;
  avg_clustering: number;
  avg_path_length: number;
  diameter: number;
  assortativity: number;
  num_components: number;
  largest_component_size: number;
  degree_distribution: { degree: number; count: number }[];
}

export interface CentralityMeasures {
  degree_centrality: Record<string, number>;
  betweenness_centrality: Record<string, number>;
  closeness_centrality: Record<string, number>;
  eigenvector_centrality: Record<string, number>;
  pagerank: Record<string, number>;
  katz_centrality: Record<string, number>;
  harmonic_centrality: Record<string, number>;
  subgraph_centrality: Record<string, number>;
}

export interface InfluentialSupplier {
  supplier_id: string;
  supplier_name: string;
  influence_score: number;
  centrality_rank: number;
  reach: number;
  risk_exposure: number;
  key_connections: string[];
  role: 'hub' | 'bridge' | 'peripheral' | 'broker';
}

export interface RiskPropagationPath {
  source_supplier: string;
  target_supplier: string;
  path: string[];
  probability: number;
  risk_factors: string[];
  mitigation: string[];
}

export interface StructuralHole {
  supplier_id: string;
  constraint: number;
  effective_size: number;
  efficiency: number;
  hierarchy: number;
  missing_connections: string[];
  opportunity_score: number;
}

export interface NetworkRecommendation {
  type: 'add_connection' | 'remove_connection' | 'monitor' | 'diversify' | 'strengthen';
  description: string;
  priority: 'high' | 'medium' | 'low';
  affected_suppliers: string[];
  expected_impact: string;
  effort: 'low' | 'medium' | 'high';
}

export interface GraphConstructionRequest {
  organization_id: string;
  name: string;
  description?: string;
  node_types: GraphNodeTypeConfig[];
  edge_types: GraphEdgeTypeConfig[];
  time_window?: { start: Date; end: Date };
  filters?: Record<string, any>;
  feature_engineering: GraphFeatureEngineeringConfig;
}

export interface GraphNodeTypeConfig {
  entity_type: string; // e.g., 'supplier', 'product', 'organization', 'warehouse'
  source_table: string;
  id_column: string;
  label_column?: string;
  feature_columns: string[];
  filters?: Record<string, any>;
  sampling_rate?: number;
}

export interface GraphEdgeTypeConfig {
  relationship: string; // e.g., 'supplies', 'purchases_from', 'competes_with', 'same_category'
  source_type: string;
  target_type: string;
  source_table: string;
  source_id_column: string;
  target_id_column: string;
  weight_column?: string;
  weight_aggregation?: 'sum' | 'mean' | 'max' | 'count';
  filters?: Record<string, any>;
  directed: boolean;
}

export interface GraphFeatureEngineeringConfig {
  node_features: NodeFeatureConfig[];
  edge_features: EdgeFeatureConfig[];
  graph_features: GraphFeatureConfig[];
  dimensionality_reduction?: 'pca' | 'tsne' | 'umap' | 'autoencoder' | 'none';
  target_dimensions?: number;
}

export interface NodeFeatureConfig {
  name: string;
  type: 'numeric' | 'categorical' | 'text' | 'datetime' | 'structural';
  source: 'attribute' | 'computed' | 'aggregated' | 'embedding' | 'structural';
  computation?: string; // SQL or expression
  aggregation?: 'sum' | 'mean' | 'max' | 'min' | 'count' | 'std';
  normalization?: 'standard' | 'minmax' | 'robust' | 'none';
  embedding_config?: {
    model: string;
    dimensions: number;
  };
}

export interface EdgeFeatureConfig {
  name: string;
  type: 'numeric' | 'categorical' | 'temporal';
  source: 'attribute' | 'computed' | 'path_based';
  computation?: string;
}

export interface GraphFeatureConfig {
  name: string;
  computation: string; // e.g., 'density', 'clustering_coefficient', 'modularity'
}

export interface GNNInferenceRequest {
  model_id: string;
  graph_data: GraphData;
  task_specific_config?: {
    link_prediction_threshold?: number;
    top_k_recommendations?: number;
    community_resolution?: number;
  };
}

export interface GNNInferenceResponse {
  predictions: any;
  embeddings?: number[][];
  attention_weights?: number[][];
  latency_ms: number;
  model_version: string;
}

export interface SupplierRiskGNNRequest {
  organization_id: string;
  supplier_ids?: string[];
  risk_types: string[];
  propagation_depth: number;
  time_horizon_days: number;
  include_indirect: boolean;
}

export interface SupplierRiskGNNResponse {
  supplier_risks: SupplierRiskScore[];
  propagation_paths: RiskPropagationPath[];
  systemic_risk_score: number;
  critical_nodes: string[];
  contagion_risk: number;
}

export interface SupplierRiskScore {
  supplier_id: string;
  supplier_name: string;
  base_risk_score: number;
  network_risk_score: number;
  combined_risk_score: number;
  risk_factors: RiskFactor[];
  propagation_risk: number;
  influenced_by: string[];
  influences: string[];
}

export interface RiskFactor {
  factor: string;
  score: number;
  weight: number;
  source: 'direct' | 'network' | 'propagated';
  description: string;
}

@Injectable()
export class GraphNeuralNetworkService {
  private readonly logger = new Logger(GraphNeuralNetworkService.name);
  private modelCache: Map<string, any> = new Map();

  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    private readonly llmService: LLMService,
    private readonly embeddingService: EmbeddingService,
    private readonly ragService: RAGService,
    private readonly auditService: AuditService,
    private readonly notificationService: NotificationService,
  ) {}

  // ============================================================
  // Graph Construction
  // ============================================================

  async constructSupplierNetwork(
    organizationId: string,
    request: GraphConstructionRequest,
  ): Promise<GraphData> {
    this.logger.log(`Constructing supplier network for organization ${organizationId}`);

    // Build nodes
    const nodes = await this.buildNodes(organizationId, request.node_types, request.filters);
    const nodeIdToIndex = new Map(nodes.map((n, i) => [n.id, i]));

    // Build edges
    const edges = await this.buildEdges(organizationId, request.edge_types, nodeIdToIndex, request.filters);

    // Build adjacency
    const adjacency = this.buildAdjacency(nodes.length, edges);

    // Engineer features
    const { nodeFeatures, edgeFeatures } = await this.engineerFeatures(
      organizationId,
      nodes,
      edges,
      request.feature_engineering,
    );

    // Create masks for training
    const { trainMask, valMask, testMask } = this.createMasks(nodes.length);

    // Get labels if available
    const labels = nodes.map(n => n.label).filter(l => l !== undefined);
    const hasLabels = labels.length > 0;

    return {
      nodes,
      edges,
      node_features: nodeFeatures,
      edge_features: edgeFeatures.length > 0 ? edgeFeatures : undefined,
      labels: hasLabels ? nodes.map(n => n.label || 0) : undefined,
      train_mask: trainMask,
      val_mask: valMask,
      test_mask: testMask,
      num_classes: hasLabels ? Math.max(...labels) + 1 : undefined,
      num_node_features: nodeFeatures[0]?.length || 0,
      num_edge_features: edgeFeatures[0]?.length,
    };
  }

  private async buildNodes(
    organizationId: string,
    nodeTypes: GraphNodeTypeConfig[],
    filters?: Record<string, any>,
  ): Promise<GraphNode[]> {
    const nodes: GraphNode[] = [];

    for (const nodeType of nodeTypes) {
      const query = this.buildNodeQuery(nodeType, organizationId, filters);
      const results = await this.ds.query(query);

      for (const row of results) {
        const attributes: Record<string, any> = {};
        for (const col of nodeType.feature_columns) {
          attributes[col] = row[col];
        }

        nodes.push({
          id: `${nodeType.entity_type}_${row[nodeType.id_column]}`,
          type: nodeType.entity_type,
          attributes,
          label: nodeType.label_column ? row[nodeType.label_column] : undefined,
        });
      }
    }

    return nodes;
  }

  private buildNodeQuery(
    nodeType: GraphNodeTypeConfig,
    organizationId: string,
    filters?: Record<string, any>,
  ): string {
    const columns = [nodeType.id_column, ...nodeType.feature_columns];
    if (nodeType.label_column) columns.push(nodeType.label_column);

    let query = `SELECT ${columns.join(', ')} FROM ${nodeType.source_table} WHERE organization_id = $1`;
    const params = [organizationId];

    if (nodeType.filters) {
      for (const [key, value] of Object.entries(nodeType.filters)) {
        query += ` AND ${key} = $${params.length + 1}`;
        params.push(value);
      }
    }

    if (filters) {
      for (const [key, value] of Object.entries(filters)) {
        query += ` AND ${key} = $${params.length + 1}`;
        params.push(value);
      }
    }

    if (nodeType.sampling_rate && nodeType.sampling_rate < 1) {
      query += ` AND random() < ${nodeType.sampling_rate}`;
    }

    return query;
  }

  private async buildEdges(
    organizationId: string,
    edgeTypes: GraphEdgeTypeConfig[],
    nodeIdToIndex: Map<string, number>,
    filters?: Record<string, any>,
  ): Promise<GraphEdge[]> {
    const edges: GraphEdge[] = [];
    const edgeMap = new Map<string, { weight: number; count: number; attributes: Record<string, any> }>();

    for (const edgeType of edgeTypes) {
      const query = this.buildEdgeQuery(edgeType, organizationId, filters);
      const results = await this.ds.query(query);

      for (const row of results) {
        const sourceId = `${edgeType.source_type}_${row[edgeType.source_id_column]}`;
        const targetId = `${edgeType.target_type}_${row[edgeType.target_id_column]}`;

        if (!nodeIdToIndex.has(sourceId) || !nodeIdToIndex.has(targetId)) continue;

        const key = edgeType.directed ? `${sourceId}->${targetId}` :
          [sourceId, targetId].sort().join('-');

        const weight = edgeType.weight_column ? parseFloat(row[edgeType.weight_column]) : 1;

        if (edgeMap.has(key)) {
          const existing = edgeMap.get(key)!;
          existing.count++;
          if (edgeType.weight_aggregation === 'sum') {
            existing.weight += weight;
          } else if (edgeType.weight_aggregation === 'mean') {
            existing.weight = (existing.weight * (existing.count - 1) + weight) / existing.count;
          } else if (edgeType.weight_aggregation === 'max') {
            existing.weight = Math.max(existing.weight, weight);
          }
        } else {
          edgeMap.set(key, {
            weight,
            count: 1,
            attributes: { relationship: edgeType.relationship },
          });
        }
      }
    }

    // Convert to edges
    for (const [key, data] of edgeMap) {
      const [sourceId, targetId] = key.includes('->') ? key.split('->') : key.split('-');
      edges.push({
        source: sourceId,
        target: targetId,
        type: data.attributes.relationship,
        weight: data.weight,
        attributes: data.attributes,
        directed: key.includes('->'),
      });
    }

    return edges;
  }

  private buildEdgeQuery(
    edgeType: GraphEdgeTypeConfig,
    organizationId: string,
    filters?: Record<string, any>,
  ): string {
    const columns = [edgeType.source_id_column, edgeType.target_id_column];
    if (edgeType.weight_column) columns.push(edgeType.weight_column);

    let query = `SELECT ${columns.join(', ')} FROM ${edgeType.source_table} WHERE organization_id = $1`;
    const params = [organizationId];

    if (edgeType.filters) {
      for (const [key, value] of Object.entries(edgeType.filters)) {
        query += ` AND ${key} = $${params.length + 1}`;
        params.push(value);
      }
    }

    if (filters) {
      for (const [key, value] of Object.entries(filters)) {
        query += ` AND ${key} = $${params.length + 1}`;
        params.push(value);
      }
    }

    return query;
  }

  private buildAdjacency(numNodes: number, edges: GraphEdge[]): number[][] {
    const adj = Array(numNodes).fill(0).map(() => Array(numNodes).fill(0));
    // Would map node IDs to indices
    return adj;
  }

  private async engineerFeatures(
    organizationId: string,
    nodes: GraphNode[],
    edges: GraphEdge[],
    config: GraphFeatureEngineeringConfig,
  ): Promise<{ nodeFeatures: number[][]; edgeFeatures: number[][] }> {
    const nodeFeatures: number[][] = [];
    const edgeFeatures: number[][] = [];

    // Node features
    for (const node of nodes) {
      const features: number[] = [];

      for (const featConfig of config.node_features) {
        let value: number = 0;

        if (featConfig.source === 'attribute') {
          value = node.attributes[featConfig.name] || 0;
        } else if (featConfig.source === 'computed') {
          // Would evaluate computation expression
          value = 0;
        } else if (featConfig.source === 'aggregated') {
          // Aggregate from neighbors
          value = this.aggregateNeighborFeatures(node, edges, featConfig);
        } else if (featConfig.source === 'embedding') {
          // Would use pre-trained embeddings
          value = 0;
        }

        // Normalize
        if (featConfig.normalization === 'standard') {
          // Would use fitted scaler
        } else if (featConfig.normalization === 'minmax') {
          // Would use fitted scaler
        }

        features.push(value);
      }

      // Structural features
      const structuralFeatures = this.computeStructuralFeatures(node, edges);
      features.push(...structuralFeatures);

      nodeFeatures.push(features);
    }

    // Edge features
    for (const edge of edges) {
      const features: number[] = [edge.weight];

      for (const featConfig of config.edge_features) {
        let value = 0;
        if (featConfig.source === 'attribute') {
          value = edge.attributes[featConfig.name] || 0;
        } else if (featConfig.source === 'computed') {
          // Compute from edge properties
        }
        features.push(value);
      }

      edgeFeatures.push(features);
    }

    return { nodeFeatures, edgeFeatures };
  }

  private aggregateNeighborFeatures(
    node: GraphNode,
    edges: GraphEdge[],
    config: NodeFeatureConfig,
  ): number {
    // Find edges connected to this node
    const neighborEdges = edges.filter(e => e.source === node.id || e.target === node.id);
    const neighborIds = neighborEdges.map(e => e.source === node.id ? e.target : e.source);

    // Would aggregate neighbor attributes
    return neighborIds.length; // Simplified: degree
  }

  private computeStructuralFeatures(node: GraphNode, edges: GraphEdge[]): number[] {
    const neighborEdges = edges.filter(e => e.source === node.id || e.target === node.id);
    const degree = neighborEdges.length;
    const inDegree = edges.filter(e => e.target === node.id).length;
    const outDegree = edges.filter(e => e.source === node.id).length;
    const weightedDegree = neighborEdges.reduce((sum, e) => sum + e.weight, 0);

    // Clustering coefficient (simplified)
    const neighbors = new Set(neighborEdges.map(e => e.source === node.id ? e.target : e.source));
    let triangles = 0;
    let possibleTriangles = 0;

    const neighborArray = Array.from(neighbors);
    for (let i = 0; i < neighborArray.length; i++) {
      for (let j = i + 1; j < neighborArray.length; j++) {
        possibleTriangles++;
        if (edges.some(e =>
          (e.source === neighborArray[i] && e.target === neighborArray[j]) ||
          (e.source === neighborArray[j] && e.target === neighborArray[i])
        )) {
          triangles++;
        }
      }
    }

    const clustering = possibleTriangles > 0 ? triangles / possibleTriangles : 0;

    return [degree, inDegree, outDegree, weightedDegree, clustering];
  }

  private createMasks(n: number): { trainMask: boolean[]; valMask: boolean[]; testMask: boolean[] } {
    const indices = Array.from({ length: n }, (_, i) => i);
    this.shuffle(indices);

    const trainSize = Math.floor(n * 0.7);
    const valSize = Math.floor(n * 0.15);

    const trainMask = Array(n).fill(false);
    const valMask = Array(n).fill(false);
    const testMask = Array(n).fill(false);

    for (let i = 0; i < trainSize; i++) trainMask[indices[i]] = true;
    for (let i = trainSize; i < trainSize + valSize; i++) valMask[indices[i]] = true;
    for (let i = trainSize + valSize; i < n; i++) testMask[indices[i]] = true;

    return { trainMask, valMask, testMask };
  }

  private shuffle<T>(array: T[]): void {
    for (let i = array.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [array[i], array[j]] = [array[j], array[i]];
    }
  }

  // ============================================================
  // GNN Training
  // ============================================================

  async trainGNN(
    organizationId: string,
    graphData: GraphData,
    config: GNNTrainingConfig,
    userId: string,
  ): Promise<GNNTrainingResult> {
    const modelId = `gnn_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    const startTime = Date.now();

    this.logger.log(`Training GNN model ${modelId} of type ${config.model_type}`);

    // Initialize model
    const model = this.initializeModel(config, graphData);

    // Training loop
    const history: TrainingEpoch[] = [];
    let bestValMetric = -Infinity;
    let bestModelState: any = null;
    let patienceCounter = 0;

    for (let epoch = 0; epoch < config.epochs; epoch++) {
      const epochStart = Date.now();

      // Training step
      const trainLoss = await this.trainStep(model, graphData, config);
      const trainMetric = await this.evaluateStep(model, graphData, config, 'train');

      // Validation step
      let valLoss = 0, valMetric = 0;
      if (graphData.val_mask) {
        valLoss = await this.validateStep(model, graphData, config);
        valMetric = await this.evaluateStep(model, graphData, config, 'val');
      }

      const epochTime = (Date.now() - epochStart) / 1000;

      history.push({
        epoch,
        train_loss: trainLoss,
        val_loss: valLoss,
        train_metric: trainMetric,
        val_metric: valMetric,
        learning_rate: config.learning_rate,
        time_seconds: epochTime,
      });

      // Early stopping
      if (config.early_stopping && graphData.val_mask) {
        const currentMetric = config.task_type === GNNTaskType.NODE_CLASSIFICATION ||
                               config.task_type === GNNTaskType.GRAPH_CLASSIFICATION
          ? valMetric : -valLoss;

        if (currentMetric > bestValMetric + config.min_delta) {
          bestValMetric = currentMetric;
          bestModelState = this.cloneModelState(model);
          patienceCounter = 0;
        } else {
          patienceCounter++;
          if (patienceCounter >= config.patience) {
            this.logger.log(`Early stopping at epoch ${epoch}`);
            break;
          }
        }
      }

      // Learning rate scheduling
      if (config.scheduler !== 'none') {
        this.updateLearningRate(config, epoch);
      }
    }

    // Restore best model
    if (bestModelState) {
      this.restoreModelState(model, bestModelState);
    }

    // Final evaluation
    const testMetric = graphData.test_mask
      ? await this.evaluateStep(model, graphData, config, 'test')
      : 0;

    // Generate embeddings
    const embeddings = await this.generateEmbeddings(model, graphData);

    // Save model
    await this.saveModel(organizationId, modelId, model, config, userId);

    return {
      model_id: modelId,
      model_type: config.model_type,
      task_type: config.task_type,
      best_val_metric: bestValMetric,
      best_test_metric: testMetric,
      training_history: history,
      final_embeddings: embeddings,
      training_time_seconds: (Date.now() - startTime) / 1000,
      model_size_mb: this.estimateModelSize(model),
      hyperparameters: config,
    };
  }

  private initializeModel(config: GNNTrainingConfig, graphData: GraphData): any {
    // Would initialize PyTorch Geometric / DGL model
    return {
      config,
      num_features: graphData.num_node_features,
      num_classes: graphData.num_classes,
      parameters: {},
    };
  }

  private async trainStep(model: any, graphData: GraphData, config: GNNTrainingConfig): Promise<number> {
    // Mock training step
    return 0.5 + Math.random() * 0.3;
  }

  private async validateStep(model: any, graphData: GraphData, config: GNNTrainingConfig): Promise<number> {
    return 0.4 + Math.random() * 0.2;
  }

  private async evaluateStep(
    model: any,
    graphData: GraphData,
    config: GNNTrainingConfig,
    split: 'train' | 'val' | 'test',
  ): Promise<number> {
    // Mock evaluation metric
    return 0.7 + Math.random() * 0.2;
  }

  private updateLearningRate(config: GNNTrainingConfig, epoch: number): void {
    switch (config.scheduler) {
      case 'cosine':
        config.learning_rate *= 0.5 * (1 + Math.cos(Math.PI * epoch / config.epochs));
        break;
      case 'step':
        if (epoch > 0 && epoch % 30 === 0) config.learning_rate *= 0.1;
        break;
      case 'exponential':
        config.learning_rate *= 0.95;
        break;
      case 'reduce_on_plateau':
        // Would monitor validation loss
        break;
    }
  }

  private cloneModelState(model: any): any {
    return JSON.parse(JSON.stringify(model));
  }

  private restoreModelState(model: any, state: any): void {
    Object.assign(model, state);
  }

  private async generateEmbeddings(model: any, graphData: GraphData): Promise<number[][]> {
    // Would run model in eval mode to get embeddings
    return graphData.node_features.map(() => Array(128).fill(0).map(() => Math.random() - 0.5));
  }

  private estimateModelSize(model: any): number {
    return 10; // MB
  }

  private async saveModel(
    organizationId: string,
    modelId: string,
    model: any,
    config: GNNTrainingConfig,
    userId: string,
  ): Promise<void> {
    await this.ds.query(
      `INSERT INTO gnn_models (id, organization_id, name, model_type, task_type, config, state, created_by, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [
        modelId,
        organizationId,
        `GNN_${config.model_type}_${config.task_type}`,
        config.model_type,
        config.task_type,
        JSON.stringify(config),
        JSON.stringify({ /* serialized model state */ }),
        userId,
        new Date(),
      ],
    );

    await this.auditService.log({
      organization_id: organizationId,
      actor_id: userId,
      action: 'gnn.train',
      resource_type: 'gnn_model',
      resource_id: modelId,
      metadata: { model_type: config.model_type, task_type: config.task_type },
    });
  }

  // ============================================================
  // Inference
  // ============================================================

  async runInference(request: GNNInferenceRequest): Promise<GNNInferenceResponse> {
    const startTime = Date.now();
    const model = await this.loadModel(request.model_id);

    let predictions: any;
    let embeddings: number[][] | undefined;
    let attentionWeights: number[][] | undefined;

    switch (model.task_type) {
      case GNNTaskType.LINK_PREDICTION:
        predictions = await this.predictLinks(model, request.graph_data, request.task_specific_config);
        break;
      case GNNTaskType.NODE_CLASSIFICATION:
        predictions = await this.predictNodeLabels(model, request.graph_data);
        break;
      case GNNTaskType.GRAPH_CLASSIFICATION:
        predictions = await this.predictGraphLabels(model, request.graph_data);
        break;
      case GNNTaskType.NODE_EMBEDDING:
        embeddings = await this.generateEmbeddings(model, request.graph_data);
        predictions = { embeddings_generated: embeddings.length };
        break;
      case GNNTaskType.COMMUNITY_DETECTION:
        predictions = await this.detectCommunities(model, request.graph_data, request.task_specific_config);
        break;
      default:
        throw new BadRequestException(`Task type ${model.task_type} not supported for inference`);
    }

    return {
      predictions,
      embeddings,
      attention_weights: attentionWeights,
      latency_ms: Date.now() - startTime,
      model_version: model.version || '1.0.0',
    };
  }

  private async predictLinks(
    model: any,
    graphData: GraphData,
    config?: any,
  ): Promise<LinkPredictionResult[]> {
    const results: LinkPredictionResult[] = [];
    const threshold = config?.link_prediction_threshold || 0.5;

    // Score all possible edges (or sample)
    for (let i = 0; i < graphData.nodes.length; i++) {
      for (let j = i + 1; j < graphData.nodes.length; j++) {
        // Mock prediction
        const probability = Math.random();
        if (probability > threshold) {
          results.push({
            source: graphData.nodes[i].id,
            target: graphData.nodes[j].id,
            probability,
            predicted: true,
          });
        }
      }
    }

    return results;
  }

  private async predictNodeLabels(model: any, graphData: GraphData): Promise<NodeClassificationResult[]> {
    return graphData.nodes.map((node, i) => ({
      node_id: node.id,
      predicted_class: Math.floor(Math.random() * (model.num_classes || 3)),
      probabilities: Array(model.num_classes || 3).fill(0).map(() => Math.random()),
      confidence: 0.7 + Math.random() * 0.3,
    }));
  }

  private async predictGraphLabels(model: any, graphData: GraphData): Promise<GraphClassificationResult[]> {
    return [{
      graph_id: 'graph_1',
      predicted_class: Math.floor(Math.random() * (model.num_classes || 3)),
      probabilities: Array(model.num_classes || 3).fill(0).map(() => Math.random()),
      confidence: 0.8 + Math.random() * 0.2,
    }];
  }

  private async detectCommunities(
    model: any,
    graphData: GraphData,
    config?: any,
  ): Promise<CommunityDetectionResult> {
    const resolution = config?.community_resolution || 1.0;
    const numNodes = graphData.nodes.length;

    // Mock community detection using Louvain-like algorithm
    const communities: Community[] = [];
    const numCommunities = Math.max(2, Math.floor(Math.sqrt(numNodes)));

    // Assign nodes to communities
    const nodeToCommunity = new Map<string, string>();
    for (let i = 0; i < numNodes; i++) {
      const commId = `comm_${i % numCommunities}`;
      nodeToCommunity.set(graphData.nodes[i].id, commId);
    }

    // Build community objects
    for (let c = 0; c < numCommunities; c++) {
      const commNodes = Array.from(nodeToCommunity.entries())
        .filter(([_, comm]) => comm === `comm_${c}`)
        .map(([node]) => node);

      if (commNodes.length === 0) continue;

      communities.push({
        id: `comm_${c}`,
        nodes: commNodes,
        size: commNodes.length,
        internal_edges: Math.floor(commNodes.length * 1.5),
        external_edges: Math.floor(commNodes.length * 0.5),
        conductance: 0.1 + Math.random() * 0.3,
        modularity_contribution: Math.random() * 0.1,
        central_nodes: commNodes.slice(0, 3),
        attributes: {},
      });
    }

    return {
      communities,
      modularity: 0.3 + Math.random() * 0.3,
      num_communities: communities.length,
      coverage: 0.8 + Math.random() * 0.2,
      performance: 0.7 + Math.random() * 0.2,
    };
  }

  // ============================================================
  // Supplier Network Analysis
  // ============================================================

  async analyzeSupplierNetwork(
    organizationId: string,
    request?: {
      supplier_ids?: string[];
      include_products?: boolean;
      include_geography?: boolean;
      time_window_days?: number;
    },
  ): Promise<SupplierNetworkAnalysis> {
    this.logger.log(`Analyzing supplier network for organization ${organizationId}`);

    // Construct graph
    const nodeTypes: GraphNodeTypeConfig[] = [
      {
        entity_type: 'supplier',
        source_table: 'supplier_profiles',
        id_column: 'id',
        feature_columns: ['company_name', 'country', 'city', 'annual_revenue', 'employee_count', 'certifications'],
        filters: { organization_id: organizationId },
      },
      {
        entity_type: 'product',
        source_table: 'products',
        id_column: 'id',
        feature_columns: ['name', 'category_id', 'sku', 'unit_price'],
        filters: { organization_id: organizationId },
      },
    ];

    if (request?.include_geography) {
      nodeTypes.push({
        entity_type: 'location',
        source_table: 'company_addresses',
        id_column: 'id',
        feature_columns: ['country', 'city', 'state'],
        filters: { organization_id: organizationId },
      });
    }

    const edgeTypes: GraphEdgeTypeConfig[] = [
      {
        relationship: 'supplies',
        source_type: 'supplier',
        target_type: 'product',
        source_table: 'supplier_product_links',
        source_id_column: 'supplier_profile_id',
        target_id_column: 'product_id',
        weight_column: 'annual_volume',
        weight_aggregation: 'sum',
        directed: true,
      },
      {
        relationship: 'competes_with',
        source_type: 'supplier',
        target_type: 'supplier',
        source_table: 'supplier_competition',
        source_id_column: 'supplier_id_1',
        target_id_column: 'supplier_id_2',
        weight_column: 'competition_score',
        weight_aggregation: 'max',
        directed: false,
      },
      {
        relationship: 'same_category',
        source_type: 'supplier',
        target_type: 'supplier',
        source_table: 'supplier_category_overlap',
        source_id_column: 'supplier_id_1',
        target_id_column: 'supplier_id_2',
        weight_column: 'overlap_count',
        weight_aggregation: 'sum',
        directed: false,
      },
    ];

    const graphData = await this.constructSupplierNetwork(organizationId, {
      organization_id: organizationId,
      name: 'Supplier Network',
      node_types: nodeTypes,
      edge_types: edgeTypes,
      feature_engineering: {
        node_features: [
          { name: 'annual_revenue', type: 'numeric', source: 'attribute', normalization: 'standard' },
          { name: 'employee_count', type: 'numeric', source: 'attribute', normalization: 'standard' },
          { name: 'certification_count', type: 'numeric', source: 'computed', computation: 'certifications.length' },
          { name: 'degree', type: 'numeric', source: 'structural' },
          { name: 'clustering', type: 'numeric', source: 'structural' },
        ],
        edge_features: [
          { name: 'weight', type: 'numeric', source: 'attribute' },
        ],
        graph_features: [
          { name: 'density', computation: 'density' },
          { name: 'modularity', computation: 'modularity' },
        ],
      },
    });

    // Compute network statistics
    const networkStats = this.computeNetworkStatistics(graphData);

    // Compute centrality measures
    const centrality = this.computeCentralityMeasures(graphData);

    // Detect communities
    const communities = await this.detectCommunities(null, graphData, { community_resolution: 1.0 });

    // Identify influential suppliers
    const influentialSuppliers = this.identifyInfluentialSuppliers(graphData, centrality, communities);

    // Risk propagation
    const riskPropagation = this.computeRiskPropagation(graphData, influentialSuppliers);

    // Structural holes
    const structuralHoles = this.detectStructuralHoles(graphData, centrality);

    // Generate recommendations
    const recommendations = this.generateNetworkRecommendations(
      graphData,
      influentialSuppliers,
      structuralHoles,
      communities,
    );

    return {
      network_stats: networkStats,
      centrality_measures: centrality,
      communities,
      influential_suppliers: influentialSuppliers,
      risk_propagation: riskPropagation,
      structural_holes: structuralHoles,
      recommendations,
    };
  }

  private computeNetworkStatistics(graphData: GraphData): NetworkStatistics {
    const n = graphData.nodes.length;
    const m = graphData.edges.length;
    const adj = this.buildAdjacency(n, graphData.edges);

    const degrees = adj.map(row => row.reduce((a, b) => a + b, 0));
    const avgDegree = degrees.reduce((a, b) => a + b, 0) / n;
    const density = m / (n * (n - 1) / 2);

    // Degree distribution
    const degreeDist = new Map<number, number>();
    for (const d of degrees) {
      degreeDist.set(d, (degreeDist.get(d) || 0) + 1);
    }

    // Clustering coefficient
    let totalClustering = 0;
    for (let i = 0; i < n; i++) {
      const neighbors = adj[i].map((val, j) => val > 0 ? j : -1).filter(j => j >= 0);
      let triangles = 0;
      for (let a = 0; a < neighbors.length; a++) {
        for (let b = a + 1; b < neighbors.length; b++) {
          if (adj[neighbors[a]][neighbors[b]] > 0) triangles++;
        }
      }
      const possible = neighbors.length * (neighbors.length - 1) / 2;
      totalClustering += possible > 0 ? triangles / possible : 0;
    }

    // Connected components
    const visited = new Set<number>();
    let components = 0;
    let largestComponent = 0;

    for (let i = 0; i < n; i++) {
      if (!visited.has(i)) {
        components++;
        const component = this.bfs(adj, i, visited);
        largestComponent = Math.max(largestComponent, component.size);
      }
    }

    return {
      num_nodes: n,
      num_edges: m,
      density,
      avg_degree: avgDegree,
      avg_clustering: totalClustering / n,
      avg_path_length: this.estimateAvgPathLength(adj),
      diameter: this.estimateDiameter(adj),
      assortativity: this.computeAssortativity(adj, degrees),
      num_components: components,
      largest_component_size: largestComponent,
      degree_distribution: Array.from(degreeDist.entries())
        .map(([degree, count]) => ({ degree, count }))
        .sort((a, b) => a.degree - b.degree),
    };
  }

  private bfs(adj: number[][], start: number, visited: Set<number>): Set<number> {
    const component = new Set<number>();
    const queue = [start];
    visited.add(start);
    component.add(start);

    while (queue.length > 0) {
      const node = queue.shift()!;
      for (let j = 0; j < adj[node].length; j++) {
        if (adj[node][j] > 0 && !visited.has(j)) {
          visited.add(j);
          component.add(j);
          queue.push(j);
        }
      }
    }
    return component;
  }

  private estimateAvgPathLength(adj: number[][]): number {
    // Approximation for large graphs
    const n = adj.length;
    const avgDegree = adj[0].reduce((a, b) => a + b, 0);
    if (avgDegree <= 1) return Infinity;
    return Math.log(n) / Math.log(avgDegree);
  }

  private estimateDiameter(adj: number[][]): number {
    return Math.ceil(this.estimateAvgPathLength(adj) * 2);
  }

  private computeAssortativity(adj: number[][], degrees: number[]): number {
    let sumXY = 0, sumX = 0, sumY = 0, sumXX = 0, sumYY = 0;
    let edges = 0;

    for (let i = 0; i < adj.length; i++) {
      for (let j = i + 1; j < adj[i].length; j++) {
        if (adj[i][j] > 0) {
          sumXY += degrees[i] * degrees[j];
          sumX += degrees[i];
          sumY += degrees[j];
          sumXX += degrees[i] * degrees[i];
          sumYY += degrees[j] * degrees[j];
          edges++;
        }
      }
    }

    if (edges === 0) return 0;
    const numerator = edges * sumXY - sumX * sumY;
    const denominator = Math.sqrt((edges * sumXX - sumX * sumX) * (edges * sumYY - sumY * sumY));
    return denominator === 0 ? 0 : numerator / denominator;
  }

  private computeCentralityMeasures(graphData: GraphData): CentralityMeasures {
    const n = graphData.nodes.length;
    const adj = this.buildAdjacency(n, graphData.edges);

    // Degree centrality
    const degreeCentrality: Record<string, number> = {};
    for (let i = 0; i < n; i++) {
      degreeCentrality[graphData.nodes[i].id] = adj[i].reduce((a, b) => a + b, 0) / (n - 1);
    }

    // Betweenness centrality (approximate)
    const betweennessCentrality = this.computeBetweennessCentrality(adj, graphData.nodes);

    // Closeness centrality
    const closenessCentrality = this.computeClosenessCentrality(adj, graphData.nodes);

    // Eigenvector centrality (PageRank)
    const eigenvectorCentrality = this.computeEigenvectorCentrality(adj, graphData.nodes);

    // PageRank
    const pagerank = this.computePageRank(adj, graphData.nodes);

    // Katz centrality
    const katzCentrality = this.computeKatzCentrality(adj, graphData.nodes);

    return {
      degree_centrality: degreeCentrality,
      betweenness_centrality: betweennessCentrality,
      closeness_centrality: closenessCentrality,
      eigenvector_centrality: eigenvectorCentrality,
      pagerank,
      katz_centrality: katzCentrality,
      harmonic_centrality: {}, // Simplified
      subgraph_centrality: {},
    };
  }

  private computeBetweennessCentrality(adj: number[][], nodes: GraphNode[]): Record<string, number> {
    const n = nodes.length;
    const betweenness: Record<string, number> = {};

    // Brandes algorithm (simplified - sample nodes for large graphs)
    const sampleSize = Math.min(n, 100);
    const sampledNodes = Array.from({ length: sampleSize }, (_, i) => i);

    for (const s of sampledNodes) {
      // BFS from s
      const stack: number[] = [];
      const pred = Array(n).fill(0).map(() => [] as number[]);
      const sigma = Array(n).fill(0);
      const dist = Array(n).fill(-1);

      sigma[s] = 1;
      dist[s] = 0;
      const queue = [s];

      while (queue.length > 0) {
        const v = queue.shift()!;
        stack.push(v);

        for (let w = 0; w < n; w++) {
          if (adj[v][w] > 0) {
            if (dist[w] < 0) {
              dist[w] = dist[v] + 1;
              queue.push(w);
            }
            if (dist[w] === dist[v] + 1) {
              sigma[w] += sigma[v];
              pred[w].push(v);
            }
          }
        }
      }

      // Accumulation
      const delta = Array(n).fill(0);
      while (stack.length > 0) {
        const w = stack.pop()!;
        for (const v of pred[w]) {
          delta[v] += (sigma[v] / sigma[w]) * (1 + delta[w]);
        }
        if (w !== s) {
          betweenness[nodes[w].id] = (betweenness[nodes[w].id] || 0) + delta[w];
        }
      }
    }

    // Normalize
    const scale = 2 / ((n - 1) * (n - 2));
    for (const key of Object.keys(betweenness)) {
      betweenness[key] *= scale;
    }

    return betweenness;
  }

  private computeClosenessCentrality(adj: number[][], nodes: GraphNode[]): Record<string, number> {
    const n = nodes.length;
    const closeness: Record<string, number> = {};

    for (let i = 0; i < n; i++) {
      const dist = this.bfsDistances(adj, i);
      const reachable = dist.filter(d => d >= 0);
      if (reachable.length > 1) {
        const sumDist = reachable.reduce((a, b) => a + b, 0);
        closeness[nodes[i].id] = (reachable.length - 1) / sumDist * (reachable.length - 1) / (n - 1);
      } else {
        closeness[nodes[i].id] = 0;
      }
    }

    return closeness;
  }

  private bfsDistances(adj: number[][], start: number): number[] {
    const n = adj.length;
    const dist = Array(n).fill(-1);
    dist[start] = 0;
    const queue = [start];

    while (queue.length > 0) {
      const v = queue.shift()!;
      for (let w = 0; w < n; w++) {
        if (adj[v][w] > 0 && dist[w] === -1) {
          dist[w] = dist[v] + 1;
          queue.push(w);
        }
      }
    }

    return dist;
  }

  private computeEigenvectorCentrality(adj: number[][], nodes: GraphNode[]): Record<string, number> {
    const n = nodes.length;
    let x = Array(n).fill(1 / Math.sqrt(n));

    // Power iteration
    for (let iter = 0; iter < 100; iter++) {
      let xNew = Array(n).fill(0);
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
          if (adj[j][i] > 0) {
            xNew[i] += x[j];
          }
        }
      }

      // Normalize
      const norm = Math.sqrt(xNew.reduce((sum, val) => sum + val * val, 0));
      if (norm > 0) {
        xNew = xNew.map(val => val / norm);
      }

      // Check convergence
      const diff = xNew.reduce((sum, val, i) => sum + Math.abs(val - x[i]), 0);
      x = xNew;
      if (diff < 1e-6) break;
    }

    const result: Record<string, number> = {};
    for (let i = 0; i < n; i++) {
      result[nodes[i].id] = x[i];
    }
    return result;
  }

  private computePageRank(adj: number[][], nodes: GraphNode[]): Record<string, number> {
    const n = nodes.length;
    const damping = 0.85;
    let pr = Array(n).fill(1 / n);

    // Out-degree
    const outDegree = adj.map(row => row.reduce((a, b) => a + b, 0));

    for (let iter = 0; iter < 100; iter++) {
      const prNew = Array(n).fill((1 - damping) / n);

      for (let i = 0; i < n; i++) {
        if (outDegree[i] > 0) {
          const contribution = damping * pr[i] / outDegree[i];
          for (let j = 0; j < n; j++) {
            if (adj[i][j] > 0) {
              prNew[j] += contribution;
            }
          }
        } else {
          // Dangling node - distribute equally
          const contribution = damping * pr[i] / n;
          for (let j = 0; j < n; j++) {
            prNew[j] += contribution;
          }
        }
      }

      const diff = prNew.reduce((sum, val, i) => sum + Math.abs(val - pr[i]), 0);
      pr = prNew;
      if (diff < 1e-6) break;
    }

    const result: Record<string, number> = {};
    for (let i = 0; i < n; i++) {
      result[nodes[i].id] = pr[i];
    }
    return result;
  }

  private computeKatzCentrality(adj: number[][], nodes: GraphNode[]): Record<string, number> {
    const n = nodes.length;
    const alpha = 0.1;
    const beta = 1.0;

    // (I - alpha * A)^-1 * beta
    // Simplified: power iteration
    let x = Array(n).fill(1);

    for (let iter = 0; iter < 50; iter++) {
      const xNew = Array(n).fill(beta);
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
          if (adj[j][i] > 0) {
            xNew[i] += alpha * x[j];
          }
        }
      }
      x = xNew;
    }

    const result: Record<string, number> = {};
    for (let i = 0; i < n; i++) {
      result[nodes[i].id] = x[i];
    }
    return result;
  }

  private identifyInfluentialSuppliers(
    graphData: GraphData,
    centrality: CentralityMeasures,
    communities: CommunityDetectionResult,
  ): InfluentialSupplier[] {
    const suppliers = graphData.nodes.filter(n => n.type === 'supplier');
    const influential: InfluentialSupplier[] = [];

    for (const supplier of suppliers) {
      const degreeCent = centrality.degree_centrality[supplier.id] || 0;
      const betweennessCent = centrality.betweenness_centrality[supplier.id] || 0;
      const pagerank = centrality.pagerank[supplier.id] || 0;
      const eigenvectorCent = centrality.eigenvector_centrality[supplier.id] || 0;

      // Combined influence score
      const influenceScore = (
        degreeCent * 0.2 +
        betweennessCent * 0.3 +
        pagerank * 0.3 +
        eigenvectorCent * 0.2
      );

      // Determine role
      let role: InfluentialSupplier['role'] = 'peripheral';
      if (degreeCent > 0.1 && betweennessCent > 0.05) role = 'hub';
      else if (betweennessCent > 0.1) role = 'bridge';
      else if (degreeCent < 0.01 && betweennessCent < 0.01) role = 'peripheral';
      else role = 'broker';

      // Find community
      const community = communities.communities.find(c => c.nodes.includes(supplier.id));
      const communityId = community?.id || 'none';

      // Key connections (top neighbors by edge weight)
      const neighborEdges = graphData.edges.filter(e => e.source === supplier.id || e.target === supplier.id);
      const keyConnections = neighborEdges
        .sort((a, b) => b.weight - a.weight)
        .slice(0, 5)
        .map(e => e.source === supplier.id ? e.target : e.source);

      influential.push({
        supplier_id: supplier.id,
        supplier_name: supplier.attributes.company_name || supplier.id,
        influence_score: influenceScore,
        centrality_rank: 0, // Will set after sorting
        reach: degreeCent * graphData.nodes.length,
        risk_exposure: betweennessCent * 100,
        key_connections: keyConnections,
        role,
      });
    }

    // Sort by influence and assign ranks
    influential.sort((a, b) => b.influence_score - a.influence_score);
    influential.forEach((s, i) => s.centrality_rank = i + 1);

    return influential.slice(0, 20); // Top 20
  }

  private computeRiskPropagation(
    graphData: GraphData,
    influentialSuppliers: InfluentialSupplier[],
  ): RiskPropagationPath[] {
    const paths: RiskPropagationPath[] = [];
    const n = graphData.nodes.length;
    const adj = this.buildAdjacency(n, graphData.edges);

    // For each influential supplier, compute risk propagation to others
    for (const source of influentialSuppliers.slice(0, 10)) {
      const sourceIdx = graphData.nodes.findIndex(n => n.id === source.supplier_id);
      if (sourceIdx === -1) continue;

      // BFS with risk decay
      const visited = new Map<number, { path: number[]; prob: number }>();
      const queue: Array<{ node: number; path: number[]; prob: number }> = [
        { node: sourceIdx, path: [sourceIdx], prob: 1.0 },
      ];
      visited.set(sourceIdx, { path: [sourceIdx], prob: 1.0 });

      while (queue.length > 0) {
        const { node, path, prob } = queue.shift()!;

        if (path.length > 4) continue; // Max depth 4
        if (prob < 0.1) continue; // Min probability

        for (let neighbor = 0; neighbor < n; neighbor++) {
          if (adj[node][neighbor] > 0 && !visited.has(neighbor)) {
            const edgeWeight = adj[node][neighbor];
            const newProb = prob * edgeWeight * 0.8; // Risk decay

            if (newProb > 0.05) {
              const newPath = [...path, neighbor];
              visited.set(neighbor, { path: newPath, prob: newProb });
              queue.push({ node: neighbor, path: newPath, prob: newProb });

              // Record path if target is a supplier
              const targetNode = graphData.nodes[neighbor];
              if (targetNode.type === 'supplier' && targetNode.id !== source.supplier_id) {
                paths.push({
                  source_supplier: source.supplier_id,
                  target_supplier: targetNode.id,
                  path: newPath.map(idx => graphData.nodes[idx].id),
                  probability: newProb,
                  risk_factors: ['concentration', 'single_source', 'geographic'],
                  mitigation: ['diversify_sources', 'safety_stock', 'alternative_suppliers'],
                });
              }
            }
          }
        }
      }
    }

    return paths.sort((a, b) => b.probability - a.probability).slice(0, 50);
  }

  private detectStructuralHoles(
    graphData: GraphData,
    centrality: CentralityMeasures,
  ): StructuralHole[] {
    const suppliers = graphData.nodes.filter(n => n.type === 'supplier');
    const holes: StructuralHole[] = [];

    for (const supplier of suppliers) {
      // Compute Burt's constraint
      const neighbors = graphData.edges
        .filter(e => e.source === supplier.id || e.target === supplier.id)
        .map(e => e.source === supplier.id ? e.target : e.source);

      if (neighbors.length < 2) continue;

      // Constraint = sum over contacts of (p_ij + sum_k p_ik * p_kj)^2
      // Simplified
      let constraint = 0;
      for (const neighbor of neighbors) {
        const p_ij = 1 / neighbors.length;
        let indirect = 0;
        for (const k of neighbors) {
          if (k === neighbor) continue;
          // Would check if k connects to neighbor
        }
        constraint += Math.pow(p_ij + indirect, 2);
      }

      const effectiveSize = neighbors.length * (1 - constraint);
      const efficiency = effectiveSize / neighbors.length;
      const hierarchy = 0; // Simplified

      // Find missing connections
      const missingConnections: string[] = [];
      for (let i = 0; i < neighbors.length; i++) {
        for (let j = i + 1; j < neighbors.length; j++) {
          const connected = graphData.edges.some(e =>
            (e.source === neighbors[i] && e.target === neighbors[j]) ||
            (e.source === neighbors[j] && e.target === neighbors[i])
          );
          if (!connected) {
            missingConnections.push(`${neighbors[i]}-${neighbors[j]}`);
          }
        }
      }

      const opportunityScore = effectiveSize * efficiency * (1 + missingConnections.length * 0.1);

      holes.push({
        supplier_id: supplier.id,
        constraint,
        effective_size: effectiveSize,
        efficiency,
        hierarchy,
        missing_connections: missingConnections.slice(0, 10),
        opportunity_score: opportunityScore,
      });
    }

    return holes.sort((a, b) => b.opportunity_score - a.opportunity_score).slice(0, 20);
  }

  private generateNetworkRecommendations(
    graphData: GraphData,
    influentialSuppliers: InfluentialSupplier[],
    structuralHoles: StructuralHole[],
    communities: CommunityDetectionResult,
  ): NetworkRecommendation[] {
    const recommendations: NetworkRecommendation[] = [];

    // High-risk single-source dependencies
    const singleSourceSuppliers = influentialSuppliers.filter(s => s.role === 'hub' && s.risk_exposure > 50);
    for (const supplier of singleSourceSuppliers.slice(0, 5)) {
      recommendations.push({
        type: 'diversify',
        description: `Supplier ${supplier.supplier_name} is a critical hub with high risk exposure. Qualify alternative suppliers for key products.`,
        priority: 'high',
        affected_suppliers: [supplier.supplier_id],
        expected_impact: 'Reduce single-point-of-failure risk by 60-80%',
        effort: 'high',
      });
    }

    // Structural hole opportunities
    for (const hole of structuralHoles.slice(0, 5)) {
      if (hole.missing_connections.length > 0) {
        recommendations.push({
          type: 'add_connection',
          description: `Supplier ${hole.supplier_id} has structural holes with opportunity score ${hole.opportunity_score.toFixed(2)}. Connect their disconnected contacts.`,
          priority: 'medium',
          affected_suppliers: [hole.supplier_id],
          expected_impact: 'Increase network resilience and information flow',
          effort: 'medium',
        });
      }
    }

    // Community bridging
    const bridgeSuppliers = influentialSuppliers.filter(s => s.role === 'bridge');
    for (const supplier of bridgeSuppliers.slice(0, 3)) {
      recommendations.push({
        type: 'strengthen',
        description: `Supplier ${supplier.supplier_name} bridges communities. Strengthen relationship to maintain information flow.`,
        priority: 'medium',
        affected_suppliers: [supplier.supplier_id],
        expected_impact: 'Maintain cross-community coordination',
        effort: 'low',
      });
    }

    // Monitor peripheral suppliers with high risk
    const riskyPeripheral = influentialSuppliers.filter(s => s.role === 'peripheral' && s.risk_exposure > 30);
    for (const supplier of riskyPeripheral.slice(0, 3)) {
      recommendations.push({
        type: 'monitor',
        description: `Peripheral supplier ${supplier.supplier_name} has elevated risk exposure. Implement enhanced monitoring.`,
        priority: 'low',
        affected_suppliers: [supplier.supplier_id],
        expected_impact: 'Early warning for supply disruptions',
        effort: 'low',
      });
    }

    return recommendations;
  }

  // ============================================================
  // Supplier Risk GNN
  // ============================================================

  async predictSupplierRiskGNN(
    organizationId: string,
    request: SupplierRiskGNNRequest,
  ): Promise<SupplierRiskGNNResponse> {
    // Build supplier risk graph
    const graphData = await this.constructRiskGraph(organizationId, request);

    // Train or load risk GNN model
    const modelId = await this.getOrTrainRiskModel(organizationId, graphData);

    // Run inference
    const response = await this.runInference({
      model_id: modelId,
      graph_data: graphData,
    });

    // Process predictions into supplier risks
    const supplierRisks = this.processRiskPredictions(graphData, response.predictions);

    // Compute propagation paths
    const propagationPaths = this.computeRiskPropagation(graphData,
      supplierRisks.map(r => ({
        supplier_id: r.supplier_id,
        supplier_name: r.supplier_name,
        influence_score: r.combined_risk_score,
        centrality_rank: 0,
        reach: 0,
        risk_exposure: r.propagation_risk,
        key_connections: [],
        role: 'hub' as const,
      }))
    );

    // Systemic risk
    const systemicRiskScore = this.computeSystemicRisk(supplierRisks, propagationPaths);

    // Critical nodes
    const criticalNodes = supplierRisks
      .filter(r => r.combined_risk_score > 70)
      .map(r => r.supplier_id)
      .slice(0, 10);

    // Contagion risk
    const contagionRisk = this.computeContagionRisk(propagationPaths);

    return {
      supplier_risks: supplierRisks,
      propagation_paths: propagationPaths,
      systemic_risk_score: systemicRiskScore,
      critical_nodes: criticalNodes,
      contagion_risk: contagionRisk,
    };
  }

  private async constructRiskGraph(
    organizationId: string,
    request: SupplierRiskGNNRequest,
  ): Promise<GraphData> {
    // Similar to constructSupplierNetwork but with risk-specific features
    return this.constructSupplierNetwork(organizationId, {
      organization_id: organizationId,
      name: 'Risk Graph',
      node_types: [
        {
          entity_type: 'supplier',
          source_table: 'supplier_profiles',
          id_column: 'id',
          feature_columns: ['company_name', 'country', 'annual_revenue', 'employee_count', 'certifications', 'risk_score', 'financial_health_score'],
          filters: { organization_id: organizationId },
        },
      ],
      edge_types: [
        {
          relationship: 'supplies',
          source_type: 'supplier',
          target_type: 'supplier',
          source_table: 'supplier_supplier_relationships',
          source_id_column: 'supplier_id_1',
          target_id_column: 'supplier_id_2',
          weight_column: 'dependency_strength',
          weight_aggregation: 'max',
          directed: true,
        },
      ],
      feature_engineering: {
        node_features: [
          { name: 'base_risk', type: 'numeric', source: 'attribute', normalization: 'standard' },
          { name: 'financial_health', type: 'numeric', source: 'attribute', normalization: 'standard' },
          { name: 'operational_risk', type: 'numeric', source: 'attribute', normalization: 'standard' },
          { name: 'degree', type: 'numeric', source: 'structural' },
          { name: 'pagerank', type: 'numeric', source: 'structural' },
        ],
        edge_features: [],
        graph_features: [],
      },
    });
  }

  private async getOrTrainRiskModel(organizationId: string, graphData: GraphData): Promise<string> {
    // Check for existing model
    const existing = await this.ds.query(
      `SELECT id FROM gnn_models WHERE organization_id = $1 AND task_type = $2 AND status = 'ready'
       ORDER BY created_at DESC LIMIT 1`,
      [organizationId, GNNTaskType.NODE_REGRESSION],
    );

    if (existing.length > 0) {
      return existing[0].id;
    }

    // Train new model
    const result = await this.trainGNN(organizationId, graphData, {
      model_type: GNNModelType.GAT,
      task_type: GNNTaskType.NODE_REGRESSION,
      hidden_channels: 64,
      num_layers: 3,
      dropout: 0.2,
      learning_rate: 0.001,
      weight_decay: 5e-4,
      epochs: 200,
      batch_size: 256,
      optimizer: 'adamw',
      scheduler: 'cosine',
      early_stopping: true,
      patience: 20,
      min_delta: 1e-4,
      heads: 4,
    }, 'system');

    return result.model_id;
  }

  private processRiskPredictions(graphData: GraphData, predictions: any): SupplierRiskScore[] {
    // Mock processing
    return graphData.nodes
      .filter(n => n.type === 'supplier')
      .map((node, i) => ({
        supplier_id: node.id,
        supplier_name: node.attributes.company_name || node.id,
        base_risk_score: 30 + Math.random() * 40,
        network_risk_score: 20 + Math.random() * 30,
        combined_risk_score: 40 + Math.random() * 50,
        risk_factors: [
          { factor: 'Financial', score: 25, weight: 0.3, source: 'direct' as const, description: 'Moderate financial risk' },
          { factor: 'Network', score: 35, weight: 0.4, source: 'network' as const, description: 'High centrality in risk network' },
          { factor: 'Propagated', score: 15, weight: 0.3, source: 'propagated' as const, description: 'Risk from connected suppliers' },
        ],
        propagation_risk: Math.random() * 50,
        influenced_by: [],
        influences: [],
      }));
  }

  private computeSystemicRisk(supplierRisks: SupplierRiskScore[], paths: RiskPropagationPath[]): number {
    const avgRisk = supplierRisks.reduce((sum, r) => sum + r.combined_risk_score, 0) / supplierRisks.length;
    const maxPropagation = paths.length > 0 ? Math.max(...paths.map(p => p.probability)) : 0;
    return (avgRisk + maxPropagation * 100) / 2;
  }

  private computeContagionRisk(paths: RiskPropagationPath[]): number {
    if (paths.length === 0) return 0;
    const highProbPaths = paths.filter(p => p.probability > 0.3);
    return highProbPaths.length / paths.length;
  }

  // ============================================================
  // Model Management
  // ============================================================

  async loadModel(modelId: string): Promise<any> {
    if (this.modelCache.has(modelId)) {
      return this.modelCache.get(modelId);
    }

    const result = await this.ds.query(
      `SELECT * FROM gnn_models WHERE id = $1`,
      [modelId],
    );

    if (!result.length) throw new NotFoundException('Model not found');

    const model = {
      id: modelId,
      ...result[0],
      config: JSON.parse(result[0].config),
      state: JSON.parse(result[0].state),
    };

    this.modelCache.set(modelId, model);
    return model;
  }

  async listModels(organizationId: string): Promise<any[]> {
    const results = await this.ds.query(
      `SELECT id, name, model_type, task_type, created_at, status FROM gnn_models WHERE organization_id = $1 ORDER BY created_at DESC`,
      [organizationId],
    );
    return results;
  }

  async deployModel(organizationId: string, modelId: string, userId: string): Promise<any> {
    const result = await this.ds.query(
      `UPDATE gnn_models SET status = 'deployed' WHERE id = $1 AND organization_id = $2 RETURNING id, name, model_type, task_type, created_at, status`,
      [modelId, organizationId],
    );
    if (!result.length) throw new NotFoundException('Model not found');
    await this.auditService.log({
      organization_id: organizationId,
      actor_id: userId,
      action: 'gnn.deploy_model',
      resource_type: 'gnn_model',
      resource_id: modelId,
    });
    return result[0];
  }

  async deleteModel(organizationId: string, modelId: string, userId: string): Promise<void> {
    await this.ds.query(
      `DELETE FROM gnn_models WHERE id = $1 AND organization_id = $2`,
      [modelId, organizationId],
    );

    this.modelCache.delete(modelId);

    await this.auditService.log({
      organization_id: organizationId,
      actor_id: userId,
      action: 'gnn.delete_model',
      resource_type: 'gnn_model',
      resource_id: modelId,
    });
  }
}
