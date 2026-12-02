import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { GraphEntity, GraphEntityType, GraphEntityStatus } from '../entities/graph-entity.entity';
import { GraphRelationship, RelationshipType, RelationshipDirection, RelationshipStatus } from '../entities/graph-relationship.entity';
import { OrganizationEntity } from '../../iam/entities/organization.entity';

export interface EntityResolutionConfig {
  threshold: number;
  blockingKeys: string[];
  comparisonFields: ComparisonField[];
  algorithm: 'exact' | 'fuzzy' | 'probabilistic' | 'ml' | 'hybrid';
  maxCandidates: number;
}

export interface ComparisonField {
  field: string;
  weight: number;
  comparator: 'exact' | 'levenshtein' | 'jaro_winkler' | 'cosine' | 'jaccard' | 'numeric' | 'date' | 'custom';
  threshold: number;
  customComparator?: string;
}

export interface ResolutionResult {
  entityId: string;
  candidates: ResolutionCandidate[];
  action: 'merge' | 'link' | 'keep_separate' | 'manual_review';
  confidence: number;
}

export interface ResolutionCandidate {
  entityId: string;
  score: number;
  fieldScores: Record<string, number>;
  reason: string;
}

export interface BlockingResult {
  blocks: Record<string, string[]>;
  candidatePairs: [string, string][];
}

@Injectable()
export class EntityResolutionService {
  private readonly logger = new Logger(EntityResolutionService.name);
  private defaultConfig: EntityResolutionConfig = {
    threshold: 0.85,
    blockingKeys: ['name', 'sourceId', 'sourceSystem'],
    comparisonFields: [
      { field: 'name', weight: 0.4, comparator: 'jaro_winkler', threshold: 0.9 },
      { field: 'properties.email', weight: 0.2, comparator: 'exact', threshold: 1.0 },
      { field: 'properties.phone', weight: 0.15, comparator: 'exact', threshold: 1.0 },
      { field: 'properties.address', weight: 0.15, comparator: 'jaccard', threshold: 0.8 },
      { field: 'properties.website', weight: 0.1, comparator: 'exact', threshold: 1.0 },
    ],
    algorithm: 'hybrid',
    maxCandidates: 10,
  };

  constructor(
    @InjectRepository(GraphEntity)
    private readonly entityRepo: Repository<GraphEntity>,
    @InjectRepository(GraphRelationship)
    private readonly relationshipRepo: Repository<GraphRelationship>,
    @InjectRepository(OrganizationEntity)
    private readonly orgRepo: Repository<OrganizationEntity>,
    private readonly dataSource: DataSource,
  ) {}

  async resolveEntity(
    entity: Partial<GraphEntity> & { organizationId: string },
    config?: Partial<EntityResolutionConfig>,
  ): Promise<ResolutionResult> {
    const mergedConfig = { ...this.defaultConfig, ...config };
    const candidates = await this.findCandidates(entity, mergedConfig);
    const scoredCandidates = await this.scoreCandidates(entity, candidates, mergedConfig);
    const bestCandidate = scoredCandidates[0];

    let action: ResolutionResult['action'] = 'keep_separate';
    let confidence = 0;

    if (bestCandidate && bestCandidate.score >= mergedConfig.threshold) {
      if (bestCandidate.score >= 0.98) {
        action = 'merge';
        confidence = bestCandidate.score;
      } else if (bestCandidate.score >= 0.9) {
        action = 'link';
        confidence = bestCandidate.score;
      } else {
        action = 'manual_review';
        confidence = bestCandidate.score;
      }
    }

    return {
      entityId: entity.id || 'new',
      candidates: scoredCandidates,
      action,
      confidence,
    };
  }

  async findCandidates(
    entity: Partial<GraphEntity>,
    config: EntityResolutionConfig,
  ): Promise<GraphEntity[]> {
    const queryBuilder = this.entityRepo
      .createQueryBuilder('e')
      .where('e.organizationId = :organizationId', { organizationId: entity.organizationId })
      .andWhere('e.entityType = :entityType', { entityType: entity.entityType })
      .andWhere('e.status IN (:...statuses)', { statuses: [GraphEntityStatus.ACTIVE, GraphEntityStatus.INACTIVE] })
      .andWhere('e.id != :id', { id: entity.id || '00000000-0000-0000-0000-000000000000' });

    if (config.blockingKeys.includes('name') && entity.name) {
      const nameTokens = this.tokenize(entity.name);
      for (const token of nameTokens.slice(0, 3)) {
        queryBuilder.orWhere('e.name ILIKE :token', { token: `%${token}%` });
      }
    }

    if (config.blockingKeys.includes('sourceId') && entity.sourceId) {
      queryBuilder.orWhere('e.sourceId = :sourceId', { sourceId: entity.sourceId });
    }

    if (config.blockingKeys.includes('sourceSystem') && entity.sourceSystem) {
      queryBuilder.orWhere('e.sourceSystem = :sourceSystem', { sourceSystem: entity.sourceSystem });
    }

    return queryBuilder.limit(config.maxCandidates * 5).getMany();
  }

  async scoreCandidates(
    entity: Partial<GraphEntity>,
    candidates: GraphEntity[],
    config: EntityResolutionConfig,
  ): Promise<ResolutionCandidate[]> {
    const results: ResolutionCandidate[] = [];

    for (const candidate of candidates) {
      const fieldScores: Record<string, number> = {};
      let totalWeight = 0;
      let weightedScore = 0;

      for (const compField of config.comparisonFields) {
        const entityValue = this.getNestedValue(entity, compField.field);
        const candidateValue = this.getNestedValue(candidate, compField.field);

        if (entityValue == null || candidateValue == null) {
          fieldScores[compField.field] = 0;
          continue;
        }

        let score = 0;
        switch (compField.comparator) {
          case 'exact':
            score = entityValue === candidateValue ? 1 : 0;
            break;
          case 'levenshtein':
            score = this.levenshteinSimilarity(String(entityValue), String(candidateValue));
            break;
          case 'jaro_winkler':
            score = this.jaroWinklerSimilarity(String(entityValue), String(candidateValue));
            break;
          case 'cosine':
            score = this.cosineSimilarity(String(entityValue), String(candidateValue));
            break;
          case 'jaccard':
            score = this.jaccardSimilarity(String(entityValue), String(candidateValue));
            break;
          case 'numeric':
            score = this.numericSimilarity(Number(entityValue), Number(candidateValue));
            break;
          case 'date':
            score = this.dateSimilarity(new Date(entityValue), new Date(candidateValue));
            break;
          case 'custom':
            score = await this.customComparator(compField.customComparator!, entityValue, candidateValue);
            break;
        }

        fieldScores[compField.field] = score;
        weightedScore += score * compField.weight;
        totalWeight += compField.weight;
      }

      const finalScore = totalWeight > 0 ? weightedScore / totalWeight : 0;

      if (finalScore >= config.threshold * 0.5) {
        results.push({
          entityId: candidate.id,
          score: finalScore,
          fieldScores,
          reason: this.generateReason(fieldScores),
        });
      }
    }

    return results
      .sort((a, b) => b.score - a.score)
      .slice(0, config.maxCandidates);
  }

  async mergeEntities(
    masterId: string,
    duplicateIds: string[],
    organizationId: string,
    userId: string,
  ): Promise<GraphEntity> {
    const master = await this.entityRepo.findOne({
      where: { id: masterId, organizationId },
    });

    if (!master) throw new Error('Master entity not found');

    const duplicates = await this.entityRepo.find({
      where: { id: { $in: duplicateIds } as any, organizationId },
    });

    const mergedProperties = this.mergeProperties(master, duplicates);
    const mergedAliases = this.mergeAliases(master, duplicates);
    const mergedTags = this.mergeTags(master, duplicates);
    const mergedCategories = this.mergeCategories(master, duplicates);

    master.properties = mergedProperties;
    master.aliases = mergedAliases;
    master.tags = mergedTags;
    master.categories = mergedCategories;
    master.mergeCount += duplicates.length;
    master.mergedFrom = [...(master.mergedFrom || []), ...duplicates.map(d => d.id)];
    master.lastUpdatedAt = new Date();
    master.updatedBy = userId;

    for (const duplicate of duplicates) {
      await this.redirectRelationships(duplicate.id, masterId, organizationId);
      duplicate.status = GraphEntityStatus.MERGED;
      duplicate.masterEntityId = masterId;
    }

    await this.entityRepo.save([master, ...duplicates]);
    this.logger.log(`Merged ${duplicates.length} entities into ${masterId}`);

    return master;
  }

  async createAliasLink(entityId: string, aliasId: string, organizationId: string): Promise<void> {
    const relationship = this.relationshipRepo.create({
      organizationId,
      sourceEntityId: entityId,
      targetEntityId: aliasId,
      relationshipType: RelationshipType.ALIAS_OF,
      direction: RelationshipDirection.DIRECTED,
      weight: 1.0,
      confidence: 1.0,
      status: RelationshipStatus.ACTIVE,
      inferred: false,
    });
    await this.relationshipRepo.save(relationship);
  }

  async findPotentialDuplicates(
    organizationId: string,
    entityType?: GraphEntityType,
    limit: number = 100,
  ): Promise<ResolutionCandidate[]> {
    const where: any = { organizationId, status: GraphEntityStatus.ACTIVE };
    if (entityType) where.entityType = entityType;

    const entities = await this.entityRepo.find({ where, take: 1000 });
    const allCandidates: ResolutionCandidate[] = [];

    for (let i = 0; i < entities.length; i++) {
      const result = await this.resolveEntity(entities[i]);
      allCandidates.push(...result.candidates);
    }

    return allCandidates
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);
  }

  private tokenize(text: string): string[] {
    return text
      .toLowerCase()
      .replace(/[^\w\s]/g, ' ')
      .split(/\s+/)
      .filter(t => t.length > 2);
  }

  private getNestedValue(obj: any, path: string): any {
    return path.split('.').reduce((o, p) => o?.[p], obj);
  }

  private levenshteinSimilarity(a: string, b: string): number {
    if (a === b) return 1;
    if (!a || !b) return 0;

    const matrix = Array(b.length + 1).fill(null).map(() => Array(a.length + 1).fill(null));
    for (let i = 0; i <= a.length; i++) matrix[0][i] = i;
    for (let j = 0; j <= b.length; j++) matrix[j][0] = j;

    for (let j = 1; j <= b.length; j++) {
      for (let i = 1; i <= a.length; i++) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        matrix[j][i] = Math.min(
          matrix[j][i - 1] + 1,
          matrix[j - 1][i] + 1,
          matrix[j - 1][i - 1] + cost,
        );
      }
    }

    const maxLen = Math.max(a.length, b.length);
    return maxLen === 0 ? 1 : 1 - matrix[b.length][a.length] / maxLen;
  }

  private jaroWinklerSimilarity(a: string, b: string): number {
    if (a === b) return 1;
    if (!a || !b) return 0;

    const matchWindow = Math.floor(Math.max(a.length, b.length) / 2) - 1;
    const aMatches = new Array(a.length).fill(false);
    const bMatches = new Array(b.length).fill(false);
    let matches = 0;
    let transpositions = 0;

    for (let i = 0; i < a.length; i++) {
      const start = Math.max(0, i - matchWindow);
      const end = Math.min(i + matchWindow + 1, b.length);
      for (let j = start; j < end; j++) {
        if (!bMatches[j] && a[i] === b[j]) {
          aMatches[i] = bMatches[j] = true;
          matches++;
          break;
        }
      }
    }

    if (matches === 0) return 0;

    let k = 0;
    for (let i = 0; i < a.length; i++) {
      if (aMatches[i]) {
        while (!bMatches[k]) k++;
        if (a[i] !== b[k]) transpositions++;
        k++;
      }
    }

    const jaro =
      (matches / a.length + matches / b.length + (matches - transpositions / 2) / matches) / 3;

    let prefix = 0;
    for (let i = 0; i < Math.min(a.length, b.length, 4); i++) {
      if (a[i] === b[i]) prefix++;
      else break;
    }

    return jaro + 0.1 * prefix * (1 - jaro);
  }

  private cosineSimilarity(a: string, b: string): number {
    const vecA = this.getTermVector(a);
    const vecB = this.getTermVector(b);
    const keys = new Set([...Object.keys(vecA), ...Object.keys(vecB)]);

    let dotProduct = 0;
    let magA = 0;
    let magB = 0;

    for (const key of keys) {
      const va = vecA[key] || 0;
      const vb = vecB[key] || 0;
      dotProduct += va * vb;
      magA += va * va;
      magB += vb * vb;
    }

    if (magA === 0 || magB === 0) return 0;
    return dotProduct / (Math.sqrt(magA) * Math.sqrt(magB));
  }

  private jaccardSimilarity(a: string, b: string): number {
    const setA = new Set(this.tokenize(a));
    const setB = new Set(this.tokenize(b));
    const intersection = new Set([...setA].filter(x => setB.has(x)));
    const union = new Set([...setA, ...setB]);
    return union.size === 0 ? 0 : intersection.size / union.size;
  }

  private numericSimilarity(a: number, b: number): number {
    if (a === b) return 1;
    const max = Math.max(Math.abs(a), Math.abs(b));
    return max === 0 ? 1 : 1 - Math.abs(a - b) / max;
  }

  private dateSimilarity(a: Date, b: Date): number {
    const diffDays = Math.abs(a.getTime() - b.getTime()) / (1000 * 60 * 60 * 24);
    if (diffDays === 0) return 1;
    if (diffDays <= 1) return 0.9;
    if (diffDays <= 7) return 0.7;
    if (diffDays <= 30) return 0.5;
    if (diffDays <= 90) return 0.3;
    return 0.1;
  }

  private async customComparator(comparator: string, a: any, b: any): Promise<number> {
    return 0;
  }

  private generateReason(fieldScores: Record<string, number>): string {
    const reasons = Object.entries(fieldScores)
      .filter(([_, score]) => score > 0.8)
      .map(([field, score]) => `${field}: ${(score * 100).toFixed(0)}%`)
      .join(', ');
    return reasons || 'Low similarity across all fields';
  }

  private mergeProperties(master: GraphEntity, duplicates: GraphEntity[]): Record<string, any> {
    const merged = { ...master.properties };
    for (const dup of duplicates) {
      if (dup.properties) {
        for (const [key, value] of Object.entries(dup.properties)) {
          if (!merged[key] || (Array.isArray(value) && Array.isArray(merged[key]))) {
            merged[key] = value;
          }
        }
      }
    }
    return merged;
  }

  private mergeAliases(master: GraphEntity, duplicates: GraphEntity[]): string[] {
    const aliases = new Set(master.aliases || []);
    aliases.add(master.name);
    for (const dup of duplicates) {
      aliases.add(dup.name);
      if (dup.aliases) dup.aliases.forEach(a => aliases.add(a));
    }
    return Array.from(aliases);
  }

  private mergeTags(master: GraphEntity, duplicates: GraphEntity[]): string[] {
    const tags = new Set(master.tags || []);
    for (const dup of duplicates) {
      if (dup.tags) dup.tags.forEach(t => tags.add(t));
    }
    return Array.from(tags);
  }

  private mergeCategories(master: GraphEntity, duplicates: GraphEntity[]): string[] {
    const categories = new Set(master.categories || []);
    for (const dup of duplicates) {
      if (dup.categories) dup.categories.forEach(c => categories.add(c));
    }
    return Array.from(categories);
  }

  private async redirectRelationships(
    fromId: string,
    toId: string,
    organizationId: string,
  ): Promise<void> {
    await this.dataSource.query(
      `UPDATE graph_relationships SET source_entity_id = $1 WHERE source_entity_id = $2 AND organization_id = $3`,
      [toId, fromId, organizationId],
    );
    await this.dataSource.query(
      `UPDATE graph_relationships SET target_entity_id = $1 WHERE target_entity_id = $2 AND organization_id = $3`,
      [toId, fromId, organizationId],
    );
  }

  private getTermVector(text: string): Record<string, number> {
    const terms = this.tokenize(text);
    const vector: Record<string, number> = {};
    for (const term of terms) {
      vector[term] = (vector[term] || 0) + 1;
    }
    return vector;
  }
}