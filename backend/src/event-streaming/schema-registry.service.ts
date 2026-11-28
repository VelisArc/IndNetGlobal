import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DeepPartial, In } from 'typeorm';
import { randomUUID } from 'crypto';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { EventSchema, SchemaType, SchemaStatus, CompatibilityLevel } from './entities/event-schema.entity';
import { EventTopic } from './entities/event-topic.entity';
import { EventMessage } from './entities/event-message.entity';
import * as crypto from 'crypto';

export interface SchemaValidationResult {
  valid: boolean;
  errors: ValidationError[];
  warnings: ValidationWarning[];
}

export interface ValidationError {
  field: string;
  message: string;
  code: string;
}

export interface ValidationWarning {
  field: string;
  message: string;
}

@Injectable()
export class SchemaRegistryService {
  private readonly logger = new Logger(SchemaRegistryService.name);
  private schemaCache: Map<string, EventSchema> = new Map();
  private validators: Map<string, any> = new Map();

  constructor(
    @InjectRepository(EventSchema)
    private readonly schemaRepository: Repository<EventSchema>,
    @InjectRepository(EventTopic)
    private readonly topicRepository: Repository<EventTopic>,
    @InjectRepository(EventMessage)
    private readonly messageRepository: Repository<EventMessage>,
    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async registerSchema(schema: any): Promise<any> {
    // Check if schema already exists with same hash
    const existing = await this.schemaRepository.findOne({
      where: { subject: schema.subject, hash: schema.hash },
    });

    if (existing) {
      this.logger.log(`Schema ${schema.subject} v${existing.version} already registered`);
      return existing;
    }

    // Check compatibility if not first version
    const latest = await this.getLatestSchema(schema.subject);
    if (latest) {
      const compatibilityResult = await this.checkCompatibility(latest, schema);
      if (!compatibilityResult.valid) {
        throw new Error(`Schema compatibility check failed: ${compatibilityResult.errors.map(e => e.message).join(', ')}`);
      }
      schema.version = latest.version + 1;
    } else {
      schema.version = 1;
    }

    const schemaEntity = this.schemaRepository.create({
      ...schema,
      id: randomUUID(),
      status: SchemaStatus.ACTIVE,
    } as DeepPartial<EventSchema>);

    const saved = await this.schemaRepository.save(schemaEntity);
    this.schemaCache.set(`${schema.subject}:${schema.version}`, saved);

    this.eventEmitter.emit('schema.registered', {
      subject: schema.subject,
      version: schema.version,
      type: schema.type,
    });

    return saved;
  }

  async getSchema(subject: string, version?: number): Promise<any> {
    const cacheKey = `${subject}:${version || 'latest'}`;

    if (this.schemaCache.has(cacheKey)) {
      return this.schemaCache.get(cacheKey);
    }

    const query = this.schemaRepository.createQueryBuilder('s')
      .where('s.subject = :subject', { subject });

    if (version) {
      query.andWhere('s.version = :version', { version });
    } else {
      query.orderBy('s.version', 'DESC');
    }

    const schema = await query.getOne();

    if (schema) {
      this.schemaCache.set(`${subject}:${version || schema.version}`, schema);
    }

    return schema;
  }

  async getLatestSchema(subject: string): Promise<any> {
    return this.getSchema(subject);
  }

  async getSchemaVersions(subject: string): Promise<number[]> {
    const schemas = await this.schemaRepository.find({
      where: { subject },
      select: ['version'],
      order: { version: 'DESC' },
    });
    return schemas.map(s => s.version);
  }

  async validateEvent(schemaId: string, payload: any): Promise<SchemaValidationResult> {
    const schema = await this.schemaRepository.findOne({ where: { id: schemaId } });
    if (!schema) {
      return { valid: false, errors: [{ field: 'schema', message: 'Schema not found', code: 'SCHEMA_NOT_FOUND' }], warnings: [] };
    }

    return this.validatePayload(payload, schema);
  }

  async validatePayload(payload: any, schema: any): Promise<SchemaValidationResult> {
    const errors: any[] = [];
    const warnings: any[] = [];

    // This would use actual validators like ajv, protobufjs, avsc
    // For now, return basic validation

    try {
      // Basic JSON schema validation if using JSON Schema
      if (schema.type === 'json_schema') {
        // const validator = this.getValidator(schema.parsedSchema);
        // const valid = validator(payload);
        // if (!valid) errors.push(...validator.errors);
      }

      // Protobuf validation
      if (schema.type === 'protobuf') {
        // Would use protobufjs to decode
      }

      // Avro validation
      if (schema.type === 'avro') {
        // Would use avsc to validate
      }

      return { valid: errors.length === 0, errors, warnings };
    } catch (error) {
      return {
        valid: false,
        errors: [{ field: 'root', message: error.message, code: 'VALIDATION_ERROR' }],
        warnings: [],
      };
    }
  }

  async checkCompatibility(oldSchema: any, newSchema: any): Promise<{ valid: boolean; errors: any[] }> {
    const errors: any[] = [];

    // This would use actual compatibility checking logic
    // For now, return valid

    return { valid: true, errors: [] };
  }

  async deprecateSchema(subject: string, version: number): Promise<void> {
    await this.updateSchemaStatus(subject, version, 'deprecated');
  }

  async archiveSchema(subject: string, version: number): Promise<void> {
    await this.updateSchemaStatus(subject, version, 'archived');
  }

  private async updateSchemaStatus(subject: string, version: number, status: string): Promise<void> {
    await this.schemaRepository.update(
      { subject, version },
      { status: status as any }
    );

    this.schemaCache.delete(`${subject}:${version}`);
  }

  async getSchemasBySubject(subject: string): Promise<any[]> {
    return this.schemaRepository.find({
      where: { subject },
      order: { version: 'DESC' },
    });
  }

  async getSchemasByTopic(topicId: string): Promise<any[]> {
    return this.schemaRepository.find({
      where: { topicId },
      order: { version: 'DESC' },
    });
  }

  async migrateEvent(schemaId: string, eventId: string): Promise<any> {
    const event = await this.messageRepository.findOne({ where: { id: eventId } });
    if (!event) throw new Error('Event not found');

    const targetSchema = await this.schemaRepository.findOne({ where: { id: schemaId } });
    if (!targetSchema) throw new Error('Target schema not found');

    // Apply migration rules
    const migratedPayload = await this.applyMigrationRules(event.payload, event.topicId, targetSchema);

    // Create new event with migrated payload
    return {
      ...event,
      payload: migratedPayload,
    };
  }

  private async applyMigrationRules(payload: any, topicId: string, targetSchema: any): Promise<any> {
    // Apply migration rules from schema
    // This would transform payload according to migrationRules in schema
    return payload;
  }

  async getSchemaStats(): Promise<{
    totalSchemas: number;
    byType: Record<string, number>;
    byStatus: Record<string, number>;
    totalVersions: number;
  }> {
    const schemas = await this.schemaRepository.find();

    const byType: Record<string, number> = {};
    const byStatus: Record<string, number> = {};
    let totalVersions = 0;

    for (const schema of schemas) {
      byType[schema.type] = (byType[schema.type] || 0) + 1;
      byStatus[schema.status] = (byStatus[schema.status] || 0) + 1;
      totalVersions += schema.version;
    }

    return {
      totalSchemas: schemas.length,
      byType,
      byStatus,
      totalVersions,
    };
  }
}
