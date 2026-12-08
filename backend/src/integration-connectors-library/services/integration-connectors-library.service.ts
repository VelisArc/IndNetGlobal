import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, IsNull, Not, DeepPartial, FindOptionsWhere, FindOptionsOrder } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import { v4 as uuidv4 } from 'uuid';

import {
  Connector,
  ConnectorVersion,
  ConnectorTemplate,
  ConnectorExecution,
  ConnectorExecutionStep,
  ConnectorCredential,
  CredentialRotationHistory,
  ConnectorMarketplaceListing,
  ConnectorInstallation,
  ConnectorReview,
  ConnectorType,
  ConnectorCategory,
  ConnectorStatus,
  ExecutionStatus,
  AuthType,
} from '../entities';

@Injectable()
export class IntegrationConnectorsLibraryService {
  private readonly logger = new Logger(IntegrationConnectorsLibraryService.name);

  constructor(
    @InjectRepository(Connector)
    private readonly connectorRepo: Repository<Connector>,
    @InjectRepository(ConnectorVersion)
    private readonly connectorVersionRepo: Repository<ConnectorVersion>,
    @InjectRepository(ConnectorTemplate)
    private readonly connectorTemplateRepo: Repository<ConnectorTemplate>,
    @InjectRepository(ConnectorExecution)
    private readonly connectorExecutionRepo: Repository<ConnectorExecution>,
    @InjectRepository(ConnectorExecutionStep)
    private readonly connectorExecutionStepRepo: Repository<ConnectorExecutionStep>,
    @InjectRepository(ConnectorCredential)
    private readonly connectorCredentialRepo: Repository<ConnectorCredential>,
    @InjectRepository(CredentialRotationHistory)
    private readonly credentialRotationHistoryRepo: Repository<CredentialRotationHistory>,
    @InjectRepository(ConnectorMarketplaceListing)
    private readonly connectorMarketplaceListingRepo: Repository<ConnectorMarketplaceListing>,
    @InjectRepository(ConnectorInstallation)
    private readonly connectorInstallationRepo: Repository<ConnectorInstallation>,
    @InjectRepository(ConnectorReview)
    private readonly connectorReviewRepo: Repository<ConnectorReview>,
    private readonly eventEmitter: EventEmitter2,
    private readonly httpService: HttpService,
  ) {}

  // ============================================================
  // Connectors
  // ============================================================

  async createConnector(
    organizationId: string,
    createdBy: string,
    data: Partial<Connector>,
  ): Promise<Connector> {
    const connector = this.connectorRepo.create({
      ...data,
      organizationId,
      createdBy,
      status: data.status || ConnectorStatus.DRAFT,
    });
    return this.connectorRepo.save(connector);
  }

  async findConnector(id: string, organizationId: string): Promise<Connector> {
    const connector = await this.connectorRepo.findOne({
      where: { id, organizationId },
    });
    if (!connector) {
      throw new NotFoundException(`Connector ${id} not found`);
    }
    return connector;
  }

  async listConnectors(
    organizationId: string,
    filters: { 
      type?: ConnectorType; 
      category?: ConnectorCategory; 
      status?: ConnectorStatus; 
      page?: number; 
      limit?: number 
    } = {},
  ): Promise<{ data: Connector[]; total: number }> {
    const query = this.connectorRepo.createQueryBuilder('connector')
      .where('connector.organizationId = :organizationId', { organizationId });

    if (filters.type) {
      query.andWhere('connector.type = :type', { type: filters.type });
    }
    if (filters.category) {
      query.andWhere('connector.category = :category', { category: filters.category });
    }
    if (filters.status) {
      query.andWhere('connector.status = :status', { status: filters.status });
    }

    const page = filters.page || 1;
    const limit = filters.limit || 25;

    query.orderBy('connector.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }

  async updateConnector(
    id: string,
    organizationId: string,
    data: Partial<Connector>,
  ): Promise<Connector> {
    const connector = await this.findConnector(id, organizationId);
    Object.assign(connector, data);
    return this.connectorRepo.save(connector);
  }

  async deleteConnector(id: string, organizationId: string): Promise<void> {
    const connector = await this.findConnector(id, organizationId);
    connector.status = ConnectorStatus.ARCHIVED;
    await this.connectorRepo.save(connector);
  }

  // ============================================================
  // Connector Templates
  // ============================================================

  async createConnectorTemplate(
    organizationId: string,
    createdBy: string,
    data: Partial<ConnectorTemplate>,
  ): Promise<ConnectorTemplate> {
    const template = this.connectorTemplateRepo.create({
      ...data,
      organizationId,
      authorId: createdBy,
    });
    return this.connectorTemplateRepo.save(template);
  }

  async findConnectorTemplate(id: string, organizationId: string): Promise<ConnectorTemplate> {
    const template = await this.connectorTemplateRepo.findOne({
      where: { id, organizationId },
    });
    if (!template) {
      throw new NotFoundException(`Connector template ${id} not found`);
    }
    return template;
  }

  async listConnectorTemplates(
    organizationId: string,
    filters: { type?: ConnectorType; category?: ConnectorCategory; page?: number; limit?: number } = {},
  ): Promise<{ data: ConnectorTemplate[]; total: number }> {
    const query = this.connectorTemplateRepo.createQueryBuilder('template')
      .where('template.organizationId = :organizationId', { organizationId });

    if (filters.type) {
      query.andWhere('template.type = :type', { type: filters.type });
    }
    if (filters.category) {
      query.andWhere('template.category = :category', { category: filters.category });
    }

    const page = filters.page || 1;
    const limit = filters.limit || 25;

    query.orderBy('template.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }

  // ============================================================
  // Connector Credentials
  // ============================================================

  async createConnectorCredential(
    organizationId: string,
    connectorId: string,
    createdBy: string,
    data: Partial<ConnectorCredential>,
  ): Promise<ConnectorCredential> {
    const credential = this.connectorCredentialRepo.create({
      ...data,
      organizationId,
      connectorId,
      createdBy,
    });
    return this.connectorCredentialRepo.save(credential);
  }

  async findConnectorCredential(id: string, organizationId: string): Promise<ConnectorCredential> {
    const credential = await this.connectorCredentialRepo.findOne({
      where: { id, organizationId },
    });
    if (!credential) {
      throw new NotFoundException(`Connector credential ${id} not found`);
    }
    return credential;
  }

  async listConnectorCredentials(
    organizationId: string,
    filters: { connectorId?: string; page?: number; limit?: number } = {},
  ): Promise<{ data: ConnectorCredential[]; total: number }> {
    const query = this.connectorCredentialRepo.createQueryBuilder('credential')
      .where('credential.organizationId = :organizationId', { organizationId });

    if (filters.connectorId) {
      query.andWhere('credential.connectorId = :connectorId', { connectorId: filters.connectorId });
    }

    const page = filters.page || 1;
    const limit = filters.limit || 25;

    query.orderBy('credential.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }

  // ============================================================
  // Connector Executions
  // ============================================================

  async createConnectorExecution(
    organizationId: string,
    connectorId: string,
    triggeredBy: string,
    data: Partial<ConnectorExecution>,
  ): Promise<ConnectorExecution> {
    const execution = this.connectorExecutionRepo.create({
      ...data,
      organizationId,
      connectorId,
      triggeredBy,
      status: ExecutionStatus.PENDING,
    });
    return this.connectorExecutionRepo.save(execution);
  }

  async findConnectorExecution(id: string, organizationId: string): Promise<ConnectorExecution> {
    const execution = await this.connectorExecutionRepo.findOne({
      where: { id, organizationId },
    });
    if (!execution) {
      throw new NotFoundException(`Connector execution ${id} not found`);
    }
    return execution;
  }

  async listConnectorExecutions(
    organizationId: string,
    filters: { connectorId?: string; status?: string; page?: number; limit?: number } = {},
  ): Promise<{ data: ConnectorExecution[]; total: number }> {
    const query = this.connectorExecutionRepo.createQueryBuilder('execution')
      .where('execution.organizationId = :organizationId', { organizationId });

    if (filters.connectorId) {
      query.andWhere('execution.connectorId = :connectorId', { connectorId: filters.connectorId });
    }
    if (filters.status) {
      query.andWhere('execution.status = :status', { status: filters.status });
    }

    const page = filters.page || 1;
    const limit = filters.limit || 25;

    query.orderBy('execution.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }

  // ============================================================
  // Marketplace
  // ============================================================

  async createMarketplaceListing(
    organizationId: string,
    createdBy: string,
    data: Partial<ConnectorMarketplaceListing>,
  ): Promise<ConnectorMarketplaceListing> {
    const listing = this.connectorMarketplaceListingRepo.create({
      ...data,
      organizationId,
      authorId: createdBy,
    });
    return this.connectorMarketplaceListingRepo.save(listing);
  }

  async findMarketplaceListing(id: string): Promise<ConnectorMarketplaceListing> {
    const listing = await this.connectorMarketplaceListingRepo.findOne({
      where: { id },
    });
    if (!listing) {
      throw new NotFoundException(`Marketplace listing ${id} not found`);
    }
    return listing;
  }

  async listMarketplaceListings(
    filters: { type?: ConnectorType; category?: ConnectorCategory; page?: number; limit?: number } = {},
  ): Promise<{ data: ConnectorMarketplaceListing[]; total: number }> {
    const query = this.connectorMarketplaceListingRepo.createQueryBuilder('listing')
      .where('listing.isPublic = :isPublic', { isPublic: true });

    if (filters.type) {
      query.andWhere('listing.type = :type', { type: filters.type });
    }
    if (filters.category) {
      query.andWhere('listing.category = :category', { category: filters.category });
    }

    const page = filters.page || 1;
    const limit = filters.limit || 25;

    query.orderBy('listing.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }

  async installConnector(
    listingId: string,
    organizationId: string,
    installedBy: string,
    config: Record<string, any>,
  ): Promise<ConnectorInstallation> {
    const listing = await this.findMarketplaceListing(listingId);
    const installation = this.connectorInstallationRepo.create({
      listingId,
      organizationId,
      installerId: installedBy,
      installationConfig: config,
      status: 'installed',
    });
    return this.connectorInstallationRepo.save(installation);
  }

  // ============================================================
  // Scheduled Jobs
  // ============================================================

  @Cron('*/15 * * * *')
  async checkConnectorHealth(): Promise<void> {
    this.logger.debug('Checking connector health...');
    // Implementation for checking connector health
  }

  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  async rotateCredentials(): Promise<void> {
    this.logger.debug('Rotating expiring credentials...');
    // Implementation for credential rotation
  }
}