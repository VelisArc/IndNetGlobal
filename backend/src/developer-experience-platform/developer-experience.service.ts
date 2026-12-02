import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';

@Injectable()
export class DeveloperExperienceService {
  // ============================================
  // Developer Profiles
  // ============================================

  async getProfiles(orgId: string, filters: any) {
    const result = await this.listCollection(orgId, 'developers', filters);
    return { ...result, organization_id: orgId, profiles: result.data, count: result.total };
  }

  async createDeveloper(orgId: string, userId: string, dto: any) {
    const email = String(dto?.email || '').trim().toLowerCase();
    const name = String(dto?.name || '').trim();
    if (!email || !name) throw new BadRequestException('Developer name and email are required');
    const developers = this.getOrgCollection(orgId, 'developers');
    if (developers.some((developer) => String(developer.email || '').toLowerCase() === email)) {
      throw new ConflictException('A developer with this email already exists in the organization');
    }
    return this.createCollectionItem(orgId, 'developers', userId, {
      ...dto,
      name,
      email,
      status: 'pending_verification',
      verified: false,
      subscriptions_count: 0,
      api_keys_count: 0,
      total_requests: 0,
    });
  }

  async getProfile(orgId: string, userId: string) {
    return {
      user_id: userId,
      organization_id: orgId,
      profile: {
        bio: '',
        skills: [],
        experience_level: 'intermediate',
        preferred_languages: ['javascript', 'typescript'],
        github_url: '',
        linkedin_url: '',
      },
    };
  }

  async updateDeveloper(orgId: string, developerId: string, dto: any) {
    return this.updateCollectionItem(orgId, 'developers', developerId, dto);
  }

  async updateProfile(orgId: string, userId: string, dto: any) {
    return {
      user_id: userId,
      organization_id: orgId,
      updated: true,
      profile: dto,
    };
  }

  // ============================================
  // API Keys & Credentials
  // ============================================

  async listApiKeys(orgId: string, filters: any) {
    return {
      organization_id: orgId,
      api_keys: [],
      count: 0,
    };
  }

  async createApiKey(orgId: string, userId: string, dto: any) {
    return {
      organization_id: orgId,
      key_id: `key_${orgId.slice(0, 8)}_${Date.now()}`,
      created_by: userId,
      name: dto.name,
      scopes: dto.scopes || [],
      expires_at: dto.expires_at || null,
      created_at: new Date().toISOString(),
    };
  }

  async rotateApiKey(orgId: string, keyId: string, userId: string) {
    return {
      key_id: keyId,
      rotated_by: userId,
      status: 'rotated',
    };
  }

  async revokeApiKey(orgId: string, keyId: string, userId: string) {
    return {
      key_id: keyId,
      revoked_by: userId,
      status: 'revoked',
    };
  }

  // ============================================
  // SDKs & Clients
  // ============================================

  async listSdkVersions(orgId: string, filters: any) {
    return {
      organization_id: orgId,
      sdks: [
        { language: 'javascript', versions: ['1.0.0', '1.1.0', '2.0.0'], latest: '2.0.0' },
        { language: 'python', versions: ['1.0.0', '1.2.0', '2.1.0'], latest: '2.1.0' },
        { language: 'java', versions: ['1.0.0', '2.0.0'], latest: '2.0.0' },
        { language: 'go', versions: ['1.0.0', '1.5.0'], latest: '1.5.0' },
        { language: 'csharp', versions: ['1.0.0', '1.3.0'], latest: '1.3.0' },
      ],
    };
  }

  async downloadSdk(orgId: string, language: string, version?: string) {
    return {
      language,
      version: version || 'latest',
      download_url: `https://cdn.indnet.in/sdks/${language}/${version || 'latest'}.tar.gz`,
      size: '5MB',
      sha256: 'abc123...',
    };
  }

  async getSdkExamples(orgId: string, language: string) {
    return {
      language,
      examples: [
        { name: 'basic-auth', title: 'Basic Authentication' },
        { name: 'api-key', title: 'API Key Authentication' },
        { name: 'pagination', title: 'Pagination Example' },
        { name: 'webhook', title: 'Webhook Handler' },
      ],
    };
  }

  // ============================================
  // Webhooks
  // ============================================

  async listWebhooks(orgId: string, filters: any) {
    return {
      organization_id: orgId,
      webhooks: [],
      count: 0,
    };
  }

  async createWebhook(orgId: string, userId: string, dto: any) {
    return {
      organization_id: orgId,
      webhook_id: `hook_${orgId.slice(0, 8)}_${Date.now()}`,
      created_by: userId,
      event: dto.event,
      url: dto.url,
      method: dto.method || 'POST',
      active: dto.active !== false,
      created_at: new Date().toISOString(),
    };
  }

  async updateWebhook(orgId: string, webhookId: string, userId: string, dto: any) {
    return {
      webhook_id: webhookId,
      updated_by: userId,
      updated: true,
    };
  }

  async testWebhook(orgId: string, webhookId: string) {
    return {
      webhook_id: webhookId,
      result: 'success',
      status_code: 200,
      response_time_ms: 45,
      tested_at: new Date().toISOString(),
    };
  }

  async deleteWebhook(orgId: string, webhookId: string, userId: string) {
    return {
      webhook_id: webhookId,
      deleted_by: userId,
      deleted: true,
    };
  }

  // ============================================
  // Integration Catalog
  // ============================================

  async listIntegrations(orgId: string, filters: any) {
    return {
      organization_id: orgId,
      integrations: [
        { id: 'slack', name: 'Slack', category: 'communication', status: 'available' },
        { id: 'teams', name: 'Microsoft Teams', category: 'communication', status: 'available' },
        { id: 'email', name: 'Email', category: 'notification', status: 'available' },
        { id: 'webhook', name: 'Webhook', category: 'automation', status: 'available' },
        { id: 'stripe', name: 'Stripe', category: 'payment', status: 'available' },
      ],
    };
  }

  async getIntegration(orgId: string, integrationId: string) {
    return {
      organization_id: orgId,
      integration_id: integrationId,
      name: integrationId,
      category: 'default',
      description: `Connect with ${integrationId}`,
      features: [],
      documentation_url: `https://docs.indnet.in/integrations/${integrationId}`,
    };
  }

  async connectIntegration(orgId: string, integrationId: string, userId: string, dto: any) {
    return {
      organization_id: orgId,
      integration_id: integrationId,
      connected_by: userId,
      status: 'connected',
      configured_at: new Date().toISOString(),
    };
  }

  // ============================================
  // API Documentation
  // ============================================

  async getOpenApi(orgId: string) {
    return {
      openapi: '3.0.0',
      info: {
        title: 'IndNetGlobal API',
        version: '1.0.0',
      },
      servers: [
        { url: 'https://api.indnet.in/api/v1', description: 'Production' },
        { url: 'https://api-sandbox.indnet.in/api/v1', description: 'Sandbox' },
      ],
    };
  }

  async getApiReference(orgId: string, filters: any) {
    return {
      organization_id: orgId,
      endpoints: [],
      schemas: {},
      filters,
    };
  }

  // ============================================
  // Code Generation
  // ============================================

  async generateCode(orgId: string, userId: string, dto: any) {
    return {
      organization_id: orgId,
      generated_by: userId,
      language: dto.language,
      framework: dto.framework,
      code: '// Generated code placeholder',
      download_url: `https://cdn.indnet.in/codegen/${Date.now()}.zip`,
    };
  }

  async getCodeSnippets(orgId: string, filters: any) {
    return {
      organization_id: orgId,
      snippets: [
        { language: 'javascript', title: 'Authentication', code: '// Auth snippet' },
        { language: 'python', title: 'API Call', code: '# Python snippet' },
      ],
    };
  }

  // ============================================
  // Environment Management
  // ============================================

  async listEnvironments(orgId: string) {
    return {
      organization_id: orgId,
      environments: [
        { id: 'prod', name: 'Production', url: 'https://api.indnet.in', active: true },
        { id: 'staging', name: 'Staging', url: 'https://api-staging.indnet.in', active: true },
        { id: 'dev', name: 'Development', url: 'https://api-dev.indnet.in', active: false },
      ],
    };
  }

  async createEnvironment(orgId: string, userId: string, dto: any) {
    return {
      organization_id: orgId,
      environment_id: `env_${Date.now()}`,
      created_by: userId,
      name: dto.name,
      url: dto.url,
      active: dto.active !== false,
      created_at: new Date().toISOString(),
    };
  }

  async getEnvironment(orgId: string, envId: string) {
    return {
      organization_id: orgId,
      environment_id: envId,
      name: 'Environment',
      url: 'https://api.indnet.in',
      active: true,
    };
  }

  // ============================================
  // Workspace Portal Collections (APIs, Subscriptions, Docs, Marketplace, Tiers)
  // ============================================

  private readonly workspaceCollections = new Map<string, Map<string, any[]>>();

  private getOrgCollection(orgId: string, kind: string): any[] {
    if (!this.workspaceCollections.has(orgId)) {
      this.workspaceCollections.set(orgId, new Map([
        ['apis', []],
        ['subscriptions', []],
        ['documentation', []],
        ['marketplace', []],
        ['tiers', [
          { id: 'tier-free', name: 'Free', tier: 'free', monthly_price_usd: 0, rate_limit_per_min: 60, is_active: true },
          { id: 'tier-pro', name: 'Professional', tier: 'professional', monthly_price_usd: 99, rate_limit_per_min: 600, is_active: true },
          { id: 'tier-ent', name: 'Enterprise', tier: 'enterprise', monthly_price_usd: 499, rate_limit_per_min: 5000, is_active: true },
        ]],
      ]));
    }
    const orgMap = this.workspaceCollections.get(orgId)!;
    if (!orgMap.has(kind)) orgMap.set(kind, []);
    return orgMap.get(kind)!;
  }

  async listCollection(orgId: string, kind: string, query: any = {}) {
    let items = [...this.getOrgCollection(orgId, kind)];
    const search = String(query?.search || '').trim().toLowerCase();
    if (search) {
      items = items.filter((item) => JSON.stringify(item).toLowerCase().includes(search));
    }
    for (const [field, value] of Object.entries(query || {})) {
      if (['search', 'page', 'limit'].includes(field) || value === undefined || value === null || value === '') continue;
      items = items.filter((item) => String(item[field] ?? '').toLowerCase() === String(value).toLowerCase());
    }
    const total = items.length;
    const page = Math.max(1, Number.parseInt(query?.page, 10) || 1);
    const limit = Math.min(200, Math.max(1, Number.parseInt(query?.limit, 10) || 20));
    return { data: items.slice((page - 1) * limit, page * limit), total, page, limit };
  }

  async createCollectionItem(orgId: string, kind: string, userId: string, dto: any) {
    const list = this.getOrgCollection(orgId, kind);
    const now = new Date();
    const defaultsByKind: Record<string, Record<string, any>> = {
      marketplace: {
        status: 'draft', visibility: 'private', pricing_model: 'free', tags: [], pricing_tiers: [],
        auth_methods: ['api_key'], scopes: [], endpoints: [], webhook_events: [], sandbox_enabled: true,
        stats: { total_subscriptions: 0, total_requests: 0, avg_latency_ms: 0, error_rate: 0 },
      },
      subscriptions: {
        status: 'pending', current_period_start: now.toISOString(),
        current_period_end: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString(),
        cancel_at_period_end: false, trial_end: null, api_keys: [],
        usage: { requests_this_month: 0, requests_limit: 1000, bandwidth_mb: 0 }, metadata: {},
      },
    };
    const item = {
      ...(defaultsByKind[kind] || {}),
      ...dto,
      id: `${kind}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      organization_id: orgId,
      created_by: userId,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    if (defaultsByKind[kind]?.stats) item.stats = { ...defaultsByKind[kind].stats, ...(dto?.stats || {}) };
    if (defaultsByKind[kind]?.usage) item.usage = { ...defaultsByKind[kind].usage, ...(dto?.usage || {}) };
    list.unshift(item);
    return item;
  }

  async updateCollectionItem(orgId: string, kind: string, id: string, dto: any) {
    const list = this.getOrgCollection(orgId, kind);
    const idx = list.findIndex((i) => i.id === id);
    if (idx === -1) throw new NotFoundException(`${kind} item ${id} not found`);
    list[idx] = { ...list[idx], ...dto, updated_at: new Date().toISOString() };
    return list[idx];
  }

  async deleteCollectionItem(orgId: string, kind: string, id: string) {
    const list = this.getOrgCollection(orgId, kind);
    const idx = list.findIndex((i) => i.id === id);
    if (idx === -1) return { deleted: false };
    list.splice(idx, 1);
    return { deleted: true };
  }
}
