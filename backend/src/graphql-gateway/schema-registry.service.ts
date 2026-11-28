import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SchemaVersion, SchemaStatus, SchemaChange, BreakingChange, SchemaWarning } from './entities';
import { SubgraphRegistration, FederatedSchema, CompositionError, SchemaCheckResult } from './interfaces';
import { FederationService } from './federation.service';
import * as crypto from 'crypto';
import { parse, print, Kind, type FieldDefinitionNode } from 'graphql';

@Injectable()
export class SchemaRegistryService {
  private readonly logger = new Logger(SchemaRegistryService.name);
  private schemaCache: Map<string, FederatedSchema> = new Map();
  private readonly MAX_VERSIONS = 100;

  constructor(
    @InjectRepository(SchemaVersion)
    private readonly schemaVersionRepository: Repository<SchemaVersion>,
    @InjectRepository(SchemaChange)
    private readonly schemaChangeRepository: Repository<SchemaChange>,
    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
    private readonly federationService: FederationService,
  ) {}

  async registerSubgraph(registration: SubgraphRegistration): Promise<SchemaVersion> {
    const schemaHash = this.computeHash(registration.schema);

    // Check if this exact schema already exists
    const existing = await this.schemaVersionRepository.findOne({
      where: { subgraphName: registration.name, hash: schemaHash },
    });

    if (existing) {
      this.logger.log(`Schema for ${registration.name} already registered (hash: ${schemaHash})`);
      return existing;
    }

    // Get previous version for comparison
    const previousVersion = await this.schemaVersionRepository.findOne({
      where: { subgraphName: registration.name },
      order: { version: 'DESC' },
    });

    const version = (previousVersion?.version || 0) + 1;

    // Check for breaking changes
    let breakingChanges: BreakingChange[] = [];
    let warnings: SchemaWarning[] = [];

    if (previousVersion) {
      const checkResult = await this.checkSchemaChanges(previousVersion.schema, registration.schema);
      breakingChanges = checkResult.breakingChanges;
      warnings = checkResult.warnings;
    }

    const schemaVersion = this.schemaVersionRepository.create({
      id: crypto.randomUUID(),
      subgraphName: registration.name,
      version,
      schema: registration.schema,
      hash: schemaHash,
      metadata: registration.metadata,
      breakingChanges,
      warnings,
      status: breakingChanges.length > 0 ? SchemaStatus.BREAKING : SchemaStatus.SAFE,
    });

    const saved = await this.schemaVersionRepository.save(schemaVersion);

    // Record changes
    await this.recordChanges(saved, previousVersion);

    // Compose new federated schema
    await this.federationService.composeSupergraph();

    // Invalidate cache
    this.schemaCache.clear();

    this.eventEmitter.emit('schema.registered', {
      subgraphName: registration.name,
      version,
      hash: schemaHash,
      breakingChanges: breakingChanges.length,
    });

    this.logger.log(`Registered schema v${version} for ${registration.name} (${breakingChanges.length} breaking changes)`);
    return saved;
  }

  async checkSchemaChanges(oldSchema: string, newSchema: string): Promise<SchemaCheckResult> {
    // This would use graphql-schema-diff or similar library
    // For now, return a basic implementation
    const breakingChanges: BreakingChange[] = [];
    const warnings: SchemaWarning[] = [];

    // Parse schemas and compare
    // This is a simplified implementation
    const oldTypes = this.extractTypes(oldSchema);
    const newTypes = this.extractTypes(newSchema);

    for (const [typeName, oldType] of oldTypes) {
      const newType = newTypes.get(typeName);

      if (!newType) {
        breakingChanges.push({
          type: 'TYPE_REMOVED',
          description: `Type ${typeName} was removed`,
          path: typeName,
          severity: 'breaking',
        });
        continue;
      }

      // Check fields
      const oldFields = oldType;
      const newFields = newType;

      for (const [fieldName, oldField] of oldFields) {
        const newField = newFields.get(fieldName);

        if (!newField) {
          breakingChanges.push({
            type: 'FIELD_REMOVED',
            description: `Field ${typeName}.${fieldName} was removed`,
            path: `${typeName}.${fieldName}`,
            severity: 'breaking',
          });
          continue;
        }

        if (print(oldField.type) !== print(newField.type)) {
          breakingChanges.push({
            type: 'FIELD_TYPE_CHANGED',
            description: `Field ${typeName}.${fieldName} changed type from ${print(oldField.type)} to ${print(newField.type)}`,
            path: `${typeName}.${fieldName}`,
            severity: 'breaking',
          });
        }

        // Check arguments
        const oldArgs = new Map((oldField.arguments || []).map((argument) => [argument.name.value, print(argument.type)]));
        const newArgs = new Map((newField.arguments || []).map((argument) => [argument.name.value, print(argument.type)]));

        for (const [argName, oldArg] of oldArgs) {
          const newArg = newArgs.get(argName);

          if (!newArg) {
            breakingChanges.push({
              type: 'ARG_REMOVED',
              description: `Argument ${typeName}.${fieldName}(${argName}) was removed`,
              path: `${typeName}.${fieldName}(${argName})`,
              severity: 'breaking',
            });
          } else if (oldArg !== newArg) {
            breakingChanges.push({
              type: 'ARG_TYPE_CHANGED',
              description: `Argument ${typeName}.${fieldName}(${argName}) changed type`,
              path: `${typeName}.${fieldName}(${argName})`,
              severity: 'breaking',
            });
          }
        }
      }
    }

    // Check for deprecated fields
    for (const [typeName, newType] of newTypes) {
      const newFields = newType;
      for (const [fieldName, field] of newFields) {
        if (this.isDeprecated(field)) {
          warnings.push({
            type: 'FIELD_DEPRECATED',
            description: `Field ${typeName}.${fieldName} is deprecated`,
            path: `${typeName}.${fieldName}`,
          });
        }
      }
    }

    return {
      valid: breakingChanges.length === 0,
      breakingChanges,
      warnings,
      affectedOperations: [], // Would need operation registry
    };
  }

  private extractTypes(schema: string): Map<string, Map<string, FieldDefinitionNode>> {
    const types = new Map<string, Map<string, FieldDefinitionNode>>();
    const document = parse(schema);

    for (const definition of document.definitions) {
      if (definition.kind !== Kind.OBJECT_TYPE_DEFINITION && definition.kind !== Kind.INTERFACE_TYPE_DEFINITION) {
        continue;
      }
      types.set(
        definition.name.value,
        new Map((definition.fields || []).map((field) => [field.name.value, field])),
      );
    }

    return types;
  }

  private isDeprecated(field: FieldDefinitionNode): boolean {
    return field.directives?.some((directive) => directive.name.value === 'deprecated') ?? false;
  }

  private async recordChanges(newVersion: SchemaVersion, oldVersion: SchemaVersion | null) {
    if (!oldVersion) return;

    const changes = await this.diffSchemas(oldVersion.schema, newVersion.schema);

    for (const change of changes) {
      const schemaChange = this.schemaChangeRepository.create({
        id: crypto.randomUUID(),
        subgraphName: newVersion.subgraphName,
        fromVersion: oldVersion.version,
        toVersion: newVersion.version,
        changeType: change.type,
        path: change.path,
        description: change.description,
        severity: change.severity,
        oldValue: change.oldValue,
        newValue: change.newValue,
      });
      await this.schemaChangeRepository.save(schemaChange);
    }
  }

  private async diffSchemas(oldSchema: string, newSchema: string): Promise<any[]> {
    // Simplified diff - in production use proper diffing
    return [];
  }

  async getSchemaHistory(subgraphName: string, limit: number = 50): Promise<SchemaVersion[]> {
    return this.schemaVersionRepository.find({
      where: { subgraphName },
      order: { version: 'DESC' },
      take: limit,
    });
  }

  async getSchemaVersion(subgraphName: string, version: number): Promise<SchemaVersion | null> {
    return this.schemaVersionRepository.findOne({
      where: { subgraphName, version },
    });
  }

  async getLatestSchema(subgraphName: string): Promise<SchemaVersion | null> {
    return this.schemaVersionRepository.findOne({
      where: { subgraphName },
      order: { version: 'DESC' },
    });
  }

  async getFederatedSchema(): Promise<FederatedSchema | null> {
    const cached = this.schemaCache.get('federated');
    if (cached) return cached;

    // Would compose from all latest subgraph schemas
    return null;
  }

  async rollbackSchema(subgraphName: string, targetVersion: number): Promise<SchemaVersion> {
    const target = await this.getSchemaVersion(subgraphName, targetVersion);
    if (!target) throw new Error(`Version ${targetVersion} not found for ${subgraphName}`);

    // Create new version with old schema
    return this.registerSubgraph({
      name: subgraphName,
      url: '', // Would get from subgraph config
      schema: target.schema,
      version: String(target.version + 1),
      metadata: { rolledBackFrom: target.version, reason: 'manual_rollback' },
    });
  }

  async cleanupOldVersions(subgraphName: string, keepCount: number = 50): Promise<number> {
    const versions = await this.schemaVersionRepository.find({
      where: { subgraphName },
      order: { version: 'DESC' },
      skip: keepCount,
    });

    if (versions.length === 0) return 0;

    const ids = versions.map(v => v.id);
    await this.schemaVersionRepository.delete(ids);

    this.logger.log(`Cleaned up ${versions.length} old schema versions for ${subgraphName}`);
    return versions.length;
  }

  private computeHash(schema: string): string {
    return crypto.createHash('sha256').update(schema).digest('hex').substring(0, 16);
  }

  async getSchemaStats(): Promise<{
    totalSubgraphs: number;
    totalVersions: number;
    breakingChangesToday: number;
    avgVersionsPerSubgraph: number;
  }> {
    const totalSubgraphs = await this.schemaVersionRepository
      .createQueryBuilder('sv')
      .select('COUNT(DISTINCT sv.subgraphName)', 'count')
      .getRawOne();

    const totalVersions = await this.schemaVersionRepository.count();

    const breakingToday = await this.schemaChangeRepository
      .createQueryBuilder('sc')
      .where('sc.severity = :severity', { severity: 'breaking' })
      .andWhere('sc.createdAt >= CURRENT_DATE')
      .getCount();

    return {
      totalSubgraphs: parseInt(totalSubgraphs?.count || '0'),
      totalVersions,
      breakingChangesToday: breakingToday,
      avgVersionsPerSubgraph: totalSubgraphs?.count ? totalVersions / parseInt(totalSubgraphs.count) : 0,
    };
  }
}
