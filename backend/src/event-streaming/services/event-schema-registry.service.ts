import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DeepPartial, Repository } from 'typeorm';
import { createHash, randomUUID } from 'node:crypto';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { EventSchema } from '../entities/event-schema.entity';
import { EventStream } from '../entities/event-stream.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { EventSchemaType, EventSchemaStatus, SchemaCompatibility } from '../entities/event-schema.entity';

export interface SchemaRegistrationRequest {
  eventStreamId: string;
  subject: string;
  schemaType: EventSchemaType;
  schemaDefinition: string;
  compatibility?: SchemaCompatibility;
  documentation?: EventSchema['documentation'];
  validationRules?: EventSchema['validation_rules'];
  metadata?: Record<string, any>;
}

export interface SchemaValidationResult {
  valid: boolean;
  errors: Array<{
    field: string;
    rule: string;
    message: string;
    value?: any;
  }>;
  warnings: Array<{
    field: string;
    message: string;
  }>;
}

export interface SchemaCompatibilityResult {
  compatible: boolean;
  compatibility: SchemaCompatibility;
  issues: Array<{
    type: 'breaking' | 'non-breaking' | 'warning';
    field: string;
    description: string;
    oldValue?: any;
    newValue?: any;
  }>;
}

export interface SchemaEvolutionPlan {
  fromVersion: number;
  toVersion: number;
  steps: Array<{
    step: number;
    action: 'add_field' | 'remove_field' | 'change_type' | 'rename_field' | 'change_compatibility' | 'migrate_data';
    description: string;
    automated: boolean;
    risk: 'low' | 'medium' | 'high';
    rollbackPlan?: string;
  }>;
  estimatedDowntime: string;
  requiresMigration: boolean;
}

@Injectable()
export class EventSchemaRegistryService {
  private readonly logger = new Logger(EventSchemaRegistryService.name);
  private schemaCache = new Map<string, EventSchema>();
  private parsedSchemaCache = new Map<string, any>();

  constructor(
    @InjectRepository(EventSchema)
    private readonly eventSchemaRepo: Repository<EventSchema>,
    @InjectRepository(EventStream)
    private readonly eventStreamRepo: Repository<EventStream>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async registerSchema(organizationId: string, request: SchemaRegistrationRequest): Promise<EventSchema> {
    const stream = await this.eventStreamRepo.findOne({
      where: { id: request.eventStreamId, organization_id: organizationId },
    });
    if (!stream) {
      throw new Error('Event stream not found');
    }

    // Validate schema definition syntax
    const validation = this.validateSchemaSyntax(request.schemaDefinition, request.schemaType);
    if (!validation.valid) {
      throw new Error(`Invalid schema: ${validation.errors.map(e => e.message).join(', ')}`);
    }

    // Get latest version
    const latestSchema = await this.eventSchemaRepo.findOne({
      where: { event_stream_id: request.eventStreamId, subject: request.subject },
      order: { version: 'DESC' },
    });

    const version = (latestSchema?.version || 0) + 1;
    const compatibility = request.compatibility || latestSchema?.compatibility || SchemaCompatibility.BACKWARD;

    // Check compatibility
    if (latestSchema && compatibility !== SchemaCompatibility.NONE) {
      const compatResult = await this.checkCompatibility(
        latestSchema.schema_definition,
        request.schemaDefinition,
        request.schemaType,
        compatibility,
      );
      if (!compatResult.compatible) {
        throw new Error(
          `Schema compatibility check failed (${compatibility}): ${compatResult.issues.map(i => i.description).join(', ')}`,
        );
      }
    }

    // Mark previous as not latest
    if (latestSchema) {
      await this.eventSchemaRepo.update(
        { event_stream_id: request.eventStreamId, subject: request.subject, is_latest: true },
        { is_latest: false },
      );
      this.invalidateCache(latestSchema.id);
    }

    const schema = this.eventSchemaRepo.create({
      id: randomUUID(),
      organizationId,
      event_stream_id: request.eventStreamId,
      subject: request.subject,
      version,
      schema_type: request.schemaType,
      schema_definition: request.schemaDefinition,
      type: request.schemaType,
      schema: request.schemaDefinition,
      hash: createHash('sha256').update(request.schemaDefinition).digest('hex'),
      status: EventSchemaStatus.REGISTERED,
      compatibility,
      previous_version_id: latestSchema?.id,
      is_latest: true,
      documentation: request.documentation,
      validation_rules: request.validationRules,
      metadata: request.metadata,
    } as DeepPartial<EventSchema>);

    const saved = await this.eventSchemaRepo.save(schema);
    this.cacheSchema(saved);

    this.eventEmitter.emit('schema.registered', { schema: saved });
    this.logger.log(`Registered schema ${request.subject} v${version} for stream ${stream.key}`);

    return saved;
  }

  async getSchema(organizationId: string, schemaId: string): Promise<EventSchema | null> {
    const cached = this.schemaCache.get(schemaId);
    if (cached && cached.organizationId === organizationId) {
      return cached;
    }

    const schema = await this.eventSchemaRepo.findOne({
      where: { id: schemaId, organizationId },
      relations: ['event_stream', 'previous_version'],
    });

    if (schema) {
      this.cacheSchema(schema);
    }
    return schema;
  }

  async getSchemaBySubject(organizationId: string, eventStreamId: string, subject: string, version?: number): Promise<EventSchema | null> {
    const cacheKey = `${eventStreamId}:${subject}:${version || 'latest'}`;
    const cached = this.schemaCache.get(cacheKey);
    if (cached && cached.organizationId === organizationId) {
      return cached;
    }

    const where: any = { event_stream_id: eventStreamId, subject, organizationId };
    if (version) {
      where.version = version;
    } else {
      where.is_latest = true;
    }

    const schema = await this.eventSchemaRepo.findOne({ where });
    if (schema) {
      this.cacheSchema(schema);
      this.schemaCache.set(cacheKey, schema);
    }
    return schema;
  }

  async listSchemas(organizationId: string, eventStreamId?: string, subject?: string): Promise<EventSchema[]> {
    const qb = this.eventSchemaRepo.createQueryBuilder('schema')
      .where('schema.organizationId = :organizationId', { organizationId });

    if (eventStreamId) {
      qb.andWhere('schema.event_stream_id = :eventStreamId', { eventStreamId });
    }
    if (subject) {
      qb.andWhere('schema.subject = :subject', { subject });
    }

    qb.orderBy('schema.subject', 'ASC').addOrderBy('schema.version', 'DESC');
    return qb.getMany();
  }

  async getSchemaVersions(organizationId: string, eventStreamId: string, subject: string): Promise<EventSchema[]> {
    return this.eventSchemaRepo.find({
      where: { event_stream_id: eventStreamId, subject, organizationId },
      order: { version: 'DESC' },
    });
  }

  async validateEvent(organizationId: string, eventStreamId: string, subject: string, event: any): Promise<SchemaValidationResult> {
    const schema = await this.getSchemaBySubject(organizationId, eventStreamId, subject);
    if (!schema) {
      return { valid: false, errors: [{ field: 'schema', rule: 'not_found', message: 'Schema not found' }], warnings: [] };
    }

    return this.validateEventAgainstSchema(event, schema);
  }

  async validateEventAgainstSchema(event: any, schema: EventSchema): Promise<SchemaValidationResult> {
    const errors: SchemaValidationResult['errors'] = [];
    const warnings: SchemaValidationResult['warnings'] = [];

    // Parse schema if not cached
    let parsedSchema = this.parsedSchemaCache.get(schema.id);
    if (!parsedSchema) {
      try {
        parsedSchema = JSON.parse(schema.schema_definition);
        this.parsedSchemaCache.set(schema.id, parsedSchema);
      } catch (e) {
        return {
          valid: false,
          errors: [{ field: 'schema', rule: 'parse', message: 'Failed to parse schema definition' }],
          warnings: [],
        };
      }
    }

    // Validate against validation rules
    if (schema.validation_rules) {
      for (const rule of schema.validation_rules) {
        const value = this.getFieldValue(event, rule.field_path);
        const ruleResult = this.validateField(value, rule);
        if (!ruleResult.valid) {
          errors.push({ field: rule.field_path, rule: rule.rule_type, message: rule.error_message, value });
        }
      }
    }

    // Basic schema validation (simplified)
    if (schema.schema_type === EventSchemaType.JSON_SCHEMA) {
      // Would use AJV or similar for full JSON Schema validation
      const structuralErrors = this.validateStructure(event, parsedSchema);
      errors.push(...structuralErrors);
    }

    // Check required fields
    const requiredFields = this.extractRequiredFields(parsedSchema);
    for (const field of requiredFields) {
      const value = this.getFieldValue(event, field);
      if (value === undefined || value === null) {
        errors.push({ field, rule: 'required', message: `Required field '${field}' is missing` });
      }
    }

    return { valid: errors.length === 0, errors, warnings };
  }

  private validateField(value: any, rule: EventSchema['validation_rules'][0]): { valid: boolean } {
    switch (rule.rule_type) {
      case 'required':
        return { valid: value !== undefined && value !== null };
      case 'min':
        return { valid: typeof value === 'number' && value >= (rule.config.min as number) };
      case 'max':
        return { valid: typeof value === 'number' && value <= (rule.config.max as number) };
      case 'pattern':
        return { valid: typeof value === 'string' && new RegExp(rule.config.pattern as string).test(value) };
      case 'enum':
        return { valid: (rule.config.values as any[]).includes(value) };
      case 'custom':
        // Custom validation would use a sandboxed function
        return { valid: true };
      default:
        return { valid: true };
    }
  }

  private validateStructure(obj: any, schema: any, path = ''): SchemaValidationResult['errors'] {
    const errors: SchemaValidationResult['errors'] = [];

    if (!schema || typeof schema !== 'object') return errors;

    if (schema.type === 'object' || schema.properties) {
      const properties = schema.properties || {};
      const required = schema.required || [];

      for (const [key, propSchema] of Object.entries(properties)) {
        const fieldPath = path ? `${path}.${key}` : key;
        const value = obj?.[key];

        if (required.includes(key) && (value === undefined || value === null)) {
          errors.push({ field: fieldPath, rule: 'required', message: `Required field '${fieldPath}' is missing` });
        }

        if (value !== undefined && value !== null) {
          // Type checking
          if (!this.checkType(value, (propSchema as any).type)) {
            errors.push({ field: fieldPath, rule: 'type', message: `Field '${fieldPath}' has incorrect type` });
          }

          // Recurse
          if (propSchema && typeof propSchema === 'object') {
            errors.push(...this.validateStructure(value, propSchema as any, fieldPath));
          }
        }
      }

      // Check for additional properties if not allowed
      if (schema.additionalProperties === false) {
        const allowedKeys = new Set(Object.keys(properties));
        for (const key of Object.keys(obj || {})) {
          if (!allowedKeys.has(key)) {
            errors.push({ field: path ? `${path}.${key}` : key, rule: 'additionalProperties', message: `Additional property '${key}' not allowed` });
          }
        }
      }
    } else if (schema.type === 'array' && schema.items) {
      if (Array.isArray(obj)) {
        for (let i = 0; i < obj.length; i++) {
          errors.push(...this.validateStructure(obj[i], schema.items, `${path}[${i}]`));
        }
      } else {
        errors.push({ field: path, rule: 'type', message: `Expected array at '${path}'` });
      }
    }

    return errors;
  }

  private checkType(value: any, expectedType: string | string[]): boolean {
    const types = Array.isArray(expectedType) ? expectedType : [expectedType];
    const actualType = Array.isArray(value) ? 'array' : typeof value;

    if (actualType === 'object' && value !== null) {
      // Could check for specific object types
      return types.includes('object') || types.includes('record');
    }

    return types.includes(actualType) ||
      (actualType === 'number' && types.includes('integer')) ||
      (actualType === 'string' && types.includes('string'));
  }

  private extractRequiredFields(schema: any): string[] {
    const required: string[] = [];

    const traverse = (obj: any, prefix = '') => {
      if (!obj || typeof obj !== 'object') return;
      if (obj.required && Array.isArray(obj.required)) {
        for (const field of obj.required) {
          required.push(prefix ? `${prefix}.${field}` : field);
        }
      }
      if (obj.properties) {
        for (const [key, value] of Object.entries(obj.properties)) {
          traverse(value, prefix ? `${prefix}.${key}` : key);
        }
      }
      if (obj.items) {
        traverse(obj.items, prefix);
      }
    };

    traverse(schema);
    return required;
  }

  private getFieldValue(obj: any, path: string): any {
    const parts = path.split('.');
    let current = obj;
    for (const part of parts) {
      const arrayMatch = part.match(/^(.+)\[(\d+)\]$/);
      if (arrayMatch) {
        current = current?.[arrayMatch[1]]?.[parseInt(arrayMatch[2])];
      } else {
        current = current?.[part];
      }
      if (current === undefined) return undefined;
    }
    return current;
  }

  async checkCompatibility(
    oldSchemaDef: string,
    newSchemaDef: string,
    schemaType: EventSchemaType,
    compatibility: SchemaCompatibility,
  ): Promise<SchemaCompatibilityResult> {
    const issues: SchemaCompatibilityResult['issues'] = [];

    try {
      const oldSchema = JSON.parse(oldSchemaDef);
      const newSchema = JSON.parse(newSchemaDef);

      const oldFields = this.extractAllFields(oldSchema);
      const newFields = this.extractAllFields(newSchema);

      // Check for removed required fields (breaking for BACKWARD)
      for (const field of oldFields.required) {
        if (!newFields.all.has(field)) {
          issues.push({
            type: 'breaking',
            field,
            description: `Required field '${field}' removed`,
            oldValue: oldFields.types.get(field),
            newValue: undefined,
          });
        }
      }

      // Check for added required fields (breaking for FORWARD)
      for (const field of newFields.required) {
        if (!oldFields.all.has(field)) {
          issues.push({
            type: 'breaking',
            field,
            description: `New required field '${field}' added`,
            oldValue: undefined,
            newValue: newFields.types.get(field),
          });
        }
      }

      // Check for type changes
      for (const field of oldFields.all) {
        if (newFields.all.has(field)) {
          const oldType = oldFields.types.get(field);
          const newType = newFields.types.get(field);
          if (oldType !== newType) {
            const isBreaking = this.isTypeChangeBreaking(oldType, newType, compatibility);
            issues.push({
              type: isBreaking ? 'breaking' : 'non-breaking',
              field,
              description: `Field '${field}' type changed from ${oldType} to ${newType}`,
              oldValue: oldType,
              newValue: newType,
            });
          }
        }
      }

      // Check for field removals (non-breaking for BACKWARD)
      for (const field of oldFields.all) {
        if (!newFields.all.has(field) && !oldFields.required.includes(field)) {
          issues.push({
            type: 'non-breaking',
            field,
            description: `Optional field '${field}' removed`,
            oldValue: oldFields.types.get(field),
            newValue: undefined,
          });
        }
      }

      // Check for field additions (non-breaking for FORWARD)
      for (const field of newFields.all) {
        if (!oldFields.all.has(field) && !newFields.required.includes(field)) {
          issues.push({
            type: 'non-breaking',
            field,
            description: `New optional field '${field}' added`,
            oldValue: undefined,
            newValue: newFields.types.get(field),
          });
        }
      }

      const breakingIssues = issues.filter(i => i.type === 'breaking');
      const compatible = breakingIssues.length === 0 || compatibility === SchemaCompatibility.NONE;

      return { compatible, compatibility, issues };
    } catch (e) {
      return { compatible: false, compatibility, issues: [{ type: 'breaking', field: 'schema', description: 'Failed to parse schema for comparison', oldValue: undefined, newValue: undefined }] };
    }
  }

  private extractAllFields(schema: any): { all: Set<string>; required: string[]; types: Map<string, string> } {
    const all = new Set<string>();
    const required: string[] = [];
    const types = new Map<string, string>();

    const traverse = (obj: any, prefix = '') => {
      if (!obj || typeof obj !== 'object') return;
      if (obj.type === 'record' && obj.fields) {
        for (const field of obj.fields) {
          const fieldName = prefix ? `${prefix}.${field.name}` : field.name;
          all.add(fieldName);
          types.set(fieldName, field.type);
          if (field.default === undefined && Array.isArray(field.type) && !field.type.includes('null')) {
            required.push(fieldName);
          } else if (field.default === undefined && field.type !== 'null' && !Array.isArray(field.type)) {
            required.push(fieldName);
          }
        }
      }
      if (obj.properties) {
        for (const [key, value] of Object.entries(obj.properties)) {
          const fieldName = prefix ? `${prefix}.${key}` : key;
          all.add(fieldName);
          types.set(fieldName, (value as any).type || 'object');
          if (obj.required?.includes(key)) {
            required.push(fieldName);
          }
        }
      }
      if (obj.items) {
        traverse(obj.items, prefix);
      }
    };

    traverse(schema);
    return { all, required, types };
  }

  private isTypeChangeBreaking(oldType: string, newType: string, compatibility: SchemaCompatibility): boolean {
    // Widening types is backward compatible, narrowing is forward compatible
    const typeHierarchy = ['null', 'boolean', 'int', 'long', 'float', 'double', 'bytes', 'string', 'record', 'enum', 'array', 'map', 'union'];
    const oldIndex = typeHierarchy.indexOf(oldType);
    const newIndex = typeHierarchy.indexOf(newType);

    if (compatibility === SchemaCompatibility.BACKWARD || compatibility === SchemaCompatibility.BACKWARD_TRANSITIVE) {
      // New schema reads old data - new type must be able to accept old values
      return newIndex < oldIndex; // Narrowing is breaking
    } else if (compatibility === SchemaCompatibility.FORWARD || compatibility === SchemaCompatibility.FORWARD_TRANSITIVE) {
      // Old schema reads new data - old type must be able to accept new values
      return newIndex > oldIndex; // Widening is breaking
    }

    // FULL - both directions
    return newIndex !== oldIndex;
  }

  async planSchemaEvolution(
    organizationId: string,
    eventStreamId: string,
    subject: string,
    targetSchemaDef: string,
    targetSchemaType: EventSchemaType,
  ): Promise<SchemaEvolutionPlan> {
    const currentSchema = await this.getSchemaBySubject(organizationId, eventStreamId, subject);
    if (!currentSchema) {
      throw new Error('Current schema not found');
    }

    const compatResult = await this.checkCompatibility(
      currentSchema.schema_definition,
      targetSchemaDef,
      targetSchemaType,
      currentSchema.compatibility,
    );

    const steps: SchemaEvolutionPlan['steps'] = [];
    let step = 1;
    let requiresMigration = false;
    let maxRisk: 'low' | 'medium' | 'high' = 'low';

    for (const issue of compatResult.issues) {
      if (issue.type === 'breaking') {
        requiresMigration = true;
        maxRisk = 'high';
      } else if (issue.type === 'non-breaking' && maxRisk === 'low') {
        maxRisk = 'medium';
      }
    }

    if (compatResult.compatible) {
      steps.push({
        step: step++,
        action: 'change_compatibility',
        description: 'Schema is compatible, direct deployment possible',
        automated: true,
        risk: 'low',
      });
    } else {
      // Plan migration steps
      for (const issue of compatResult.issues) {
        if (issue.type === 'breaking') {
          if (issue.description.includes('removed')) {
            steps.push({
              step: step++,
              action: 'remove_field',
              description: `Remove field '${issue.field}' - requires data migration for existing consumers`,
              automated: false,
              risk: 'high',
              rollbackPlan: 'Restore field with default value',
            });
          } else if (issue.description.includes('added')) {
            steps.push({
              step: step++,
              action: 'add_field',
              description: `Add required field '${issue.field}' - must provide default or migrate existing data`,
              automated: false,
              risk: 'high',
              rollbackPlan: 'Make field optional or remove',
            });
          } else if (issue.description.includes('type changed')) {
            steps.push({
              step: step++,
              action: 'change_type',
              description: `Change field '${issue.field}' type from ${issue.oldValue} to ${issue.newValue}`,
              automated: false,
              risk: 'high',
              rollbackPlan: 'Revert type change and migrate data back',
            });
          }
        }
      }

      steps.push({
        step: step++,
        action: 'migrate_data',
        description: 'Run data migration for existing events in flight',
        automated: false,
        risk: 'high',
        rollbackPlan: 'Restore from backup',
      });
    }

    const estimatedDowntime = requiresMigration ? '15-60 minutes' : 'Zero downtime';

    return {
      fromVersion: currentSchema.version,
      toVersion: currentSchema.version + 1,
      steps,
      estimatedDowntime,
      requiresMigration,
    };
  }

  async deprecateSchema(organizationId: string, schemaId: string, reason: string): Promise<EventSchema> {
    const schema = await this.getSchema(organizationId, schemaId);
    if (!schema) {
      throw new Error('Schema not found');
    }

    schema.status = EventSchemaStatus.DEPRECATED;
    schema.is_deprecated = true;
    schema.deprecated_at = new Date();
    schema.deprecation_reason = reason;

    const saved = await this.eventSchemaRepo.save(schema);
    this.invalidateCache(schemaId);

    this.eventEmitter.emit('schema.deprecated', { schema: saved });
    return saved;
  }

  async getSchemaUsageStats(organizationId: string, eventStreamId: string): Promise<Record<string, any>> {
    const schemas = await this.listSchemas(organizationId, eventStreamId);
    return schemas.reduce((acc, schema) => {
      acc[`${schema.subject}_v${schema.version}`] = {
        status: schema.status,
        usage: schema.usage_stats,
        is_latest: schema.is_latest,
        is_deprecated: schema.is_deprecated,
      };
      return acc;
    }, {} as Record<string, any>);
  }

  private validateSchemaSyntax(definition: string, type: EventSchemaType): SchemaValidationResult {
    const errors: SchemaValidationResult['errors'] = [];
    const warnings: SchemaValidationResult['warnings'] = [];

    try {
      const parsed = JSON.parse(definition);

      if (type === EventSchemaType.JSON_SCHEMA) {
        if (!parsed.type && !parsed.properties) {
          warnings.push({ field: 'root', message: 'JSON Schema should have type or properties' });
        }
        if (parsed.$schema && !parsed.$schema.includes('json-schema.org')) {
          warnings.push({ field: '$schema', message: 'Non-standard JSON Schema dialect' });
        }
      } else if (type === EventSchemaType.AVRO) {
        if (!parsed.type || parsed.type !== 'record') {
          errors.push({ field: 'type', rule: 'avro_record', message: 'Avro schema must be a record type' });
        }
        if (!parsed.fields || !Array.isArray(parsed.fields)) {
          errors.push({ field: 'fields', rule: 'avro_fields', message: 'Avro record must have fields array' });
        }
      } else if (type === EventSchemaType.PROTOBUF) {
        if (!parsed.syntax || !parsed.package) {
          warnings.push({ field: 'protobuf', message: 'Protobuf schema should have syntax and package declarations' });
        }
      }
    } catch (e) {
      errors.push({ field: 'definition', rule: 'json_parse', message: 'Invalid JSON syntax' });
    }

    return { valid: errors.length === 0, errors, warnings };
  }

  private cacheSchema(schema: EventSchema): void {
    this.schemaCache.set(schema.id, schema);
    this.schemaCache.set(`${schema.event_stream_id}:${schema.subject}:latest`, schema);
    this.schemaCache.set(`${schema.event_stream_id}:${schema.subject}:${schema.version}`, schema);
  }

  private invalidateCache(schemaId: string): void {
    const schema = this.schemaCache.get(schemaId);
    if (schema) {
      this.schemaCache.delete(schemaId);
      this.schemaCache.delete(`${schema.event_stream_id}:${schema.subject}:latest`);
      this.schemaCache.delete(`${schema.event_stream_id}:${schema.subject}:${schema.version}`);
      this.parsedSchemaCache.delete(schemaId);
    }
  }
}
