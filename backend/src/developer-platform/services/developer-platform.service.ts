import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, In, Between, Like, ILike } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { EventEmitter2 } from '@nestjs/event-emitter';
import * as crypto from 'crypto';

import { DeveloperApiKey, ApiKeyStatus, ApiKeyScope } from '../entities/api-key.entity';
import { DeveloperApplication, ApplicationStatus, ApplicationType, OAuthGrantType } from '../entities/application.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { AuditService } from '../../audit/audit.service';
import { CacheService } from '../../cache/cache.service';

@Injectable()
export class DeveloperPlatformService {
  private readonly logger = new Logger(DeveloperPlatformService.name);

  constructor(
    @InjectRepository(DeveloperApiKey)
    private readonly apiKeyRepository: Repository<DeveloperApiKey>,
    @InjectRepository(DeveloperApplication)
    private readonly applicationRepository: Repository<DeveloperApplication>,
    @InjectRepository(Organization)
    private readonly organizationRepository: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly dataSource: DataSource,
    private readonly eventEmitter: EventEmitter2,
    private readonly auditService: AuditService,
    private readonly cacheService: CacheService,
  ) {}

  // ==================== API KEY METHODS ====================

  generateApiKey(): { key: string; hash: string; prefix: string } {
    const randomBytes = crypto.randomBytes(32);
    const key = `indnet_${randomBytes.toString('hex')}`;
    const hash = crypto.createHash('sha256').update(key).digest('hex');
    const prefix = `indnet_${randomBytes.toString('hex').substring(0, 8)}`;
    return { key, hash, prefix };
  }

  async createApiKey(
    organizationId: string,
    userId: string,
    dto: {
      name: string;
      description?: string;
      scopes?: ApiKeyScope[];
      allowedIps?: string[];
      allowedOrigins?: string[];
      expiresAt?: Date;
      rateLimit?: Record<string, any>;
      metadata?: Record<string, any>;
    },
  ): Promise<{ apiKey: DeveloperApiKey; plainKey: string }> {
    const organization = await this.organizationRepository.findOneByOrFail({ id: organizationId });
    const user = await this.userRepository.findOneByOrFail({ id: userId });

    const { key, hash, prefix } = this.generateApiKey();

    const apiKey = this.apiKeyRepository.create({
      ...dto,
      organization,
      createdBy: user,
      updatedBy: user,
      keyHash: hash,
      keyPrefix: prefix,
      scopes: dto.scopes || [ApiKeyScope.READ],
      allowedIps: dto.allowedIps || [],
      allowedOrigins: dto.allowedOrigins || [],
      status: ApiKeyStatus.ACTIVE,
      rateLimit: dto.rateLimit || { requestsPerMinute: 1000 },
    });

    const savedApiKey = await this.apiKeyRepository.save(apiKey);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'DEVELOPER_API_KEY_CREATED',
      resourceType: 'developer_api_key',
      resourceId: savedApiKey.id,
      metadata: { name: savedApiKey.name, scopes: savedApiKey.scopes },
    });

    this.eventEmitter.emit('developer.api_key.created', { apiKeyId: savedApiKey.id, organizationId });

    return { apiKey: savedApiKey, plainKey: key };
  }

  async getApiKey(organizationId: string, apiKeyId: string): Promise<DeveloperApiKey> {
    const apiKey = await this.apiKeyRepository.findOne({
      where: { id: apiKeyId, organizationId },
      relations: ['organization', 'user', 'createdBy', 'updatedBy'],
    });

    if (!apiKey) {
      throw new NotFoundException('API key not found');
    }

    return apiKey;
  }

  async getApiKeys(organizationId: string, query: {
    search?: string;
    status?: ApiKeyStatus;
    userId?: string;
    page?: number;
    limit?: number;
    sortBy?: string;
    sortOrder?: 'ASC' | 'DESC';
  }): Promise<{ data: DeveloperApiKey[]; total: number }> {
    const qb = this.apiKeyRepository
      .createQueryBuilder('key')
      .leftJoinAndSelect('key.organization', 'organization')
      .leftJoinAndSelect('key.user', 'user')
      .leftJoinAndSelect('key.createdBy', 'createdBy')
      .leftJoinAndSelect('key.updatedBy', 'updatedBy')
      .where('key.organizationId = :organizationId', { organizationId });

    if (query.search) {
      qb.andWhere('(key.name ILIKE :search OR key.description ILIKE :search)', {
        search: `%${query.search}%`,
      });
    }

    if (query.status) {
      qb.andWhere('key.status = :status', { status: query.status });
    }

    if (query.userId) {
      qb.andWhere('key.userId = :userId', { userId: query.userId });
    }

    const total = await qb.getCount();

    qb.orderBy(`key.${query.sortBy || 'createdAt'}`, query.sortOrder || 'DESC')
      .skip((query.page - 1) * query.limit)
      .take(query.limit);

    const data = await qb.getMany();

    return { data, total };
  }

  async updateApiKey(
    organizationId: string,
    userId: string,
    apiKeyId: string,
    dto: Partial<{
      name: string;
      description: string;
      scopes: ApiKeyScope[];
      allowedIps: string[];
      allowedOrigins: string[];
      status: ApiKeyStatus;
      expiresAt: Date;
      rateLimit: Record<string, any>;
      metadata: Record<string, any>;
    }>,
  ): Promise<DeveloperApiKey> {
    const apiKey = await this.apiKeyRepository.findOne({
      where: { id: apiKeyId, organizationId },
    });

    if (!apiKey) {
      throw new NotFoundException('API key not found');
    }

    const user = await this.userRepository.findOneByOrFail({ id: userId });
    Object.assign(apiKey, dto, { updatedBy: user });

    const savedApiKey = await this.apiKeyRepository.save(apiKey);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'DEVELOPER_API_KEY_UPDATED',
      resourceType: 'developer_api_key',
      resourceId: apiKeyId,
      metadata: { changes: Object.keys(dto) },
    });

    return savedApiKey;
  }

  async revokeApiKey(organizationId: string, userId: string, apiKeyId: string): Promise<void> {
    const apiKey = await this.apiKeyRepository.findOne({
      where: { id: apiKeyId, organizationId },
    });

    if (!apiKey) {
      throw new NotFoundException('API key not found');
    }

    apiKey.status = ApiKeyStatus.REVOKED;
    await this.apiKeyRepository.save(apiKey);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'DEVELOPER_API_KEY_REVOKED',
      resourceType: 'developer_api_key',
      resourceId: apiKeyId,
    });

    this.eventEmitter.emit('developer.api_key.revoked', { apiKeyId, organizationId });
  }

  async deleteApiKey(organizationId: string, userId: string, apiKeyId: string): Promise<void> {
    const apiKey = await this.apiKeyRepository.findOne({
      where: { id: apiKeyId, organizationId },
    });

    if (!apiKey) {
      throw new NotFoundException('API key not found');
    }

    await this.apiKeyRepository.remove(apiKey);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'DEVELOPER_API_KEY_DELETED',
      resourceType: 'developer_api_key',
      resourceId: apiKeyId,
    });
  }

  async validateApiKey(keyHash: string): Promise<DeveloperApiKey | null> {
    const apiKey = await this.apiKeyRepository.findOne({
      where: { keyHash, status: ApiKeyStatus.ACTIVE },
      relations: ['organization', 'user'],
    });

    if (!apiKey) {
      return null;
    }

    if (apiKey.expiresAt && apiKey.expiresAt < new Date()) {
      apiKey.status = ApiKeyStatus.EXPIRED;
      await this.apiKeyRepository.save(apiKey);
      return null;
    }

    // Update usage stats
    apiKey.lastUsedAt = new Date();
    apiKey.requestCount++;
    await this.apiKeyRepository.save(apiKey);

    return apiKey;
  }

  // ==================== APPLICATION METHODS ====================

  generateClientCredentials(): { clientId: string; clientSecret: string; clientSecretHash: string } {
    const clientId = `app_${crypto.randomBytes(16).toString('hex')}`;
    const clientSecret = `sec_${crypto.randomBytes(32).toString('hex')}`;
    const clientSecretHash = crypto.createHash('sha256').update(clientSecret).digest('hex');
    return { clientId, clientSecret, clientSecretHash };
  }

  async createApplication(
    organizationId: string,
    userId: string,
    dto: {
      name: string;
      description?: string;
      type?: ApplicationType;
      redirectUris?: string[];
      allowedOrigins?: string[];
      grantTypes?: OAuthGrantType[];
      scopes?: string[];
      logoUrl?: string;
      websiteUrl?: string;
      privacyPolicyUrl?: string;
      termsOfServiceUrl?: string;
      metadata?: Record<string, any>;
    },
  ): Promise<{ application: DeveloperApplication; clientSecret: string }> {
    const organization = await this.organizationRepository.findOneByOrFail({ id: organizationId });
    const user = await this.userRepository.findOneByOrFail({ id: userId });

    const { clientId, clientSecret, clientSecretHash } = this.generateClientCredentials();

    const application = this.applicationRepository.create({
      ...dto,
      organization,
      createdBy: user,
      updatedBy: user,
      clientId,
      clientSecretHash,
      type: dto.type || ApplicationType.WEB,
      status: ApplicationStatus.PENDING,
      redirectUris: dto.redirectUris || [],
      allowedOrigins: dto.allowedOrigins || [],
      grantTypes: dto.grantTypes || [OAuthGrantType.AUTHORIZATION_CODE],
      scopes: dto.scopes || ['read'],
    });

    const savedApplication = await this.applicationRepository.save(application);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'DEVELOPER_APPLICATION_CREATED',
      resourceType: 'developer_application',
      resourceId: savedApplication.id,
      metadata: { name: savedApplication.name, type: savedApplication.type },
    });

    this.eventEmitter.emit('developer.application.created', { applicationId: savedApplication.id, organizationId });

    return { application: savedApplication, clientSecret };
  }

  async getApplication(organizationId: string, applicationId: string): Promise<DeveloperApplication> {
    const application = await this.applicationRepository.findOne({
      where: { id: applicationId, organizationId },
      relations: ['organization', 'user', 'createdBy', 'updatedBy'],
    });

    if (!application) {
      throw new NotFoundException('Application not found');
    }

    return application;
  }

  async getApplications(organizationId: string, query: {
    search?: string;
    status?: ApplicationStatus;
    type?: ApplicationType;
    userId?: string;
    page?: number;
    limit?: number;
    sortBy?: string;
    sortOrder?: 'ASC' | 'DESC';
  }): Promise<{ data: DeveloperApplication[]; total: number }> {
    const qb = this.applicationRepository
      .createQueryBuilder('app')
      .leftJoinAndSelect('app.organization', 'organization')
      .leftJoinAndSelect('app.user', 'user')
      .leftJoinAndSelect('app.createdBy', 'createdBy')
      .leftJoinAndSelect('app.updatedBy', 'updatedBy')
      .where('app.organizationId = :organizationId', { organizationId });

    if (query.search) {
      qb.andWhere('(app.name ILIKE :search OR app.description ILIKE :search)', {
        search: `%${query.search}%`,
      });
    }

    if (query.status) {
      qb.andWhere('app.status = :status', { status: query.status });
    }

    if (query.type) {
      qb.andWhere('app.type = :type', { type: query.type });
    }

    if (query.userId) {
      qb.andWhere('app.userId = :userId', { userId: query.userId });
    }

    const total = await qb.getCount();

    qb.orderBy(`app.${query.sortBy || 'createdAt'}`, query.sortOrder || 'DESC')
      .skip((query.page - 1) * query.limit)
      .take(query.limit);

    const data = await qb.getMany();

    return { data, total };
  }

  async updateApplication(
    organizationId: string,
    userId: string,
    applicationId: string,
    dto: Partial<{
      name: string;
      description: string;
      redirectUris: string[];
      allowedOrigins: string[];
      grantTypes: OAuthGrantType[];
      scopes: string[];
      logoUrl: string;
      websiteUrl: string;
      privacyPolicyUrl: string;
      termsOfServiceUrl: string;
      metadata: Record<string, any>;
    }>,
  ): Promise<DeveloperApplication> {
    const application = await this.applicationRepository.findOne({
      where: { id: applicationId, organizationId },
    });

    if (!application) {
      throw new NotFoundException('Application not found');
    }

    const user = await this.userRepository.findOneByOrFail({ id: userId });
    Object.assign(application, dto, { updatedBy: user });

    const savedApplication = await this.applicationRepository.save(application);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'DEVELOPER_APPLICATION_UPDATED',
      resourceType: 'developer_application',
      resourceId: applicationId,
      metadata: { changes: Object.keys(dto) },
    });

    return savedApplication;
  }

  async approveApplication(
    organizationId: string,
    userId: string,
    applicationId: string,
  ): Promise<DeveloperApplication> {
    const application = await this.applicationRepository.findOne({
      where: { id: applicationId, organizationId },
    });

    if (!application) {
      throw new NotFoundException('Application not found');
    }

    const user = await this.userRepository.findOneByOrFail({ id: userId });
    application.status = ApplicationStatus.APPROVED;
    application.approvedAt = new Date();
    application.approvedById = userId;

    const savedApplication = await this.applicationRepository.save(application);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'DEVELOPER_APPLICATION_APPROVED',
      resourceType: 'developer_application',
      resourceId: applicationId,
    });

    this.eventEmitter.emit('developer.application.approved', { applicationId, organizationId });

    return savedApplication;
  }

  async rejectApplication(
    organizationId: string,
    userId: string,
    applicationId: string,
    reason: string,
  ): Promise<DeveloperApplication> {
    const application = await this.applicationRepository.findOne({
      where: { id: applicationId, organizationId },
    });

    if (!application) {
      throw new NotFoundException('Application not found');
    }

    application.status = ApplicationStatus.REJECTED;
    application.rejectionReason = reason;

    const savedApplication = await this.applicationRepository.save(application);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'DEVELOPER_APPLICATION_REJECTED',
      resourceType: 'developer_application',
      resourceId: applicationId,
      metadata: { reason },
    });

    return savedApplication;
  }

  async suspendApplication(
    organizationId: string,
    userId: string,
    applicationId: string,
  ): Promise<DeveloperApplication> {
    const application = await this.applicationRepository.findOne({
      where: { id: applicationId, organizationId },
    });

    if (!application) {
      throw new NotFoundException('Application not found');
    }

    application.status = ApplicationStatus.SUSPENDED;

    const savedApplication = await this.applicationRepository.save(application);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'DEVELOPER_APPLICATION_SUSPENDED',
      resourceType: 'developer_application',
      resourceId: applicationId,
    });

    return savedApplication;
  }

  async deleteApplication(organizationId: string, userId: string, applicationId: string): Promise<void> {
    const application = await this.applicationRepository.findOne({
      where: { id: applicationId, organizationId },
    });

    if (!application) {
      throw new NotFoundException('Application not found');
    }

    await this.applicationRepository.remove(application);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'DEVELOPER_APPLICATION_DELETED',
      resourceType: 'developer_application',
      resourceId: applicationId,
    });
  }

  async validateApplication(clientId: string, clientSecret: string): Promise<DeveloperApplication | null> {
    const application = await this.applicationRepository.findOne({
      where: { clientId, status: ApplicationStatus.APPROVED },
      relations: ['organization', 'user'],
    });

    if (!application) {
      return null;
    }

    const clientSecretHash = crypto.createHash('sha256').update(clientSecret).digest('hex');
    if (application.clientSecretHash !== clientSecretHash) {
      return null;
    }

    // Update usage stats
    application.requestCount++;
    await this.applicationRepository.save(application);

    return application;
  }
}