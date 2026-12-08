import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { FederatedSchema, ApiGateway, SchemaStatus } from '../entities';
import { CreateApiGatewayDto } from '../dto';
import * as crypto from 'crypto';

export interface SchemaCompositionResult {
  success: boolean;
  errors: Array<{ field: string; message: string }>;
  warnings: string[];
  composition_time_ms: number;
  schema_hash: string;
}

@Injectable()
export class FederationService {
  private readonly logger = new Logger(FederationService.name);

  constructor(
    @InjectRepository(FederatedSchema)
    private readonly schemaRepo: Repository<FederatedSchema>,
    @InjectRepository(ApiGateway)
    private readonly gatewayRepo: Repository<ApiGateway>,
  ) {}

  async createSchema(
    organizationId: string,
    name: string,
    version: string,
    definition: any,
  ): Promise<FederatedSchema> {
    const schema = this.schemaRepo.create({
      organization_id: organizationId,
      name,
      version,
      status: SchemaStatus.ACTIVE,
      definition,
      federation_config: {
        node_modules: [],
        composition_rules: [],
        override_defaults: {},
      },
      stitching_config: {
        endpoints: [],
        cache_strategy: 'balanced',
      },
      performance_tuning: {
        query_complexity_limit: 100,
        depth_limit: 10,
        max_response_size_kb: 1024,
        timeout_seconds: 30,
        batching_enabled: true,
        dataloader_enabled: true,
      },
      monitoring: {
        metrics_enabled: true,
        tracing_enabled: false,
        alert_thresholds: {
          avg_response_time_ms: 500,
          error_rate_percent: 5,
          throughput_threshold: 1000,
        },
        retention_days: 30,
      },
      schema_validated: false,
    });

    return this.schemaRepo.save(schema);
  }

  async getSchemas(
    organizationId: string,
    options: { status?: SchemaStatus; page?: number; limit?: number } = {},
  ): Promise<{ data: FederatedSchema[]; total: number }> {
    const { status, page = 1, limit = 20 } = options;

    const qb = this.schemaRepo
      .createQueryBuilder('s')
      .where('s.organization_id = :orgId', { orgId: organizationId });

    if (status) qb.andWhere('s.status = :status', { status });

    const [data, total] = await qb
      .orderBy('s.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    return { data, total };
  }

  async getSchema(
    organizationId: string,
    schemaId: string,
  ): Promise<FederatedSchema> {
    const schema = await this.schemaRepo.findOne({
      where: { id: schemaId, organization_id: organizationId },
    });

    if (!schema) {
      throw new NotFoundException('Schema not found');
    }

    return schema;
  }

  async updateSchema(
    organizationId: string,
    schemaId: string,
    data: Partial<{ status: SchemaStatus; definition: FederatedSchema['definition'] }>,
  ): Promise<FederatedSchema> {
    const schema = await this.getSchema(organizationId, schemaId);
    Object.assign(schema, data);
    return this.schemaRepo.save(schema);
  }

  async deleteSchema(organizationId: string, schemaId: string): Promise<void> {
    const schema = await this.getSchema(organizationId, schemaId);
    await this.schemaRepo.remove(schema);
  }

  async composeSchema(
    organizationId: string,
    schemaIds: string[],
  ): Promise<SchemaCompositionResult> {
    const schemas = await this.schemaRepo.find({
      where: { id: In(schemaIds), organization_id: organizationId },
    });

    if (schemas.length === 0) {
      throw new NotFoundException('No schemas found for composition');
    }

    const startTime = Date.now();
    const errors: Array<{ field: string; message: string }> = [];
    const warnings: string[] = [];

    let success = true;
    let schemaHash = '';

    try {
      const combinedDefinition = this.combineDefinitions(schemas);
      schemaHash = this.computeSchemaHash(combinedDefinition);

      const primarySchema = schemas.find(s => s.id === schemaIds[0]);
      if (primarySchema) {
        primarySchema.definition = combinedDefinition;
        primarySchema.schema_validated = true;
        primarySchema.last_composition_attempt = Date.now();
        primarySchema.last_success_at = new Date();
        await this.schemaRepo.save(primarySchema);
      }

    } catch (error) {
      success = false;
      errors.push({ field: 'composition', message: error.message });
    }

    return {
      success,
      errors,
      warnings,
      composition_time_ms: Date.now() - startTime,
      schema_hash: schemaHash,
    };
  }

  private combineDefinitions(schemas: FederatedSchema[]): any {
    const combined: any = {
      type_definitions: [],
      resolvers: [],
      type_extensions: [],
    };

    for (const schema of schemas) {
      if (schema.definition.type_definitions) {
        combined.type_definitions.push(...schema.definition.type_definitions);
      }
      if (schema.definition.resolvers) {
        combined.resolvers.push(...schema.definition.resolvers);
      }
      if (schema.definition.type_extensions) {
        combined.type_extensions.push(...schema.definition.type_extensions);
      }
    }

    return combined;
  }

  private computeSchemaHash(definition: any): string {
    return crypto.createHash('sha256').update(JSON.stringify(definition)).digest('hex');
  }

  async createGateway(
    organizationId: string,
    data: CreateApiGatewayDto,
  ): Promise<ApiGateway> {
    const gateway = this.gatewayRepo.create({
      organization_id: organizationId,
      name: data.name,
      domain_name: data.domain_name,
      status: 'active',
      routes: data.routes.map(r => ({
        ...r,
        circuit_breaker: r.circuit_breaker || { enabled: false, failure_threshold: 5, reset_timeout_seconds: 60 },
      })),
      upstreams: data.upstreams || [],
      caching: data.caching || { enabled: false, default_ttl_seconds: 300, max_ttl_seconds: 3600 },
      security: data.security || {
        tls: { enabled: true, min_version: 'TLSv1.3' },
        waf: { enabled: false },
        ddos_protection: {
          enabled: true,
          rate_limiting: { queries_per_second: 100, burst_size: 1000 },
        },
      },
      monitoring: data.monitoring || {
        metrics_enabled: true,
        logging_level: 'info',
        tracing_enabled: false,
        tracing_sampling_rate: 0.1,
      },
      analytics: { enabled: true, dashboards: [], alerts: [] },
    } as Record<string, any>);

    return this.gatewayRepo.save(gateway);
  }

  async getGateways(
    organizationId: string,
    options: { status?: ApiGateway['status']; page?: number; limit?: number } = {},
  ): Promise<{ data: ApiGateway[]; total: number }> {
    const { status, page = 1, limit = 20 } = options;

    const qb = this.gatewayRepo
      .createQueryBuilder('g')
      .where('g.organization_id = :orgId', { orgId: organizationId });

    if (status) qb.andWhere('g.status = :status', { status });

    const [data, total] = await qb
      .orderBy('g.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    return { data, total };
  }

  async getGateway(organizationId: string, gatewayId: string): Promise<ApiGateway> {
    const gateway = await this.gatewayRepo.findOne({
      where: { id: gatewayId, organization_id: organizationId },
    });

    if (!gateway) {
      throw new NotFoundException('API Gateway not found');
    }

    return gateway;
  }

  async updateGateway(
    organizationId: string,
    gatewayId: string,
    data: Partial<{ status: ApiGateway['status']; routes: ApiGateway['routes'][]; name: string }>,
  ): Promise<ApiGateway> {
    const gateway = await this.getGateway(organizationId, gatewayId);
    Object.assign(gateway, data);
    return this.gatewayRepo.save(gateway);
  }

  async deleteGateway(organizationId: string, gatewayId: string): Promise<void> {
    const gateway = await this.getGateway(organizationId, gatewayId);
    await this.gatewayRepo.remove(gateway);
  }

  async deployGateway(
    organizationId: string,
    gatewayId: string,
  ): Promise<{ deployed: boolean; endpoint: string; error?: string }> {
    const gateway = await this.getGateway(organizationId, gatewayId);

    try {
      gateway.deployed_at = new Date();
      gateway.deployment_version += 1;
      gateway.error_message = null;

      await this.gatewayRepo.save(gateway);

      return {
        deployed: true,
        endpoint: `https://${gateway.domain_name}`,
      };
    } catch (error) {
      return {
        deployed: false,
        endpoint: '',
        error: error.message,
      };
    }
  }

  async getApiAnalytics(
    organizationId: string,
    gatewayId: string,
    options: { hours?: number; path?: string; method?: string } = {},
  ): Promise<any> {
    const gateway = await this.getGateway(organizationId, gatewayId);

    return {
      gateway: gateway.name,
      endpoint: `https://${gateway.domain_name}`,
      total_requests: Math.floor(Math.random() * 100000),
      total_response_time_ms: Math.floor(Math.random() * 1000000),
      error_rate: 0.5 + Math.random() * 2,
      top_paths: gateway.routes.map(r => ({
        path: r.path,
        requests: Math.floor(Math.random() * 10000),
        avg_latency_ms: Math.floor(Math.random() * 500),
        error_rate: Math.random() * 5,
      })),
      time_range: {
        start: new Date(Date.now() - (options.hours || 24) * 3600 * 1000),
        end: new Date(),
      },
    };
  }

  async generateSdk(
    schemaId: string,
    language: 'typescript' | 'python' | 'java' | 'go' | 'csharp',
    options: { withExamples?: boolean; withTests?: boolean } = {},
  ): Promise<{ code: string; language }> {
    const schema = await this.schemaRepo.findOne({ where: { id: schemaId } });
    if (!schema) throw new NotFoundException('Schema not found');

    return {
      code: `// Generated SDK for ${schema.name} v${schema.version}\n// TODO: Auto-generated code`,
      language,
    };
  }

  async updateSchemaDeprecation(
    organizationId: string,
    schemaId: string,
    deprecationInfo: {
      deprecated_at: Date;
      sunset_date: Date;
      migration_guide: string;
      replacement_schema: string;
    },
  ): Promise<FederatedSchema> {
    const schema = await this.getSchema(organizationId, schemaId);
    schema.status = SchemaStatus.DEPRECATED;
    schema.deprecation_info = deprecationInfo;
    return this.schemaRepo.save(schema);
  }
}