import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';

interface EntityMapping {
  sourceModule: string;
  sourceEntity: string;
  sourceField: string;
  targetModule: string;
  targetEntity: string;
  targetField: string;
  confidence: number;
  transformation?: string;
  isPrimary: boolean;
}

interface ResolvedEntity {
  canonicalId: string;
  canonicalType: string;
  sourceReferences: SourceReference[];
  attributes: Record<string, any>;
  confidence: number;
}

interface SourceReference {
  module: string;
  entity: string;
  entityId: string;
  fields: Record<string, any>;
  lastSynced: Date;
}

interface ResolutionRule {
  ruleId: string;
  name: string;
  entityType: string;
  conditions: ResolutionCondition[];
  actions: ResolutionAction[];
  priority: number;
  isActive: boolean;
}

interface ResolutionCondition {
  field: string;
  operator: 'equals' | 'contains' | 'starts_with' | 'ends_with' | 'regex' | 'fuzzy';
  value: any;
  weight: number;
}

interface ResolutionAction {
  type: 'merge' | 'link' | 'create_canonical' | 'update_canonical' | 'flag_conflict';
  parameters: Record<string, any>;
}

@Injectable()
export class CrossModuleEntityResolver {
  private readonly logger = new Logger(CrossModuleEntityResolver.name);
  private readonly entityMappings: Map<string, EntityMapping[]> = new Map();
  private readonly resolutionRules: Map<string, ResolutionRule[]> = new Map();
  private readonly canonicalEntities: Map<string, ResolvedEntity> = new Map();

  constructor(
    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
  ) {
    this.initializeMappings();
    this.initializeRules();
  }

  private initializeMappings(): void {
    const mappings: EntityMapping[] = [
      { sourceModule: 'procurement', sourceEntity: 'Supplier', sourceField: 'supplierId', targetModule: 'supplier-intelligence', targetEntity: 'Supplier', targetField: 'supplierId', confidence: 0.95, isPrimary: true },
      { sourceModule: 'procurement', sourceEntity: 'Supplier', sourceField: 'email', targetModule: 'supplier-intelligence', targetEntity: 'Supplier', targetField: 'contactEmail', confidence: 0.85, isPrimary: false },
      { sourceModule: 'procurement', sourceEntity: 'Supplier', sourceField: 'name', targetModule: 'supplier-intelligence', targetEntity: 'Supplier', targetField: 'legalName', confidence: 0.9, isPrimary: false, transformation: 'fuzzy_match' },
      { sourceModule: 'inventory', sourceEntity: 'InventoryItem', sourceField: 'sku', targetModule: 'catalog', targetEntity: 'Product', targetField: 'sku', confidence: 0.98, isPrimary: true },
      { sourceModule: 'inventory', sourceEntity: 'InventoryItem', sourceField: 'supplierId', targetModule: 'procurement', targetEntity: 'Supplier', targetField: 'supplierId', confidence: 0.95, isPrimary: false },
      { sourceModule: 'sales-order', sourceEntity: 'Customer', sourceField: 'customerId', targetModule: 'customer-360-view', targetEntity: 'CustomerProfile', targetField: 'customerId', confidence: 0.98, isPrimary: true },
      { sourceModule: 'sales-order', sourceEntity: 'Customer', sourceField: 'email', targetModule: 'customer-360-view', targetEntity: 'CustomerProfile', targetField: 'email', confidence: 0.9, isPrimary: false },
      { sourceModule: 'warehouse-management', sourceEntity: 'Location', sourceField: 'locationCode', targetModule: 'inventory', targetEntity: 'WarehouseLocation', targetField: 'locationCode', confidence: 0.99, isPrimary: true },
      { sourceModule: 'transport', sourceEntity: 'Carrier', sourceField: 'carrierCode', targetModule: 'procurement', targetEntity: 'Supplier', targetField: 'carrierCode', confidence: 0.9, isPrimary: false },
      { sourceModule: 'risk-radar', sourceEntity: 'RiskEntity', sourceField: 'entityId', targetModule: 'supplier-intelligence', targetEntity: 'Supplier', targetField: 'supplierId', confidence: 0.85, isPrimary: false, transformation: 'risk_entity_match' },
      { sourceModule: 'financial-analytics', sourceEntity: 'Vendor', sourceField: 'vendorId', targetModule: 'procurement', targetEntity: 'Supplier', targetField: 'supplierId', confidence: 0.9, isPrimary: false },
      { sourceModule: 'contract-management', sourceEntity: 'ContractParty', sourceField: 'partyId', targetModule: 'supplier-intelligence', targetEntity: 'Supplier', targetField: 'supplierId', confidence: 0.85, isPrimary: false },
    ];

    for (const mapping of mappings) {
      const key = `${mapping.sourceModule}:${mapping.sourceEntity}`;
      if (!this.entityMappings.has(key)) {
        this.entityMappings.set(key, []);
      }
      this.entityMappings.get(key)!.push(mapping);
    }

    this.logger.log(`Initialized ${mappings.length} entity mappings`);
  }

  private initializeRules(): void {
    const rules: ResolutionRule[] = [
      {
        ruleId: 'supplier_merge',
        name: 'Merge Supplier Records',
        entityType: 'Supplier',
        conditions: [
          { field: 'supplierId', operator: 'equals', value: '{{source.supplierId}}', weight: 1.0 },
          { field: 'email', operator: 'equals', value: '{{source.email}}', weight: 0.8 },
          { field: 'name', operator: 'fuzzy', value: '{{source.name}}', weight: 0.6 },
        ],
        actions: [
          { type: 'merge', parameters: { strategy: 'most_recent', preserveFields: ['supplierId', 'legalName', 'taxId'] } },
        ],
        priority: 10,
        isActive: true,
      },
      {
        ruleId: 'customer_merge',
        name: 'Merge Customer Records',
        entityType: 'Customer',
        conditions: [
          { field: 'customerId', operator: 'equals', value: '{{source.customerId}}', weight: 1.0 },
          { field: 'email', operator: 'equals', value: '{{source.email}}', weight: 0.9 },
          { field: 'phone', operator: 'equals', value: '{{source.phone}}', weight: 0.7 },
        ],
        actions: [
          { type: 'merge', parameters: { strategy: 'most_complete', preserveFields: ['customerId', 'email', 'phone'] } },
        ],
        priority: 10,
        isActive: true,
      },
      {
        ruleId: 'product_link',
        name: 'Link Product to Inventory',
        entityType: 'Product',
        conditions: [
          { field: 'sku', operator: 'equals', value: '{{source.sku}}', weight: 1.0 },
          { field: 'barcode', operator: 'equals', value: '{{source.barcode}}', weight: 0.8 },
        ],
        actions: [
          { type: 'link', parameters: { linkType: 'inventory_mapping', bidirectional: true } },
        ],
        priority: 5,
        isActive: true,
      },
      {
        ruleId: 'create_canonical_supplier',
        name: 'Create Canonical Supplier',
        entityType: 'Supplier',
        conditions: [
          { field: 'supplierId', operator: 'equals', value: '{{source.supplierId}}', weight: 1.0 },
        ],
        actions: [
          { type: 'create_canonical', parameters: { canonicalType: 'Supplier', sourceFields: ['supplierId', 'legalName', 'email', 'address', 'taxId'] } },
        ],
        priority: 1,
        isActive: true,
      },
    ];

    for (const rule of rules) {
      if (!this.resolutionRules.has(rule.entityType)) {
        this.resolutionRules.set(rule.entityType, []);
      }
      this.resolutionRules.get(rule.entityType)!.push(rule);
    }

    for (const rulesList of this.resolutionRules.values()) {
      rulesList.sort((a, b) => b.priority - a.priority);
    }

    this.logger.log(`Initialized ${rules.length} resolution rules`);
  }

  async resolveEntity(sourceModule: string, sourceEntity: string, sourceId: string, sourceData: Record<string, any>): Promise<ResolvedEntity | null> {
    const mappings = this.getMappings(sourceModule, sourceEntity);
    if (!mappings.length) return null;

    const canonicalId = this.generateCanonicalId(sourceEntity, sourceId);
    let resolved = this.canonicalEntities.get(canonicalId);

    if (!resolved) {
      resolved = await this.createCanonicalEntity(sourceEntity, sourceId, sourceData, mappings);
    } else {
      resolved = await this.updateCanonicalEntity(resolved, sourceModule, sourceEntity, sourceId, sourceData);
    }

    this.canonicalEntities.set(canonicalId, resolved);
    return resolved;
  }

  private getMappings(sourceModule: string, sourceEntity: string): EntityMapping[] {
    return this.entityMappings.get(`${sourceModule}:${sourceEntity}`) || [];
  }

  private generateCanonicalId(entityType: string, sourceId: string): string {
    return `${entityType.toLowerCase()}:${sourceId}`;
  }

  private async createCanonicalEntity(
    entityType: string,
    sourceId: string,
    sourceData: Record<string, any>,
    mappings: EntityMapping[],
  ): Promise<ResolvedEntity> {
    const canonicalId = this.generateCanonicalId(entityType, sourceId);
    const rules = this.resolutionRules.get(entityType) || [];

    const attributes = this.extractAttributes(entityType, sourceData);
    const sourceRef: SourceReference = {
      module: 'source',
      entity: entityType,
      entityId: sourceId,
      fields: sourceData,
      lastSynced: new Date(),
    };

    return {
      canonicalId,
      canonicalType: entityType,
      sourceReferences: [sourceRef],
      attributes,
      confidence: 1.0,
    };
  }

  private async updateCanonicalEntity(
    resolved: ResolvedEntity,
    sourceModule: string,
    sourceEntity: string,
    sourceId: string,
    sourceData: Record<string, any>,
  ): Promise<ResolvedEntity> {
    const existingRef = resolved.sourceReferences.find(r => r.module === sourceModule && r.entityId === sourceId);

    if (existingRef) {
      existingRef.fields = { ...existingRef.fields, ...sourceData };
      existingRef.lastSynced = new Date();
    } else {
      resolved.sourceReferences.push({
        module: sourceModule,
        entity: sourceEntity,
        entityId: sourceId,
        fields: sourceData,
        lastSynced: new Date(),
      });
    }

    resolved.attributes = this.mergeAttributes(resolved.attributes, sourceData);
    resolved.confidence = this.calculateConfidence(resolved);

    return resolved;
  }

  private extractAttributes(entityType: string, data: Record<string, any>): Record<string, any> {
    const attributeMap: Record<string, string[]> = {
      Supplier: ['supplierId', 'legalName', 'tradeName', 'email', 'phone', 'address', 'taxId', 'dunsNumber', 'website', 'status'],
      Customer: ['customerId', 'email', 'phone', 'firstName', 'lastName', 'companyName', 'address', 'status', 'segment'],
      Product: ['sku', 'name', 'description', 'category', 'brand', 'unitOfMeasure', 'weight', 'dimensions', 'status'],
    };

    const fields = attributeMap[entityType] || Object.keys(data);
    const attributes: Record<string, any> = {};

    for (const field of fields) {
      if (data[field] !== undefined) {
        attributes[field] = data[field];
      }
    }

    return attributes;
  }

  private mergeAttributes(existing: Record<string, any>, incoming: Record<string, any>): Record<string, any> {
    const merged = { ...existing };

    for (const [key, value] of Object.entries(incoming)) {
      if (value !== null && value !== undefined && value !== '') {
        if (merged[key] === undefined || merged[key] === null || merged[key] === '') {
          merged[key] = value;
        }
      }
    }

    return merged;
  }

  private calculateConfidence(resolved: ResolvedEntity): number {
    if (resolved.sourceReferences.length <= 1) return 1.0;

    const fieldAgreement = this.calculateFieldAgreement(resolved);
    const sourceCount = Math.min(resolved.sourceReferences.length / 5, 1);
    return (fieldAgreement * 0.7) + (sourceCount * 0.3);
  }

  private calculateFieldAgreement(resolved: ResolvedEntity): number {
    const fieldValues: Map<string, Map<any, number>> = new Map();

    for (const ref of resolved.sourceReferences) {
      for (const [field, value] of Object.entries(ref.fields)) {
        if (!fieldValues.has(field)) fieldValues.set(field, new Map());
        const counts = fieldValues.get(field)!;
        counts.set(value, (counts.get(value) || 0) + 1);
      }
    }

    let totalAgreement = 0;
    let fieldCount = 0;

    for (const [field, counts] of fieldValues.entries()) {
      const maxCount = Math.max(...counts.values());
      const total = Array.from(counts.values()).reduce((a, b) => a + b, 0);
      totalAgreement += maxCount / total;
      fieldCount++;
    }

    return fieldCount > 0 ? totalAgreement / fieldCount : 1;
  }

  async findMatches(entityType: string, query: Record<string, any>, threshold: number = 0.7): Promise<ResolvedEntity[]> {
    const results: ResolvedEntity[] = [];

    for (const resolved of this.canonicalEntities.values()) {
      if (resolved.canonicalType !== entityType) continue;

      const score = this.calculateMatchScore(resolved, query);
      if (score >= threshold) {
        results.push({ ...resolved, confidence: score });
      }
    }

    return results.sort((a, b) => b.confidence - a.confidence);
  }

  private calculateMatchScore(resolved: ResolvedEntity, query: Record<string, any>): number {
    let matches = 0;
    let total = 0;

    for (const [field, value] of Object.entries(query)) {
      total++;
      if (resolved.attributes[field] !== undefined) {
        if (this.valuesMatch(resolved.attributes[field], value)) {
          matches++;
        }
      }
    }

    return total > 0 ? matches / total : 0;
  }

  private valuesMatch(a: any, b: any): boolean {
    if (a === b) return true;
    if (typeof a === 'string' && typeof b === 'string') {
      return a.toLowerCase().trim() === b.toLowerCase().trim();
    }
    if (Array.isArray(a) && Array.isArray(b)) {
      return a.some(v => b.includes(v));
    }
    return false;
  }

  async getCanonicalEntity(canonicalId: string): Promise<ResolvedEntity | null> {
    return this.canonicalEntities.get(canonicalId) || null;
  }

  async getEntityLineage(canonicalId: string): Promise<any> {
    const resolved = this.canonicalEntities.get(canonicalId);
    if (!resolved) return null;

    return {
      canonicalId,
      canonicalType: resolved.canonicalType,
      sources: resolved.sourceReferences.map(r => ({
        module: r.module,
        entity: r.entity,
        entityId: r.entityId,
        lastSynced: r.lastSynced,
        fieldCount: Object.keys(r.fields).length,
      })),
      attributes: resolved.attributes,
      confidence: resolved.confidence,
    };
  }

  async syncEntity(sourceModule: string, sourceEntity: string, sourceId: string, sourceData: Record<string, any>): Promise<void> {
    await this.resolveEntity(sourceModule, sourceEntity, sourceId, sourceData);
    await this.eventEmitter.emitAsync('entity.synced', {
      sourceModule,
      sourceEntity,
      sourceId,
      timestamp: new Date(),
    });
  }

  async bulkSync(entities: Array<{ module: string; entity: string; id: string; data: Record<string, any> }>): Promise<void> {
    await Promise.all(entities.map(e => this.resolveEntity(e.module, e.entity, e.id, e.data)));
    await this.eventEmitter.emitAsync('entities.bulk_synced', { count: entities.length, timestamp: new Date() });
  }

  getMappingStats(): any {
    let totalMappings = 0;
    const byModule: Record<string, number> = {};

    for (const [key, mappings] of this.entityMappings.entries()) {
      totalMappings += mappings.length;
      const [module] = key.split(':');
      byModule[module] = (byModule[module] || 0) + mappings.length;
    }

    return {
      totalMappings,
      uniqueSourceEntities: this.entityMappings.size,
      byModule,
      totalRules: Array.from(this.resolutionRules.values()).reduce((sum, r) => sum + r.length, 0),
      canonicalEntities: this.canonicalEntities.size,
    };
  }
}