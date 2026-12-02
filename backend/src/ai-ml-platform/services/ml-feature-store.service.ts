import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Logger,
  Inject,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import {
  MLFeatureGroup,
  MLFeature,
  MLFeatureValue,
  MLFeatureServingEndpoint,
  FeatureType,
  FeatureStatus,
  FeatureSourceType,
} from '../entities/ml-feature-store.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

@Injectable()
export class MLFeatureStoreService {
  private readonly logger = new Logger(MLFeatureStoreService.name);

  constructor(
    @InjectRepository(MLFeatureGroup)
    private readonly featureGroupRepo: Repository<MLFeatureGroup>,
    @InjectRepository(MLFeature)
    private readonly featureRepo: Repository<MLFeature>,
    @InjectRepository(MLFeatureValue)
    private readonly featureValueRepo: Repository<MLFeatureValue>,
    @InjectRepository(MLFeatureServingEndpoint)
    private readonly endpointRepo: Repository<MLFeatureServingEndpoint>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
  ) {}

  // ==================== Feature Groups ====================

  async createFeatureGroup(
    organizationId: string,
    userId: string,
    createDto: {
      name: string;
      description?: string;
      entityType: string;
      entityKeys?: string[];
      offlineStoreConfig?: Record<string, any>;
      onlineStoreConfig?: Record<string, any>;
      tags?: string[];
      metadata?: Record<string, any>;
    },
  ): Promise<MLFeatureGroup> {
    const org = await this.orgRepo.findOne({ where: { id: organizationId } });
    if (!org) {
      throw new NotFoundException('Organization not found');
    }

    const groupId = `${organizationId}-${Date.now()}`;

    const featureGroup = this.featureGroupRepo.create({
      ...createDto,
      organizationId,
      groupId,
      ownerId: userId,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    return this.featureGroupRepo.save(featureGroup);
  }

  async listFeatureGroups(
    organizationId: string,
    filters: {
      status?: FeatureStatus;
      entityType?: string;
      search?: string;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{ data: MLFeatureGroup[]; total: number }> {
    const query = this.featureGroupRepo
      .createQueryBuilder('fg')
      .where('fg.organizationId = :organizationId', { organizationId });

    if (filters.status) {
      query.andWhere('fg.status = :status', { status: filters.status });
    }
    if (filters.entityType) {
      query.andWhere('fg.entityType = :entityType', { entityType: filters.entityType });
    }
    if (filters.search) {
      query.andWhere('fg.name ILIKE :search', { search: `%${filters.search}%` });
    }

    query.orderBy('fg.createdAt', 'DESC');

    const page = filters.page || 1;
    const limit = filters.limit || 20;
    query.skip((page - 1) * limit).take(limit);

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }

  async findFeatureGroupById(
    organizationId: string,
    groupId: string,
  ): Promise<MLFeatureGroup> {
    const group = await this.featureGroupRepo.findOne({
      where: { id: groupId, organizationId },
    });

    if (!group) {
      throw new NotFoundException('Feature group not found');
    }
    return group;
  }

  async updateFeatureGroup(
    organizationId: string,
    groupId: string,
    updateDto: Partial<MLFeatureGroup>,
  ): Promise<MLFeatureGroup> {
    const group = await this.findFeatureGroupById(organizationId, groupId);
    Object.assign(group, updateDto, { updatedAt: new Date() });
    return this.featureGroupRepo.save(group);
  }

  async deleteFeatureGroup(
    organizationId: string,
    groupId: string,
  ): Promise<void> {
    const group = await this.findFeatureGroupById(organizationId, groupId);

    // Delete all features and values in the group
    await this.featureValueRepo.delete({ featureGroupId: groupId });
    await this.featureRepo.delete({ featureGroupId: groupId });

    await this.featureGroupRepo.remove(group);
  }

  // ==================== Features ====================

  async createFeature(
    organizationId: string,
    userId: string,
    createDto: {
      featureGroupId: string;
      name: string;
      description?: string;
      type: FeatureType;
      sourceType: FeatureSourceType;
      entityType: string;
      schema?: Record<string, any>;
      transformationLogic?: Record<string, any>;
      sqlDefinition?: string;
      pythonDefinition?: Record<string, any>;
      validationRules?: Record<string, any>;
      driftDetectionConfig?: Record<string, any>;
      tags?: string[];
      metadata?: Record<string, any>;
    },
  ): Promise<MLFeature> {
    // Verify feature group exists and belongs to organization
    const group = await this.featureGroupRepo.findOne({
      where: { id: createDto.featureGroupId, organizationId },
    });
    if (!group) {
      throw new NotFoundException('Feature group not found');
    }

    const featureId = `${createDto.featureGroupId}-${createDto.name}-${Date.now()}`.replace(
      /[^a-zA-Z0-9_-]/g,
      '_',
    );

    const feature = this.featureRepo.create({
      ...createDto,
      organizationId,
      featureId,
      createdById: userId,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    return this.featureRepo.save(feature);
  }

  async listFeatures(
    organizationId: string,
    filters: {
      featureGroupId?: string;
      entityType?: string;
      status?: FeatureStatus;
      type?: FeatureType;
      sourceType?: FeatureSourceType;
      search?: string;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{ data: MLFeature[]; total: number }> {
    const query = this.featureRepo
      .createQueryBuilder('feature')
      .where('feature.organizationId = :organizationId', { organizationId });

    if (filters.featureGroupId) {
      query.andWhere('feature.featureGroupId = :featureGroupId', {
        featureGroupId: filters.featureGroupId,
      });
    }
    if (filters.entityType) {
      query.andWhere('feature.entityType = :entityType', { entityType: filters.entityType });
    }
    if (filters.status) {
      query.andWhere('feature.status = :status', { status: filters.status });
    }
    if (filters.type) {
      query.andWhere('feature.type = :type', { type: filters.type });
    }
    if (filters.sourceType) {
      query.andWhere('feature.sourceType = :sourceType', { sourceType: filters.sourceType });
    }
    if (filters.search) {
      query.andWhere(
        '(feature.name ILIKE :search OR feature.description ILIKE :search)',
        { search: `%${filters.search}%` },
      );
    }

    query.orderBy('feature.createdAt', 'DESC');

    const page = filters.page || 1;
    const limit = filters.limit || 50;
    query.skip((page - 1) * limit).take(limit);

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }

  async findFeatureById(
    organizationId: string,
    featureId: string,
  ): Promise<MLFeature> {
    const feature = await this.featureRepo.findOne({
      where: { id: featureId, organizationId },
    });

    if (!feature) {
      throw new NotFoundException('Feature not found');
    }
    return feature;
  }

  async updateFeature(
    organizationId: string,
    featureId: string,
    updateDto: Partial<MLFeature>,
  ): Promise<MLFeature> {
    const feature = await this.findFeatureById(organizationId, featureId);
    Object.assign(feature, updateDto, { updatedAt: new Date() });
    return this.featureRepo.save(feature);
  }

  async deleteFeature(organizationId: string, featureId: string): Promise<void> {
    const feature = await this.findFeatureById(organizationId, featureId);

    // Delete all values for this feature
    await this.featureValueRepo.delete({ featureId });

    await this.featureRepo.remove(feature);
  }

  // ==================== Feature Values ====================

  async upsertFeatureValues(
    organizationId: string,
    featureGroupId: string,
    values: Array<{
      entityId: string;
      timestamp: Date;
      value: Record<string, any>;
    }>,
  ): Promise<MLFeatureValue[]> {
    // Verify feature group belongs to organization
    const group = await this.featureGroupRepo.findOne({
      where: { id: featureGroupId, organizationId },
    });
    if (!group) {
      throw new NotFoundException('Feature group not found');
    }

    const result: MLFeatureValue[] = [];

    // Get all features in this group
    const features = await this.featureRepo.find({
      where: { featureGroupId, organizationId },
    });

    for (const value of values) {
      // Find matching feature by name or use first
      const feature = features.find((f) => f.name === value.entityId) || features[0];
      if (!feature) continue;

      const featureValue = this.featureValueRepo.create({
        featureGroupId,
        featureId: feature.id,
        entityId: value.entityId,
        eventTimestamp: value.timestamp,
        value: value.value,
        isLatest: true,
        createdAt: new Date(),
      });

      // Mark previous values as not latest
      await this.featureValueRepo.update(
        { featureGroupId, entityId: value.entityId, isLatest: true },
        { isLatest: false },
      );

      await this.featureValueRepo.save(featureValue);
      result.push(featureValue);
    }

    return result;
  }

  async getFeatureValues(
    organizationId: string,
    featureGroupId?: string,
    options?: {
      entityIds?: string[];
      entityType?: string;
      timestampBefore?: Date;
      timestampAfter?: Date;
      latestOnly?: boolean;
    },
  ): Promise<Record<string, any>> {
    let query = this.featureValueRepo
      .createQueryBuilder('fv')
      .where('fv.organizationId = :organizationId', { organizationId });

    if (featureGroupId) {
      query.andWhere('fv.featureGroupId = :featureGroupId', { featureGroupId });
    }
    if (options?.entityIds) {
      query.andWhere('fv.entityId IN (:...entityIds)', { entityIds: options.entityIds });
    }
    if (options?.timestampBefore) {
      query.andWhere('fv.eventTimestamp <= :timestampBefore', {
        timestampBefore: options.timestampBefore,
      });
    }
    if (options?.timestampAfter) {
      query.andWhere('fv.eventTimestamp >= :timestampAfter', {
        timestampAfter: options.timestampAfter,
      });
    }
    if (options?.latestOnly !== false) {
      query.andWhere('fv.isLatest = :isLatest', { isLatest: true });
    }

    const values = await query.getRawMany();

    const result: Record<string, any> = {};
    for (const raw of values) {
      const entityId = raw.entityId;
      if (!result[entityId]) {
        result[entityId] = {};
      }

      // Get feature details
      const feature = await this.featureRepo.findOne({
        where: { id: raw.featureId },
      });

      if (feature) {
        const parsedValue = typeof raw.value === 'string' ? JSON.parse(raw.value) : raw.value;
        result[entityId][feature.name] = parsedValue;
      }
    }

    return result;
  }

  // ==================== Feature Serving Endpoints ====================

  async createServingEndpoint(
    organizationId: string,
    createDto: {
      featureGroupId: string;
      endpointUrl: string;
      isHealthy?: boolean;
      tags?: string[];
    },
  ): Promise<MLFeatureServingEndpoint> {
    const group = await this.featureGroupRepo.findOne({
      where: { id: createDto.featureGroupId, organizationId },
    });
    if (!group) {
      throw new NotFoundException('Feature group not found');
    }

    const endpoint = this.endpointRepo.create({
      organizationId,
      endpointUrl: createDto.endpointUrl,
      isHealthy: createDto.isHealthy ?? true,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    return this.endpointRepo.save(endpoint);
  }

  async listServingEndpoints(
    organizationId: string,
    filters?: { isHealthy?: boolean },
  ): Promise<MLFeatureServingEndpoint[]> {
    let query = this.endpointRepo.createQueryBuilder('endpoint');

    query = query.where('endpoint.organizationId = :organizationId', { organizationId });

    if (filters?.isHealthy !== undefined) {
      query.andWhere('endpoint.isHealthy = :isHealthy', {
        isHealthy: filters.isHealthy,
      });
    }

    return query.orderBy('endpoint.createdAt', 'DESC').getMany();
  }

  async healthCheckEndpoint(
    organizationId: string,
    endpointId: string,
  ): Promise<{ healthy: boolean; responseTimeMs?: number; error?: string }> {
    const endpoint = await this.endpointRepo.findOne({
      where: { id: endpointId, organizationId },
    });

    if (!endpoint) {
      throw new NotFoundException('Endpoint not found');
    }

    const startTime = Date.now();

    try {
      // In a real implementation, this would make an HTTP request
      // For now, we'll simulate a health check
      const healthy = true;
      const responseTimeMs = Date.now() - startTime;

      endpoint.isHealthy = healthy;
      endpoint.lastHealthCheck = new Date();
      endpoint.responseTimeMs = responseTimeMs;
      endpoint.requestCount = (endpoint.requestCount || 0) + 1;

      await this.endpointRepo.save(endpoint);

      return { healthy, responseTimeMs };
    } catch (error) {
      endpoint.isHealthy = false;
      endpoint.lastHealthCheck = new Date();
      endpoint.errorCount = (endpoint.errorCount || 0) + 1;
      endpoint.errorMessage = (error as Error).message;

      await this.endpointRepo.save(endpoint);

      return {
        healthy: false,
        error: (error as Error).message,
      };
    }
  }
}