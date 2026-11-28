import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository, InjectDataSource } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { ApiEndpoint, HttpMethod, EndpointStatus, ParameterLocation } from '../entities/api-endpoint.entity';
import { ApiVersion } from '../entities/api-version.entity';

export interface EndpointValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

export interface EndpointTestResult {
  success: boolean;
  statusCode?: number;
  responseTimeMs: number;
  responseBody?: any;
  error?: string;
}

@Injectable()
export class ApiEndpointService {
  private readonly logger = new Logger(ApiEndpointService.name);

  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    @InjectRepository(ApiEndpoint)
    private readonly apiEndpointRepo: Repository<ApiEndpoint>,
    @InjectRepository(ApiVersion)
    private readonly apiVersionRepo: Repository<ApiVersion>,
  ) {}

  async createEndpoint(apiVersionId: string, data: Partial<ApiEndpoint>): Promise<ApiEndpoint> {
    const version = await this.apiVersionRepo.findOne({ where: { id: apiVersionId } });
    if (!version) throw new Error('API version not found');

    const endpoint = this.apiEndpointRepo.create({
      ...data,
      api_version_id: apiVersionId,
      organization_id: version.organization_id,
      status: data.status || EndpointStatus.ACTIVE,
    });

    // Validate endpoint
    const validation = await this.validateEndpoint(endpoint);
    if (!validation.valid) {
      throw new Error(`Invalid endpoint: ${validation.errors.join(', ')}`);
    }

    return this.apiEndpointRepo.save(endpoint);
  }

  async getEndpoint(id: string): Promise<ApiEndpoint | null> {
    return this.apiEndpointRepo.findOne({
      where: { id },
      relations: ['api_version', 'api_version.api_definition'],
    });
  }

  async getEndpoints(apiVersionId: string, filters?: {
    method?: HttpMethod;
    status?: EndpointStatus;
    path?: string;
  }): Promise<ApiEndpoint[]> {
    const query = this.apiEndpointRepo.createQueryBuilder('endpoint')
      .where('endpoint.api_version_id = :versionId', { versionId: apiVersionId });

    if (filters?.method) query.andWhere('endpoint.method = :method', { method: filters.method });
    if (filters?.status) query.andWhere('endpoint.status = :status', { status: filters.status });
    if (filters?.path) query.andWhere('endpoint.path LIKE :path', { path: `%${filters.path}%` });

    return query.orderBy('endpoint.path', 'ASC').addOrderBy('endpoint.method', 'ASC').getMany();
  }

  async updateEndpoint(id: string, data: Partial<ApiEndpoint>): Promise<ApiEndpoint | null> {
    // Validate if path/method changed
    if (data.path || data.method) {
      const existing = await this.getEndpoint(id);
      if (existing) {
        const newPath = data.path || existing.path;
        const newMethod = data.method || existing.method;

        const conflict = await this.apiEndpointRepo.findOne({
          where: {
            api_version_id: existing.api_version_id,
            path: newPath,
            method: newMethod,
          },
        });

        if (conflict && conflict.id !== id) {
          throw new Error(`Endpoint ${newMethod} ${newPath} already exists`);
        }
      }
    }

    await this.apiEndpointRepo.update(id, data);
    return this.apiEndpointRepo.findOne({ where: { id } });
  }

  async deleteEndpoint(id: string): Promise<void> {
    await this.apiEndpointRepo.delete(id);
  }

  async validateEndpoint(endpoint: Partial<ApiEndpoint>): Promise<EndpointValidationResult> {
    const errors: string[] = [];
    const warnings: string[] = [];

    // Required fields
    if (!endpoint.path) errors.push('Path is required');
    if (!endpoint.method) errors.push('Method is required');

    // Path format
    if (endpoint.path && !endpoint.path.startsWith('/')) {
      errors.push('Path must start with /');
    }

    // Method validation
    if (endpoint.method && !Object.values(HttpMethod).includes(endpoint.method)) {
      errors.push(`Invalid HTTP method: ${endpoint.method}`);
    }

    // Path parameter validation
    if (endpoint.path) {
      const pathParams = endpoint.path.match(/\{([^}]+)\}/g) || [];
      const definedParams = endpoint.parameters?.filter(p => p.in === ParameterLocation.PATH).map(p => p.name) || [];

      for (const param of pathParams) {
        const paramName = param.slice(1, -1);
        if (!definedParams.includes(paramName)) {
          warnings.push(`Path parameter "${paramName}" not defined in parameters`);
        }
      }

      for (const definedParam of definedParams) {
        const paramPattern = `{${definedParam}}`;
        if (!endpoint.path.includes(paramPattern)) {
          warnings.push(`Defined path parameter "${definedParam}" not found in path`);
        }
      }
    }

    // Parameter validation
    if (endpoint.parameters) {
      for (const param of endpoint.parameters) {
        if (!param.name) errors.push('Parameter missing name');
        if (!param.in) errors.push(`Parameter ${param.name} missing location`);
        if (param.required === undefined) warnings.push(`Parameter ${param.name} missing required field`);
        if (!param.schema) warnings.push(`Parameter ${param.name} missing schema`);
      }
    }

    // Response validation
    if (endpoint.responses) {
      const hasSuccessResponse = Object.keys(endpoint.responses).some(code => code.startsWith('2'));
      if (!hasSuccessResponse) {
        warnings.push('No success response (2xx) defined');
      }

      const hasErrorResponse = Object.keys(endpoint.responses).some(code => code.startsWith('4') || code.startsWith('5'));
      if (!hasErrorResponse) {
        warnings.push('No error responses (4xx/5xx) defined');
      }
    }

    // Security
    if (endpoint.auth_required && !endpoint.security) {
      warnings.push('Authentication required but no security schemes defined');
    }

    // Rate limiting
    if (!endpoint.rate_limit) {
      warnings.push('No rate limiting configured');
    }

    // Documentation
    if (!endpoint.summary) warnings.push('Missing summary');
    if (!endpoint.description) warnings.push('Missing description');
    if (!endpoint.examples || endpoint.examples.length === 0) warnings.push('No examples provided');

    return { valid: errors.length === 0, errors, warnings };
  }

  async testEndpoint(endpointId: string, testInput: {
    parameters?: Record<string, any>;
    headers?: Record<string, string>;
    body?: any;
  }): Promise<EndpointTestResult> {
    const endpoint = await this.getEndpoint(endpointId);
    if (!endpoint) throw new Error('Endpoint not found');

    // This would make an actual HTTP request to the endpoint
    // For now, return a mock result
    this.logger.log(`Testing endpoint ${endpoint.method} ${endpoint.path}`);

    const startTime = Date.now();

    try {
      // Validate input against endpoint schema
      const validation = this.validateInput(endpoint, testInput);
      if (!validation.valid) {
        return {
          success: false,
          statusCode: 400,
          responseTimeMs: Date.now() - startTime,
          error: `Validation failed: ${validation.errors.join(', ')}`,
        };
      }

      // In a real implementation, this would make an actual HTTP request
      // For now, return a mock successful response
      return {
        success: true,
        statusCode: 200,
        responseTimeMs: Date.now() - startTime,
        responseBody: { message: 'Mock response - endpoint test successful' },
      };
    } catch (error) {
      return {
        success: false,
        responseTimeMs: Date.now() - startTime,
        error: error.message,
      };
    }
  }

  private validateInput(endpoint: ApiEndpoint, input: { parameters?: Record<string, any>; headers?: Record<string, string>; body?: any }): EndpointValidationResult {
    const errors: string[] = [];
    const warnings: string[] = [];

    // Validate path parameters
    if (endpoint.parameters) {
      for (const param of endpoint.parameters) {
        const value = param.in === ParameterLocation.PATH ? input.parameters?.[param.name] :
                      param.in === ParameterLocation.QUERY ? input.parameters?.[param.name] :
                      param.in === ParameterLocation.HEADER ? input.headers?.[param.name] :
                      param.in === ParameterLocation.COOKIE ? input.headers?.['cookie']?.split('; ').find(c => c.startsWith(`${param.name}=`))?.split('=')[1] :
                      undefined;

        if (param.required && value === undefined) {
          errors.push(`Required ${param.in} parameter "${param.name}" is missing`);
        }

        if (value !== undefined && param.schema) {
          const schemaErrors = this.validateSchema(value, param.schema, param.name);
          errors.push(...schemaErrors);
        }
      }
    }

    // Validate request body
    if (endpoint.request_body?.required && !input.body) {
      errors.push('Request body is required');
    }

    if (input.body && endpoint.request_body?.content) {
      // Would validate against schema
    }

    return { valid: errors.length === 0, errors, warnings };
  }

  private validateSchema(value: any, schema: any, fieldName: string): string[] {
    const errors: string[] = [];

    if (schema.type) {
      const actualType = Array.isArray(value) ? 'array' : typeof value;
      if (actualType !== schema.type && !(schema.type === 'integer' && actualType === 'number' && Number.isInteger(value))) {
        errors.push(`${fieldName}: expected ${schema.type}, got ${actualType}`);
      }
    }

    if (schema.enum && !schema.enum.includes(value)) {
      errors.push(`${fieldName}: value "${value}" not in allowed values [${schema.enum.join(', ')}]`);
    }

    if (schema.minLength !== undefined && String(value).length < schema.minLength) {
      errors.push(`${fieldName}: minimum length is ${schema.minLength}`);
    }

    if (schema.maxLength !== undefined && String(value).length > schema.maxLength) {
      errors.push(`${fieldName}: maximum length is ${schema.maxLength}`);
    }

    if (schema.minimum !== undefined && Number(value) < schema.minimum) {
      errors.push(`${fieldName}: minimum value is ${schema.minimum}`);
    }

    if (schema.maximum !== undefined && Number(value) > schema.maximum) {
      errors.push(`${fieldName}: maximum value is ${schema.maximum}`);
    }

    if (schema.pattern && !new RegExp(schema.pattern).test(String(value))) {
      errors.push(`${fieldName}: value does not match pattern ${schema.pattern}`);
    }

    if (schema.type === 'object' && schema.properties) {
      for (const [propName, rawPropSchema] of Object.entries(schema.properties)) {
        const propSchema = rawPropSchema as any;
        if (propSchema.required && !(propName in value)) {
          errors.push(`${fieldName}.${propName}: required property is missing`);
        }
        if (value[propName] !== undefined) {
          errors.push(...this.validateSchema(value[propName], propSchema, `${fieldName}.${propName}`));
        }
      }
    }

    if (schema.type === 'array' && schema.items) {
      if (Array.isArray(value)) {
        for (let i = 0; i < value.length; i++) {
          errors.push(...this.validateSchema(value[i], schema.items, `${fieldName}[${i}]`));
        }
      } else {
        errors.push(`${fieldName}: expected array`);
      }
    }

    return errors;
  }

  async generateMockResponse(endpointId: string): Promise<any> {
    const endpoint = await this.getEndpoint(endpointId);
    if (!endpoint) throw new Error('Endpoint not found');

    // Generate mock response based on response schema
    const successResponse = Object.entries(endpoint.responses || {})
      .find(([code]) => code.startsWith('2'));

    if (successResponse) {
      const [, response] = successResponse;
      return this.generateMockFromSchema(response.content?.['application/json']?.schema);
    }

    return { message: 'Mock response generated' };
  }

  private generateMockFromSchema(schema: any): any {
    if (!schema) return {};

    switch (schema.type) {
      case 'object':
        const obj: any = {};
        if (schema.properties) {
          for (const [key, propSchema] of Object.entries(schema.properties)) {
            obj[key] = this.generateMockFromSchema(propSchema);
          }
        }
        return obj;
      case 'array':
        return [this.generateMockFromSchema(schema.items)];
      case 'string':
        if (schema.enum) return schema.enum[0];
        if (schema.format === 'email') return 'user@example.com';
        if (schema.format === 'date') return '2024-01-01';
        if (schema.format === 'date-time') return '2024-01-01T00:00:00Z';
        if (schema.format === 'uuid') return '00000000-0000-0000-0000-000000000000';
        return schema.example || 'mock_string';
      case 'number':
      case 'integer':
        return schema.example || (schema.type === 'integer' ? 42 : 3.14);
      case 'boolean':
        return schema.example ?? true;
      default:
        return schema.example || null;
    }
  }

  async getEndpointStats(apiVersionId: string): Promise<{
    total: number;
    byMethod: Record<string, number>;
    byStatus: Record<string, number>;
    deprecated: number;
    withRateLimit: number;
    withAuth: number;
    avgParameters: number;
  }> {
    const endpoints = await this.getEndpoints(apiVersionId);

    const stats = {
      total: endpoints.length,
      byMethod: {} as Record<string, number>,
      byStatus: {} as Record<string, number>,
      deprecated: 0,
      withRateLimit: 0,
      withAuth: 0,
      avgParameters: 0,
    };

    let totalParams = 0;
    for (const endpoint of endpoints) {
      stats.byMethod[endpoint.method] = (stats.byMethod[endpoint.method] || 0) + 1;
      stats.byStatus[endpoint.status] = (stats.byStatus[endpoint.status] || 0) + 1;

      if (endpoint.is_deprecated) stats.deprecated++;
      if (endpoint.rate_limit) stats.withRateLimit++;
      if (endpoint.auth_required) stats.withAuth++;
      totalParams += endpoint.parameters?.length || 0;
    }

    stats.avgParameters = endpoints.length > 0 ? totalParams / endpoints.length : 0;

    return stats;
  }
}
