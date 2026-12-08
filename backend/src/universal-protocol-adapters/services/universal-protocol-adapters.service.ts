import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  ProtocolAdapter,
  AdapterInvocation,
  AdapterStatus,
  ProtocolType,
  AuthenticationType,
  MessageFormat,
} from '../entities';
import {
  CreateAdapterDto,
  UpdateAdapterDto,
  ListAdaptersDto,
  AdapterResponseDto,
} from '../dto';

@Injectable()
export class UniversalProtocolAdaptersService {
  private readonly logger = new Logger(UniversalProtocolAdaptersService.name);

  constructor(
    @InjectRepository(ProtocolAdapter)
    private readonly adapterRepository: Repository<ProtocolAdapter>,
    @InjectRepository(AdapterInvocation)
    private readonly invocationRepository: Repository<AdapterInvocation>,
  ) {}

  async createAdapter(
    dto: CreateAdapterDto,
    organizationId: string,
    userId: string,
  ): Promise<AdapterResponseDto> {
    const adapter = this.adapterRepository.create({
      ...dto,
      organization_id: organizationId,
      created_by_id: userId,
      status: dto.status ?? AdapterStatus.DRAFT,
      authentication_type: dto.authentication_type ?? AuthenticationType.NONE,
      message_format: dto.message_format ?? MessageFormat.JSON,
      authentication_config: dto.authentication_config ?? {},
      request_schema: dto.request_schema ?? {},
      response_schema: dto.response_schema ?? {},
      headers: dto.headers ?? {},
      query_parameters: dto.query_parameters ?? [],
      error_handling_config: dto.error_handling_config ?? {},
      retry_config: dto.retry_config ?? {},
      rate_limit_config: dto.rate_limit_config ?? {},
      tags: dto.tags ?? [],
      total_requests: 0,
      successful_requests: 0,
      failed_requests: 0,
      avg_response_time_ms: 0,
      success_rate: 0,
    });
    const saved = await this.adapterRepository.save(adapter);
    return this.toResponse(saved);
  }

  async listAdapters(
    dto: ListAdaptersDto,
    organizationId: string,
  ): Promise<{ data: AdapterResponseDto[]; total: number }> {
    const page = dto.page ?? 1;
    const limit = dto.limit ?? 20;
    const skip = (page - 1) * limit;

    const qb = this.adapterRepository
      .createQueryBuilder('a')
      .where('a.organization_id = :orgId', { orgId: organizationId });

    if (dto.search) {
      qb.andWhere('(a.adapter_name ILIKE :search OR a.description ILIKE :search)', {
        search: `%${dto.search}%`,
      });
    }
    if (dto.protocol_type) {
      qb.andWhere('a.protocol_type = :type', { type: dto.protocol_type });
    }
    if (dto.status) {
      qb.andWhere('a.status = :status', { status: dto.status });
    }

    qb.orderBy('a.created_at', 'DESC').skip(skip).take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { data: items.map((i) => this.toResponse(i)), total };
  }

  async getAdapter(
    id: string,
    organizationId: string,
  ): Promise<AdapterResponseDto> {
    const adapter = await this.adapterRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!adapter) {
      throw new NotFoundException('Protocol adapter not found');
    }
    return this.toResponse(adapter);
  }

  async updateAdapter(
    id: string,
    dto: UpdateAdapterDto,
    organizationId: string,
  ): Promise<AdapterResponseDto> {
    const adapter = await this.adapterRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!adapter) {
      throw new NotFoundException('Protocol adapter not found');
    }
    Object.assign(adapter, dto);
    const saved = await this.adapterRepository.save(adapter);
    return this.toResponse(saved);
  }

  async deleteAdapter(
    id: string,
    organizationId: string,
  ): Promise<void> {
    const adapter = await this.adapterRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!adapter) {
      throw new NotFoundException('Protocol adapter not found');
    }
    await this.adapterRepository.remove(adapter);
  }

  async invokeAdapter(
    id: string,
    organizationId: string,
    userId: string,
    method: string,
    path: string,
    requestBody?: any,
    requestHeaders?: any,
  ): Promise<any> {
    const adapter = await this.adapterRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!adapter) {
      throw new NotFoundException('Adapter not found');
    }
    if (adapter.status !== AdapterStatus.ACTIVE) {
      throw new BadRequestException('Adapter is not active');
    }

    const startTime = Date.now();
    const success = Math.random() > 0.1;
    const responseTimeMs = Date.now() - startTime;
    const responseStatusCode = success ? 200 : 500;

    const invocation = this.adapterRepository.manager.create(AdapterInvocation, {
      organization_id: organizationId,
      adapter_id: id,
      user_id: userId,
      method,
      path,
      request_headers: requestHeaders ?? {},
      request_body: requestBody ?? {},
      response_body: success ? { result: 'success' } : { error: 'Invocation failed' },
      response_status_code: responseStatusCode,
      response_time_ms: responseTimeMs,
      success,
      error_message: success ? null : 'Adapter invocation failed',
      metadata: {},
    });
    const savedInvocation = await this.invocationRepository.save(invocation);

    adapter.total_requests += 1;
    adapter.successful_requests += success ? 1 : 0;
    adapter.failed_requests += success ? 0 : 1;
    adapter.avg_response_time_ms = Math.round(
      ((adapter.avg_response_time_ms * (adapter.total_requests - 1) + responseTimeMs) / adapter.total_requests) * 100
    ) / 100;
    adapter.success_rate = Math.round(
      (adapter.successful_requests / adapter.total_requests) * 10000
    ) / 100;
    adapter.last_request_at = new Date();
    await this.adapterRepository.save(adapter);

    return {
      invocationId: savedInvocation.id,
      adapterId: id,
      success,
      response_status_code: responseStatusCode,
      response_time_ms: responseTimeMs,
      response_body: success ? { result: 'success' } : null,
    };
  }

  async getStats(organizationId: string): Promise<any> {
    const adapters = await this.adapterRepository.find({
      where: { organization_id: organizationId },
    });
    const invocations = await this.invocationRepository.find({
      where: { organization_id: organizationId },
    });
    return {
      total_adapters: adapters.length,
      active_adapters: adapters.filter(
        (a) => a.status === AdapterStatus.ACTIVE,
      ).length,
      by_status: adapters.reduce((acc, a) => {
        acc[a.status] = (acc[a.status] ?? 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      by_protocol: adapters.reduce((acc, a) => {
        acc[a.protocol_type] = (acc[a.protocol_type] ?? 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      total_invocations: invocations.length,
      successful_invocations: invocations.filter((i) => i.success).length,
      failed_invocations: invocations.filter((i) => !i.success).length,
      total_adapter_requests: adapters.reduce((s, a) => s + a.total_requests, 0),
      avg_response_time_ms:
        adapters.length > 0
          ? Math.round(
              (adapters.reduce((s, a) => s + Number(a.avg_response_time_ms || 0), 0) /
                adapters.length) *
                100,
            ) / 100
          : 0,
      avg_success_rate:
        adapters.length > 0
          ? Math.round(
              (adapters.reduce((s, a) => s + Number(a.success_rate || 0), 0) /
                adapters.length) *
                100,
            ) / 100
          : 0,
    };
  }

  private toResponse(adapter: ProtocolAdapter): AdapterResponseDto {
    return {
      id: adapter.id,
      organization_id: adapter.organization_id,
      created_by_id: adapter.created_by_id,
      adapter_name: adapter.adapter_name,
      description: adapter.description,
      protocol_type: adapter.protocol_type,
      status: adapter.status,
      endpoint_url: adapter.endpoint_url,
      port: adapter.port,
      authentication_type: adapter.authentication_type,
      authentication_config: adapter.authentication_config,
      message_format: adapter.message_format,
      request_schema: adapter.request_schema,
      response_schema: adapter.response_schema,
      headers: adapter.headers,
      query_parameters: adapter.query_parameters,
      error_handling_config: adapter.error_handling_config,
      retry_config: adapter.retry_config,
      rate_limit_config: adapter.rate_limit_config,
      tags: adapter.tags,
      owner_team: adapter.owner_team,
      documentation_url: adapter.documentation_url,
      swagger_url: adapter.swagger_url,
      total_requests: adapter.total_requests,
      successful_requests: adapter.successful_requests,
      failed_requests: adapter.failed_requests,
      avg_response_time_ms: adapter.avg_response_time_ms,
      success_rate: adapter.success_rate,
      last_request_at: adapter.last_request_at,
      created_at: adapter.created_at,
      updated_at: adapter.updated_at,
    };
  }
}
