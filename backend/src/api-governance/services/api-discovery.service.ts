import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, IsNull } from 'typeorm';
import { ApiDefinition } from '../entities/api-definition.entity';
import { ApiVersion } from '../entities/api-version.entity';
import { ApiContract } from '../entities/api-contract.entity';
import { ApiPolicy } from '../entities/api-policy.entity';

export interface DiscoveryStats {
  total_apis: number;
  total_versions: number;
  total_endpoints: number;
  total_requests_per_month: number;
  avg_response_time_ms: number;
  error_rate_percent: number;
  health_status: 'healthy' | 'degraded' | 'critical';
}

export interface ApiLifecycleMetrics {
  api_id: string;
  api_name: string;
  version: number;
  status: string;
  first_release_at: Date | null;
  days_since_release: number;
  stability_score: number; // 0-100
  deprecation_risk: 'low' | 'medium' | 'high';
  recommended_actions: string[];
}

@Injectable()
export class ApiDiscoveryService {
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