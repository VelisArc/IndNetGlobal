import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository, InjectDataSource } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { ApiDefinition, ApiType, ApiStatus, ApiVisibility } from '../entities/api-definition.entity';
import { ApiVersion, VersionStatus } from '../entities/api-version.entity';
import { ApiEndpoint, EndpointStatus, HttpMethod } from '../entities/api-endpoint.entity';

export interface OpenApiSpec {
  openapi: string;
  info: {
    title: string;
    version: string;
    description?: string;
    contact?: { name?: string; email?: string; url?: string };
    license?: { name?: string; url?: string };
    termsOfService?: string;
  };
  servers: Array<{ url: string; description?: string; variables?: Record<string, any> }>;
  paths: Record<string, any>;
  components?: {
    schemas?: Record<string, any>;
    responses?: Record<string, any>;
    parameters?: Record<string, any>;
    examples?: Record<string, any>;
    requestBodies?: Record<string, any>;
    headers?: Record<string, any>;
    securitySchemes?: Record<string, any>;
    links?: Record<string, any>;
    callbacks?: Record<string, any>;
  };
  security?: Array<Record<string, string[]>>;
  tags?: Array<{ name: string; description?: string; externalDocs?: { description?: string; url: string } }>;
  externalDocs?: { description?: string; url: string };
}

@Injectable()
export class ApiDefinitionService {
  private readonly logger = new Logger(ApiDefinitionService.name);

  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    @InjectRepository(ApiDefinition)
    private readonly apiDefinitionRepo: Repository<ApiDefinition>,
    @InjectRepository(ApiVersion)
    private readonly apiVersionRepo: Repository<ApiVersion>,
    @InjectRepository(ApiEndpoint)
    private readonly apiEndpointRepo: Repository<ApiEndpoint>,
  ) {}

  async importFromOpenApi(organizationId: string, spec: OpenApiSpec, userId: string): Promise<ApiDefinition> {
    // Create or update API definition from OpenAPI spec
    const existing = await this.apiDefinitionRepo.findOne({
      where: {
        organization_id: organizationId,
        name: spec.info.title,
      },
    });

    let apiDefinition: ApiDefinition;

    if (existing) {
      apiDefinition = existing;
    } else {
      apiDefinition = this.apiDefinitionRepo.create({
        organization_id: organizationId,
        name: spec.info.title,
        description: spec.info.description,
        type: ApiType.REST,
        api_version: spec.info.version,
        status: ApiStatus.DRAFT,
        visibility: ApiVisibility.PRIVATE,
        base_path: spec.servers[0]?.url || '/api',
        contact_name: spec.info.contact?.name,
        contact_email: spec.info.contact?.email,
        contact_url: spec.info.contact?.url,
        license_name: spec.info.license?.name,
        license_url: spec.info.license?.url,
        terms_of_service: spec.info.termsOfService,
        servers: spec.servers.map((server) => ({ ...server, description: server.description ?? '' })),
        security_schemes: spec.components?.securitySchemes,
        global_parameters: this.extractGlobalParameters(spec),
        tags: spec.tags?.map((tag) => ({ name: tag.name, description: tag.description ?? '', external_docs: tag.externalDocs })),
        external_docs: spec.externalDocs,
        owner_id: userId,
        metadata: { imported_from_openapi: true, original_spec: spec },
      });
    }

    // Update basic info
    apiDefinition.description = spec.info.description;
    apiDefinition.api_version = spec.info.version;
    apiDefinition.contact_name = spec.info.contact?.name;
    apiDefinition.contact_email = spec.info.contact?.email;
    apiDefinition.contact_url = spec.info.contact?.url;
    apiDefinition.license_name = spec.info.license?.name;
    apiDefinition.license_url = spec.info.license?.url;
    apiDefinition.terms_of_service = spec.info.termsOfService;
    apiDefinition.servers = spec.servers.map((server) => ({ ...server, description: server.description ?? '' }));
    apiDefinition.security_schemes = spec.components?.securitySchemes;
    apiDefinition.global_parameters = this.extractGlobalParameters(spec);
    apiDefinition.tags = spec.tags?.map((tag) => ({ name: tag.name, description: tag.description ?? '', external_docs: tag.externalDocs }));
    apiDefinition.external_docs = spec.externalDocs;
    apiDefinition.metadata = { ...apiDefinition.metadata, last_imported_at: new Date() };

    const savedApi = await this.apiDefinitionRepo.save(apiDefinition);

    // Import versions and endpoints
    await this.importVersionsAndEndpoints(savedApi.id, savedApi.organization_id, userId, spec);

    return savedApi;
  }

  private extractGlobalParameters(spec: OpenApiSpec): any[] {
    const params: any[] = [];

    if (spec.components?.parameters) {
      for (const [name, param] of Object.entries(spec.components.parameters)) {
        params.push({
          name,
          in: param.in,
          description: param.description,
          required: param.required,
          schema: param.schema,
          example: param.example,
        });
      }
    }

    return params;
  }

  private async importVersionsAndEndpoints(apiDefinitionId: string, organizationId: string, userId: string, spec: OpenApiSpec): Promise<void> {
    // Create version if not exists
    let version = await this.apiVersionRepo.findOne({
      where: { api_definition_id: apiDefinitionId, version: spec.info.version },
    });

    if (!version) {
      version = this.apiVersionRepo.create({
        api_definition_id: apiDefinitionId,
        organization_id: organizationId,
        version: spec.info.version,
        release_date: new Date(),
        status: VersionStatus.STABLE,
        is_default: true,
        created_by_id: userId,
      });
      await this.apiVersionRepo.save(version);
    }

    // Import endpoints from paths
    for (const [path, pathItem] of Object.entries(spec.paths)) {
      for (const [method, operation] of Object.entries(pathItem)) {
        if (!['get', 'post', 'put', 'patch', 'delete', 'head', 'options', 'trace'].includes(method.toLowerCase())) {
          continue;
        }

        await this.importEndpoint(version.id, organizationId, path, method.toUpperCase(), operation, spec);
      }
    }
  }

  private async importEndpoint(
    versionId: string,
    organizationId: string,
    path: string,
    method: string,
    operation: any,
    spec: OpenApiSpec
  ): Promise<void> {
    const existing = await this.apiEndpointRepo.findOne({
      where: { api_version_id: versionId, path, method: method.toUpperCase() as HttpMethod },
    });

    const endpointData = {
      api_version_id: versionId,
      organization_id: organizationId,
      path,
      method: method.toUpperCase() as HttpMethod,
      summary: operation.summary,
      description: operation.description,
      operation_id: operation.operationId,
      status: EndpointStatus.ACTIVE,
      is_deprecated: operation.deprecated === true,
      deprecation_message: operation.deprecated ? 'Deprecated in OpenAPI spec' : null,
      deprecated_since: operation.deprecated ? new Date() : null,
      tags: operation.tags,
      parameters: this.mergeParameters(operation.parameters, path),
      request_body: this.convertRequestBody(operation.requestBody, spec),
      responses: this.convertResponses(operation.responses, spec),
      callbacks: operation.callbacks,
      security: operation.security,
      rate_limit: this.extractRateLimit(operation),
      timeout_ms: 30000,
      cors_enabled: true,
      auth_required: true,
      allowed_roles: [],
      scopes: operation.security?.flatMap(s => Object.keys(s)) || [],
      request_validation: { enabled: true, strict: false },
      documentation: {
        summary: operation.summary,
        description: operation.description,
        deprecated: operation.deprecated,
      },
      examples: this.extractExamples(operation),
    };

    if (existing) {
      Object.assign(existing, endpointData);
      await this.apiEndpointRepo.save(existing);
    } else {
      const endpoint = this.apiEndpointRepo.create(endpointData as any);
      await this.apiEndpointRepo.save(endpoint);
    }
  }

  private mergeParameters(operationParams: any[], path: string): any[] {
    const params: any[] = [];

    // Extract path parameters
    const pathParams = path.match(/\{([^}]+)\}/g) || [];
    for (const param of pathParams) {
      const paramName = param.slice(1, -1);
      params.push({
        name: paramName,
        in: 'path',
        description: `Path parameter: ${paramName}`,
        required: true,
        schema: { type: 'string' },
      });
    }

    // Add operation parameters
    if (operationParams) {
      for (const param of operationParams) {
        if (param.$ref) {
          // Would resolve reference
          continue;
        }
        params.push({
          name: param.name,
          in: param.in,
          description: param.description,
          required: param.required,
          deprecated: param.deprecated,
          allow_empty_value: param.allowEmptyValue,
          style: param.style,
          explode: param.explode,
          allow_reserved: param.allowReserved,
          schema: param.schema,
          example: param.example,
          examples: param.examples,
        });
      }
    }

    return params;
  }

  private convertRequestBody(requestBody: any, spec: OpenApiSpec): any {
    if (!requestBody) return null;

    if (requestBody.$ref) {
      // Would resolve reference
      return { description: 'Referenced request body', required: false, content: {} };
    }

    return {
      description: requestBody.description,
      required: requestBody.required || false,
      content: this.convertContent(requestBody.content, spec),
    };
  }

  private convertResponses(responses: any, spec: OpenApiSpec): Record<string, any> {
    const result: Record<string, any> = {};

    if (!responses) return result;

    for (const [code, response] of Object.entries(responses)) {
      if ((response as any).$ref) {
        // Would resolve reference
        result[code] = { description: 'Referenced response' };
        continue;
      }

      const resp = response as any;
      result[code] = {
        description: resp.description,
        headers: resp.headers,
        content: this.convertContent(resp.content, spec),
        links: resp.links,
      };
    }

    return result;
  }

  private convertContent(content: any, spec: OpenApiSpec): Record<string, any> {
    if (!content) return {};

    const result: Record<string, any> = {};

    for (const [mediaType, mediaTypeObject] of Object.entries(content)) {
      const mtObj = mediaTypeObject as any;
      result[mediaType] = {
        schema: mtObj.schema,
        example: mtObj.example,
        examples: mtObj.examples,
        encoding: mtObj.encoding,
      };
    }

    return result;
  }

  private extractRateLimit(operation: any): any {
    // Check for rate limit in vendor extensions
    if (operation['x-rate-limit']) {
      return {
        requests: operation['x-rate-limit'].requests || 100,
        window_ms: operation['x-rate-limit'].window_ms || 60000,
        scope: operation['x-rate-limit'].scope || 'per_key',
        custom_key: operation['x-rate-limit'].custom_key,
      };
    }
    return null;
  }

  private extractExamples(operation: any): any[] {
    const examples: any[] = [];

    // From request body examples
    if (operation.requestBody?.content) {
      for (const [mediaType, content] of Object.entries(operation.requestBody.content)) {
        const contentObj = content as any;
        if (contentObj.examples) {
          for (const [name, exampleValue] of Object.entries(contentObj.examples)) {
            const example = exampleValue as any;
            examples.push({
              name: `request_${name}`,
              summary: example.summary,
              description: example.description,
              request: example.value || example.externalValue,
            });
          }
        }
        if (contentObj.example) {
          examples.push({
            name: 'request_example',
            request: contentObj.example,
          });
        }
      }
    }

    // From response examples
    if (operation.responses) {
      for (const [code, response] of Object.entries(operation.responses)) {
        const resp = response as any;
        if (resp.content) {
          for (const [mediaType, content] of Object.entries(resp.content)) {
            const contentObj = content as any;
            if (contentObj.examples) {
              for (const [name, exampleValue] of Object.entries(contentObj.examples)) {
                const example = exampleValue as any;
                examples.push({
                  name: `response_${code}_${name}`,
                  summary: example.summary,
                  description: example.description,
                  response: example.value || example.externalValue,
                });
              }
            }
            if (contentObj.example) {
              examples.push({
                name: `response_${code}_example`,
                response: contentObj.example,
              });
            }
          }
        }
      }
    }

    return examples;
  }

  async exportToOpenApi(apiDefinitionId: string): Promise<OpenApiSpec> {
    const api = await this.apiDefinitionRepo.findOne({
      where: { id: apiDefinitionId },
      relations: ['versions', 'versions.endpoints'],
    });

    if (!api) throw new Error('API definition not found');

    const defaultVersion = api.versions.find(v => v.is_default) || api.versions[0];

    const paths: Record<string, any> = {};

    for (const endpoint of defaultVersion?.endpoints || []) {
      if (!paths[endpoint.path]) paths[endpoint.path] = {};

      paths[endpoint.path][endpoint.method.toLowerCase()] = {
        summary: endpoint.summary,
        description: endpoint.description,
        operationId: endpoint.operation_id,
        deprecated: endpoint.is_deprecated,
        tags: endpoint.tags,
        parameters: endpoint.parameters,
        requestBody: endpoint.request_body,
        responses: endpoint.responses,
        callbacks: endpoint.callbacks,
        security: endpoint.security,
        'x-rate-limit': endpoint.rate_limit,
      };
    }

    return {
      openapi: '3.0.3',
      info: {
        title: api.name,
        version: api.api_version,
        description: api.description,
        contact: api.contact_name ? {
          name: api.contact_name,
          email: api.contact_email,
          url: api.contact_url,
        } : undefined,
        license: api.license_name ? {
          name: api.license_name,
          url: api.license_url,
        } : undefined,
        termsOfService: api.terms_of_service,
      },
      servers: api.servers || [{ url: api.base_path }],
      paths,
      components: {
        securitySchemes: api.security_schemes,
      },
      security: api.security_schemes ? Object.keys(api.security_schemes).map(k => ({ [k]: [] })) : undefined,
      tags: api.tags,
      externalDocs: api.external_docs
        ? { ...api.external_docs, description: api.external_docs.description ?? '' }
        : undefined,
    };
  }

  async validateOpenApiSpec(spec: OpenApiSpec): Promise<{ valid: boolean; errors: string[]; warnings: string[] }> {
    const errors: string[] = [];
    const warnings: string[] = [];

    // Required fields
    if (!spec.openapi) errors.push('Missing openapi version');
    if (!spec.info?.title) errors.push('Missing info.title');
    if (!spec.info?.version) errors.push('Missing info.version');
    if (!spec.paths || Object.keys(spec.paths).length === 0) errors.push('No paths defined');

    // Validate paths
    for (const [path, pathItem] of Object.entries(spec.paths || {})) {
      if (!path.startsWith('/')) {
        warnings.push(`Path "${path}" should start with /`);
      }

      for (const [method, rawOperation] of Object.entries(pathItem)) {
        const operation = rawOperation as Record<string, any>;
        if (!['get', 'post', 'put', 'patch', 'delete', 'head', 'options', 'trace'].includes(method.toLowerCase())) {
          warnings.push(`Unknown HTTP method "${method}" on path "${path}"`);
        }

        if (!operation.operationId) {
          warnings.push(`Missing operationId for ${method.toUpperCase()} ${path}`);
        }

        if (operation.deprecated && !operation.description?.includes('deprecated')) {
          warnings.push(`Deprecated operation ${method.toUpperCase()} ${path} should have deprecation info in description`);
        }
      }
    }

    // Validate components
    if (spec.components?.schemas) {
      for (const [name, schema] of Object.entries(spec.components.schemas)) {
        if (!schema.type) {
          warnings.push(`Schema "${name}" missing type`);
        }
      }
    }

    return { valid: errors.length === 0, errors, warnings };
  }
}
