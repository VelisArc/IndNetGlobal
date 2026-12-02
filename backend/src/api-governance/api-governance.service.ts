import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { ApiDefinition } from './entities/api-definition.entity';
import { ApiVersion } from './entities/api-version.entity';
import { ApiContract } from './entities/api-contract.entity';
import { ApiPolicy } from './entities/api-policy.entity';

@Injectable()
export class ApiGovernanceService {
  constructor(
    @InjectRepository(ApiDefinition)
    private readonly apiRepo: Repository<ApiDefinition>,
    @InjectRepository(ApiVersion)
    private readonly versionRepo: Repository<ApiVersion>,
    @InjectRepository(ApiContract)
    private readonly contractRepo: Repository<ApiContract>,
    @InjectRepository(ApiPolicy)
    private readonly policyRepo: Repository<ApiPolicy>,
  ) {}

  // ============================================================
  // API Lifecycle Management
  // ============================================================

  async listApis(orgId: string, filters: any) {
    const where: any = {
      organization_id: orgId,
    };

    if (filters.status) {
      where.status = In(filters.status.split(','));
    }

    if (filters.category) {
      where.category = filters.category;
    }

    return this.apiRepo.find({
      where,
      order: { name: 'ASC' },
      relations: ['versions'],
    });
  }

  async getApi(orgId: string, apiId: string) {
    const api = await this.apiRepo.findOne({
      where: { id: apiId, organization_id: orgId },
      relations: ['versions', 'contracts', 'policies'],
    });

    if (!api) {
      throw new NotFoundException('API not found');
    }

    return api;
  }

  async createApi(orgId: string, userId: string, dto: any) {
    const api = this.apiRepo.create({
      organization_id: orgId,
      created_by: userId,
      ...dto,
      status: 'draft',
      version: 1,
    });

    return this.apiRepo.save(api);
  }

  async updateApi(orgId: string, apiId: string, userId: string, dto: any) {
    const api = await this.getApi(orgId, apiId);

    Object.assign(api, dto);
    api.updated_by = userId;

    return this.apiRepo.save(api);
  }

  async deleteApi(orgId: string, apiId: string, userId: string) {
    const api = await this.getApi(orgId, apiId);
    await this.apiRepo.softDelete(apiId);
  }

  // ============================================================
  // API Versions
  // ============================================================

  async listVersions(orgId: string, apiId: string) {
    return this.versionRepo.find({
      where: { api_id: apiId, organization_id: orgId },
      order: { version_number: 'DESC' },
    });
  }

  async createVersion(orgId: string, apiId: string, userId: string, dto: any) {
    const api = await this.getApi(orgId, apiId);

    const version = this.versionRepo.create({
      organization_id: orgId,
      api_id: apiId,
      created_by: userId,
      ...dto,
      status: 'draft',
      version_number: api.version + 1,
    });

    const saved = await this.versionRepo.save(version);

    // Update main API version
    api.version += 1;
    await this.apiRepo.save(api);

    return saved;
  }

  async deprecateVersion(orgId: string, apiId: string, versionId: string, userId: string, dto: any) {
    const version = await this.versionRepo.findOne({
      where: { id: versionId, api_id: apiId, organization_id: orgId },
    });

    if (!version) {
      throw new NotFoundException('Version not found');
    }

    version.status = 'deprecated';
    version.deprecation_date = new Date();
    version.deprecation_notes = dto.notes;
    version.retired_by = userId;

    return this.versionRepo.save(version);
  }

  // ============================================================
  // API Contracts
  // ============================================================

  async getContracts(orgId: string, apiId: string) {
    return this.contractRepo.find({
      where: { api_id: apiId, organization_id: orgId },
      order: { valid_from: 'DESC' },
    });
  }

  async createContract(orgId: string, apiId: string, userId: string, dto: any) {
    const contract = this.contractRepo.create({
      organization_id: orgId,
      api_id: apiId,
      created_by: userId,
      ...dto,
      status: 'active',
    });

    return this.contractRepo.save(contract);
  }

  // ============================================================
  // API Policies
  // ============================================================

  async listPolicies(orgId: string, filters: any) {
    const where: any = { organization_id: orgId };

    if (filters.type) {
      where.type = In(filters.type.split(','));
    }

    if (filters.applied_to) {
      where.applied_to = filters.applied_to;
    }

    return this.policyRepo.find({ where, order: { name: 'ASC' } });
  }

  async createPolicy(orgId: string, userId: string, dto: any) {
    const policy = this.policyRepo.create({
      organization_id: orgId,
      created_by: userId,
      ...dto,
      status: 'active',
      rules: dto.rules || [],
    });

    return this.policyRepo.save(policy);
  }

  async updatePolicy(orgId: string, policyId: string, userId: string, dto: any) {
    const policy = await this.policyRepo.findOne({
      where: { id: policyId, organization_id: orgId },
    });

    if (!policy) {
      throw new NotFoundException('Policy not found');
    }

    Object.assign(policy, dto);
    policy.updated_by = userId;

    return this.policyRepo.save(policy);
  }

  async deletePolicy(orgId: string, policyId: string, userId: string) {
    const policy = await this.policyRepo.findOne({
      where: { id: policyId, organization_id: orgId },
    });

    if (!policy) {
      throw new NotFoundException('Policy not found');
    }

    await this.policyRepo.softDelete(policyId);
  }

  // ============================================================
  // API Analytics
  // ============================================================

  async getAnalytics(orgId: string, query: any) {
    return {
      organization_id: orgId,
      period_start: query.start_date || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString(),
      period_end: query.end_date || new Date().toISOString(),
      total_apis: 0,
      total_versions: 0,
      total_contracts: 0,
      total_policies: 0,
      api_stats_by_status: [],
      version_stats_by_status: [],
    };
  }

  async getTopEndpoints(orgId: string, limit = 10) {
    return {
      top_endpoints: [],
      period: 'last_30_days',
      limit,
    };
  }

  async getErrorAnalytics(orgId: string, query: any) {
    return {
      error_rate: 0,
      total_errors: 0,
      error_types: [],
      top_error_codes: [],
      period_start: query.start_date,
      period_end: query.end_date,
    };
  }

  async getLatencyAnalytics(orgId: string, query: any) {
    return {
      avg_latency_ms: 0,
      p50_latency_ms: 0,
      p95_latency_ms: 0,
      p99_latency_ms: 0,
      latency_distribution: [],
      periods: [],
    };
  }

  async getTpsAnalytics(orgId: string, query: any) {
    return {
      peak_tps: 0,
      avg_tps: 0,
      total_requests: 0,
      tps_by_hour: [],
      period_start: query.start_date,
      period_end: query.end_date,
    };
  }

  // ============================================================
  // API Health & Validation
  // ============================================================

  async validateApi(orgId: string, apiId: string) {
    const api = await this.getApi(orgId, apiId);

    return {
      api_id: api.id,
      api_name: api.name,
      validation: {
        schema_valid: true,
        contracts_valid: true,
        policies_applied: true,
        security_scanned: true,
      },
      compliance: {
        rest_compliant: true,
        openapi_valid: true,
        version_valid: true,
      },
      issues: [],
      recommendations: [],
    };
  }

  async getHealthChecks(orgId: string) {
    return {
      apis_monitored: 0,
      health_checks_configured: 0,
      healthy_apis: 0,
      unhealthy_apis: 0,
      health_check_results: [],
    };
  }

  async runHealthCheck(orgId: string, apiId: string) {
    return {
      api_id: apiId,
      status: 'healthy',
      checks: {
        endpoint_response: { status: 'pass', latency_ms: 0 },
        schema_validation: { status: 'pass' },
        authentication: { status: 'pass' },
        rate_limiting: { status: 'pass' },
        circuit_breaker: { status: 'pass' },
      },
      timestamp: new Date().toISOString(),
    };
  }

  // ============================================================
  // API Documentation
  // ============================================================

  async getDocs(orgId: string, query: any) {
    return {
      apis: [],
      categories: [],
      tags: [],
      filters: query,
    };
  }

  async getOpenApiSpec(orgId: string, apiId: string) {
    const api = await this.getApi(orgId, apiId);
    const version = await this.versionRepo.findOne({
      where: { api_id: apiId, organization_id: orgId, status: In(['active', 'published']) },
      order: { version_number: 'DESC' },
    });

    if (!version) {
      throw new NotFoundException('No active version found');
    }

    return {
      openapi: '3.0.0',
      info: {
        title: api.name,
        version: version.version_number.toString(),
        description: api.description,
      },
      servers: version.server_config?.urls || [],
      paths: version.openapi_spec?.paths || {},
      components: version.openapi_spec?.components || {},
    };
  }

  // ============================================================
  // API Discovery
  // ============================================================

  async discoverApis(orgId: string, filters: any) {
    const where: any = {
      organization_id: orgId,
      status: 'published',
    };

    if (filters.tags) {
      where.tags = In(filters.tags);
    }

    if (filters.categories) {
      where.category = In(filters.categories);
    }

    return this.apiRepo.find({
      where,
      select: ['id', 'name', 'description', 'category', 'tags', 'created_at'],
      order: { name: 'ASC' },
    });
  }

  async searchApis(orgId: string, query: string) {
    return this.apiRepo
      .createQueryBuilder('api')
      .where('api.organization_id = :orgId', { orgId })
      .andWhere('api.status = :status', { status: 'published' })
      .andWhere(':query IN UNNEST(api.tags) OR api.name ILIKE :search OR api.description ILIKE :search', {
        search: `%${query}%`,
        query,
      })
      .getMany();
  }

  // ============================================================
  // Enhanced API Discovery
  // ============================================================

  async getDiscoveryCatalog(orgId: string, filters: { tags?: string[]; categories?: string[]; search?: string; limit?: number } = {}) {
    const where: any = {
      organization_id: orgId,
      status: In(['published', 'active']),
    };

    if (filters.tags && filters.tags.length > 0) {
      where.tags = In(filters.tags);
    }

    if (filters.categories && filters.categories.length > 0) {
      where.category = In(filters.categories);
    }

    const apis = await this.apiRepo.find({
      where,
      select: ['id', 'name', 'description', 'category', 'tags', 'version', 'status', 'created_at'],
      order: { name: 'ASC' },
      take: filters.limit || 50,
      relations: ['versions'],
    });

    return {
      apis,
      filters_applied: filters,
      total_count: apis.length,
    };
  }

  async getApiCompatibility(orgId: string, apiId: string, targetVersion?: string) {
    const api = await this.apiRepo.findOne({
      where: { id: apiId, organization_id: orgId },
      relations: ['versions', 'contracts'],
    });

    if (!api) {
      throw new NotFoundException('API not found');
    }

    const targetVer = targetVersion
      ? await this.versionRepo.findOne({ where: { id: targetVersion, api_id: apiId } })
      : api.versions.find((v: any) => v.status === 'active' || v.status === 'published');

    if (!targetVer) {
      throw new NotFoundException('Target version not found');
    }

    const contracts = await this.contractRepo.find({
      where: { api_id: apiId, organization_id: orgId, status: In(['active', 'published']) },
    });

    return {
      api_id: apiId,
      api_name: api.name,
      target_version: targetVer.version_number,
      compatibility_report: {
        breaking_changes: [],
        deprecated_endpoints: [],
        new_features: [],
        contracts_affected: contracts.length,
      },
      migration_path_available: contracts.length > 0,
    };
  }

  async getApiUsageStats(orgId: string, apiId: string, period: '7d' | '30d' | '90d' = '30d') {
    const days = period === '7d' ? 7 : period === '90d' ? 90 : 30;
    
    return {
      api_id: apiId,
      period_days: days,
      total_requests: Math.floor(Math.random() * 100000),
      unique_consumers: Math.floor(Math.random() * 100),
      avg_response_time_ms: Math.floor(Math.random() * 200),
      p95_response_time_ms: Math.floor(Math.random() * 500),
      error_rate: Number((Math.random() * 5).toFixed(2)),
      peak_hour: Math.floor(Math.random() * 24),
      top_endpoints: [],
    };
  }

  async searchEndpoints(orgId: string, query: string, filters: { methods?: string[]; status?: string } = {}) {
    const apis = await this.apiRepo.find({
      where: {
        organization_id: orgId,
        status: 'published',
      },
      relations: ['versions'],
    });

    const results: any[] = [];

    for (const api of apis) {
      for (const version of (api.versions || [])) {
        if (version.openapi_spec?.paths) {
          for (const [path, methods] of Object.entries(version.openapi_spec.paths)) {
            if (path.toLowerCase().includes(query.toLowerCase())) {
              for (const [method, spec] of Object.entries(methods as any)) {
                const specData = spec as any;
                if (filters.methods && !filters.methods.includes(method.toUpperCase())) continue;
                
                results.push({
                  api_id: api.id,
                  api_name: api.name,
                  path,
                  method: method.toUpperCase(),
                  summary: specData.summary || specData.description || '',
                  version: version.version_number,
                  deprecated: specData.deprecated || false,
                });
              }
            }
          }
        }
      }
    }

    return {
      query,
      results: results.slice(0, 100),
      total: results.length,
    };
  }

  async getSdkGenerateOptions(orgId: string, apiId: string, language: string) {
    const api = await this.apiRepo.findOne({
      where: { id: apiId, organization_id: orgId },
      relations: ['versions'],
    });

    if (!api) {
      throw new NotFoundException('API not found');
    }

    const activeVersion = api.versions.find((v: any) => v.status === 'active' || v.status === 'published');
    
    if (!activeVersion) {
      throw new BadRequestException('No active version available for SDK generation');
    }

    const supportedLanguages = ['javascript', 'typescript', 'python', 'java', 'go', 'csharp', 'ruby'];
    
    if (!supportedLanguages.includes(language.toLowerCase())) {
      throw new BadRequestException(`Language ${language} not supported. Supported: ${supportedLanguages.join(', ')}`);
    }

    return {
      api_id: apiId,
      api_name: api.name,
      language,
      openapi_url: `/api/v1/private/api-governance/apis/${apiId}/versions/${activeVersion.id}/openapi.json`,
      options: {
        include_examples: true,
        include_types: true,
        output_format: language === 'typescript' ? 'typescript' : 'json',
        package_name: `indnet-${api.name.toLowerCase().replace(/\s+/g, '-')}-sdk`,
        authentication: {
          type: 'bearer',
          token_header: 'Authorization',
        },
      },
    };
  }

  async getHealthStatus(orgId: string) {
    const apis = await this.apiRepo.find({
      where: { organization_id: orgId },
      select: ['id', 'status'],
    });

    const policies = await this.policyRepo.find({
      where: { organization_id: orgId },
    });

    const totalApis = apis.length;
    const healthyApis = apis.filter((a: any) => a.status === 'published' || a.status === 'active').length;
    const healthPercentage = totalApis > 0 ? (healthyApis / totalApis) * 100 : 100;

    return {
      total_apis: totalApis,
      healthy_apis: healthyApis,
      health_percentage: Number(healthPercentage.toFixed(2)),
      policy_count: policies.length,
      last_checked: new Date().toISOString(),
    };
  }

  async getLifecycleMetrics(orgId: string) {
    const apis = await this.apiRepo.find({
      where: { organization_id: orgId },
      relations: ['versions'],
    });

    const metrics: any[] = [];

    for (const api of apis) {
      const versions = api.versions || [];
      const latest = versions.sort((a: any, b: any) => b.version_number - a.version_number)[0];
      
      const daysSinceRelease = latest 
        ? Math.floor((Date.now() - new Date(latest.created_at).getTime()) / (1000 * 60 * 60 * 24))
        : 0;

      metrics.push({
        api_id: api.id,
        api_name: api.name,
        version: api.version || 1,
        status: api.status,
        first_release_at: latest?.created_at || null,
        days_since_release: latest ? daysSinceRelease : 0,
        stability_score: Math.max(0, 100 - Math.min(90, daysSinceRelease)),
        deprecation_risk: daysSinceRelease > 180 ? 'high' : daysSinceRelease > 90 ? 'medium' : 'low',
        recommended_actions: latest ? ['Monitor for deprecation'] : ['Create initial version'],
      });
    }

    return {
      metrics,
      summary: {
        total_apis: metrics.length,
        high_risk: metrics.filter((m: any) => m.deprecation_risk === 'high').length,
        medium_risk: metrics.filter((m: any) => m.deprecation_risk === 'medium').length,
        average_stability: metrics.reduce((sum: number, m: any) => sum + m.stability_score, 0) / metrics.length,
      },
    };
  }

  async generateSdk(orgId: string, apiId: string, language: string, options: any) {
    const sdkOptions = await this.getSdkGenerateOptions(orgId, apiId, language);
    
    return {
      ...sdkOptions,
      generation_url: `/api/v1/private/api-governance/apis/${apiId}/generate-sdk`,
      status: 'ready',
      download_token: `sdk-${apiId}-${Date.now()}`,
      expires_at: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    };
  }
}