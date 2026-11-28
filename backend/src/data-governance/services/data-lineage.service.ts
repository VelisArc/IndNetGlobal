import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository, InjectDataSource } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { DataLineage, LineageType, LineageDirection } from '../entities/data-lineage.entity';
import { DataClassification } from '../entities/data-classification.entity';

export interface LineageGraph {
  nodes: Array<{
    id: string;
    label: string;
    type: 'system' | 'entity' | 'field';
    system: string;
    entity: string;
    field?: string;
    metadata?: Record<string, any>;
  }>;
  edges: Array<{
    id: string;
    source: string;
    target: string;
    type: LineageType;
    direction: LineageDirection;
    transformation?: string;
    confidence: number;
  }>;
}

export interface ImpactAnalysis {
  entityId: string;
  entityName: string;
  upstream: Array<{
    id: string;
    system: string;
    entity: string;
    field?: string;
    distance: number;
    impactLevel: 'low' | 'medium' | 'high' | 'critical';
  }>;
  downstream: Array<{
    id: string;
    system: string;
    entity: string;
    field?: string;
    distance: number;
    impactLevel: 'low' | 'medium' | 'high' | 'critical';
  }>;
  affectedReports: string[];
  affectedDashboards: string[];
  riskLevel: 'low' | 'medium' | 'high' | 'critical';
}

@Injectable()
export class DataLineageService {
  private readonly logger = new Logger(DataLineageService.name);

  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    @InjectRepository(DataLineage)
    private readonly lineageRepo: Repository<DataLineage>,
    @InjectRepository(DataClassification)
    private readonly classificationRepo: Repository<DataClassification>,
  ) {}

  async createLineage(data: Partial<DataLineage>): Promise<DataLineage> {
    const lineage = this.lineageRepo.create(data);
    return this.lineageRepo.save(lineage);
  }

  async getLineage(id: string): Promise<DataLineage | null> {
    return this.lineageRepo.findOne({
      where: { id },
      relations: ['created_by', 'validated_by'],
    });
  }

  async getLineages(organizationId: string, filters?: {
    sourceSystem?: string;
    targetSystem?: string;
    type?: LineageType;
    direction?: LineageDirection;
    isActive?: boolean;
  }): Promise<DataLineage[]> {
    const query = this.lineageRepo.createQueryBuilder('lineage')
      .where('lineage.organization_id = :orgId', { orgId: organizationId })
      .leftJoinAndSelect('lineage.created_by', 'created_by')
      .leftJoinAndSelect('lineage.validated_by', 'validated_by');

    if (filters?.sourceSystem) query.andWhere('lineage.source_system = :sourceSystem', { sourceSystem: filters.sourceSystem });
    if (filters?.targetSystem) query.andWhere('lineage.target_system = :targetSystem', { targetSystem: filters.targetSystem });
    if (filters?.type) query.andWhere('lineage.type = :type', { type: filters.type });
    if (filters?.direction) query.andWhere('lineage.direction = :direction', { direction: filters.direction });
    if (filters?.isActive !== undefined) query.andWhere('lineage.is_active = :isActive', { isActive: filters.isActive });

    return query.orderBy('lineage.created_at', 'DESC').getMany();
  }

  async updateLineage(id: string, data: Partial<DataLineage>): Promise<DataLineage | null> {
    await this.lineageRepo.update(id, data);
    return this.lineageRepo.findOne({ where: { id } });
  }

  async validateLineage(id: string, validatorId: string): Promise<DataLineage | null> {
    const lineage = await this.getLineage(id);
    if (!lineage) return null;

    lineage.validated_by_id = validatorId;
    lineage.validated_at = new Date();
    return this.lineageRepo.save(lineage);
  }

  async getLineageGraph(
    organizationId: string,
    rootEntity: { system: string; entity: string; field?: string },
    depth: number = 3,
    direction: LineageDirection = LineageDirection.BIDIRECTIONAL
  ): Promise<LineageGraph> {
    const nodes: LineageGraph['nodes'] = [];
    const edges: LineageGraph['edges'] = [];
    const visited = new Set<string>();

    const nodeKey = (system: string, entity: string, field?: string) =>
      `${system}:${entity}${field ? `:${field}` : ''}`;

    // Add root node
    const rootKey = nodeKey(rootEntity.system, rootEntity.entity, rootEntity.field);
    nodes.push({
      id: rootKey,
      label: `${rootEntity.entity}${rootEntity.field ? `.${rootEntity.field}` : ''}`,
      type: rootEntity.field ? 'field' : 'entity',
      system: rootEntity.system,
      entity: rootEntity.entity,
      field: rootEntity.field,
    });
    visited.add(rootKey);

    // Traverse upstream
    if (direction === LineageDirection.UPSTREAM || direction === LineageDirection.BIDIRECTIONAL) {
      await this.traverseLineage(
        rootEntity.system,
        rootEntity.entity,
        rootEntity.field,
        'upstream',
        depth,
        nodes,
        edges,
        visited,
        nodeKey
      );
    }

    // Traverse downstream
    if (direction === LineageDirection.DOWNSTREAM || direction === LineageDirection.BIDIRECTIONAL) {
      await this.traverseLineage(
        rootEntity.system,
        rootEntity.entity,
        rootEntity.field,
        'downstream',
        depth,
        nodes,
        edges,
        visited,
        nodeKey
      );
    }

    return { nodes, edges };
  }

  private async traverseLineage(
    system: string,
    entity: string,
    field: string | undefined,
    dir: 'upstream' | 'downstream',
    depth: number,
    nodes: LineageGraph['nodes'],
    edges: LineageGraph['edges'],
    visited: Set<string>,
    nodeKey: (system: string, entity: string, field?: string) => string
  ): Promise<void> {
    if (depth <= 0) return;

    const currentKey = nodeKey(system, entity, field);
    if (visited.has(currentKey)) return;
    visited.add(currentKey);

    // Find related lineages
    const query = this.lineageRepo.createQueryBuilder('lineage')
      .where('lineage.is_active = true');

    if (dir === 'upstream') {
      query.andWhere('lineage.target_system = :system AND lineage.target_entity = :entity', { system, entity });
      if (field) {
        query.andWhere('(lineage.target_field = :field OR lineage.target_field IS NULL)', { field });
      }
    } else {
      query.andWhere('lineage.source_system = :system AND lineage.source_entity = :entity', { system, entity });
      if (field) {
        query.andWhere('(lineage.source_field = :field OR lineage.source_field IS NULL)', { field });
      }
    }

    const lineages = await query.limit(50).getMany();

    for (const lineage of lineages) {
      const nextSystem = dir === 'upstream' ? lineage.source_system : lineage.target_system;
      const nextEntity = dir === 'upstream' ? lineage.source_entity : lineage.target_entity;
      const nextField = dir === 'upstream' ? lineage.source_field : lineage.target_field;
      const nextKey = nodeKey(nextSystem, nextEntity, nextField);

      // Add node if not exists
      if (!nodes.find(n => n.id === nextKey)) {
        nodes.push({
          id: nextKey,
          label: `${nextEntity}${nextField ? `.${nextField}` : ''}`,
          type: nextField ? 'field' : 'entity',
          system: nextSystem,
          entity: nextEntity,
          field: nextField,
          metadata: {
            lineageType: lineage.type,
            confidence: lineage.confidence_score,
          },
        });
      }

      // Add edge
      edges.push({
        id: lineage.id,
        source: dir === 'upstream' ? nextKey : currentKey,
        target: dir === 'upstream' ? currentKey : nextKey,
        type: lineage.type,
        direction: dir === 'upstream' ? LineageDirection.UPSTREAM : LineageDirection.DOWNSTREAM,
        transformation: lineage.transformation_logic,
        confidence: Number(lineage.confidence_score),
      });

      // Recurse
      await this.traverseLineage(
        nextSystem,
        nextEntity,
        nextField,
        dir,
        depth - 1,
        nodes,
        edges,
        visited,
        nodeKey
      );
    }
  }

  async getImpactAnalysis(
    organizationId: string,
    entity: { system: string; entity: string; field?: string },
    depth: number = 5
  ): Promise<ImpactAnalysis> {
    // Get upstream (sources)
    const upstreamLineages = await this.getRelatedLineages(organizationId, entity, 'upstream', depth);
    const downstreamLineages = await this.getRelatedLineages(organizationId, entity, 'downstream', depth);

    // Get classifications for risk assessment
    const classifications = await this.classificationRepo.find({
      where: {
        organization_id: organizationId,
        system_name: entity.system,
        entity_name: entity.entity,
        ...(entity.field ? { field_name: entity.field } : {}),
      },
    });

    const maxRiskLevel = this.calculateMaxRiskLevel(classifications);

    // Build impact analysis
    const upstream = upstreamLineages.map((l, i) => ({
      id: l.id,
      system: l.source_system,
      entity: l.source_entity,
      field: l.source_field,
      distance: i + 1,
      impactLevel: this.calculateImpactLevel(l, maxRiskLevel, i + 1),
    }));

    const downstream = downstreamLineages.map((l, i) => ({
      id: l.id,
      system: l.target_system,
      entity: l.target_entity,
      field: l.target_field,
      distance: i + 1,
      impactLevel: this.calculateImpactLevel(l, maxRiskLevel, i + 1),
    }));

    // Get affected reports and dashboards (would integrate with BI module)
    const affectedReports: string[] = [];
    const affectedDashboards: string[] = [];

    return {
      entityId: `${entity.system}:${entity.entity}${entity.field ? `:${entity.field}` : ''}`,
      entityName: `${entity.entity}${entity.field ? `.${entity.field}` : ''}`,
      upstream,
      downstream,
      affectedReports,
      affectedDashboards,
      riskLevel: maxRiskLevel,
    };
  }

  private async getRelatedLineages(
    organizationId: string,
    entity: { system: string; entity: string; field?: string },
    dir: 'upstream' | 'downstream',
    depth: number
  ): Promise<DataLineage[]> {
    const query = this.lineageRepo.createQueryBuilder('lineage')
      .where('lineage.organization_id = :orgId', { orgId: organizationId })
      .andWhere('lineage.is_active = true');

    if (dir === 'upstream') {
      query.andWhere('lineage.target_system = :system AND lineage.target_entity = :entity', {
        system: entity.system,
        entity: entity.entity,
      });
      if (entity.field) {
        query.andWhere('(lineage.target_field = :field OR lineage.target_field IS NULL)', { field: entity.field });
      }
    } else {
      query.andWhere('lineage.source_system = :system AND lineage.source_entity = :entity', {
        system: entity.system,
        entity: entity.entity,
      });
      if (entity.field) {
        query.andWhere('(lineage.source_field = :field OR lineage.source_field IS NULL)', { field: entity.field });
      }
    }

    return query.limit(depth * 20).getMany();
  }

  private calculateMaxRiskLevel(classifications: DataClassification[]): 'low' | 'medium' | 'high' | 'critical' {
    if (classifications.length === 0) return 'low';

    const riskLevels = classifications.map(c => {
      if (c.contains_credentials || c.level === 'top_secret') return 'critical';
      if (c.contains_phi || c.contains_pci || c.level === 'restricted') return 'high';
      if (c.contains_pii || c.level === 'confidential') return 'medium';
      return 'low';
    });

    if (riskLevels.includes('critical')) return 'critical';
    if (riskLevels.includes('high')) return 'high';
    if (riskLevels.includes('medium')) return 'medium';
    return 'low';
  }

  private calculateImpactLevel(
    lineage: DataLineage,
    maxRiskLevel: 'low' | 'medium' | 'high' | 'critical',
    distance: number
  ): 'low' | 'medium' | 'high' | 'critical' {
    // Base impact from risk level
    let impactScore = 0;
    switch (maxRiskLevel) {
      case 'critical': impactScore = 4; break;
      case 'high': impactScore = 3; break;
      case 'medium': impactScore = 2; break;
      case 'low': impactScore = 1; break;
    }

    // Reduce by distance
    impactScore = Math.max(1, impactScore - Math.floor((distance - 1) / 2));

    // Adjust by lineage confidence
    const confidence = Number(lineage.confidence_score) / 100;
    impactScore = Math.round(impactScore * confidence);

    // Adjust by lineage type
    if (lineage.type === LineageType.TRANSFORMATION || lineage.type === LineageType.DERIVATION) {
      impactScore += 1;
    }

    switch (impactScore) {
      case 4: return 'critical';
      case 3: return 'high';
      case 2: return 'medium';
      default: return 'low';
    }
  }

  async discoverLineage(
    organizationId: string,
    sourceSystem: string,
    targetSystem: string,
    sampleData: Array<{ source: any; target: any }>
  ): Promise<DataLineage[]> {
    const discovered: DataLineage[] = [];

    // Analyze sample data to infer transformations
    const fieldMappings = this.inferFieldMappings(sampleData);

    for (const mapping of fieldMappings) {
      const lineage = this.lineageRepo.create({
        organization_id: organizationId,
        lineage_code: `LIN-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
        name: `Discovered: ${mapping.sourceEntity}.${mapping.sourceField} -> ${mapping.targetEntity}.${mapping.targetField}`,
        type: mapping.transformationType,
        direction: LineageDirection.DOWNSTREAM,
        source_system: sourceSystem,
        source_entity: mapping.sourceEntity,
        source_field: mapping.sourceField,
        target_system: targetSystem,
        target_entity: mapping.targetEntity,
        target_field: mapping.targetField,
        transformation_logic: mapping.transformationLogic,
        transformation_type: mapping.transformationType,
        confidence_score: mapping.confidence,
        discovered_at: new Date(),
        discovered_by: 'auto_discovery',
        is_active: true,
        created_by_id: 'system',
      });

      discovered.push(await this.lineageRepo.save(lineage));
    }

    return discovered;
  }

  private inferFieldMappings(samples: Array<{ source: any; target: any }>): Array<{
    sourceEntity: string;
    sourceField: string;
    targetEntity: string;
    targetField: string;
    transformationType: LineageType;
    transformationLogic: string;
    confidence: number;
  }> {
    const mappings: Array<{
      sourceEntity: string;
      sourceField: string;
      targetEntity: string;
      targetField: string;
      transformationType: LineageType;
      transformationLogic: string;
      confidence: number;
    }> = [];

    if (samples.length === 0) return mappings;

    // Get all fields from source and target
    const sourceFields = new Set<string>();
    const targetFields = new Set<string>();

    for (const sample of samples) {
      this.flattenObject(sample.source, '', sourceFields);
      this.flattenObject(sample.target, '', targetFields);
    }

    // Match fields by name similarity and value correlation
    for (const sourceField of sourceFields) {
      for (const targetField of targetFields) {
        const similarity = this.calculateFieldSimilarity(sourceField, targetField);
        const correlation = this.calculateValueCorrelation(samples, sourceField, targetField);

        if (similarity > 0.7 || correlation > 0.8) {
          mappings.push({
            sourceEntity: 'source',
            sourceField,
            targetEntity: 'target',
            targetField,
            transformationType: this.inferTransformationType(samples, sourceField, targetField),
            transformationLogic: this.generateTransformationLogic(samples, sourceField, targetField),
            confidence: Math.max(similarity, correlation),
          });
        }
      }
    }

    return mappings;
  }

  private flattenObject(obj: any, prefix: string, fields: Set<string>): void {
    if (obj === null || obj === undefined) return;

    if (typeof obj !== 'object') {
      fields.add(prefix);
      return;
    }

    for (const [key, value] of Object.entries(obj)) {
      const newPrefix = prefix ? `${prefix}.${key}` : key;
      if (typeof value === 'object' && value !== null) {
        this.flattenObject(value, newPrefix, fields);
      } else {
        fields.add(newPrefix);
      }
    }
  }

  private calculateFieldSimilarity(field1: string, field2: string): number {
    // Simple Jaccard similarity on field name parts
    const parts1 = field1.toLowerCase().split(/[._]/);
    const parts2 = field2.toLowerCase().split(/[._]/);

    const set1 = new Set(parts1);
    const set2 = new Set(parts2);

    const intersection = new Set([...set1].filter(x => set2.has(x)));
    const union = new Set([...set1, ...set2]);

    return intersection.size / union.size;
  }

  private calculateValueCorrelation(samples: Array<{ source: any; target: any }>, sourceField: string, targetField: string): number {
    let matches = 0;
    let total = 0;

    for (const sample of samples) {
      const sourceValue = this.getNestedValue(sample.source, sourceField);
      const targetValue = this.getNestedValue(sample.target, targetField);

      if (sourceValue !== undefined && targetValue !== undefined) {
        total++;
        if (this.valuesMatch(sourceValue, targetValue)) {
          matches++;
        }
      }
    }

    return total > 0 ? matches / total : 0;
  }

  private getNestedValue(obj: any, path: string): any {
    return path.split('.').reduce((current, key) => current?.[key], obj);
  }

  private valuesMatch(value1: any, value2: any): boolean {
    if (value1 === value2) return true;
    if (typeof value1 === 'number' && typeof value2 === 'number') {
      return Math.abs(value1 - value2) < 0.001;
    }
    if (typeof value1 === 'string' && typeof value2 === 'string') {
      return value1.trim().toLowerCase() === value2.trim().toLowerCase();
    }
    return false;
  }

  private inferTransformationType(samples: Array<{ source: any; target: any }>, sourceField: string, targetField: string): LineageType {
    const sourceValues = samples.map(s => this.getNestedValue(s.source, sourceField)).filter(v => v !== undefined);
    const targetValues = samples.map(s => this.getNestedValue(s.target, targetField)).filter(v => v !== undefined);

    if (sourceValues.length === 0 || targetValues.length === 0) return LineageType.COPY;

    const sourceType = typeof sourceValues[0];
    const targetType = typeof targetValues[0];

    if (sourceType !== targetType) return LineageType.TRANSFORMATION;

    // Check if it's an aggregation
    if (sourceValues.length > targetValues.length * 2) return LineageType.AGGREGATION;

    // Check if it's a derivation (calculation)
    const isDerived = sourceValues.some((v, i) => {
      if (typeof v === 'number' && typeof targetValues[i] === 'number') {
        return v !== targetValues[i];
      }
      return false;
    });

    if (isDerived) return LineageType.DERIVATION;

    return LineageType.COPY;
  }

  private generateTransformationLogic(samples: Array<{ source: any; target: any }>, sourceField: string, targetField: string): string {
    // Simplified - would generate actual transformation logic
    return `${targetField} = ${sourceField}`;
  }

  async getLineageStats(organizationId: string): Promise<{
    totalLineages: number;
    activeLineages: number;
    byType: Record<LineageType, number>;
    byDirection: Record<LineageDirection, number>;
    validatedLineages: number;
    avgConfidence: number;
    discoveredLineages: number;
  }> {
    const lineages = await this.lineageRepo.find({
      where: { organization_id: organizationId },
    });

    const stats = {
      totalLineages: lineages.length,
      activeLineages: lineages.filter(l => l.is_active).length,
      byType: {} as Record<LineageType, number>,
      byDirection: {} as Record<LineageDirection, number>,
      validatedLineages: lineages.filter(l => l.validated_by_id).length,
      avgConfidence: 0,
      discoveredLineages: lineages.filter(l => l.discovered_by === 'auto_discovery').length,
    };

    let totalConfidence = 0;
    for (const lineage of lineages) {
      stats.byType[lineage.type] = (stats.byType[lineage.type] || 0) + 1;
      stats.byDirection[lineage.direction] = (stats.byDirection[lineage.direction] || 0) + 1;
      totalConfidence += Number(lineage.confidence_score);
    }

    stats.avgConfidence = lineages.length > 0 ? totalConfidence / lineages.length : 0;

    return stats;
  }
}