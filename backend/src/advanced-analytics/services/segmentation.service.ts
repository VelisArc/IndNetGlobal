import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { InjectDataSource } from '@nestjs/typeorm';
import {
  Segment,
  SegmentationType,
  SegmentationMethod,
  SegmentStatus,
  SegmentationRequest,
  SegmentationResult,
  SegmentProfile,
} from '../entities/segmentation.entity';

interface SegmentationEngine {
  segment(data: number[][], config: Record<string, any>): Promise<{
    labels: number[];
    centroids?: number[][];
    metrics?: Record<string, number>;
  }>;
}

@Injectable()
export class SegmentationService {
  private readonly logger = new Logger(SegmentationService.name);
  private engines: Map<string, SegmentationEngine> = new Map();

  constructor(
    @InjectRepository(Segment)
    private readonly segmentRepo: Repository<Segment>,
    @InjectDataSource() private readonly ds: DataSource,
  ) {
    this.initializeEngines();
  }

  private initializeEngines() {
    const euclideanDistance = this.euclideanDistance.bind(this);
    // K-Means
    this.engines.set('kmeans', {
      async segment(data, config) {
        const k = config.k ?? 4;
        const maxIter = config.max_iter ?? 100;
        const tolerance = config.tolerance ?? 1e-4;

        // Simple K-means implementation
        const n = data.length;
        const d = data[0].length;

        // Initialize centroids (k-means++)
        const centroids: number[][] = [];
        centroids.push(data[Math.floor(Math.random() * n)]);

        for (let i = 1; i < k; i++) {
          const distances = data.map(point =>
            Math.min(...centroids.map(c => euclideanDistance(point, c)))
          );
          const totalDist = distances.reduce((a, b) => a + b, 0);
          if (totalDist <= Number.EPSILON || !Number.isFinite(totalDist)) {
            centroids.push(data[i % n]);
            continue;
          }
          const probs = distances.map(d => d / totalDist);
          let rand = Math.random();
          let selected = false;
          for (let j = 0; j < n; j++) {
            rand -= probs[j];
            if (rand <= 0) {
              centroids.push(data[j]);
              selected = true;
              break;
            }
          }
          if (!selected) centroids.push(data[distances.indexOf(Math.max(...distances))]);
        }

        let labels = new Array(n).fill(0);
        let prevCentroids = centroids.map(c => [...c]);

        for (let iter = 0; iter < maxIter; iter++) {
          // Assign points to nearest centroid
          for (let i = 0; i < n; i++) {
            let minDist = Infinity;
            let bestCluster = 0;
            for (let j = 0; j < k; j++) {
              const dist = euclideanDistance(data[i], centroids[j]);
              if (dist < minDist) {
                minDist = dist;
                bestCluster = j;
              }
            }
            labels[i] = bestCluster;
          }

          // Update centroids
          const newCentroids = Array.from({ length: k }, () => new Array(d).fill(0));
          const counts = new Array(k).fill(0);

          for (let i = 0; i < n; i++) {
            const cluster = labels[i];
            counts[cluster]++;
            for (let j = 0; j < d; j++) {
              newCentroids[cluster][j] += data[i][j];
            }
          }

          for (let j = 0; j < k; j++) {
            if (counts[j] > 0) {
              for (let d = 0; d < newCentroids[j].length; d++) {
                newCentroids[j][d] /= counts[j];
              }
            } else {
              newCentroids[j] = [...centroids[j]];
            }
          }

          // Check convergence
          let converged = true;
          for (let j = 0; j < k; j++) {
            if (euclideanDistance(newCentroids[j], prevCentroids[j]) > tolerance) {
              converged = false;
              break;
            }
          }

          prevCentroids = centroids.map(c => [...c]);
          for (let j = 0; j < k; j++) {
            centroids[j] = newCentroids[j];
          }

          if (converged) break;
        }

        // Calculate metrics
        const inertia = data.reduce((sum, point, i) =>
          sum + Math.pow(euclideanDistance(point, centroids[labels[i]]), 2), 0
        );

        return { labels, centroids, metrics: { inertia } };
      },
    });

    // DBSCAN
    this.engines.set('dbscan', {
      async segment(data, config) {
        const eps = config.eps ?? 0.5;
        const minPoints = config.min_points ?? 5;

        const n = data.length;
        const labels = new Array(n).fill(-2); // -2 = unvisited, -1 = noise
        let clusterId = 0;

        const distance = (a: number[], b: number[]) => euclideanDistance(a, b);

        const regionQuery = (pointIdx: number) => {
          const neighbors = [];
          for (let i = 0; i < n; i++) {
            if (distance(data[pointIdx], data[i]) <= eps) {
              neighbors.push(i);
            }
          }
          return neighbors;
        };

        for (let i = 0; i < n; i++) {
          if (labels[i] !== -2) continue;

          const neighbors = regionQuery(i);
          if (neighbors.length < minPoints) {
            labels[i] = -1; // Noise
            continue;
          }

          labels[i] = clusterId;

          const queue = [...neighbors];
          for (const neighborIdx of queue) {
            if (labels[neighborIdx] === -1) {
              labels[neighborIdx] = clusterId;
            }
            if (labels[neighborIdx] !== -2) continue;

            labels[neighborIdx] = clusterId;
            const neighborNeighbors = regionQuery(neighborIdx);
            if (neighborNeighbors.length >= minPoints) {
              queue.push(...neighborNeighbors);
            }
          }
          clusterId++;
        }

        // Calculate centroids for clusters
        const centroids: number[][] = [];
        for (let c = 0; c < clusterId; c++) {
          const clusterPoints = data.filter((_, i) => labels[i] === c);
          if (clusterPoints.length > 0) {
            const d = data[0].length;
            const centroid = new Array(d).fill(0);
            for (const point of clusterPoints) {
              for (let j = 0; j < d; j++) centroid[j] += point[j];
            }
            for (let j = 0; j < d; j++) centroid[j] /= clusterPoints.length;
            centroids.push(centroid);
          }
        }

        return { labels, centroids, metrics: { clusters: clusterId, noise: labels.filter(l => l === -1).length } };
      },
    });

    // RFM Score (Rule-based)
    this.engines.set('rfm_score', {
      async segment(data, config) {
        // Expects data with [Recency, Frequency, Monetary] columns
        const labels = data.map(point => {
          const [r, f, m] = point;
          // Score each 1-5
          const rScore = r <= 30 ? 5 : r <= 60 ? 4 : r <= 90 ? 3 : r <= 180 ? 2 : 1;
          const fScore = f >= 10 ? 5 : f >= 5 ? 4 : f >= 3 ? 3 : f >= 2 ? 2 : 1;
          const mScore = m >= 1000 ? 5 : m >= 500 ? 4 : m >= 200 ? 3 : m >= 100 ? 2 : 1;

          // Segment based on scores
          if (rScore >= 4 && fScore >= 4 && mScore >= 4) return 0; // Champions
          if (rScore >= 3 && fScore >= 3 && mScore >= 3) return 1; // Loyal
          if (rScore >= 4 && fScore <= 2) return 2; // New Customers
          if (rScore <= 2 && fScore >= 3) return 3; // At Risk
          if (rScore <= 2 && fScore <= 2 && mScore >= 3) return 4; // Can't Lose
          return 5; // Others
        });

        const uniqueLabels = [...new Set(labels)].sort((a, b) => a - b);
        return { labels, metrics: { segments: uniqueLabels.length } };
      },
    });
  }

  private euclideanDistance(a: number[], b: number[]): number {
    return Math.sqrt(a.reduce((sum, val, i) => sum + Math.pow(val - b[i], 2), 0));
  }

  private getEngine(method: SegmentationMethod): SegmentationEngine {
    const engine = this.engines.get(method);
    if (!engine) {
      throw new ServiceUnavailableException(`Segmentation method '${method}' has no configured engine`);
    }
    return engine;
  }

  async createSegmentation(request: SegmentationRequest): Promise<Segment> {
    if (!request || typeof request.name !== 'string' || !request.name.trim() ||
        !Array.isArray(request.features) || request.features.length === 0 ||
        !Array.isArray(request.observations) || request.observations.length < 2 || request.observations.length > 10000) {
      throw new ServiceUnavailableException('Segmentation requires real observations (2 to 10,000 rows); no data-source adapter is configured');
    }
    this.getEngine(request.method);
    if (request.n_segments !== undefined && (!Number.isInteger(request.n_segments) || request.n_segments < 1 || request.n_segments > request.observations.length)) {
      throw new BadRequestException('n_segments must be between 1 and the number of observations');
    }
    if (request.features.some(feature => !feature || !feature.name?.trim() || !feature.source?.trim())) {
      throw new BadRequestException('Each segmentation feature requires a name and source path');
    }
    const clusterCount = request.n_segments ?? request.method_config?.k;
    if (request.method === SegmentationMethod.KMEANS && clusterCount !== undefined &&
        (!Number.isInteger(clusterCount) || clusterCount < 1 || clusterCount > request.observations.length)) {
      throw new BadRequestException('K-means cluster count must be between 1 and the number of observations');
    }
    if (request.method === SegmentationMethod.KMEANS && request.observations.length < (clusterCount ?? 4)) {
      throw new BadRequestException('K-means requires at least as many observations as clusters');
    }
    if (request.method === SegmentationMethod.KMEANS &&
        (!Number.isInteger(request.method_config?.max_iter ?? 100) || (request.method_config?.max_iter ?? 100) < 1 ||
         !Number.isFinite(request.method_config?.tolerance ?? 1e-4) || (request.method_config?.tolerance ?? 1e-4) < 0)) {
      throw new BadRequestException('K-means max_iter must be positive and tolerance must be non-negative');
    }
    if (request.method === SegmentationMethod.DBSCAN &&
        (!Number.isFinite(request.method_config?.eps ?? 0.5) || (request.method_config?.eps ?? 0.5) <= 0 ||
         !Number.isInteger(request.method_config?.min_points ?? 5) || (request.method_config?.min_points ?? 5) < 1)) {
      throw new BadRequestException('DBSCAN requires a positive eps value and positive integer min_points');
    }
    if (request.method === SegmentationMethod.RFM &&
        (request.features.length !== 3 || request.features.some(feature => feature.type !== 'numeric'))) {
      throw new BadRequestException('RFM segmentation requires exactly three numeric features: recency, frequency, and monetary value');
    }
    if (request.features.some(feature => feature.weight !== undefined && (!Number.isFinite(feature.weight) || feature.weight < 0))) {
      throw new BadRequestException('Feature weights must be finite and non-negative');
    }
    const segment = this.segmentRepo.create({
      organization_id: request.organization_id,
      created_by: request.created_by,
      name: request.name,
      description: request.description,
      type: request.type,
      method: request.method,
      features: request.features,
      method_config: {
        ...(request.method_config || {}),
        ...(request.n_segments !== undefined ? { k: request.n_segments } : {}),
      },
      rules: request.rules,
      status: SegmentStatus.TRAINING,
    });

    const saved = await this.segmentRepo.save(segment);

    // Compute segmentation asynchronously
    this.computeSegmentation(saved.id, request.observations).catch(err => {
      this.logger.error(`Segmentation ${saved.id} computation failed: ${err.message}`);
    });

    return saved;
  }

  private async computeSegmentation(
    segmentId: string,
    observations: NonNullable<SegmentationRequest['observations']>,
  ): Promise<void> {
    const segment = await this.segmentRepo.findOne({ where: { id: segmentId } });
    if (!segment) return;

    try {
      const startTime = Date.now();

      // Fetch feature data
      const { data, entityIds, entityTypes } = await this.fetchFeatureData(segment, observations);

      // Normalize features
      const normalizedData = this.normalizeFeatures(data, segment.features);

      // Run segmentation
      const engine = this.getEngine(segment.method);
      const result = await engine.segment(normalizedData, segment.method_config || {});

      // Build segments
      const segments = this.buildSegments(result, normalizedData, entityIds, entityTypes, segment.features);

      // Evaluate
      const evaluation = this.evaluateSegmentation(normalizedData, result, segment.method);

      // Feature importance
      const featureImportance = this.computeFeatureImportance(normalizedData, result, segment.features);

      segment.segments = segments;
      segment.evaluation = evaluation;
      segment.feature_importance = featureImportance;
      segment.status = SegmentStatus.COMPUTED;
      segment.computed_at = new Date();
      segment.computation_time_ms = Date.now() - startTime;
      segment.total_entities = entityIds.length;

      await this.segmentRepo.save(segment);
    } catch (error) {
      this.logger.error(`Segmentation computation failed: ${error.message}`);
      segment.status = SegmentStatus.FAILED;
      await this.segmentRepo.save(segment);
    }
  }

  private async fetchFeatureData(
    segment: Segment,
    observations: NonNullable<SegmentationRequest['observations']>,
  ): Promise<{
    data: number[][];
    entityIds: string[];
    entityTypes: string[];
  }> {
    if (!observations.length) throw new ServiceUnavailableException('No segmentation observations or data-source adapter is available');
    if (segment.method === SegmentationMethod.KMEANS && (segment.method_config?.k || 4) > observations.length) {
      throw new BadRequestException('K-means cluster count cannot exceed the number of observations');
    }
    const n = observations.length;
    const data: number[][] = [];
    const entityIds = observations.map((row, index) => {
      if (!row || typeof row.id !== 'string' || !row.id.trim() || !row.values || typeof row.values !== 'object' || Array.isArray(row.values)) {
        throw new BadRequestException(`Observation ${index + 1} must include an id and values object`);
      }
      return row.id;
    });
    if (new Set(entityIds).size !== entityIds.length) throw new BadRequestException('Observation IDs must be unique');
    const entityTypes = observations.map(row => row.entity_type || segment.type);

    const getSourceValue = (row: Record<string, any>, source: string): any =>
      source.split('.').reduce((value, key) => value == null ? undefined : value[key], row as any);
    const featureValues = segment.features.map(feature => observations.map(observation =>
      getSourceValue(observation.values, feature.source) ?? getSourceValue(observation.values, feature.name),
    ));
    const categoricalMaps = segment.features.map((feature, index) => feature.type === 'categorical'
      ? new Map([...new Set(featureValues[index].map(value => String(value)))].sort().map((value, categoryIndex) => [value, categoryIndex]))
      : undefined);

    for (const [rowIndex, observation] of observations.entries()) {
      const row: number[] = [];
      for (const [featureIndex, feature] of segment.features.entries()) {
        const value = featureValues[featureIndex][rowIndex];
        if (value === undefined || value === null) {
          throw new BadRequestException(`Observation ${rowIndex + 1} is missing feature '${feature.name}'`);
        }
        if (feature.type === 'numeric') {
          const numericValue = Number(value);
          if (!Number.isFinite(numericValue)) throw new BadRequestException(`Feature '${feature.name}' must be numeric`);
          row.push(numericValue);
        } else if (feature.type === 'categorical') {
          row.push(categoricalMaps[featureIndex]!.get(String(value))!);
        } else if (feature.type === 'boolean') {
          if (typeof value !== 'boolean' && value !== 0 && value !== 1) throw new BadRequestException(`Feature '${feature.name}' must be boolean`);
          row.push(value === true || value === 1 ? 1 : 0);
        } else if (feature.type === 'datetime') {
          const timestamp = new Date(String(value)).getTime();
          if (!Number.isFinite(timestamp)) throw new BadRequestException(`Feature '${feature.name}' must be a valid date`);
          row.push(timestamp);
        } else {
          throw new ServiceUnavailableException(`Text feature '${feature.name}' requires a configured text-embedding adapter`);
        }
      }
      data.push(row);
    }

    if (new Set(data.map(row => row.length)).size !== 1) throw new BadRequestException('All observations must provide the same feature dimensions');
    return { data, entityIds, entityTypes };
  }

  private normalizeFeatures(data: number[][], features: Segment['features']): number[][] {
    const n = data.length;
    const d = data[0].length;
    const normalized: number[][] = [];

    for (let j = 0; j < d; j++) {
      const col = data.map(row => row[j]);
      const feature = features[j];

      let transformed: number[];
      if (feature.transformation === 'log') {
        transformed = col.map(v => Math.log(Math.max(v, 1)));
      } else if (feature.transformation === 'sqrt') {
        transformed = col.map(v => Math.sqrt(Math.max(v, 0)));
      } else if (feature.transformation === 'standardize') {
        const mean = col.reduce((a, b) => a + b, 0) / n;
        const std = Math.sqrt(col.reduce((sum, v) => sum + Math.pow(v - mean, 2), 0) / n);
        transformed = col.map(v => std > 0 ? (v - mean) / std : 0);
      } else if (feature.transformation === 'normalize') {
        const min = Math.min(...col);
        const max = Math.max(...col);
        transformed = col.map(v => max > min ? (v - min) / (max - min) : 0);
      } else {
        transformed = col;
      }

      for (let i = 0; i < n; i++) {
        if (!normalized[i]) normalized[i] = [];
          normalized[i][j] = (feature.weight ?? 1) * transformed[i];
      }
    }

    return normalized;
  }

  private buildSegments(
    result: { labels: number[]; centroids?: number[][] },
    normalizedData: number[][],
    entityIds: string[],
    entityTypes: string[],
    features: Segment['features'],
  ): Segment['segments'] {
    const labelCounts = new Map<number, number>();
    for (const label of result.labels) {
      labelCounts.set(label, (labelCounts.get(label) || 0) + 1);
    }

    const segments: Segment['segments'] = [];
    const sortedLabels = Array.from(labelCounts.keys()).sort((a, b) => a - b);

    for (const label of sortedLabels) {
      if (label === -1) continue; // Skip noise for DBSCAN

      const count = labelCounts.get(label)!;
      const segmentData = normalizedData.filter((_, i) => result.labels[i] === label);

      // Compute characteristics
      const characteristics: Record<string, any> = {};
      for (let j = 0; j < features.length; j++) {
        const values = segmentData.map(row => row[j]);
        const mean = values.reduce((a, b) => a + b, 0) / values.length;
        const min = Math.min(...values);
        const max = Math.max(...values);
        characteristics[features[j].name] = { mean, min, max };
      }

      // Profile
      const profile: Record<string, any> = {};
      for (let j = 0; j < features.length; j++) {
        const colValues = normalizedData.map(row => row[j]);
        const segmentValues = segmentData.map(row => row[j]);
        const overallMean = colValues.reduce((a, b) => a + b, 0) / colValues.length;
        const segmentMean = segmentValues.reduce((a, b) => a + b, 0) / segmentValues.length;
        profile[features[j].name] = {
          segment_mean: segmentMean,
          overall_mean: overallMean,
          index: overallMean !== 0 ? segmentMean / overallMean : 1,
        };
      }

      segments.push({
        id: `segment_${label}`,
        name: `Segment ${label + 1}`,
        description: `Cluster with ${count} entities`,
        size: count,
        percentage: (count / entityIds.length) * 100,
        centroid: result.centroids?.[label],
        characteristics,
        profile,
      });
    }

    return segments;
  }

  private evaluateSegmentation(
    data: number[][],
    result: { labels: number[]; centroids?: number[][] },
    method: SegmentationMethod,
  ): Segment['evaluation'] {
    const labels = result.labels;
    const centroids = result.centroids;
    const n = data.length;
    const k = centroids?.length || new Set(labels).size;

    if (method === SegmentationMethod.KMEANS || method === SegmentationMethod.GMM) {
      // Silhouette score (simplified)
      let silhouetteSum = 0;
      for (let i = 0; i < n; i++) {
        const cluster = labels[i];
        const sameCluster = data.filter((_, j) => labels[j] === cluster && j !== i);
        const otherClusters = new Set(labels).size > 1 ? data.filter((_, j) => labels[j] !== cluster) : [];

        const a = sameCluster.length > 0
          ? sameCluster.reduce((sum, p) => sum + this.euclideanDistance(data[i], p), 0) / sameCluster.length
          : 0;
        const b = otherClusters.length > 0
          ? otherClusters.reduce((sum, p) => sum + this.euclideanDistance(data[i], p), 0) / otherClusters.length
          : 0;

        if (Math.max(a, b) > 0) {
          silhouetteSum += (b - a) / Math.max(a, b);
        }
      }
      const silhouetteScore = n > 0 ? silhouetteSum / n : 0;

      // Inertia
      const inertia = centroids ? data.reduce((sum, point, i) =>
        sum + Math.pow(this.euclideanDistance(point, centroids[labels[i]]), 2), 0) : 0;

      return {
        silhouette_score: Math.round(silhouetteScore * 10000) / 10000,
        inertia: Math.round(inertia * 100) / 100,
      };
    }

    return {};
  }

  private computeFeatureImportance(
    data: number[][],
    result: { labels: number[]; centroids?: number[][] },
    features: Segment['features'],
  ): Segment['feature_importance'] {
    if (!result.centroids) return [];

    const k = result.centroids.length;
    const d = features.length;
    const importance: Segment['feature_importance'] = [];

    // Compute variance of centroids across clusters for each feature
    for (let j = 0; j < d; j++) {
      const centroidValues = result.centroids.map(c => c[j]);
      const mean = centroidValues.reduce((a, b) => a + b, 0) / k;
      const variance = centroidValues.reduce((sum, v) => sum + Math.pow(v - mean, 2), 0) / k;
      importance.push({
        feature: features[j].name,
        importance: variance,
      });
    }

    // Normalize
    const maxImp = Math.max(...importance.map(i => i.importance), 1);
    return importance.map(i => ({
      feature: i.feature,
      importance: Math.round((i.importance / maxImp) * 10000) / 10000,
    })).sort((a, b) => b.importance - a.importance);
  }

  async listSegmentations(
    organizationId: string,
    options: { type?: SegmentationType; status?: SegmentStatus; page?: number; limit?: number } = {},
  ): Promise<{ items: Segment[]; total: number }> {
    const qb = this.segmentRepo
      .createQueryBuilder('s')
      .where('s.organization_id = :orgId', { orgId: organizationId });

    if (options.type) qb.andWhere('s.type = :type', { type: options.type });
    if (options.status) qb.andWhere('s.status = :status', { status: options.status });

    qb.orderBy('s.created_at', 'DESC')
      .skip((options.page - 1 || 0) * (options.limit || 20))
      .take(options.limit || 20);

    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  }

  async getSegmentation(organizationId: string, segmentId: string): Promise<Segment> {
    const segment = await this.segmentRepo.findOne({
      where: { id: segmentId, organization_id: organizationId },
    });
    if (!segment) throw new NotFoundException('Segmentation not found');
    return segment;
  }

  async getSegmentationResult(organizationId: string, segmentId: string): Promise<SegmentationResult> {
    const segment = await this.getSegmentation(organizationId, segmentId);

    // Build assignments
    // In production, would fetch from computed assignments table
    const assignments: SegmentationResult['assignments'] = [];

    return {
      segment,
      assignments,
      insights: this.generateInsights(segment),
    };
  }

  async getSegmentProfiles(organizationId: string, segmentId: string): Promise<SegmentProfile[]> {
    const segment = await this.getSegmentation(organizationId, segmentId);

    return segment.segments?.map(s => ({
      segment_id: s.id,
      size: s.size,
      percentage: s.percentage,
      key_characteristics: s.characteristics,
      metrics: s.profile,
      recommendations: this.generateSegmentRecommendations(s),
    })) || [];
  }

  private generateInsights(segment: Segment): string[] {
    const insights: string[] = [];
    if (!segment.segments) return insights;

    insights.push(`Identified ${segment.segments.length} segments from ${segment.total_entities} entities`);

    const largest = segment.segments.reduce((a, b) => a.size > b.size ? a : b);
    insights.push(`Largest segment: "${largest.name}" (${largest.size} entities, ${largest.percentage.toFixed(1)}%)`);

    const smallest = segment.segments.reduce((a, b) => a.size < b.size ? a : b);
    insights.push(`Smallest segment: "${smallest.name}" (${smallest.size} entities, ${smallest.percentage.toFixed(1)}%)`);

    if (segment.evaluation?.silhouette_score) {
      insights.push(`Silhouette score: ${segment.evaluation.silhouette_score.toFixed(3)}`);
    }

    if (segment.feature_importance?.length) {
      const topFeature = segment.feature_importance[0];
      insights.push(`Most discriminating feature: ${topFeature.feature} (${(topFeature.importance * 100).toFixed(1)}%)`);
    }

    return insights;
  }

  private generateSegmentRecommendations(s: Segment['segments'][0]): string[] {
    const recs: string[] = [];

    for (const [feature, profile] of Object.entries(s.profile)) {
      const index = profile.index;
      if (index > 1.5) {
        recs.push(`High ${feature} (${(index * 100).toFixed(0)}% of avg) - Consider premium treatment`);
      } else if (index < 0.5) {
        recs.push(`Low ${feature} (${(index * 100).toFixed(0)}% of avg) - Investigate engagement`);
      }
    }

    return recs;
  }
}
