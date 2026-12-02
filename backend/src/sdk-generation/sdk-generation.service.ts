import {
  Injectable,
  NotFoundException,
  BadRequestException,
  forwardRef,
  Inject,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { randomUUID } from 'crypto';
import { AuditService } from '../audit/audit.service';
import {
  SdkGenerationJob,
  SDK_FORMAT,
  SdkFormat,
} from './entities/sdk-generation-job.entity';
import { GeneratedSdk } from './entities/generated-sdk.entity';
import { SdkTemplate } from './entities/sdk-template.entity';
import { SdkGenerationConfig } from './entities/sdk-generation-config.entity';

export interface GenerateSdkJobInput {
  organization_id: string;
  created_by: string | null;
  spec_url: string;
  format?: SdkFormat;
}

export interface GenerateSdkRequestDto {
  spec_url?: string;
  language?: string;
  api_id?: string;
  name?: string;
  description?: string;
  package_name?: string;
  version?: string;
}

export interface SdkDownload {
  content: Buffer;
  filename: string;
  contentType: string;
}

const LANGUAGE_ALIASES: Record<string, SdkFormat> = {
  ts: 'typescript',
  typescript: 'typescript',
  js: 'javascript',
  javascript: 'javascript',
  py: 'python',
  python: 'python',
  go: 'go',
  golang: 'go',
  java: 'java',
  cs: 'csharp',
  csharp: 'csharp',
  'c#': 'csharp',
};

@Injectable()
export class SdkGenerationService {
  constructor(
    @InjectRepository(SdkGenerationJob)
    private readonly jobRepository: Repository<SdkGenerationJob>,
    @InjectRepository(GeneratedSdk)
    private readonly sdkRepository: Repository<GeneratedSdk>,
    @InjectRepository(SdkTemplate)
    private readonly templateRepository: Repository<SdkTemplate>,
    @InjectRepository(SdkGenerationConfig)
    private readonly configRepository: Repository<SdkGenerationConfig>,
    @Inject(forwardRef(() => AuditService))
    private readonly auditService: AuditService,
  ) {}

  // ==================== ASYNC GENERATION JOBS ====================

  async listJobs(organization_id: string): Promise<SdkGenerationJob[]> {
    return this.jobRepository.find({
      where: { organization_id },
      order: { created_at: 'DESC' },
    });
  }

  async getJob(id: string, organization_id: string): Promise<SdkGenerationJob> {
    const job = await this.jobRepository.findOne({
      where: { id, organization_id },
    });
    if (!job) {
      throw new NotFoundException(`SDK generation job ${id} not found`);
    }
    return job;
  }

  async generate(data: GenerateSdkJobInput): Promise<SdkGenerationJob> {
    const format = data.format ?? 'typescript';
    if (!SDK_FORMAT.includes(format)) {
      throw new BadRequestException(
        `Unsupported format ${data.format}. Supported: ${SDK_FORMAT.join(', ')}`,
      );
    }
    const job = this.jobRepository.create({
      organization_id: data.organization_id,
      created_by: data.created_by,
      status: 'queued',
      format,
      spec_url: data.spec_url,
      download_url: null,
      files: {},
      error: '',
      completed_at: null,
    });
    const saved = await this.jobRepository.save(job);

    // Kick off asynchronous generation (fire-and-forget). Errors are captured
    // on the job record so callers can poll status.
    this.runGenerationJob(saved).catch((err) => {
      void this.failJob(saved.id, err instanceof Error ? err.message : String(err));
    });

    await this.auditService.log({
      organization_id: data.organization_id,
      actor_user_id: data.created_by ?? undefined,
      action: 'sdk_generation.requested',
      resource_type: 'sdk_generation_job',
      resource_id: saved.id,
      metadata: { format: saved.format, spec_url: saved.spec_url },
    });
    return saved;
  }

  private async runGenerationJob(job: SdkGenerationJob): Promise<void> {
    await this.jobRepository.update(job.id, { status: 'generating' });

    let spec: any;
    try {
      const response = await fetch(job.spec_url);
      if (!response.ok) {
        throw new Error(`Spec fetch failed: ${response.status}`);
      }
      spec = await response.json();
    } catch (err) {
      throw new Error(
        `Unable to load OpenAPI spec from ${job.spec_url}: ${err instanceof Error ? err.message : String(err)}`,
      );
    }

    const format = job.format;
    const code = this.renderClient(spec, format);
    const fileName = `indnetglobal-sdk.${this.extension(format)}`;

    await this.jobRepository.update(job.id, {
      status: 'completed',
      files: { [fileName]: code },
      download_url: `/api/v1/private/sdk-generation/jobs/${job.id}/download`,
      completed_at: new Date(),
    });

    await this.auditService.log({
      organization_id: job.organization_id,
      actor_user_id: job.created_by ?? undefined,
      action: 'sdk_generation.completed',
      resource_type: 'sdk_generation_job',
      resource_id: job.id,
      metadata: { format, file_name: fileName },
    });
  }

  private async failJob(id: string, error: string): Promise<void> {
    const job = await this.jobRepository.findOne({ where: { id } });
    await this.jobRepository.update(id, { status: 'failed', error });
    await this.auditService.log({
      organization_id: job?.organization_id ?? 'unknown',
      actor_user_id: job?.created_by ?? undefined,
      action: 'sdk_generation.failed',
      resource_type: 'sdk_generation_job',
      resource_id: id,
      metadata: { error },
    });
  }

  // ==================== GENERATED SDK CATALOG ====================

  async generateSdk(
    organizationId: string,
    userId: string | null,
    dto: GenerateSdkRequestDto,
    apiMetadata?: Record<string, any>,
  ): Promise<GeneratedSdk> {
    const language = this.normalizeLanguage(dto.language);
    const metadata = apiMetadata ?? {};
    const spec = metadata.spec ?? metadata.openapi ?? (await this.tryLoadSpec(dto.spec_url));
    const name = dto.name || metadata.name || spec?.info?.title || 'IndNetGlobal API SDK';
    const version = dto.version || metadata.version || spec?.info?.version || '1.0.0';
    const packageName =
      dto.package_name || this.defaultPackageName(name, language);
    const apiId = dto.api_id || metadata.api_id || metadata.id || randomUUID();

    const code = this.renderClient(spec ?? this.stubSpec(name, version), language);
    const filename = `indnetglobal-sdk.${this.extension(language)}`;
    const sdkId = randomUUID();
    const downloadToken = randomUUID();

    const sdk = this.sdkRepository.create({
      id: sdkId,
      organization_id: organizationId,
      api_id: apiId,
      language,
      name,
      description: dto.description || metadata.description || `Generated ${language} SDK for ${name}`,
      package_name: packageName,
      version,
      download_url: `/api/v1/private/sdk-generation/sdks/${sdkId}/download`,
      download_token: downloadToken,
      expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      download_count: 0,
      is_featured: false,
      config: {
        spec_url: dto.spec_url,
        api_metadata: metadata,
        files: { [filename]: code },
      },
      created_by: userId ?? undefined,
    });

    const saved = await this.sdkRepository.save(sdk);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId ?? undefined,
      action: 'sdk_generation.sdk_created',
      resource_type: 'generated_sdk',
      resource_id: saved.id,
      metadata: { language, package_name: packageName, version },
    });

    return saved;
  }

  async listSdks(
    organizationId: string,
    filters: { language?: string; featured?: boolean; limit?: number } = {},
  ): Promise<GeneratedSdk[]> {
    const where: Record<string, any> = {
      organization_id: organizationId,
      deleted_at: IsNull(),
    };
    if (filters.language) {
      where.language = this.normalizeLanguage(filters.language);
    }
    if (typeof filters.featured === 'boolean') {
      where.is_featured = filters.featured;
    }
    const limit =
      filters.limit && Number.isFinite(filters.limit)
        ? Math.min(Math.max(filters.limit, 1), 500)
        : 100;
    return this.sdkRepository.find({
      where,
      order: { created_at: 'DESC' },
      take: limit,
    });
  }

  async getSdk(organizationId: string, id: string): Promise<GeneratedSdk> {
    const sdk = await this.sdkRepository.findOne({
      where: { id, organization_id: organizationId, deleted_at: IsNull() },
    });
    if (!sdk) {
      throw new NotFoundException(`SDK ${id} not found`);
    }
    return sdk;
  }

  async deleteSdk(
    organizationId: string,
    id: string,
    userId: string | null,
  ): Promise<{ deleted: boolean; id: string }> {
    const sdk = await this.getSdk(organizationId, id);
    sdk.deleted_at = new Date();
    await this.sdkRepository.save(sdk);
    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId ?? undefined,
      action: 'sdk_generation.sdk_deleted',
      resource_type: 'generated_sdk',
      resource_id: id,
    });
    return { deleted: true, id };
  }

  async updateSdkConfig(
    organizationId: string,
    id: string,
    userId: string | null,
    dto: {
      language?: string;
      package_name?: string;
      version?: string;
      options?: Record<string, any>;
    },
  ): Promise<GeneratedSdk> {
    const sdk = await this.getSdk(organizationId, id);
    if (dto.language) sdk.language = this.normalizeLanguage(dto.language);
    if (dto.package_name) sdk.package_name = dto.package_name;
    if (dto.version) sdk.version = dto.version;
    if (dto.options !== undefined) {
      sdk.config = { ...(sdk.config ?? {}), ...dto.options };
    }
    const saved = await this.sdkRepository.save(sdk);
    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId ?? undefined,
      action: 'sdk_generation.sdk_updated',
      resource_type: 'generated_sdk',
      resource_id: id,
      metadata: { language: saved.language, version: saved.version },
    });
    return saved;
  }

  async markAsFeatured(
    organizationId: string,
    id: string,
    featured: boolean,
    userId: string | null,
  ): Promise<GeneratedSdk> {
    const sdk = await this.getSdk(organizationId, id);
    sdk.is_featured = Boolean(featured);
    const saved = await this.sdkRepository.save(sdk);
    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId ?? undefined,
      action: 'sdk_generation.sdk_featured',
      resource_type: 'generated_sdk',
      resource_id: id,
      metadata: { is_featured: saved.is_featured },
    });
    return saved;
  }

  async downloadSdk(organizationId: string, token: string): Promise<SdkDownload> {
    if (!token) {
      throw new BadRequestException('A download token is required');
    }
    const sdk = await this.sdkRepository.findOne({
      where: {
        organization_id: organizationId,
        download_token: token,
        deleted_at: IsNull(),
      },
    });
    if (!sdk) {
      throw new NotFoundException('Invalid or unknown download token');
    }
    if (sdk.expires_at && new Date(sdk.expires_at).getTime() < Date.now()) {
      throw new BadRequestException('The download link has expired');
    }

    const files = (sdk.config?.files ?? {}) as Record<string, string>;
    const preferred = `indnetglobal-sdk.${this.extension(sdk.language)}`;
    const filename = Object.keys(files)[0] ?? preferred;
    const content =
      files[filename] ??
      this.renderClient(this.stubSpec(sdk.name, sdk.version), sdk.language);

    sdk.download_count = Number(sdk.download_count || 0) + 1;
    await this.sdkRepository.save(sdk);

    return {
      content: Buffer.from(content, 'utf8'),
      filename,
      contentType: this.contentType(filename),
    };
  }

  async getSdkOptions(
    organizationId: string,
    apiId: string,
    language: string,
  ): Promise<{
    api_id: string;
    language: SdkFormat;
    languages: readonly SdkFormat[];
    templates: SdkTemplate[];
    defaults: Record<string, any>;
    config: Record<string, any>;
  }> {
    const normalized = this.normalizeLanguage(language);
    const [templates, config] = await Promise.all([
      this.templateRepository.find({
        where: { language: normalized, is_active: true },
        order: { name: 'ASC' },
      }),
      this.configRepository.findOne({
        where: { organization_id: organizationId, api_id: apiId, language: normalized },
        order: { created_at: 'DESC' },
      }),
    ]);

    return {
      api_id: apiId,
      language: normalized,
      languages: SDK_FORMAT,
      templates,
      defaults: {
        language: normalized,
        package_name: `indnetglobal-${normalized}-sdk`,
        version: '1.0.0',
        include_tests: false,
        include_docs: true,
      },
      config: config?.config ?? {},
    };
  }

  // ==================== HELPERS ====================

  private normalizeLanguage(language?: string): SdkFormat {
    const key = String(language ?? 'typescript').toLowerCase();
    const normalized = LANGUAGE_ALIASES[key];
    if (!normalized) {
      throw new BadRequestException(
        `Unsupported SDK language ${language}. Supported: ${SDK_FORMAT.join(', ')}`,
      );
    }
    return normalized;
  }

  private defaultPackageName(name: string, language: string): string {
    const slug = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60);
    return `${slug || 'indnetglobal'}-${language}-sdk`;
  }

  private async tryLoadSpec(specUrl?: string): Promise<any | undefined> {
    if (!specUrl) return undefined;
    try {
      const response = await fetch(specUrl);
      if (!response.ok) return undefined;
      return await response.json();
    } catch {
      return undefined;
    }
  }

  private stubSpec(name: string, version: string): any {
    return {
      openapi: '3.0.0',
      info: { title: name, version },
      servers: [{ url: 'https://api.indnetglobal.com' }],
      paths: {
        '/health': {
          get: {
            operationId: 'getHealth',
            summary: 'Service health check',
            responses: { '200': { description: 'OK' } },
          },
        },
      },
    };
  }

  private contentType(filename: string): string {
    if (filename.endsWith('.json')) return 'application/json';
    if (filename.endsWith('.zip')) return 'application/zip';
    if (filename.endsWith('.pdf')) return 'application/pdf';
    return 'text/plain; charset=utf-8';
  }

  private extension(format: string): string {
    const ext: Record<string, string> = {
      typescript: 'ts',
      javascript: 'js',
      python: 'py',
      go: 'go',
      java: 'java',
      csharp: 'cs',
    };
    return ext[format] || 'ts';
  }

  private renderClient(spec: any, format: string): string {
    if (format === 'typescript') return this.renderTypeScript(spec);
    if (format === 'javascript') return this.renderJavaScript(spec);
    if (format === 'python') return this.renderPython(spec);
    if (format === 'go') return this.renderGo(spec);
    if (format === 'java') return this.renderJava(spec);
    if (format === 'csharp') return this.renderCSharp(spec);
    return this.renderTypeScript(spec);
  }

  private renderTypeScript(spec: any): string {
    const baseUrl = spec.servers?.[0]?.url ?? 'https://api.indnetglobal.com';
    const paths = spec.paths ?? {};

    const lines: string[] = [];
    lines.push('// Auto-generated by IndNetGlobal SDK Generator. Do not edit by hand.');
    lines.push(`// OpenAPI spec: ${spec.info?.title ?? 'Untitled'} v${spec.info?.version ?? '1.0'}`);
    lines.push('');
    lines.push('export interface IndNetGlobalSdkConfig {');
    lines.push('  baseUrl?: string;');
    lines.push('  apiKey?: string;');
    lines.push('  accessToken?: string;');
    lines.push('  fetch?: typeof fetch;');
    lines.push('  headers?: Record<string, string>;');
    lines.push('}');
    lines.push('');
    lines.push('export class IndNetGlobalApiError extends Error {');
    lines.push('  status: number;');
    lines.push('  body: any;');
    lines.push('  constructor(status: number, message: string, body: any) {');
    lines.push('    super(message);');
    lines.push('    this.status = status;');
    lines.push('    this.body = body;');
    lines.push('  }');
    lines.push('}');
    lines.push('');
    lines.push('async function request(config: IndNetGlobalSdkConfig, init: RequestInit & { url: string }) {');
    lines.push(`  const base = config.baseUrl ?? "${baseUrl}";`);
    lines.push('  const url = init.url;');
    lines.push('  const fullUrl = url.startsWith("http") ? url : `${base.replace(/\\/$/, "")}${url.startsWith("/") ? url : "/" + url}`;');
    lines.push('  const headers: Record<string, string> = { "Content-Type": "application/json", ...config.headers, ...(init.headers as Record<string, string> || {}) };');
    lines.push('  if (config.apiKey) headers["x-api-key"] = config.apiKey;');
    lines.push('  if (config.accessToken) headers["Authorization"] = `Bearer ${config.accessToken}`;');
    lines.push('  const res = await (config.fetch ?? fetch)(fullUrl, { ...init, headers });');
    lines.push('  let body: any = null;');
    lines.push('  const ct = res.headers.get("content-type") ?? "";');
    lines.push('  if (ct.includes("application/json")) { body = await res.json(); } else { body = await res.text(); }');
    lines.push('  if (!res.ok) { throw new IndNetGlobalApiError(res.status, res.statusText, body); }');
    lines.push('  return body;');
    lines.push('}');
    lines.push('');
    lines.push('export class IndNetGlobalSdk {');
    lines.push('  private config: IndNetGlobalSdkConfig;');
    lines.push('  constructor(config: IndNetGlobalSdkConfig = {}) { this.config = config; }');
    lines.push('');

    for (const [path, item] of Object.entries(paths)) {
      const methods = item as Record<string, any>;
      for (const [method, op] of Object.entries(methods)) {
        if (!op || typeof op !== 'object') continue;
        const operationId = (op as any).operationId || `${method}_${this.sanitizePath(path)}`;
        const summary = (op as any).summary || '';
        const params = (op as any).parameters ?? [];
        const pathParams = params.filter((p: any) => p.in === 'path');
        const queryParams = params.filter((p: any) => p.in === 'query');
        const bodyParam = params.find((p: any) => p.in === 'body') || (op as any).requestBody;

        lines.push(`  // ${summary}`);
        const args: string[] = [];
        for (const p of pathParams) {
          args.push(`${(p as any).name}: string`);
        }
        for (const p of queryParams) {
          args.push(`${(p as any).name}?: string | number | boolean`);
        }
        if (bodyParam) {
          args.push('body?: any');
        }
        args.push('config?: Partial<IndNetGlobalSdkConfig>');
        const mergedConfig = `{ ...this.config, ...config }`;
        const url = this.buildUrl(path, pathParams);
        const httpMethod = method.toUpperCase();
        const bodyLine = bodyParam ? 'body: JSON.stringify(body),' : '';
        lines.push(`  async ${operationId}(${args.join(', ')}): Promise<any> {`);
        lines.push(`    return request(${mergedConfig}, {`);
        lines.push(`      method: "${httpMethod}",`);
        lines.push(`      url: "${url}",`);
        if (bodyLine) lines.push(`      ${bodyLine}`);
        lines.push('      headers: {},');
        lines.push('    });');
        lines.push('  }');
        lines.push('');
      }
    }

    lines.push('}');
    lines.push('');
    lines.push('export default IndNetGlobalSdk;');
    return lines.join('\n');
  }

  private sanitizePath(path: string): string {
    return path.replace(/[{}]/g, '_').replace(/\//g, '_').replace(/-_/g, '_') || 'root';
  }

  private buildUrl(path: string, pathParams: any[]): string {
    let url = path;
    for (const p of pathParams) {
      url = url.replace(`{${(p as any).name}}`, `$\{${(p as any).name}\}`);
    }
    return url;
  }

  private renderJavaScript(spec: any): string {
    return `// Auto-generated IndNetGlobal JavaScript SDK\n// See TypeScript variant for full structure\nexport class IndNetGlobalSdk {\n  constructor(config = {}) { this.config = config; }\n}\n`;
  }

  private renderPython(spec: any): string {
    return '# Auto-generated IndNetGlobal Python SDK\nclass IndNetGlobalSdk:\n    def __init__(self, config=None):\n        self.config = config or {}\n';
  }

  private renderGo(spec: any): string {
    return '// Auto-generated IndNetGlobal Go SDK\npackage sdk\ntype Client struct {}\n';
  }

  private renderJava(spec: any): string {
    return '// Auto-generated IndNetGlobal Java SDK\npublic class IndNetGlobalSdk {}\n';
  }

  private renderCSharp(spec: any): string {
    return '// Auto-generated IndNetGlobal C# SDK\npublic class IndNetGlobalSdk {}\n';
  }
}
