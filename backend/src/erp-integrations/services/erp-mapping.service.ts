import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository, InjectDataSource } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { ErpMapping, MappingType, MappingDirection } from '../entities/erp-mapping.entity';
import { ErpIntegration } from '../entities/erp-integration.entity';

export interface MappingTemplate {
  entityType: string;
  mappings: Array<{
    platformField: string;
    erpField: string;
    erpTable?: string;
    type: MappingType;
    direction: MappingDirection;
    isRequired?: boolean;
    isPrimaryKey?: boolean;
    defaultValue?: string;
    transformation?: ErpMapping['transformation'];
    lookupValues?: Record<string, string>;
    validationRules?: ErpMapping['validation_rules'];
    priority: number;
  }>;
}

@Injectable()
export class ErpMappingService {
  private readonly logger = new Logger(ErpMappingService.name);

  private readonly predefinedTemplates: Record<string, MappingTemplate> = {
    sap_product: {
      entityType: 'product',
      mappings: [
        { platformField: 'sku', erpField: 'MATNR', erpTable: 'MARA', type: MappingType.FIELD, direction: MappingDirection.BIDIRECTIONAL, isRequired: true, isPrimaryKey: true, priority: 10 },
        { platformField: 'name', erpField: 'MAKTX', erpTable: 'MAKT', type: MappingType.FIELD, direction: MappingDirection.BIDIRECTIONAL, isRequired: true, priority: 20 },
        { platformField: 'description', erpField: 'MAKTG', erpTable: 'MAKT', type: MappingType.FIELD, direction: MappingDirection.BIDIRECTIONAL, priority: 30 },
        { platformField: 'uom', erpField: 'MEINS', erpTable: 'MARA', type: MappingType.FIELD, direction: MappingDirection.BIDIRECTIONAL, priority: 40 },
        { platformField: 'weight', erpField: 'BRGEW', erpTable: 'MARA', type: MappingType.FIELD, direction: MappingDirection.ERP_TO_PLATFORM, priority: 50 },
        { platformField: 'list_price', erpField: 'KBETR', erpTable: 'KONP', type: MappingType.FIELD, direction: MappingDirection.ERP_TO_PLATFORM, priority: 60 },
        { platformField: 'status', erpField: 'MSTAE', erpTable: 'MARA', type: MappingType.FIELD, direction: MappingDirection.ERP_TO_PLATFORM, transformation: { type: 'lookup', config: { lookup: { 'A': 'active', 'D': 'inactive', 'X': 'discontinued' } } }, priority: 70 },
      ],
    },
    sap_customer: {
      entityType: 'customer',
      mappings: [
        { platformField: 'code', erpField: 'KUNNR', erpTable: 'KNA1', type: MappingType.FIELD, direction: MappingDirection.BIDIRECTIONAL, isRequired: true, isPrimaryKey: true, priority: 10 },
        { platformField: 'name', erpField: 'NAME1', erpTable: 'KNA1', type: MappingType.FIELD, direction: MappingDirection.BIDIRECTIONAL, isRequired: true, priority: 20 },
        { platformField: 'email', erpField: 'SMTP_ADDR', erpTable: 'ADR6', type: MappingType.FIELD, direction: MappingDirection.BIDIRECTIONAL, priority: 30 },
        { platformField: 'phone', erpField: 'TEL_NUMBER', erpTable: 'ADR6', type: MappingType.FIELD, direction: MappingDirection.BIDIRECTIONAL, priority: 40 },
        { platformField: 'address.line1', erpField: 'STRAS', erpTable: 'ADRC', type: MappingType.FIELD, direction: MappingDirection.BIDIRECTIONAL, priority: 50 },
        { platformField: 'address.city', erpField: 'ORT01', erpTable: 'ADRC', type: MappingType.FIELD, direction: MappingDirection.BIDIRECTIONAL, priority: 60 },
        { platformField: 'address.postalCode', erpField: 'PSTLZ', erpTable: 'ADRC', type: MappingType.FIELD, direction: MappingDirection.BIDIRECTIONAL, priority: 70 },
        { platformField: 'address.country', erpField: 'LAND1', erpTable: 'ADRC', type: MappingType.FIELD, direction: MappingDirection.BIDIRECTIONAL, priority: 80 },
        { platformField: 'paymentTerms', erpField: 'ZTERM', erpTable: 'KNA1', type: MappingType.FIELD, direction: MappingDirection.ERP_TO_PLATFORM, priority: 90 },
        { platformField: 'creditLimit', erpField: 'KLIMK', erpTable: 'KNKK', type: MappingType.FIELD, direction: MappingDirection.ERP_TO_PLATFORM, transformation: { type: 'format', config: { format: 'number' } }, priority: 100 },
      ],
    },
    oracle_product: {
      entityType: 'product',
      mappings: [
        { platformField: 'sku', erpField: 'ItemNumber', erpTable: 'EGP_SYSTEM_ITEMS', type: MappingType.FIELD, direction: MappingDirection.BIDIRECTIONAL, isRequired: true, isPrimaryKey: true, priority: 10 },
        { platformField: 'name', erpField: 'Description', erpTable: 'EGP_SYSTEM_ITEMS_TL', type: MappingType.FIELD, direction: MappingDirection.BIDIRECTIONAL, isRequired: true, priority: 20 },
        { platformField: 'description', erpField: 'LongDescription', erpTable: 'EGP_SYSTEM_ITEMS_TL', type: MappingType.FIELD, direction: MappingDirection.BIDIRECTIONAL, priority: 30 },
        { platformField: 'category', erpField: 'CategoryName', erpTable: 'EGP_CATEGORIES_TL', type: MappingType.FIELD, direction: MappingDirection.BIDIRECTIONAL, priority: 40 },
        { platformField: 'uom', erpField: 'PrimaryUOMCode', erpTable: 'EGP_SYSTEM_ITEMS', type: MappingType.FIELD, direction: MappingDirection.BIDIRECTIONAL, priority: 50 },
        { platformField: 'list_price', erpField: 'ListPrice', erpTable: 'QP_LIST_LINES', type: MappingType.FIELD, direction: MappingDirection.ERP_TO_PLATFORM, priority: 60 },
      ],
    },
    netsuite_product: {
      entityType: 'product',
      mappings: [
        { platformField: 'sku', erpField: 'itemid', type: MappingType.FIELD, direction: MappingDirection.BIDIRECTIONAL, isRequired: true, isPrimaryKey: true, priority: 10 },
        { platformField: 'name', erpField: 'displayname', type: MappingType.FIELD, direction: MappingDirection.BIDIRECTIONAL, isRequired: true, priority: 20 },
        { platformField: 'description', erpField: 'salesdescription', type: MappingType.FIELD, direction: MappingDirection.BIDIRECTIONAL, priority: 30 },
        { platformField: 'category', erpField: 'custitem_category', type: MappingType.FIELD, direction: MappingDirection.BIDIRECTIONAL, priority: 40 },
        { platformField: 'uom', erpField: 'unitstype', type: MappingType.FIELD, direction: MappingDirection.BIDIRECTIONAL, priority: 50 },
        { platformField: 'list_price', erpField: 'baseprice', type: MappingType.FIELD, direction: MappingDirection.ERP_TO_PLATFORM, priority: 60 },
        { platformField: 'cost_price', erpField: 'costestimate', type: MappingType.FIELD, direction: MappingDirection.ERP_TO_PLATFORM, priority: 70 },
        { platformField: 'weight', erpField: 'weight', type: MappingType.FIELD, direction: MappingDirection.ERP_TO_PLATFORM, priority: 80 },
      ],
    },
    dynamics_product: {
      entityType: 'product',
      mappings: [
        { platformField: 'sku', erpField: 'productnumber', type: MappingType.FIELD, direction: MappingDirection.BIDIRECTIONAL, isRequired: true, isPrimaryKey: true, priority: 10 },
        { platformField: 'name', erpField: 'name', type: MappingType.FIELD, direction: MappingDirection.BIDIRECTIONAL, isRequired: true, priority: 20 },
        { platformField: 'description', erpField: 'description', type: MappingType.FIELD, direction: MappingDirection.BIDIRECTIONAL, priority: 30 },
        { platformField: 'category', erpField: 'productcategory', type: MappingType.FIELD, direction: MappingDirection.BIDIRECTIONAL, priority: 40 },
        { platformField: 'uom', erpField: 'defaultuomid', type: MappingType.FIELD, direction: MappingDirection.BIDIRECTIONAL, priority: 50 },
        { platformField: 'list_price', erpField: 'price', type: MappingType.FIELD, direction: MappingDirection.ERP_TO_PLATFORM, priority: 60 },
        { platformField: 'cost_price', erpField: 'standardcost', type: MappingType.FIELD, direction: MappingDirection.ERP_TO_PLATFORM, priority: 70 },
      ],
    },
  };

  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    @InjectRepository(ErpMapping)
    private readonly mappingRepo: Repository<ErpMapping>,
    @InjectRepository(ErpIntegration)
    private readonly integrationRepo: Repository<ErpIntegration>,
  ) {}

  async createMappingFromTemplate(
    integrationId: string,
    organizationId: string,
    templateName: string,
    customizations?: Partial<ErpMapping>[]
  ): Promise<ErpMapping[]> {
    const template = this.predefinedTemplates[templateName];
    if (!template) {
      throw new Error(`Template ${templateName} not found`);
    }

    const integration = await this.integrationRepo.findOne({ where: { id: integrationId } });
    if (!integration) throw new Error('Integration not found');

    const createdMappings: ErpMapping[] = [];

    for (const mappingDef of template.mappings) {
      const customization = customizations?.find(c => c.platform_field === mappingDef.platformField);
      const mapping = this.mappingRepo.create({
        integration_id: integrationId,
        organization_id: organizationId,
        entity_type: template.entityType,
        platform_field: mappingDef.platformField,
        erp_field: mappingDef.erpField,
        erp_table: mappingDef.erpTable,
        type: mappingDef.type,
        direction: mappingDef.direction,
        is_required: mappingDef.isRequired ?? false,
        is_primary_key: mappingDef.isPrimaryKey ?? false,
        default_value: mappingDef.defaultValue,
        transformation: mappingDef.transformation,
        lookup_values: mappingDef.lookupValues,
        validation_rules: mappingDef.validationRules,
        priority: mappingDef.priority,
        ...customization,
      });

      createdMappings.push(await this.mappingRepo.save(mapping));
    }

    this.logger.log(`Created ${createdMappings.length} mappings from template ${templateName} for integration ${integrationId}`);
    return createdMappings;
  }

  async getAvailableTemplates(erpType: string): Promise<string[]> {
    return Object.keys(this.predefinedTemplates).filter(t => t.startsWith(erpType.toLowerCase()));
  }

  async getTemplate(templateName: string): Promise<MappingTemplate | null> {
    return this.predefinedTemplates[templateName] || null;
  }

  async bulkCreateMappings(mappings: Partial<ErpMapping>[]): Promise<ErpMapping[]> {
    const entities = mappings.map(m => this.mappingRepo.create(m));
    return this.mappingRepo.save(entities);
  }

  async bulkUpdateMappings(updates: Array<{ id: string; data: Partial<ErpMapping> }>): Promise<ErpMapping[]> {
    const results: ErpMapping[] = [];
    for (const update of updates) {
      await this.mappingRepo.update(update.id, update.data);
      const mapping = await this.mappingRepo.findOne({ where: { id: update.id } });
      if (mapping) results.push(mapping);
    }
    return results;
  }

  async copyMappings(sourceIntegrationId: string, targetIntegrationId: string): Promise<number> {
    const sourceMappings = await this.mappingRepo.find({
      where: { integration_id: sourceIntegrationId },
    });

    const targetMappings = sourceMappings.map(m => this.mappingRepo.create({
      ...m,
      id: undefined,
      integration_id: targetIntegrationId,
      created_at: undefined,
      updated_at: undefined,
    }));

    await this.mappingRepo.save(targetMappings);
    return targetMappings.length;
  }

  async validateMappings(integrationId: string, entityType: string): Promise<{
    valid: boolean;
    errors: Array<{ field: string; message: string }>;
    warnings: Array<{ field: string; message: string }>;
  }> {
    const mappings = await this.mappingRepo.find({
      where: { integration_id: integrationId, entity_type: entityType, is_active: true },
      order: { priority: 'ASC' },
    });

    const errors: Array<{ field: string; message: string }> = [];
    const warnings: Array<{ field: string; message: string }> = [];

    // Check for required fields
    const requiredFields = mappings.filter(m => m.is_required);
    const primaryKeys = mappings.filter(m => m.is_primary_key);

    if (primaryKeys.length === 0) {
      errors.push({ field: 'primary_key', message: 'At least one primary key mapping is required' });
    }

    if (primaryKeys.length > 1) {
      warnings.push({ field: 'primary_key', message: 'Multiple primary keys defined - ensure composite key logic is handled' });
    }

    // Check for duplicate platform fields
    const platformFields = new Map<string, ErpMapping[]>();
    for (const mapping of mappings) {
      const existing = platformFields.get(mapping.platform_field) || [];
      existing.push(mapping);
      platformFields.set(mapping.platform_field, existing);
    }

    for (const [field, fieldMappings] of platformFields) {
      if (fieldMappings.length > 1) {
        const directions = fieldMappings.map(m => m.direction);
        if (directions.includes(MappingDirection.BIDIRECTIONAL) && directions.length > 1) {
          warnings.push({ field, message: 'Multiple mappings for same platform field with different directions' });
        }
      }
    }

    // Check for missing transformations on required fields
    for (const mapping of requiredFields) {
      if (!mapping.transformation && mapping.type === MappingType.TRANSFORMATION) {
        warnings.push({ field: mapping.platform_field, message: 'Required field has transformation type but no transformation config' });
      }
    }

    return { valid: errors.length === 0, errors, warnings };
  }

  async generateMappingDocumentation(integrationId: string): Promise<string> {
    const mappings = await this.mappingRepo.find({
      where: { integration_id: integrationId },
      order: { entity_type: 'ASC', priority: 'ASC' },
    });

    const integration = await this.integrationRepo.findOne({ where: { id: integrationId } });

    let doc = `# ERP Mapping Documentation\n\n`;
    doc += `**Integration:** ${integration?.name} (${integration?.erp_type})\n`;
    doc += `**Generated:** ${new Date().toISOString()}\n\n`;

    const byEntity = new Map<string, ErpMapping[]>();
    for (const mapping of mappings) {
      const existing = byEntity.get(mapping.entity_type) || [];
      existing.push(mapping);
      byEntity.set(mapping.entity_type, existing);
    }

    for (const [entityType, entityMappings] of byEntity) {
      doc += `## ${entityType}\n\n`;
      doc += `| Platform Field | ERP Field | ERP Table | Type | Direction | Required | PK | Priority |\n`;
      doc += `|----------------|-----------|-----------|------|-----------|----------|-----|----------|\n`;

      for (const mapping of entityMappings) {
        doc += `| ${mapping.platform_field} | ${mapping.erp_field} | ${mapping.erp_table || '-'} | ${mapping.type} | ${mapping.direction} | ${mapping.is_required ? 'Yes' : 'No'} | ${mapping.is_primary_key ? 'Yes' : 'No'} | ${mapping.priority} |\n`;
      }

      doc += `\n`;
    }

    return doc;
  }

  async exportMappings(integrationId: string): Promise<any> {
    const mappings = await this.mappingRepo.find({
      where: { integration_id: integrationId },
    });

    return {
      integrationId,
      exportedAt: new Date().toISOString(),
      mappings: mappings.map(m => ({
        entity_type: m.entity_type,
        platform_field: m.platform_field,
        erp_field: m.erp_field,
        erp_table: m.erp_table,
        type: m.type,
        direction: m.direction,
        is_required: m.is_required,
        is_primary_key: m.is_primary_key,
        default_value: m.default_value,
        transformation: m.transformation,
        lookup_values: m.lookup_values,
        validation_rules: m.validation_rules,
        priority: m.priority,
        is_active: m.is_active,
        description: m.description,
      })),
    };
  }

  async importMappings(integrationId: string, organizationId: string, data: any): Promise<number> {
    let count = 0;
    for (const mappingData of data.mappings) {
      const mapping = this.mappingRepo.create({
        ...mappingData,
        integration_id: integrationId,
        organization_id: organizationId,
      });
      await this.mappingRepo.save(mapping);
      count++;
    }
    return count;
  }

  async getMappingStats(integrationId: string): Promise<{
    totalMappings: number;
    byEntityType: Record<string, number>;
    byType: Record<string, number>;
    byDirection: Record<string, number>;
    requiredFields: number;
    primaryKeys: number;
    withTransformations: number;
    withLookups: number;
    withValidations: number;
  }> {
    const mappings = await this.mappingRepo.find({
      where: { integration_id: integrationId },
    });

    const stats = {
      totalMappings: mappings.length,
      byEntityType: {} as Record<string, number>,
      byType: {} as Record<string, number>,
      byDirection: {} as Record<string, number>,
      requiredFields: 0,
      primaryKeys: 0,
      withTransformations: 0,
      withLookups: 0,
      withValidations: 0,
    };

    for (const mapping of mappings) {
      stats.byEntityType[mapping.entity_type] = (stats.byEntityType[mapping.entity_type] || 0) + 1;
      stats.byType[mapping.type] = (stats.byType[mapping.type] || 0) + 1;
      stats.byDirection[mapping.direction] = (stats.byDirection[mapping.direction] || 0) + 1;

      if (mapping.is_required) stats.requiredFields++;
      if (mapping.is_primary_key) stats.primaryKeys++;
      if (mapping.transformation) stats.withTransformations++;
      if (mapping.lookup_values && Object.keys(mapping.lookup_values).length > 0) stats.withLookups++;
      if (mapping.validation_rules && mapping.validation_rules.length > 0) stats.withValidations++;
    }

    return stats;
  }
}
