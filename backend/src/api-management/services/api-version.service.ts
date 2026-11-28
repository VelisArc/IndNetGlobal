import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository, InjectDataSource } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { ApiVersion, VersionStatus } from '../entities/api-version.entity';
import { ApiDefinition } from '../entities/api-definition.entity';
import { ApiEndpoint } from '../entities/api-endpoint.entity';

@Injectable()
export class ApiVersionService {
  private readonly logger = new Logger(ApiVersionService.name);

  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    @InjectRepository(ApiVersion)
    private readonly apiVersionRepo: Repository<ApiVersion>,
    @InjectRepository(ApiDefinition)
    private readonly apiDefinitionRepo: Repository<ApiDefinition>,
    @InjectRepository(ApiEndpoint)
    private readonly apiEndpointRepo: Repository<ApiEndpoint>,
  ) {}

  async createVersion(apiDefinitionId: string, data: Partial<ApiVersion>): Promise<ApiVersion> {
    const api = await this.apiDefinitionRepo.findOne({ where: { id: apiDefinitionId } });
    if (!api) throw new Error('API definition not found');

    const version = this.apiVersionRepo.create({
      ...data,
      api_definition_id: apiDefinitionId,
      organization_id: api.organization_id,
      release_date: data.release_date || new Date(),
      status: data.status || VersionStatus.DRAFT,
    });

    // If this is set as default, unset other defaults
    if (data.is_default) {
      await this.apiVersionRepo.update(
        { api_definition_id: apiDefinitionId, is_default: true },
        { is_default: false }
      );
    }

    return this.apiVersionRepo.save(version);
  }

  async getVersion(id: string): Promise<ApiVersion | null> {
    return this.apiVersionRepo.findOne({
      where: { id },
      relations: ['api_definition', 'created_by'],
    });
  }

  async getVersions(apiDefinitionId: string): Promise<ApiVersion[]> {
    return this.apiVersionRepo.find({
      where: { api_definition_id: apiDefinitionId },
      order: { release_date: 'DESC' },
    });
  }

  async updateVersion(id: string, data: Partial<ApiVersion>): Promise<ApiVersion | null> {
    // If setting as default, unset other defaults
    if (data.is_default) {
      const version = await this.getVersion(id);
      if (version) {
        await this.apiVersionRepo.update(
          { api_definition_id: version.api_definition_id, is_default: true },
          { is_default: false }
        );
      }
    }

    await this.apiVersionRepo.update(id, data);
    return this.apiVersionRepo.findOne({ where: { id } });
  }

  async setDefaultVersion(id: string): Promise<ApiVersion | null> {
    const version = await this.getVersion(id);
    if (!version) return null;

    await this.apiVersionRepo.update(
      { api_definition_id: version.api_definition_id, is_default: true },
      { is_default: false }
    );

    version.is_default = true;
    return this.apiVersionRepo.save(version);
  }

  async publishVersion(id: string): Promise<ApiVersion | null> {
    const version = await this.getVersion(id);
    if (!version) return null;

    version.status = VersionStatus.STABLE;
    return this.apiVersionRepo.save(version);
  }

  async deprecateVersion(id: string, sunsetDate?: Date): Promise<ApiVersion | null> {
    const version = await this.getVersion(id);
    if (!version) return null;

    version.status = VersionStatus.DEPRECATED;
    if (sunsetDate) version.sunset_date = sunsetDate;
    return this.apiVersionRepo.save(version);
  }

  async sunsetVersion(id: string): Promise<ApiVersion | null> {
    const version = await this.getVersion(id);
    if (!version) return null;

    version.status = VersionStatus.SUNSET;
    version.sunset_date = new Date();
    return this.apiVersionRepo.save(version);
  }

  async getVersionEndpoints(versionId: string): Promise<ApiEndpoint[]> {
    return this.apiEndpointRepo.find({
      where: { api_version_id: versionId },
      order: { path: 'ASC', method: 'ASC' },
    });
  }

  async compareVersions(versionId1: string, versionId2: string): Promise<{
    added: ApiEndpoint[];
    removed: ApiEndpoint[];
    modified: Array<{ endpoint: ApiEndpoint; changes: string[] }>;
  }> {
    const [v1, v2] = await Promise.all([
      this.getVersionEndpoints(versionId1),
      this.getVersionEndpoints(versionId2),
    ]);

    const v1Map = new Map(v1.map(e => [`${e.method}:${e.path}`, e]));
    const v2Map = new Map(v2.map(e => [`${e.method}:${e.path}`, e]));

    const added: ApiEndpoint[] = [];
    const removed: ApiEndpoint[] = [];
    const modified: Array<{ endpoint: ApiEndpoint; changes: string[] }> = [];

    // Find added and modified
    for (const [key, endpoint] of v2Map) {
      const v1Endpoint = v1Map.get(key);
      if (!v1Endpoint) {
        added.push(endpoint);
      } else {
        const changes = this.detectChanges(v1Endpoint, endpoint);
        if (changes.length > 0) {
          modified.push({ endpoint, changes });
        }
      }
    }

    // Find removed
    for (const [key, endpoint] of v1Map) {
      if (!v2Map.has(key)) {
        removed.push(endpoint);
      }
    }

    return { added, removed, modified };
  }

  private detectChanges(old: ApiEndpoint, newEp: ApiEndpoint): string[] {
    const changes: string[] = [];

    if (old.summary !== newEp.summary) changes.push('summary');
    if (old.description !== newEp.description) changes.push('description');
    if (old.status !== newEp.status) changes.push('status');
    if (old.is_deprecated !== newEp.is_deprecated) changes.push('deprecated');
    if (JSON.stringify(old.parameters) !== JSON.stringify(newEp.parameters)) changes.push('parameters');
    if (JSON.stringify(old.request_body) !== JSON.stringify(newEp.request_body)) changes.push('request_body');
    if (JSON.stringify(old.responses) !== JSON.stringify(newEp.responses)) changes.push('responses');
    if (JSON.stringify(old.security) !== JSON.stringify(newEp.security)) changes.push('security');
    if (JSON.stringify(old.rate_limit) !== JSON.stringify(newEp.rate_limit)) changes.push('rate_limit');
    if (old.timeout_ms !== newEp.timeout_ms) changes.push('timeout');
    if (old.auth_required !== newEp.auth_required) changes.push('auth_required');
    if (JSON.stringify(old.allowed_roles) !== JSON.stringify(newEp.allowed_roles)) changes.push('allowed_roles');
    if (JSON.stringify(old.scopes) !== JSON.stringify(newEp.scopes)) changes.push('scopes');

    return changes;
  }

  async generateChangelog(apiDefinitionId: string, fromVersion: string, toVersion: string): Promise<string> {
    const v1 = await this.apiVersionRepo.findOne({
      where: { api_definition_id: apiDefinitionId, version: fromVersion },
    });
    const v2 = await this.apiVersionRepo.findOne({
      where: { api_definition_id: apiDefinitionId, version: toVersion },
    });

    if (!v1 || !v2) throw new Error('One or both versions not found');

    const comparison = await this.compareVersions(v1.id, v2.id);

    let changelog = `# Changelog: ${fromVersion} → ${toVersion}\n\n`;
    changelog += `**Released:** ${v2.release_date.toISOString().split('T')[0]}\n\n`;

    if (comparison.added.length > 0) {
      changelog += `## Added\n`;
      for (const endpoint of comparison.added) {
        changelog += `- \`${endpoint.method} ${endpoint.path}\` - ${endpoint.summary || 'No summary'}\n`;
      }
      changelog += `\n`;
    }

    if (comparison.modified.length > 0) {
      changelog += `## Changed\n`;
      for (const { endpoint, changes } of comparison.modified) {
        changelog += `- \`${endpoint.method} ${endpoint.path}\` - ${changes.join(', ')}\n`;
      }
      changelog += `\n`;
    }

    if (comparison.removed.length > 0) {
      changelog += `## Removed\n`;
      for (const endpoint of comparison.removed) {
        changelog += `- \`${endpoint.method} ${endpoint.path}\`\n`;
      }
      changelog += `\n`;
    }

    return changelog;
  }

  async getVersionStats(apiDefinitionId: string): Promise<{
    totalVersions: number;
    byStatus: Record<string, number>;
    totalEndpoints: number;
    latestVersion: string | null;
    defaultVersion: string | null;
  }> {
    const versions = await this.apiVersionRepo.find({
      where: { api_definition_id: apiDefinitionId },
    });

    const stats = {
      totalVersions: versions.length,
      byStatus: {} as Record<string, number>,
      totalEndpoints: 0,
      latestVersion: null,
      defaultVersion: null,
    };

    let latestDate = new Date(0);
    for (const version of versions) {
      stats.byStatus[version.status] = (stats.byStatus[version.status] || 0) + 1;

      if (version.is_default) stats.defaultVersion = version.version;
      if (version.release_date > latestDate) {
        latestDate = version.release_date;
        stats.latestVersion = version.version;
      }

      const endpointCount = await this.apiEndpointRepo.count({
        where: { api_version_id: version.id },
      });
      stats.totalEndpoints += endpointCount;
    }

    return stats;
  }
}