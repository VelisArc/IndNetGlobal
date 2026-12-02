import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  InternalServerErrorException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  ApiSpecification,
  ApiEndpoint,
  ApiDeveloperKey,
  ApiConsoleSession,
  ApiSpecStatus,
  ApiEndpointStatus,
  ApiKeyStatus,
  ConsoleSessionStatus,
} from '../entities';
import {
  CreateApiSpecificationDto,
  UpdateApiSpecificationDto,
  ApiSpecificationResponseDto,
  ListApiSpecificationsDto,
  CreateApiEndpointDto,
  ApiEndpointResponseDto,
  CreateApiDeveloperKeyDto,
  ApiDeveloperKeyResponseDto,
  CreateApiConsoleSessionDto,
  ApiConsoleSessionResponseDto,
  ExecuteConsoleRequestDto,
  ConsoleExecutionResultDto,
  ApiPortalStatsDto,
} from '../dto';

@Injectable()
export class ApiDeveloperPortalService {
  private readonly logger = new Logger(ApiDeveloperPortalService.name);

  constructor(
    @InjectRepository(ApiSpecification)
    private readonly specRepository: Repository<ApiSpecification>,
    @InjectRepository(ApiEndpoint)
    private readonly endpointRepository: Repository<ApiEndpoint>,
    @InjectRepository(ApiDeveloperKey)
    private readonly keyRepository: Repository<ApiDeveloperKey>,
    @InjectRepository(ApiConsoleSession)
    private readonly sessionRepository: Repository<ApiConsoleSession>,
  ) {}

  async createSpecification(
    organizationId: string,
    createDto: CreateApiSpecificationDto,
    userId: string,
  ): Promise<ApiSpecification> {
    const specId = `SPEC-${Date.now().toString(36)}-${Math.random()
      .toString(36)
      .substring(2, 6)
      .toUpperCase()}`;

    const openApiSpec = createDto.openApiSpec as any;
    const paths = openApiSpec?.paths || {};
    const totalEndpoints = Object.keys(paths).length;
    let totalOperations = 0;
    for (const path of Object.values(paths)) {
      const pathItem = path as any;
      if (pathItem && typeof pathItem === 'object') {
        totalOperations += Object.keys(pathItem).filter(
          (k) => ['get', 'post', 'put', 'patch', 'delete', 'options', 'head'].includes(k),
        ).length;
      }
    }

    try {
      const spec = this.specRepository.create({
        ...createDto,
        organizationId,
        specId,
        createdById: userId,
        status: ApiSpecStatus.DRAFT,
        totalEndpoints,
        totalOperations,
      });
      return await this.specRepository.save(spec);
    } catch (error) {
      throw new InternalServerErrorException(
        `Failed to create API specification: ${error.message}`,
      );
    }
  }

  async findSpecifications(
    organizationId: string,
    filters: ListApiSpecificationsDto,
  ): Promise<{ data: ApiSpecification[]; total: number }> {
    const query = this.specRepository
      .createQueryBuilder('spec')
      .where('spec.organizationId = :organizationId', { organizationId });

    if (filters.status) {
      query.andWhere('spec.status = :status', { status: filters.status });
    }
    if (filters.search) {
      query.andWhere(
        '(spec.name ILIKE :search OR spec.specId ILIKE :search)',
        { search: `%${filters.search}%` },
      );
    }

    const page = filters.page || 1;
    const limit = filters.limit || 20;
    query.skip((page - 1) * limit).take(limit).orderBy('spec.createdAt', 'DESC');

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }

  async findSpecificationById(
    organizationId: string,
    specId: string,
  ): Promise<ApiSpecification> {
    const spec = await this.specRepository.findOne({
      where: { id: specId, organizationId },
      relations: ['endpoints'],
    });

    if (!spec) {
      throw new NotFoundException(`API specification not found: ${specId}`);
    }
    return spec;
  }

  async updateSpecification(
    organizationId: string,
    specId: string,
    updateDto: UpdateApiSpecificationDto,
    userId: string,
  ): Promise<ApiSpecification> {
    const spec = await this.findSpecificationById(organizationId, specId);
    Object.assign(spec, updateDto, { updatedById: userId });

    if (updateDto.status === ApiSpecStatus.PUBLISHED && !spec.publishedAt) {
      spec.publishedAt = new Date();
    }
    if (updateDto.status === ApiSpecStatus.DEPRECATED && !spec.deprecatedAt) {
      spec.deprecatedAt = new Date();
    }

    return await this.specRepository.save(spec);
  }

  async deleteSpecification(organizationId: string, specId: string): Promise<void> {
    const spec = await this.findSpecificationById(organizationId, specId);
    await this.specRepository.remove(spec);
  }

  async createEndpoint(
    organizationId: string,
    specId: string,
    createDto: CreateApiEndpointDto,
  ): Promise<ApiEndpoint> {
    const spec = await this.findSpecificationById(organizationId, specId);

    const endpointId = `EP-${Date.now().toString(36)}-${Math.random()
      .toString(36)
      .substring(2, 6)
      .toUpperCase()}`;

    try {
      const endpoint = this.endpointRepository.create({
        ...createDto,
        organizationId,
        specificationId: spec.id,
        endpointId,
      });
      const saved = await this.endpointRepository.save(endpoint);

      spec.totalEndpoints = spec.endpoints ? spec.endpoints.length + 1 : 1;
      spec.totalOperations += 1;
      await this.specRepository.save(spec);

      return saved;
    } catch (error) {
      throw new InternalServerErrorException(
        `Failed to create API endpoint: ${error.message}`,
      );
    }
  }

  async findEndpoints(
    organizationId: string,
    specId: string,
  ): Promise<ApiEndpoint[]> {
    return this.endpointRepository.find({
      where: { organizationId, specificationId: specId },
      order: { createdAt: 'ASC' },
    });
  }

  async createDeveloperKey(
    organizationId: string,
    createDto: CreateApiDeveloperKeyDto,
    userId: string,
  ): Promise<ApiDeveloperKey> {
    const keyId = `KEY-${Date.now().toString(36)}-${Math.random()
      .toString(36)
      .substring(2, 6)
      .toUpperCase()}`;
    const apiKey = `indnet_${keyId}_${Math.random().toString(36).substring(2, 12)}`;
    const apiKeyPrefix = apiKey.substring(0, 12);

    try {
      const key = this.keyRepository.create({
        ...createDto,
        organizationId,
        keyId,
        apiKeyHash: apiKey,
        apiKeyPrefix,
        createdById: userId,
        status: ApiKeyStatus.ACTIVE,
        scopes: createDto.scopes || [],
        rateLimit: createDto.rateLimit || { requestsPerMinute: 60 },
        allowedEndpoints: createDto.allowedEndpoints || [],
        totalRequests: 0,
      });
      return await this.keyRepository.save(key);
    } catch (error) {
      throw new InternalServerErrorException(
        `Failed to create developer key: ${error.message}`,
      );
    }
  }

  async findDeveloperKeys(organizationId: string): Promise<ApiDeveloperKey[]> {
    return this.keyRepository.find({
      where: { organizationId },
      order: { createdAt: 'DESC' },
    });
  }

  async revokeDeveloperKey(
    organizationId: string,
    keyId: string,
    reason: string,
  ): Promise<ApiDeveloperKey> {
    const key = await this.keyRepository.findOne({
      where: { id: keyId, organizationId },
    });

    if (!key) {
      throw new NotFoundException(`Developer key not found: ${keyId}`);
    }

    key.status = ApiKeyStatus.REVOKED;
    key.revokedAt = new Date();
    key.revokedReason = reason;
    return await this.keyRepository.save(key);
  }

  async createConsoleSession(
    organizationId: string,
    createDto: CreateApiConsoleSessionDto,
  ): Promise<ApiConsoleSession> {
    const sessionId = `SESSION-${Date.now().toString(36)}-${Math.random()
      .toString(36)
      .substring(2, 6)
      .toUpperCase()}`;

    try {
      const session = this.sessionRepository.create({
        ...createDto,
        organizationId,
        sessionId,
        status: ConsoleSessionStatus.ACTIVE,
        environment: createDto.environment || { baseUrl: '', authType: 'none' },
        variables: createDto.variables || {},
        requestHistory: [],
        totalRequests: 0,
      });
      return await this.sessionRepository.save(session);
    } catch (error) {
      throw new InternalServerErrorException(
        `Failed to create console session: ${error.message}`,
      );
    }
  }

  async findConsoleSessions(organizationId: string): Promise<ApiConsoleSession[]> {
    return this.sessionRepository.find({
      where: { organizationId },
      order: { lastActivityAt: 'DESC', createdAt: 'DESC' },
    });
  }

  async executeConsoleRequest(
    organizationId: string,
    executeDto: ExecuteConsoleRequestDto,
  ): Promise<ConsoleExecutionResultDto> {
    const session = await this.sessionRepository.findOne({
      where: { sessionId: executeDto.sessionId, organizationId },
    });

    if (!session) {
      throw new NotFoundException(`Console session not found: ${executeDto.sessionId}`);
    }

    const requestId = `REQ-${Date.now().toString(36)}-${Math.random()
      .toString(36)
      .substring(2, 6)
      .toUpperCase()}`;
    const startTime = Date.now();

    try {
      const baseUrl = (session.environment as any)?.baseUrl || '';
      const fullUrl = `${baseUrl}${executeDto.path}`;

      const responseBody: Record<string, any> = {
        message: 'Request simulated',
        requestId,
        path: executeDto.path,
        method: executeDto.method,
        timestamp: new Date().toISOString(),
      };

      const durationMs = Date.now() - startTime;

      session.totalRequests += 1;
      session.lastActivityAt = new Date();
      const history = (session.requestHistory as any[]) || [];
      history.push({
        requestId,
        method: executeDto.method,
        path: executeDto.path,
        statusCode: 200,
        durationMs,
        timestamp: new Date().toISOString(),
      });
      session.requestHistory = history.slice(-100);
      await this.sessionRepository.save(session);

      return {
        requestId,
        sessionId: session.sessionId,
        method: executeDto.method,
        path: executeDto.path,
        statusCode: 200,
        responseBody,
        responseHeaders: { 'content-type': 'application/json' },
        durationMs,
        timestamp: new Date(),
        success: true,
      };
    } catch (error) {
      const durationMs = Date.now() - startTime;
      return {
        requestId,
        sessionId: session.sessionId,
        method: executeDto.method,
        path: executeDto.path,
        statusCode: 500,
        responseBody: { error: error.message },
        responseHeaders: { 'content-type': 'application/json' },
        durationMs,
        timestamp: new Date(),
        success: false,
        error: error.message,
      };
    }
  }

  async getStats(organizationId: string): Promise<ApiPortalStatsDto> {
    const specs = await this.specRepository.find({ where: { organizationId } });
    const endpoints = await this.endpointRepository.find({ where: { organizationId } });
    const keys = await this.keyRepository.find({ where: { organizationId } });
    const sessions = await this.sessionRepository.find({ where: { organizationId } });

    const totalSpecifications = specs.length;
    const publishedSpecifications = specs.filter((s) => s.status === ApiSpecStatus.PUBLISHED).length;
    const draftSpecifications = specs.filter((s) => s.status === ApiSpecStatus.DRAFT).length;
    const deprecatedSpecifications = specs.filter((s) => s.status === ApiSpecStatus.DEPRECATED).length;

    const totalEndpoints = endpoints.length;
    const activeEndpoints = endpoints.filter((e) => e.status === ApiEndpointStatus.ACTIVE).length;
    const deprecatedEndpoints = endpoints.filter((e) => e.status === ApiEndpointStatus.DEPRECATED).length;

    const totalDeveloperKeys = keys.length;
    const activeDeveloperKeys = keys.filter((k) => k.status === ApiKeyStatus.ACTIVE).length;
    const revokedDeveloperKeys = keys.filter((k) => k.status === ApiKeyStatus.REVOKED).length;

    const totalConsoleSessions = sessions.length;
    const activeConsoleSessions = sessions.filter((s) => s.status === ConsoleSessionStatus.ACTIVE).length;

    const totalRequests = sessions.reduce((sum, s) => sum + s.totalRequests, 0);

    const specificationsByStatus: Record<ApiSpecStatus, number> = {
      [ApiSpecStatus.DRAFT]: draftSpecifications,
      [ApiSpecStatus.PUBLISHED]: publishedSpecifications,
      [ApiSpecStatus.DEPRECATED]: deprecatedSpecifications,
      [ApiSpecStatus.ARCHIVED]: 0,
    };

    const endpointsByMethod: Record<string, number> = {};
    for (const ep of endpoints) {
      endpointsByMethod[ep.method] = (endpointsByMethod[ep.method] || 0) + 1;
    }

    const recentSpecifications = specs
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, 10)
      .map((s) => this.toSpecResponseDto(s));

    const recentKeys = keys
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, 10)
      .map((k) => this.toKeyResponseDto(k));

    return {
      totalSpecifications,
      publishedSpecifications,
      draftSpecifications,
      deprecatedSpecifications,
      totalEndpoints,
      activeEndpoints,
      deprecatedEndpoints,
      totalDeveloperKeys,
      activeDeveloperKeys,
      revokedDeveloperKeys,
      totalConsoleSessions,
      activeConsoleSessions,
      totalRequests,
      specificationsByStatus,
      endpointsByMethod,
      recentSpecifications,
      recentKeys,
    };
  }

  private toSpecResponseDto(spec: ApiSpecification): ApiSpecificationResponseDto {
    return {
      id: spec.id,
      organizationId: spec.organizationId,
      specId: spec.specId,
      name: spec.name,
      description: spec.description,
      version: spec.version,
      status: spec.status,
      specUrl: spec.specUrl,
      specFormat: spec.specFormat,
      totalEndpoints: spec.totalEndpoints,
      totalOperations: spec.totalOperations,
      publishedAt: spec.publishedAt,
      deprecatedAt: spec.deprecatedAt,
      createdAt: spec.createdAt,
      updatedAt: spec.updatedAt,
    };
  }

  private toKeyResponseDto(key: ApiDeveloperKey): ApiDeveloperKeyResponseDto {
    return {
      id: key.id,
      organizationId: key.organizationId,
      keyId: key.keyId,
      apiKeyPrefix: key.apiKeyPrefix,
      developerName: key.developerName,
      developerEmail: key.developerEmail,
      developerOrganization: key.developerOrganization,
      description: key.description,
      status: key.status,
      scopes: key.scopes,
      totalRequests: key.totalRequests,
      lastUsedAt: key.lastUsedAt,
      createdAt: key.createdAt,
      expiresAt: key.expiresAt,
    };
  }
}
