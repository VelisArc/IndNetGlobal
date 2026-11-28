import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
  ServiceUnavailableException,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, In, Between, Like, ILike, Brackets } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ConfigService } from '@nestjs/config';

import {
  NotificationTemplateEntity,
  TemplateEngine,
  TemplateType,
  NotificationChannel,
} from '../entities/notification-hub.entity';
import {
  NotificationTemplateVersionEntity,
} from '../entities/notification-hub.entity';
import {
  NotificationCampaignEntity,
  CampaignStatus,
} from '../entities/notification-hub.entity';
import {
  NotificationDispatchEntity,
  NotificationStatus,
} from '../entities/notification-hub.entity';
import {
  NotificationEventEntity,
} from '../entities/notification-hub.entity';
import {
  NotificationSegmentEntity,
  SegmentType,
} from '../entities/notification-hub.entity';
import {
  CampaignAnalyticsEntity,
} from '../entities/notification-hub.entity';
import {
  NotificationPreferenceEntity,
} from '../entities/notification-hub.entity';
import {
  NotificationSuppressionEntity,
} from '../entities/notification-hub.entity';
import {
  NotificationProviderEntity,
} from '../entities/notification-hub.entity';
import {
  NotificationWebhookEntity,
} from '../entities/notification-hub.entity';

import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { AuditService } from '../../audit/audit.service';
import { CacheService } from '../../cache/cache.service';
import { AiMlService } from '../../ai-ml/ai-ml.service';
import { EncryptionService } from '../../utils/encryption.service';
import { Resend } from 'resend';
import * as Handlebars from 'handlebars';

interface RenderedTemplate {
  subject: string;
  content: string;
  textContent?: string;
}

interface SendOptions {
  channel: NotificationChannel;
  recipient: {
    id: string;
    email?: string;
    phone?: string;
    pushToken?: string;
    webhookUrl?: string;
    preferences?: Record<string, any>;
  };
  template: NotificationTemplateEntity;
  variables: Record<string, any>;
  channelConfig?: Record<string, any>;
  tracking?: {
    openTracking: boolean;
    clickTracking: boolean;
    customParams?: Record<string, string>;
  };
}

@Injectable()
export class NotificationHubService {
  private readonly logger = new Logger(NotificationHubService.name);
  private readonly activeCampaignRuns = new Set<string>();
  private readonly pendingCampaignRuns = new Set<string>();

  constructor(
    @InjectRepository(NotificationTemplateEntity)
    private readonly templateRepository: Repository<NotificationTemplateEntity>,
    @InjectRepository(NotificationTemplateVersionEntity)
    private readonly templateVersionRepository: Repository<NotificationTemplateVersionEntity>,
    @InjectRepository(NotificationCampaignEntity)
    private readonly campaignRepository: Repository<NotificationCampaignEntity>,
    @InjectRepository(NotificationDispatchEntity)
    private readonly dispatchRepository: Repository<NotificationDispatchEntity>,
    @InjectRepository(NotificationEventEntity)
    private readonly eventRepository: Repository<NotificationEventEntity>,
    @InjectRepository(NotificationSegmentEntity)
    private readonly segmentRepository: Repository<NotificationSegmentEntity>,
    @InjectRepository(CampaignAnalyticsEntity)
    private readonly analyticsRepository: Repository<CampaignAnalyticsEntity>,
    @InjectRepository(NotificationPreferenceEntity)
    private readonly preferenceRepository: Repository<NotificationPreferenceEntity>,
    @InjectRepository(NotificationSuppressionEntity)
    private readonly suppressionRepository: Repository<NotificationSuppressionEntity>,
    @InjectRepository(NotificationProviderEntity)
    private readonly providerRepository: Repository<NotificationProviderEntity>,
    @InjectRepository(NotificationWebhookEntity)
    private readonly webhookRepository: Repository<NotificationWebhookEntity>,
    @InjectRepository(Organization)
    private readonly organizationRepository: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly dataSource: DataSource,
    private readonly eventEmitter: EventEmitter2,
    private readonly configService: ConfigService,
    private readonly auditService: AuditService,
    private readonly cacheService: CacheService,
    @Inject(forwardRef(() => AiMlService))
    private readonly aiMlService: AiMlService,
    private readonly encryptionService: EncryptionService,
  ) {}

  // ==================== TEMPLATE METHODS ====================

  async createTemplate(
    organizationId: string,
    userId: string,
    data: {
      key: string;
      name: string;
      description?: string;
      channel: NotificationChannel;
      type?: TemplateType;
      engine?: TemplateEngine;
      subject?: string;
      content: string;
      textContent?: string;
      variablesSchema?: any;
      sampleData?: Record<string, any>;
      channelConfig?: Record<string, any>;
      metadata?: Record<string, any>;
    },
  ): Promise<NotificationTemplateEntity> {
    const engine = data.engine || TemplateEngine.HANDLEBARS;
    if (![TemplateEngine.HANDLEBARS, TemplateEngine.PLAIN_TEXT].includes(engine)) {
      throw new BadRequestException(`Template engine '${engine}' is not configured on this server`);
    }
    const organization = await this.organizationRepository.findOneByOrFail({ id: organizationId });
    const user = await this.userRepository.findOneByOrFail({ id: userId, organization_id: organizationId });

    const existing = await this.templateRepository.findOne({
      where: { organizationId, key: data.key },
    });
    if (existing) {
      throw new BadRequestException(`Template with key '${data.key}' already exists`);
    }

    const template = this.templateRepository.create({
      ...data,
      organization,
      createdBy: user,
      updatedBy: user,
      type: data.type || TemplateType.TRANSACTIONAL,
      engine,
      isActive: true,
    });

    const savedTemplate = await this.templateRepository.save(template);

    // Create initial version
    await this.createTemplateVersion(savedTemplate.id, userId, {
      subject: data.subject,
      content: data.content,
      textContent: data.textContent,
      variablesSchema: data.variablesSchema,
      changelog: 'Initial version',
    });

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'NOTIFICATION_TEMPLATE_CREATED',
      resourceType: 'notification_template',
      resourceId: savedTemplate.id,
      metadata: { key: savedTemplate.key, channel: savedTemplate.channel },
    });

    this.eventEmitter.emit('notification.template.created', { template: savedTemplate, userId });

    return savedTemplate;
  }

  async getTemplate(organizationId: string, templateId: string): Promise<NotificationTemplateEntity> {
    const template = await this.templateRepository.findOne({
      where: { id: templateId, organizationId },
      relations: ['organization', 'createdBy', 'updatedBy'],
    });

    if (!template) {
      throw new NotFoundException('Template not found');
    }

    return template;
  }

  async getTemplates(organizationId: string, query: {
    channel?: NotificationChannel;
    type?: TemplateType;
    search?: string;
    isActive?: boolean;
    page?: number;
    limit?: number;
  }): Promise<{ data: NotificationTemplateEntity[]; total: number }> {
    const qb = this.templateRepository
      .createQueryBuilder('template')
      .leftJoinAndSelect('template.organization', 'organization')
      .where('template.organizationId = :organizationId', { organizationId });

    if (query.channel) {
      qb.andWhere('template.channel = :channel', { channel: query.channel });
    }

    if (query.type) {
      qb.andWhere('template.type = :type', { type: query.type });
    }

    if (query.search) {
      qb.andWhere('(template.name ILIKE :search OR template.key ILIKE :search OR template.description ILIKE :search)', {
        search: `%${query.search}%`,
      });
    }

    if (query.isActive !== undefined) {
      qb.andWhere('template.isActive = :isActive', { isActive: query.isActive });
    }

    const total = await qb.getCount();

    qb.orderBy('template.createdAt', 'DESC')
      .skip((query.page - 1) * query.limit)
      .take(query.limit);

    const data = await qb.getMany();

    return { data, total };
  }

  async updateTemplate(
    organizationId: string,
    userId: string,
    templateId: string,
    data: Partial<Pick<NotificationTemplateEntity, 'name' | 'description' | 'subject' | 'content' | 'textContent' | 'variablesSchema' | 'sampleData' | 'channelConfig' | 'metadata' | 'isActive'>>,
  ): Promise<NotificationTemplateEntity> {
    const template = await this.getTemplate(organizationId, templateId);
    const user = await this.userRepository.findOneByOrFail({ id: userId, organization_id: organizationId });

    const hasContentChanges = data.subject !== undefined || data.content !== undefined || data.textContent !== undefined;

    Object.assign(template, data, { updatedBy: user });
    const savedTemplate = await this.templateRepository.save(template);

    // Create version if content changed
    if (hasContentChanges) {
      await this.createTemplateVersion(templateId, userId, {
        subject: data.subject ?? template.subject,
        content: data.content ?? template.content,
        textContent: data.textContent ?? template.textContent,
        variablesSchema: data.variablesSchema ?? template.variablesSchema,
        changelog: `Updated: ${Object.keys(data).join(', ')}`,
      });
    }

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'NOTIFICATION_TEMPLATE_UPDATED',
      resourceType: 'notification_template',
      resourceId: templateId,
      metadata: { changes: Object.keys(data) },
    });

    return savedTemplate;
  }

  async renderTemplate(
    organizationId: string,
    templateId: string,
    variables: Record<string, any>,
  ): Promise<RenderedTemplate> {
    const template = await this.getTemplate(organizationId, templateId);

    // Validate variables against schema
    if (template.variablesSchema) {
      this.validateVariables(template.variablesSchema, variables);
    }

    // Merge with sample data for preview
    const mergedVariables = { ...template.sampleData, ...variables };

    const rendered = await this.render(template, mergedVariables);

    return rendered;
  }

  private async render(template: NotificationTemplateEntity, variables: Record<string, any>): Promise<RenderedTemplate> {
    switch (template.engine) {
      case TemplateEngine.HANDLEBARS:
        return this.renderHandlebars(template, variables);
      case TemplateEngine.MJML:
        return this.renderMjml(template, variables);
      case TemplateEngine.REACT_EMAIL:
        return this.renderReactEmail(template, variables);
      case TemplateEngine.PLAIN_TEXT:
        return this.renderPlainText(template, variables);
      default:
        return this.renderHandlebars(template, variables);
    }
  }

  private async renderHandlebars(template: NotificationTemplateEntity, variables: Record<string, any>): Promise<RenderedTemplate> {
    const subject = this.compileTemplate(template.subject || '', variables, true);
    const content = this.compileTemplate(template.content, variables, false);
    const textContent = template.textContent ? this.compileTemplate(template.textContent, variables, true) : this.stripHtml(content);

    return { subject, content, textContent };
  }

  private async renderMjml(_template: NotificationTemplateEntity, _variables: Record<string, any>): Promise<RenderedTemplate> {
    throw new BadRequestException('MJML templates are not enabled; use Handlebars or plain text');
  }

  private async renderReactEmail(_template: NotificationTemplateEntity, _variables: Record<string, any>): Promise<RenderedTemplate> {
    throw new BadRequestException('React Email templates are not enabled; use Handlebars or plain text');
  }

  private async renderPlainText(template: NotificationTemplateEntity, variables: Record<string, any>): Promise<RenderedTemplate> {
    const content = this.compileTemplate(template.content, variables, true);
    const subject = this.compileTemplate(template.subject || '', variables, true);

    return { subject, content, textContent: content };
  }

  private compileTemplate(source: string, variables: Record<string, any>, noEscape: boolean): string {
    try {
      return Handlebars.compile(source, {
        noEscape,
      })(variables, {
        allowProtoPropertiesByDefault: false,
        allowProtoMethodsByDefault: false,
      });
    } catch (error: any) {
      throw new BadRequestException(`Template rendering failed: ${error?.message || 'invalid template'}`);
    }
  }

  private stripHtml(html: string): string {
    return html.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
  }

  private validateVariables(schema: any, variables: Record<string, any>): void {
    if (schema.required) {
      for (const required of schema.required) {
        if (!(required in variables)) {
          throw new BadRequestException(`Required variable '${required}' is missing`);
        }
      }
    }
  }

  private async createTemplateVersion(
    templateId: string,
    userId: string,
    data: {
      subject?: string;
      content: string;
      textContent?: string;
      variablesSchema?: any;
      changelog?: string;
    },
  ): Promise<void> {
    const template = await this.templateRepository.findOneByOrFail({ id: templateId });
    const user = await this.userRepository.findOneByOrFail({ id: userId, organization_id: template.organizationId });

    const latestVersion = await this.templateVersionRepository.findOne({
      where: { templateId },
      order: { version: 'DESC' },
    });

    const version = (latestVersion?.version || 0) + 1;

    const templateVersion = this.templateVersionRepository.create({
      templateId,
      version,
      subject: data.subject || template.subject,
      content: data.content,
      textContent: data.textContent || template.textContent,
      variablesSchema: data.variablesSchema || template.variablesSchema,
      changelog: data.changelog,
      createdBy: user,
    });

    await this.templateVersionRepository.save(templateVersion);

    // Update template version
    template.version = version;
    await this.templateRepository.save(template);
  }

  // ==================== CAMPAIGN METHODS ====================

  async createCampaign(
    organizationId: string,
    userId: string,
    data: {
      key: string;
      name: string;
      description?: string;
      templateId: string;
      segmentId?: string;
      audience?: any;
      schedule?: any;
      throttling?: any;
      abTest?: any;
      tracking?: any;
      metadata?: Record<string, any>;
    },
  ): Promise<NotificationCampaignEntity> {
    const organization = await this.organizationRepository.findOneByOrFail({ id: organizationId });
    const user = await this.userRepository.findOneByOrFail({ id: userId, organization_id: organizationId });

    const template = await this.templateRepository.findOne({
      where: { id: data.templateId, organizationId },
    });
    if (!template) {
      throw new NotFoundException('Template not found');
    }

    const segmentId = data.segmentId || data.audience?.segmentId;
    if (segmentId) {
      const segment = await this.segmentRepository.findOne({
        where: { id: segmentId, organizationId },
      });
      if (!segment) {
        throw new NotFoundException('Segment not found');
      }
    }

    const campaign = this.campaignRepository.create({
      ...data,
      segmentId,
      organization,
      template,
      createdBy: user,
      updatedBy: user,
      status: CampaignStatus.DRAFT,
    });

    const savedCampaign = await this.campaignRepository.save(campaign);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'NOTIFICATION_CAMPAIGN_CREATED',
      resourceType: 'notification_campaign',
      resourceId: savedCampaign.id,
      metadata: { key: savedCampaign.key, templateId: data.templateId },
    });

    this.eventEmitter.emit('notification.campaign.created', { campaign: savedCampaign, userId });

    return savedCampaign;
  }

  async getCampaign(organizationId: string, campaignId: string): Promise<NotificationCampaignEntity> {
    const campaign = await this.campaignRepository.findOne({
      where: { id: campaignId, organizationId },
      relations: ['organization', 'template', 'createdBy', 'updatedBy'],
    });

    if (!campaign) {
      throw new NotFoundException('Campaign not found');
    }

    return campaign;
  }

  async getCampaigns(organizationId: string, query: {
    status?: CampaignStatus;
    type?: string;
    templateId?: string;
    segmentId?: string;
    search?: string;
    page?: number;
    limit?: number;
  }): Promise<{ data: NotificationCampaignEntity[]; total: number }> {
    const qb = this.campaignRepository
      .createQueryBuilder('campaign')
      .leftJoinAndSelect('campaign.template', 'template')
      .leftJoinAndSelect('campaign.organization', 'organization')
      .where('campaign.organization_id = :organizationId', { organizationId });

    if (query.status) {
      qb.andWhere('campaign.status = :status', { status: query.status });
    }

    if (query.type) {
      qb.andWhere("campaign.metadata ->> 'type' = :campaignType", { campaignType: query.type });
    }

    if (query.templateId) {
      qb.andWhere('campaign.template_id = :templateId', { templateId: query.templateId });
    }

    if (query.segmentId) {
      qb.andWhere('campaign.segmentId = :segmentId', { segmentId: query.segmentId });
    }

    if (query.search) {
      qb.andWhere('(campaign.name ILIKE :search OR campaign.key ILIKE :search OR campaign.description ILIKE :search)', {
        search: `%${query.search}%`,
      });
    }

    const total = await qb.getCount();

    qb.orderBy('campaign.createdAt', 'DESC')
      .skip((query.page - 1) * query.limit)
      .take(query.limit);

    const data = await qb.getMany();

    return { data, total };
  }

  async launchCampaign(
    organizationId: string,
    userId: string,
    campaignId: string,
    launchImmediately = false,
  ): Promise<NotificationCampaignEntity> {
    const campaign = await this.getCampaign(organizationId, campaignId);

    if (campaign.status !== CampaignStatus.DRAFT && campaign.status !== CampaignStatus.SCHEDULED) {
      throw new BadRequestException('Campaign can only be launched from draft or scheduled status');
    }

    // Validate campaign is ready
    await this.validateCampaignForLaunch(campaign);

    const scheduleType = campaign.schedule?.type || 'immediate';
    if (scheduleType !== 'immediate' && scheduleType !== 'scheduled') {
      throw new BadRequestException(`Campaign schedule type '${scheduleType}' is not supported yet`);
    }
    const scheduledAt = scheduleType === 'scheduled' && campaign.schedule?.startAt
      ? new Date(campaign.schedule.startAt)
      : undefined;
    if (scheduleType === 'scheduled' && (!scheduledAt || Number.isNaN(scheduledAt.getTime()))) {
      throw new BadRequestException('A valid schedule.startAt is required for scheduled campaigns');
    }

    if (scheduledAt && scheduledAt.getTime() > Date.now() && !launchImmediately) {
      if (campaign.status === CampaignStatus.SCHEDULED) return campaign;
      const scheduleClaim = await this.campaignRepository.update(
        { id: campaign.id, organizationId, status: CampaignStatus.DRAFT },
        { status: CampaignStatus.SCHEDULED, updatedById: userId },
      );
      if (!scheduleClaim.affected) throw new BadRequestException('Campaign state changed; refresh and try again');
      campaign.status = CampaignStatus.SCHEDULED;
      campaign.updatedBy = await this.userRepository.findOneByOrFail({ id: userId, organization_id: organizationId });
      const scheduledCampaign = campaign;
      await this.auditService.log({
        organization_id: organizationId,
        userId,
        action: 'NOTIFICATION_CAMPAIGN_SCHEDULED',
        resourceType: 'notification_campaign',
        resourceId: campaignId,
        metadata: { startAt: scheduledAt.toISOString() },
      });
      this.eventEmitter.emit('notification.campaign.scheduled', { campaign: scheduledCampaign, userId });
      return scheduledCampaign;
    }

    const previousStatus = campaign.status;
    const startedAt = new Date();
    const runClaim = await this.campaignRepository.update(
      { id: campaign.id, organizationId, status: previousStatus },
      { status: CampaignStatus.RUNNING, startedAt, updatedById: userId },
    );
    if (!runClaim.affected) throw new BadRequestException('Campaign state changed; refresh and try again');
    campaign.status = CampaignStatus.RUNNING;
    campaign.startedAt = startedAt;
    campaign.updatedBy = await this.userRepository.findOneByOrFail({ id: userId, organization_id: organizationId });
    const savedCampaign = campaign;

    // Start processing dispatches
    this.processCampaignDispatches(campaign.id).catch(error => {
      this.logger.error(`Campaign processing failed for ${campaignId}: ${error.message}`);
      this.campaignRepository.update(
        { id: campaign.id, organizationId, status: CampaignStatus.RUNNING },
        { status: CampaignStatus.FAILED },
      ).catch((updateError) => this.logger.error(`Unable to mark campaign ${campaignId} failed: ${updateError.message}`));
    });

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'NOTIFICATION_CAMPAIGN_LAUNCHED',
      resourceType: 'notification_campaign',
      resourceId: campaignId,
    });

    this.eventEmitter.emit('notification.campaign.launched', { campaign: savedCampaign, userId });

    return savedCampaign;
  }

  async pauseCampaign(
    organizationId: string,
    userId: string,
    campaignId: string,
  ): Promise<NotificationCampaignEntity> {
    const campaign = await this.getCampaign(organizationId, campaignId);

    if (campaign.status !== CampaignStatus.RUNNING) {
      throw new BadRequestException('Only running campaigns can be paused');
    }

    const changed = await this.campaignRepository.update(
      { id: campaignId, organizationId, status: CampaignStatus.RUNNING },
      { status: CampaignStatus.PAUSED, updatedById: userId },
    );
    if (!changed.affected) throw new BadRequestException('Campaign state changed; refresh and try again');
    campaign.status = CampaignStatus.PAUSED;
    campaign.updatedBy = await this.userRepository.findOneByOrFail({ id: userId, organization_id: organizationId });
    const savedCampaign = campaign;

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'NOTIFICATION_CAMPAIGN_PAUSED',
      resourceType: 'notification_campaign',
      resourceId: campaignId,
    });

    this.eventEmitter.emit('notification.campaign.paused', { campaign: savedCampaign, userId });

    return savedCampaign;
  }

  async resumeCampaign(
    organizationId: string,
    userId: string,
    campaignId: string,
  ): Promise<NotificationCampaignEntity> {
    const campaign = await this.getCampaign(organizationId, campaignId);
    if (campaign.status !== CampaignStatus.PAUSED) {
      throw new BadRequestException('Only paused campaigns can be resumed');
    }
    const changed = await this.campaignRepository.update(
      { id: campaignId, organizationId, status: CampaignStatus.PAUSED },
      { status: CampaignStatus.RUNNING, updatedById: userId },
    );
    if (!changed.affected) throw new BadRequestException('Campaign state changed; refresh and try again');
    campaign.status = CampaignStatus.RUNNING;
    campaign.updatedBy = await this.userRepository.findOneByOrFail({ id: userId, organization_id: organizationId });
    const savedCampaign = campaign;
    this.processCampaignDispatches(campaign.id).catch(async (error) => {
      this.logger.error(`Campaign resume failed for ${campaignId}: ${error.message}`);
      await this.campaignRepository.update(
        { id: campaign.id, organizationId, status: CampaignStatus.RUNNING },
        { status: CampaignStatus.FAILED },
      );
    });
    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'NOTIFICATION_CAMPAIGN_RESUMED',
      resourceType: 'notification_campaign',
      resourceId: campaignId,
    });
    this.eventEmitter.emit('notification.campaign.resumed', { campaign: savedCampaign, userId });
    return savedCampaign;
  }

  async cancelCampaign(
    organizationId: string,
    userId: string,
    campaignId: string,
  ): Promise<NotificationCampaignEntity> {
    const campaign = await this.getCampaign(organizationId, campaignId);

    if (campaign.status === CampaignStatus.COMPLETED || campaign.status === CampaignStatus.CANCELLED) {
      throw new BadRequestException('Campaign is already completed or cancelled');
    }

    const cancelledAt = new Date();
    const changed = await this.campaignRepository.update(
      { id: campaignId, organizationId, status: In([CampaignStatus.DRAFT, CampaignStatus.SCHEDULED, CampaignStatus.RUNNING, CampaignStatus.PAUSED]) },
      { status: CampaignStatus.CANCELLED, cancelledAt, updatedById: userId },
    );
    if (!changed.affected) throw new BadRequestException('Campaign state changed; refresh and try again');
    campaign.status = CampaignStatus.CANCELLED;
    campaign.cancelledAt = cancelledAt;
    campaign.updatedBy = await this.userRepository.findOneByOrFail({ id: userId, organization_id: organizationId });
    const savedCampaign = campaign;

    // Cancel pending dispatches
    await this.dispatchRepository
      .createQueryBuilder()
      .update(NotificationDispatchEntity)
      .set({ status: NotificationStatus.CANCELLED })
      .where('campaign_id = :campaignId AND status IN (:...statuses)', {
        campaignId,
        statuses: [NotificationStatus.DRAFT, NotificationStatus.SCHEDULED, NotificationStatus.SENDING],
      })
      .execute();

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'NOTIFICATION_CAMPAIGN_CANCELLED',
      resourceType: 'notification_campaign',
      resourceId: campaignId,
    });

    this.eventEmitter.emit('notification.campaign.cancelled', { campaign: savedCampaign, userId });

    return savedCampaign;
  }

  private async validateCampaignForLaunch(campaign: NotificationCampaignEntity): Promise<void> {
    if (!campaign.template) {
      throw new BadRequestException('Campaign must have a template');
    }
    if (!campaign.template.isActive) {
      throw new BadRequestException('Campaign template must be active before launch');
    }

    if (!campaign.audience) {
      throw new BadRequestException('Campaign must have an audience defined');
    }

    if (!['all', 'segment', 'list', 'query'].includes(campaign.audience.type)) {
      throw new BadRequestException('Campaign audience type is invalid');
    }
    if (campaign.audience.type === 'segment' && !(campaign.segmentId || campaign.audience.segmentId)) {
      throw new BadRequestException('Segment audience requires a segmentId');
    }

    const batchSize = campaign.throttling?.batchSize;
    if (batchSize !== undefined && (!Number.isInteger(batchSize) || batchSize < 1 || batchSize > 1000)) {
      throw new BadRequestException('Campaign batchSize must be an integer between 1 and 1000');
    }
    const batchDelay = campaign.throttling?.delayBetweenBatchesMs;
    if (batchDelay !== undefined && (!Number.isFinite(batchDelay) || batchDelay < 0 || batchDelay > 300_000)) {
      throw new BadRequestException('Campaign batch delay must be between 0 and 300000 milliseconds');
    }
    for (const [label, limit] of Object.entries({
      maxPerMinute: campaign.throttling?.maxPerMinute,
      maxPerHour: campaign.throttling?.maxPerHour,
      maxPerDay: campaign.throttling?.maxPerDay,
    })) {
      if (limit !== undefined && (!Number.isInteger(limit) || limit < 1)) {
        throw new BadRequestException(`${label} must be a positive integer`);
      }
    }

    if (campaign.abTest?.enabled) {
      const variants = campaign.abTest.variants;
      if (!Array.isArray(variants) || variants.length < 2
        || variants.some((variant) => !variant?.id || !Number.isFinite(variant.weight) || variant.weight <= 0)
        || new Set(variants.map((variant) => variant.id)).size !== variants.length) {
        throw new BadRequestException('A/B tests require at least two uniquely named variants with positive weights');
      }
      if (!Number.isInteger(campaign.abTest.minSampleSize) || campaign.abTest.minSampleSize < 1) {
        throw new BadRequestException('A/B test minSampleSize must be a positive integer');
      }
      if (!['open_rate', 'click_rate', 'conversion_rate', 'revenue'].includes(campaign.abTest.winnerCriteria)) {
        throw new BadRequestException('A/B test winner criterion is invalid');
      }
      const totalWeight = campaign.abTest.variants.reduce((sum, v) => sum + v.weight, 0);
      if (Math.abs(totalWeight - 100) > 0.01) {
        throw new BadRequestException('A/B test variant weights must sum to 100');
      }
    }
  }

  private async processCampaignDispatches(campaignId: string): Promise<void> {
    if (this.activeCampaignRuns.has(campaignId)) {
      this.pendingCampaignRuns.add(campaignId);
      return;
    }
    this.activeCampaignRuns.add(campaignId);
    try {
      await this.runCampaignDispatches(campaignId);
    } finally {
      this.activeCampaignRuns.delete(campaignId);
      if (this.pendingCampaignRuns.delete(campaignId)) {
        this.processCampaignDispatches(campaignId).catch((error) => {
          this.logger.error(`Pending campaign processing failed for ${campaignId}: ${error.message}`);
        });
      }
    }
  }

  private async runCampaignDispatches(campaignId: string): Promise<void> {
    const campaign = await this.campaignRepository.findOne({
      where: { id: campaignId },
      relations: ['template'],
    });

    if (!campaign || campaign.status !== CampaignStatus.RUNNING) return;

    // Get recipient list
    const recipients = await this.getCampaignRecipients(campaign);
    if (recipients.length === 0) {
      throw new BadRequestException('Campaign audience contains no eligible recipients for this channel');
    }

    // Create dispatches
    const batchSize = Math.min(100, Math.max(1, campaign.throttling?.batchSize || 100));
    const configuredDelay = campaign.throttling?.delayBetweenBatchesMs;
    const rateLimitDelays = [
      campaign.throttling?.maxPerMinute ? (batchSize / campaign.throttling.maxPerMinute) * 60_000 : 0,
      campaign.throttling?.maxPerHour ? (batchSize / campaign.throttling.maxPerHour) * 3_600_000 : 0,
      campaign.throttling?.maxPerDay ? (batchSize / campaign.throttling.maxPerDay) * 86_400_000 : 0,
    ];
    const delay = Math.max(configuredDelay ?? 1000, ...rateLimitDelays);

    for (let i = 0; i < recipients.length; i += batchSize) {
      const current = await this.campaignRepository.findOne({ where: { id: campaignId }, select: ['id', 'status'] });
      if (!current || current.status !== CampaignStatus.RUNNING) return;
      const batch = recipients.slice(i, i + batchSize);

      const results = await Promise.allSettled(batch.map(async (recipient) => {
        const existing = await this.dispatchRepository.findOne({ where: { campaignId, recipientId: recipient.id } });
        if (existing) {
          if ((existing.status === NotificationStatus.DRAFT || existing.status === NotificationStatus.SCHEDULED) && existing.retryCount === 0) {
            await this.sendDispatch(existing.id);
          }
          return;
        }
        await this.createDispatch(campaign, recipient);
      }));
      const failures = results.filter((result) => result.status === 'rejected');
      if (failures.length) {
        this.logger.warn(`${failures.length} notification dispatch(es) failed in campaign ${campaignId}`);
      }

      if (i + batchSize < recipients.length) {
        await new Promise(resolve => setTimeout(resolve, delay));
      }
    }

    const completedAt = new Date();
    const result = await this.campaignRepository.update(
      { id: campaign.id, organizationId: campaign.organizationId, status: CampaignStatus.RUNNING },
      { status: CampaignStatus.COMPLETED, completedAt },
    );
    if (result.affected) {
      campaign.status = CampaignStatus.COMPLETED;
      campaign.completedAt = completedAt;
      this.eventEmitter.emit('notification.campaign.completed', { campaign });
    }
  }

  private async getCampaignRecipients(campaign: NotificationCampaignEntity): Promise<Array<{ id: string; email?: string; phone?: string; pushToken?: string; variables?: Record<string, any> }>> {
    const audience = campaign.audience;
    const qb = this.userRepository.createQueryBuilder('user')
      .where('user.organization_id = :organizationId', { organizationId: campaign.organizationId })
      .andWhere('user.status = :activeStatus', { activeStatus: 'active' });

    if (audience.type === 'list') {
      const ids = Array.isArray(audience.userIds) ? [...new Set(audience.userIds.filter((id) => this.isUuid(id)))] : [];
      if (ids.length === 0) return [];
      qb.andWhere('user.id IN (:...recipientIds)', { recipientIds: ids });
    } else if (audience.type === 'segment') {
      const segmentId = campaign.segmentId || audience.segmentId;
      if (!segmentId) throw new BadRequestException('Segment audience requires a segmentId');
      const segment = await this.segmentRepository.findOne({ where: { id: segmentId, organizationId: campaign.organizationId } });
      if (!segment) throw new NotFoundException('Campaign audience segment not found');
      const memberIds = await this.resolveSegmentUserIds(campaign.organizationId, segment);
      if (memberIds.length === 0) return [];
      qb.andWhere('user.id IN (:...segmentMemberIds)', { segmentMemberIds: memberIds });
    } else if (audience.type === 'query' && !audience.filters) {
      throw new BadRequestException('Query audiences must use supported filters; raw queries are not accepted');
    }

    await this.applyUserFilters(qb, audience.filters);

    const excludedIds = new Set<string>([
      ...(Array.isArray(audience.excludeUsers) ? audience.excludeUsers.filter((id: string) => this.isUuid(id)) : []),
    ]);
    if (Array.isArray(audience.excludeSegments)) {
      for (const segmentId of audience.excludeSegments) {
        if (!this.isUuid(segmentId)) continue;
        const segment = await this.segmentRepository.findOne({ where: { id: segmentId, organizationId: campaign.organizationId } });
        if (segment) (await this.resolveSegmentUserIds(campaign.organizationId, segment)).forEach((id) => excludedIds.add(id));
      }
    }
    if (excludedIds.size) qb.andWhere('user.id NOT IN (:...excludedIds)', { excludedIds: [...excludedIds] });

    const users = await qb.orderBy('user.id', 'ASC').getMany();
    const channel = campaign.template.channel;
    return users.filter((user) => {
      if (channel === NotificationChannel.EMAIL) return Boolean(user.email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(user.email));
      if ([NotificationChannel.SMS, NotificationChannel.WHATSAPP, NotificationChannel.VOICE].includes(channel)) return Boolean(user.phone);
      // Push token and external chat destinations are not stored on the user record.
      return [NotificationChannel.IN_APP].includes(channel);
    }).map((user) => ({
      id: user.id,
      email: user.email,
      phone: user.phone || undefined,
      variables: {
        id: user.id,
        email: user.email,
        phone: user.phone || '',
        first_name: user.first_name,
        last_name: user.last_name,
        full_name: `${user.first_name} ${user.last_name}`.trim(),
        role: user.role,
        department: user.department || '',
        language: user.language || '',
        country: user.country || '',
      },
    }));
  }

  private isUuid(value: unknown): value is string {
    return typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
  }

  private async applyUserFilters(query: any, rawFilters: unknown): Promise<void> {
    if (!rawFilters) return;
    const columnByField: Record<string, string> = {
      email: 'user.email', first_name: 'user.first_name', firstName: 'user.first_name',
      last_name: 'user.last_name', lastName: 'user.last_name', phone: 'user.phone',
      role: 'user.role', status: 'user.status', department: 'user.department',
      city: 'user.city', country: 'user.country', language: 'user.language', timezone: 'user.timezone',
      email_verified: 'user.email_verified', emailVerified: 'user.email_verified',
      phone_verified: 'user.phone_verified', phoneVerified: 'user.phone_verified',
      created_at: 'user.created_at', createdAt: 'user.created_at',
      last_login_at: 'user.last_login_at', lastLoginAt: 'user.last_login_at',
    };
    const filterObject = rawFilters as any;
    const filters = Array.isArray(rawFilters)
      ? rawFilters
      : Array.isArray(filterObject?.filters)
        ? filterObject.filters
        : Object.entries(rawFilters as Record<string, unknown>).map(([field, value]) => ({ field, operator: 'equals', value }));
    if (filters.length > 50) throw new BadRequestException('At most 50 audience filters are supported');
    const clauses: Array<{ sql: string; parameter: Record<string, any> }> = [];
    filters.forEach((filter: any, index: number) => {
      const column = columnByField[filter?.field];
      const operator = filter?.operator || 'equals';
      const value = filter?.value;
      if (!column) throw new BadRequestException(`Unsupported audience field: ${filter?.field || '(empty)'}`);
      const parameterName = `audienceFilter${index}`;
      switch (operator) {
        case 'equals': clauses.push({ sql: `${column} = :${parameterName}`, parameter: { [parameterName]: value } }); break;
        case 'not_equals': clauses.push({ sql: `${column} IS DISTINCT FROM :${parameterName}`, parameter: { [parameterName]: value } }); break;
        case 'contains': clauses.push({ sql: `LOWER(${column}::text) LIKE LOWER(:${parameterName})`, parameter: { [parameterName]: `%${String(value ?? '')}%` } }); break;
        case 'not_contains': clauses.push({ sql: `LOWER(${column}::text) NOT LIKE LOWER(:${parameterName})`, parameter: { [parameterName]: `%${String(value ?? '')}%` } }); break;
        case 'greater_than': clauses.push({ sql: `${column} > :${parameterName}`, parameter: { [parameterName]: value } }); break;
        case 'less_than': clauses.push({ sql: `${column} < :${parameterName}`, parameter: { [parameterName]: value } }); break;
        case 'in':
        case 'not_in': {
          if (!Array.isArray(value) || value.length === 0) throw new BadRequestException(`Audience filter '${operator}' requires a non-empty array`);
          clauses.push({ sql: `${column} ${operator === 'in' ? 'IN' : 'NOT IN'} (:...${parameterName})`, parameter: { [parameterName]: value } });
          break;
        }
        case 'exists': clauses.push({ sql: `${column} IS NOT NULL AND ${column}::text <> ''`, parameter: {} }); break;
        case 'not_exists': clauses.push({ sql: `(${column} IS NULL OR ${column}::text = '')`, parameter: {} }); break;
        default: throw new BadRequestException(`Unsupported audience filter operator: ${operator}`);
      }
    });
    if (!clauses.length) return;
    const matchAny = filterObject?.match === 'any';
    const expression = clauses.map((clause) => `(${clause.sql})`).join(matchAny ? ' OR ' : ' AND ');
    const parameters = Object.assign({}, ...clauses.map((clause) => clause.parameter));
    query.andWhere(new Brackets((nested: any) => nested.where(expression, parameters)));
  }

  private async resolveSegmentUserIds(organizationId: string, segment: NotificationSegmentEntity): Promise<string[]> {
    const definition = segment.definition || {};
    if (definition.query) throw new BadRequestException('Raw SQL is not supported in segment definitions');
    if (segment.type === SegmentType.PREDICTIVE) {
      throw new BadRequestException('Predictive segments require a configured model evaluator');
    }

    let candidateIds: Set<string> | undefined;
    if (segment.type === SegmentType.STATIC || definition.userIds) {
      const ids = Array.isArray(definition.userIds) ? definition.userIds.filter((id) => this.isUuid(id)) : [];
      candidateIds = new Set(ids);
    }

    if (definition.events?.length) {
      for (const eventRule of definition.events) {
        if (!eventRule?.eventName) throw new BadRequestException('Segment event rules require eventName');
        const timeframe = String(eventRule.timeframe || '').match(/^(\d+)\s*(m|h|d|w)$/i);
        if (!timeframe) throw new BadRequestException('Segment event timeframe must use a duration such as 7d or 12h');
        const amount = Number(timeframe[1]);
        const unitMilliseconds: Record<string, number> = { m: 60_000, h: 3_600_000, d: 86_400_000, w: 604_800_000 };
        const from = new Date(Date.now() - amount * unitMilliseconds[timeframe[2].toLowerCase()]);
        const eventQuery = this.eventRepository.createQueryBuilder('event')
          .innerJoin('event.dispatch', 'dispatch')
          .select('dispatch.recipientId', 'recipientId')
          .where('dispatch.organizationId = :organizationId', { organizationId })
          .andWhere('event.eventType = :eventName', { eventName: eventRule.eventName })
          .andWhere('event.createdAt >= :from', { from })
          .groupBy('dispatch.recipientId')
          .having('COUNT(event.id) >= :minimumCount', { minimumCount: Math.max(1, Number(eventRule.count) || 1) });
        if (eventRule.properties && typeof eventRule.properties === 'object') {
          let propertyIndex = 0;
          for (const [key, value] of Object.entries(eventRule.properties)) {
            const parameter = `eventProperty${propertyIndex++}`;
            eventQuery.andWhere(`event.data ->> :${parameter} = :${parameter}Value`, { [parameter]: key, [`${parameter}Value`]: String(value) });
          }
        }
        const rows = await eventQuery.getRawMany();
        const matching = new Set<string>(rows.map((row: any) => row.recipientId).filter((id: unknown) => this.isUuid(id)));
        candidateIds = candidateIds ? new Set([...candidateIds].filter((id) => matching.has(id))) : matching;
      }
    } else if (segment.type === SegmentType.BEHAVIORAL) {
      throw new BadRequestException('Behavioral segments require at least one event rule');
    }

    const usersQuery = this.userRepository.createQueryBuilder('user')
      .select('user.id', 'id')
      .where('user.organization_id = :organizationId', { organizationId })
      .andWhere('user.status = :activeStatus', { activeStatus: 'active' });
    if (candidateIds) {
      if (candidateIds.size === 0) return [];
      usersQuery.andWhere('user.id IN (:...segmentCandidateIds)', { segmentCandidateIds: [...candidateIds] });
    }
    await this.applyUserFilters(usersQuery, definition.filters);
    const rows = await usersQuery.getRawMany();
    return rows.map((row: any) => row.id).filter((id: unknown) => this.isUuid(id));
  }

  private async createDispatch(campaign: NotificationCampaignEntity, recipient: any): Promise<void> {
    // Determine A/B test variant
    let variant: string | undefined;
    let template = campaign.template;
    let subject = template.subject;
    let content = template.content;
    let textContent = template.textContent;
    let channelConfig = template.channelConfig;

    if (campaign.abTest?.enabled) {
      variant = this.selectAbTestVariant(campaign.abTest.variants);
      if (variant) {
        const variantConfig = campaign.abTest.variants.find(v => v.id === variant);
        if (variantConfig) {
          subject = variantConfig.subject || subject;
          content = variantConfig.content || content;
          channelConfig = { ...channelConfig, ...variantConfig.channelConfig };
        }
      }
    }

    // Render template with recipient variables
    const variables = { ...recipient.variables };
    const rendered = await this.render({
      ...template,
      subject,
      content,
      textContent,
      channelConfig,
    } as NotificationTemplateEntity, variables);

    // Check suppressions
    const isSuppressed = await this.checkSuppression(campaign.organizationId, template.channel, recipient);
    if (isSuppressed) {
      this.logger.log(`Recipient ${recipient.id} is suppressed for channel ${template.channel}`);
      return;
    }

    // Check preferences
    const preferences = await this.getChannelPreference(campaign.organizationId, recipient.id, template.channel);
    if (preferences && !preferences.preferences?.enabled) {
      this.logger.log(`Recipient ${recipient.id} has opted out of ${template.channel}`);
      return;
    }

    const dispatch = this.dispatchRepository.create({
      campaignId: campaign.id,
      organizationId: campaign.organizationId,
      templateId: template.id,
      recipientId: recipient.id,
      channel: template.channel,
      status: NotificationStatus.DRAFT,
      subject: rendered.subject,
      content: rendered.content,
      textContent: rendered.textContent,
      variables,
      channelConfig,
      abTestVariant: variant,
    });

    await this.dispatchRepository.save(dispatch);

    // Send immediately or queue
    const currentCampaign = await this.campaignRepository.findOne({
      where: { id: campaign.id, organizationId: campaign.organizationId },
      select: ['id', 'status'],
    });
    if (currentCampaign?.status === CampaignStatus.RUNNING) {
      await this.sendDispatch(dispatch.id);
    }
  }

  private selectAbTestVariant(variants: any[]): string | undefined {
    const random = Math.random() * 100;
    let cumulative = 0;
    for (const variant of variants) {
      cumulative += variant.weight;
      if (random <= cumulative) {
        return variant.id;
      }
    }
    return variants[0]?.id;
  }

  async sendDispatch(dispatchId: string): Promise<void> {
    const dispatch = await this.dispatchRepository.findOne({
      where: { id: dispatchId },
      relations: ['template', 'campaign'],
    });

    if (!dispatch) {
      throw new NotFoundException('Dispatch not found');
    }

    if (dispatch.status !== NotificationStatus.DRAFT && dispatch.status !== NotificationStatus.SCHEDULED) {
      throw new BadRequestException('Dispatch cannot be sent in current state');
    }

    const claim = await this.dispatchRepository.update(
      { id: dispatch.id, status: dispatch.status },
      { status: NotificationStatus.SENDING },
    );
    if (!claim.affected) throw new BadRequestException('Dispatch is already being processed');
    dispatch.status = NotificationStatus.SENDING;

    try {
      const provider = await this.getProvider(dispatch.organizationId, dispatch.channel);
      const result = await this.sendViaProvider(provider, dispatch);

      const sentAt = new Date();
      const saved = await this.dispatchRepository.update(
        { id: dispatch.id, status: NotificationStatus.SENDING },
        { status: NotificationStatus.SENT, messageId: result.messageId, provider: provider.provider, sentAt },
      );
      if (!saved.affected) return;
      dispatch.status = NotificationStatus.SENT;
      dispatch.messageId = result.messageId;
      dispatch.provider = provider.provider;
      dispatch.sentAt = sentAt;

      // Emit event
      this.eventEmitter.emit('notification.sent', { dispatch });

    } catch (error) {
      const retryCount = dispatch.retryCount + 1;
      const httpStatus = typeof error?.getStatus === 'function' ? error.getStatus() : error?.statusCode;
      const retryable = error?.retryable ?? (httpStatus === undefined || httpStatus === 429 || httpStatus >= 500);
      const status = !retryable || retryCount >= dispatch.maxRetries ? NotificationStatus.FAILED : NotificationStatus.DRAFT;
      const failure = await this.dispatchRepository.update(
        { id: dispatch.id, status: NotificationStatus.SENDING },
        {
          retryCount,
          status,
          errorMessage: error?.message || 'Notification delivery failed',
          errorCode: error?.code || undefined,
        },
      );
      if (failure.affected) {
        dispatch.retryCount = retryCount;
        dispatch.status = status;
        dispatch.errorMessage = error?.message || 'Notification delivery failed';
        dispatch.errorCode = error?.code;
      }
      throw error;
    }
  }

  async retryDelivery(organizationId: string, userId: string, dispatchId: string): Promise<NotificationDispatchEntity> {
    const dispatch = await this.dispatchRepository.findOne({ where: { id: dispatchId, organizationId } });
    if (!dispatch) throw new NotFoundException('Delivery not found');
    if (dispatch.status !== NotificationStatus.FAILED) {
      throw new BadRequestException('Only failed deliveries can be retried manually');
    }
    const reset = await this.dispatchRepository.update(
      { id: dispatchId, organizationId, status: NotificationStatus.FAILED },
      { status: NotificationStatus.DRAFT, errorMessage: null, errorCode: null },
    );
    if (!reset.affected) throw new BadRequestException('Delivery state changed; refresh and try again');
    try {
      await this.sendDispatch(dispatchId);
    } catch (error) {
      this.logger.warn(`Manual retry failed for delivery ${dispatchId}: ${error?.message || error}`);
    }
    const updated = await this.dispatchRepository.findOne({ where: { id: dispatchId, organizationId } });
    if (!updated) throw new NotFoundException('Delivery not found');
    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'NOTIFICATION_DELIVERY_RETRIED',
      resourceType: 'notification_dispatch',
      resourceId: dispatchId,
      metadata: { retry_count: updated.retryCount, status: updated.status },
    });
    return updated;
  }

  private async getProvider(organizationId: string, channel: NotificationChannel): Promise<NotificationProviderEntity> {
    const provider = await this.providerRepository.createQueryBuilder('provider')
      .where('provider.organizationId = :organizationId', { organizationId })
      .andWhere('provider.channel = :channel', { channel })
      .andWhere('provider.isActive = true')
      .andWhere('provider.isDefault = true')
      .orderBy('provider.priority', 'ASC')
      .addOrderBy('provider.createdAt', 'DESC')
      .getOne();

    if (!provider) {
      throw new BadRequestException(`No active provider configured for channel ${channel}`);
    }

    return provider;
  }

  private async sendViaProvider(provider: NotificationProviderEntity, dispatch: NotificationDispatchEntity): Promise<{ messageId: string }> {
    if (!provider.configuration?.__encrypted) {
      const encryptedConfiguration: Record<string, any> = {
        __encrypted: true,
        ciphertext: this.encryptSecret(JSON.stringify(provider.configuration || {})),
      };
      await this.providerRepository.update(
        { id: provider.id, organizationId: provider.organizationId },
        { configuration: encryptedConfiguration },
      );
      provider.configuration = encryptedConfiguration;
    }
    const configuration = this.readProviderConfiguration(provider.configuration);
    const credentials = configuration.credentials && typeof configuration.credentials === 'object'
      ? configuration.credentials
      : configuration;

    if (dispatch.channel === NotificationChannel.EMAIL && provider.provider.toLowerCase() === 'resend') {
      const apiKey = credentials.apiKey || credentials.api_key;
      const from = configuration.fromEmail || configuration.from_email || configuration.from || credentials.fromEmail;
      const to = dispatch.variables?.email || dispatch.variables?.recipient_email;
      if (typeof apiKey !== 'string' || !apiKey.trim() || typeof from !== 'string' || !from.trim() || typeof to !== 'string') {
        throw new BadRequestException('Resend requires credentials.apiKey, fromEmail, and a recipient email');
      }
      const resend = new Resend(apiKey);
      const result = await resend.emails.send({
        from,
        to,
        subject: dispatch.subject || '(no subject)',
        html: dispatch.content,
        ...(dispatch.textContent ? { text: dispatch.textContent } : {}),
      }, { idempotencyKey: dispatch.id });
      if (result.error || !result.data?.id) {
        const providerError: any = new Error(result.error?.message || 'Resend did not return a message ID');
        providerError.code = result.error?.name;
        providerError.retryable = !['missing_api_key', 'invalid_api_Key', 'invalid_access', 'invalid_from_address', 'validation_error', 'invalid_parameter'].includes(String(result.error?.name));
        throw providerError;
      }
      return { messageId: result.data.id };
    }

    if ([NotificationChannel.SMS, NotificationChannel.WHATSAPP].includes(dispatch.channel) && provider.provider.toLowerCase() === 'twilio') {
      const accountSid = credentials.accountSid || credentials.account_sid;
      const authToken = credentials.authToken || credentials.auth_token;
      const from = configuration.fromNumber || configuration.from_number || credentials.fromNumber;
      const to = dispatch.variables?.phone || dispatch.variables?.recipient_phone;
      if (typeof accountSid !== 'string' || !/^AC[a-f0-9]{32}$/i.test(accountSid)
        || typeof authToken !== 'string' || !authToken
        || typeof from !== 'string' || !from.trim()
        || typeof to !== 'string' || !to.trim()) {
        throw new BadRequestException('Twilio requires a valid accountSid, authToken, fromNumber, and recipient phone');
      }
      const normalizePhone = (value: string) => {
        const number = value.replace(/^whatsapp:/i, '').replace(/[\s().-]/g, '');
        if (!/^\+[1-9]\d{7,14}$/.test(number)) throw new BadRequestException('Twilio phone numbers must use E.164 format, such as +15551234567');
        return number;
      };
      const normalizedFrom = normalizePhone(from);
      const normalizedTo = normalizePhone(to);
      const fromAddress = dispatch.channel === NotificationChannel.WHATSAPP ? `whatsapp:${normalizedFrom}` : normalizedFrom;
      const toAddress = dispatch.channel === NotificationChannel.WHATSAPP ? `whatsapp:${normalizedTo}` : normalizedTo;
      const body = new URLSearchParams({ To: toAddress, Body: dispatch.textContent || this.stripHtml(dispatch.content) });
      if (configuration.messagingServiceSid || credentials.messagingServiceSid) {
        body.set('MessagingServiceSid', configuration.messagingServiceSid || credentials.messagingServiceSid);
      } else {
        body.set('From', fromAddress);
      }
      const response = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`, {
        method: 'POST',
        headers: {
          Authorization: `Basic ${Buffer.from(`${accountSid}:${authToken}`).toString('base64')}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body,
        signal: AbortSignal.timeout(20_000),
      });
      const responseText = await response.text();
      let payload: any;
      try { payload = JSON.parse(responseText); } catch { payload = undefined; }
      if (!response.ok || typeof payload?.sid !== 'string') {
        const providerError: any = new Error(payload?.message || `Twilio delivery failed with HTTP ${response.status}`);
        providerError.statusCode = response.status;
        providerError.code = payload?.code ? String(payload.code) : undefined;
        throw providerError;
      }
      return { messageId: payload.sid };
    }

    throw new ServiceUnavailableException(
      `Provider '${provider.provider}' does not have a delivery adapter for channel '${dispatch.channel}'`,
    );
  }

  private readProviderConfiguration(configuration: Record<string, any>): Record<string, any> {
    if (!configuration?.__encrypted || typeof configuration.ciphertext !== 'string') return configuration || {};
    try {
      const decrypted = this.encryptionService.decrypt(configuration.ciphertext);
      const parsed = JSON.parse(decrypted);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Invalid configuration payload');
      return parsed;
    } catch {
      throw new ServiceUnavailableException('Unable to decrypt provider credentials; check the configured encryption key');
    }
  }

  private async checkSuppression(organizationId: string, channel: NotificationChannel, recipient: any): Promise<boolean> {
    const qb = this.suppressionRepository.createQueryBuilder('suppression')
      .where('suppression.organizationId = :organizationId', { organizationId })
      .andWhere('suppression.channel = :channel', { channel })
      .andWhere('(suppression.expiresAt IS NULL OR suppression.expiresAt > :now)', { now: new Date() });
    const matches: string[] = [];
    if (recipient.email) {
      matches.push('LOWER(suppression.email) = LOWER(:email)');
      qb.setParameter('email', recipient.email);
    }
    if (recipient.phone) {
      matches.push('suppression.phone = :phone');
      qb.setParameter('phone', recipient.phone);
    }
    if (recipient.pushToken) {
      matches.push('suppression.pushToken = :pushToken');
      qb.setParameter('pushToken', recipient.pushToken);
    }
    return matches.length ? (await qb.andWhere(`(${matches.join(' OR ')})`).getCount()) > 0 : false;
  }

  private async getChannelPreference(organizationId: string, userId: string, channel: NotificationChannel): Promise<NotificationPreferenceEntity | null> {
    return this.preferenceRepository.findOne({
      where: { organizationId, userId, channel },
    });
  }

  async getDeliveries(
    organizationId: string,
    query: { status?: string; channel?: NotificationChannel; offset?: number; limit?: number },
  ): Promise<{ data: any[]; total: number }> {
    const qb = this.dispatchRepository.createQueryBuilder('dispatch')
      .leftJoinAndSelect('dispatch.campaign', 'campaign')
      .where('dispatch.organizationId = :organizationId', { organizationId });
    if (query.status === 'opened') qb.andWhere('dispatch.openedAt IS NOT NULL');
    else if (query.status === 'clicked') qb.andWhere('dispatch.clickedAt IS NOT NULL');
    else if (query.status === 'pending') qb.andWhere('dispatch.status = :status', { status: NotificationStatus.DRAFT });
    else if (query.status === 'queued') qb.andWhere('dispatch.status IN (:...statuses)', { statuses: [NotificationStatus.SCHEDULED, NotificationStatus.SENDING] });
    else if (query.status) qb.andWhere('dispatch.status = :status', { status: query.status });
    if (query.channel) qb.andWhere('dispatch.channel = :channel', { channel: query.channel });
    const total = await qb.getCount();
    const rows = await qb.orderBy('dispatch.createdAt', 'DESC')
      .skip(Math.max(0, query.offset || 0))
      .take(Math.min(100, Math.max(1, query.limit || 20)))
      .getMany();
    return {
      data: rows.map((row) => ({
        id: row.id,
        delivery_id: row.id,
        status: row.clickedAt ? 'clicked' : row.openedAt ? 'opened' : row.status === NotificationStatus.DRAFT ? 'pending' : row.status === NotificationStatus.SCHEDULED || row.status === NotificationStatus.SENDING ? 'queued' : row.status,
        channel: row.channel,
        recipient: { id: row.recipientId },
        recipient_email: row.variables?.recipient_email || row.variables?.email,
        recipient_phone: row.variables?.recipient_phone || row.variables?.phone,
        campaign_id: row.campaignId,
        campaign: row.campaign ? { id: row.campaign.id, campaign_key: row.campaign.key, name: row.campaign.name } : undefined,
        sent_at: row.sentAt,
        delivered_at: row.deliveredAt,
        opened_at: row.openedAt,
        clicked_at: row.clickedAt,
        error_message: row.errorMessage,
        retry_count: row.retryCount,
      })),
      total,
    };
  }

  async getAbTests(
    organizationId: string,
    query: { status?: string; offset?: number; limit?: number },
  ): Promise<{ data: any[]; total: number }> {
    const campaigns = await this.campaignRepository.find({
      where: { organizationId },
      relations: { template: true },
      order: { createdAt: 'DESC' },
    });
    const experiments = campaigns.filter((campaign) => campaign.abTest?.enabled)
      .filter((campaign) => !query.status || campaign.status === query.status);
    const total = experiments.length;
    const offset = Math.max(0, query.offset || 0);
    const page = experiments.slice(offset, offset + Math.min(100, Math.max(1, query.limit || 20)));
    const counts = await Promise.all(page.map((campaign) => this.dispatchRepository.createQueryBuilder('dispatch')
      .where('dispatch.campaign_id = :campaignId', { campaignId: campaign.id })
      .andWhere('dispatch.sent_at IS NOT NULL')
      .getCount()));
    return {
      data: page.map((campaign, index) => ({
        id: campaign.id,
        test_key: `${campaign.key}-ab`,
        name: campaign.name,
        status: campaign.status,
        campaign_id: campaign.id,
        campaign: { id: campaign.id, name: campaign.name },
        sample_size: counts[index],
        winner_criteria: campaign.abTest.winnerCriteria,
        confidence_level: campaign.abTest.confidenceLevel,
        winner_variant: campaign.metadata?.winner_variant,
        created_at: campaign.createdAt,
        started_at: campaign.startedAt,
        completed_at: campaign.completedAt,
        variants: campaign.abTest.variants,
      })),
      total,
    };
  }

  async getDashboardSummary(organizationId: string): Promise<any> {
    const totals = await this.dispatchRepository.createQueryBuilder('dispatch')
      .select('COUNT(dispatch.sentAt)', 'sent')
      .addSelect('COUNT(dispatch.deliveredAt)', 'delivered')
      .addSelect('COUNT(dispatch.openedAt)', 'opened')
      .addSelect('COUNT(dispatch.clickedAt)', 'clicked')
      .addSelect('COUNT(dispatch.bouncedAt)', 'bounced')
      .where('dispatch.organizationId = :organizationId', { organizationId })
      .getRawOne();
    const channelRows = await this.dispatchRepository.createQueryBuilder('dispatch')
      .select('dispatch.channel', 'channel')
      .addSelect('COUNT(*)', 'count')
      .where('dispatch.organizationId = :organizationId', { organizationId })
      .groupBy('dispatch.channel')
      .getRawMany();
    const campaignRows = await this.campaignRepository.createQueryBuilder('campaign')
      .select('campaign.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .where('campaign.organizationId = :organizationId', { organizationId })
      .groupBy('campaign.status')
      .getRawMany();
    const sent = Number(totals?.sent || 0);
    const delivered = Number(totals?.delivered || 0);
    const opened = Number(totals?.opened || 0);
    const clicked = Number(totals?.clicked || 0);
    const bounced = Number(totals?.bounced || 0);
    const rate = (value: number) => sent ? Number(((value / sent) * 100).toFixed(1)) : 0;
    return {
      notifications: {
        totals: { sent, delivered, opened, clicked, bounced },
        rates: { delivery_rate: rate(delivered), open_rate: rate(opened), click_rate: rate(clicked), bounce_rate: rate(bounced) },
        by_channel: channelRows.map((row) => ({ channel: row.channel, total: Number(row.count) })),
      },
      campaigns: { by_status: campaignRows.map((row) => ({ status: row.status, count: Number(row.count) })) },
    };
  }

  async getPreferences(organizationId: string, userId: string): Promise<{ channel_preferences: Record<string, boolean> }> {
    const rows = await this.preferenceRepository.find({ where: { organizationId, userId } });
    const channelPreferences = Object.fromEntries(Object.values(NotificationChannel).map((channel) => [channel, true]));
    for (const row of rows) channelPreferences[row.channel] = row.preferences?.enabled ?? true;
    return { channel_preferences: channelPreferences };
  }

  async updatePreferences(
    organizationId: string,
    userId: string,
    channelPreferences: Record<string, boolean>,
  ): Promise<{ channel_preferences: Record<string, boolean> }> {
    const validChannels = new Set(Object.values(NotificationChannel));
    for (const [channel, enabled] of Object.entries(channelPreferences || {})) {
      if (!validChannels.has(channel as NotificationChannel)) continue;
      const existing = await this.preferenceRepository.findOne({ where: { organizationId, userId, channel: channel as NotificationChannel } });
      const row = existing || this.preferenceRepository.create({ organizationId, userId, channel: channel as NotificationChannel });
      row.preferences = { ...row.preferences, enabled: Boolean(enabled) };
      await this.preferenceRepository.save(row);
    }
    return this.getPreferences(organizationId, userId);
  }

  async listSuppressions(
    organizationId: string,
    query: { reason?: string; isActive?: string; offset?: number; limit?: number },
  ): Promise<{ data: any[]; total: number }> {
    const qb = this.suppressionRepository.createQueryBuilder('suppression')
      .where('suppression.organizationId = :organizationId', { organizationId });
    if (query.reason) qb.andWhere('suppression.reason = :reason', { reason: query.reason.toLowerCase() });
    if (query.isActive === 'true') qb.andWhere('(suppression.expiresAt IS NULL OR suppression.expiresAt > :now)', { now: new Date() });
    if (query.isActive === 'false') qb.andWhere('suppression.expiresAt IS NOT NULL AND suppression.expiresAt <= :now', { now: new Date() });
    const total = await qb.getCount();
    const rows = await qb.orderBy('suppression.createdAt', 'DESC')
      .skip(Math.max(0, query.offset || 0))
      .take(Math.min(100, Math.max(1, query.limit || 20)))
      .getMany();
    return {
      data: rows.map((row) => ({
        ...row,
        is_active: !row.expiresAt || row.expiresAt > new Date(),
        created_at: row.createdAt,
        added_by: undefined,
      })),
      total,
    };
  }

  async addSuppression(organizationId: string, data: { email?: string; phone?: string; pushToken?: string; reason?: string; details?: string }): Promise<NotificationSuppressionEntity> {
    const email = data.email?.trim().toLowerCase() || undefined;
    const phone = data.phone?.trim() || undefined;
    if (!email && !phone && !data.pushToken?.trim()) throw new BadRequestException('Email, phone, or push token is required');
    const channel = email ? NotificationChannel.EMAIL : phone ? NotificationChannel.SMS : NotificationChannel.PUSH;
    const allowedReasons = ['bounce', 'complaint', 'unsubscribe', 'manual', 'invalid', 'blocked'];
    const reason = (data.reason || 'manual').toLowerCase();
    if (!allowedReasons.includes(reason)) throw new BadRequestException('Invalid suppression reason');
    const duplicate = await this.suppressionRepository.findOne({ where: { organizationId, channel, ...(email ? { email } : {}), ...(phone ? { phone } : {}), ...(data.pushToken ? { pushToken: data.pushToken } : {}) } });
    if (duplicate && (!duplicate.expiresAt || duplicate.expiresAt > new Date())) return duplicate;
    const row = this.suppressionRepository.create({ organizationId, channel, email, phone, pushToken: data.pushToken?.trim(), reason: reason as any, details: data.details?.trim() });
    return this.suppressionRepository.save(row);
  }

  async removeSuppression(organizationId: string, id: string): Promise<void> {
    const result = await this.suppressionRepository.delete({ id, organizationId });
    if (!result.affected) throw new NotFoundException('Suppression entry not found');
  }

  // ==================== SEGMENT METHODS ====================

  async createSegment(
    organizationId: string,
    userId: string,
    data: {
      key: string;
      name: string;
      description?: string;
      type?: SegmentType;
      definition?: any;
      metadata?: Record<string, any>;
    },
  ): Promise<NotificationSegmentEntity> {
    const organization = await this.organizationRepository.findOneByOrFail({ id: organizationId });
    const user = await this.userRepository.findOneByOrFail({ id: userId, organization_id: organizationId });

    const existing = await this.segmentRepository.findOne({
      where: { organizationId, key: data.key },
    });
    if (existing) {
      throw new BadRequestException(`Segment with key '${data.key}' already exists`);
    }

    const segment = this.segmentRepository.create({
      ...data,
      organization,
      createdBy: user,
      updatedBy: user,
      type: data.type || SegmentType.DYNAMIC,
    });

    const savedSegment = await this.segmentRepository.save(segment);

    // Calculate estimated size
    await this.recalculateSegment(savedSegment.id);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'NOTIFICATION_SEGMENT_CREATED',
      resourceType: 'notification_segment',
      resourceId: savedSegment.id,
      metadata: { key: savedSegment.key, type: savedSegment.type },
    });

    return savedSegment;
  }

  async recalculateSegment(segmentId: string, organizationId?: string): Promise<number> {
    const segment = await this.segmentRepository.findOne({
      where: { id: segmentId, ...(organizationId ? { organizationId } : {}) },
    });
    if (!segment) throw new NotFoundException('Segment not found');

    const estimatedSize = (await this.resolveSegmentUserIds(segment.organizationId, segment)).length;

    segment.estimatedSize = estimatedSize;
    segment.lastCalculatedAt = new Date();
    await this.segmentRepository.save(segment);

    return estimatedSize;
  }

  // ==================== PROVIDER METHODS ====================

  async listProviders(
    organizationId: string,
    filters: { channel?: NotificationChannel; isActive?: boolean; limit?: number; offset?: number } = {},
  ): Promise<{ data: Array<{
    id: string;
    name: string;
    channel: NotificationChannel;
    provider: string;
    capabilities: NotificationProviderEntity['capabilities'];
    priority: number;
    is_active: boolean;
    is_default: boolean;
    created_at: Date;
  }>; total: number }> {
    const limit = Math.min(100, Math.max(1, Math.trunc(filters.limit ?? 20)));
    const offset = Math.max(0, Math.trunc(filters.offset ?? 0));
    const qb = this.providerRepository
      .createQueryBuilder('provider')
      .where('provider.organization_id = :organizationId', { organizationId });

    if (filters.channel) qb.andWhere('provider.channel = :channel', { channel: filters.channel });
    if (filters.isActive !== undefined) qb.andWhere('provider.isActive = :isActive', { isActive: filters.isActive });

    const [providers, total] = await qb
      .orderBy('provider.priority', 'ASC')
      .addOrderBy('provider.createdAt', 'DESC')
      .skip(offset)
      .take(limit)
      .getManyAndCount();

    // Provider configuration contains credentials; never include it in list responses.
    return {
      data: providers.map(({ id, name, channel, provider, capabilities, priority, isActive, isDefault, createdAt }) => ({
        id,
        name,
        channel,
        provider,
        capabilities,
        priority,
        is_active: isActive,
        is_default: isDefault,
        created_at: createdAt,
      })),
      total,
    };
  }

  async createProvider(
    organizationId: string,
    userId: string,
    data: {
      name: string;
      channel: NotificationChannel;
      provider: string;
      configuration: Record<string, any>;
      capabilities?: any;
      priority?: number;
      isDefault?: boolean;
      isActive?: boolean;
    },
  ): Promise<Omit<NotificationProviderEntity, 'configuration'>> {
    if (!Object.values(NotificationChannel).includes(data.channel)) throw new BadRequestException('Unsupported notification channel');
    if (!data.name?.trim() || !data.provider?.trim()) throw new BadRequestException('Provider name and adapter are required');
    if (!data.configuration || typeof data.configuration !== 'object' || Array.isArray(data.configuration)) {
      throw new BadRequestException('Provider configuration must be an object');
    }
    if (data.priority !== undefined && (!Number.isInteger(Number(data.priority)) || Number(data.priority) < 0)) {
      throw new BadRequestException('Provider priority must be a non-negative integer');
    }
    const adapter = data.provider.toLowerCase();
    const credentials = data.configuration.credentials && typeof data.configuration.credentials === 'object'
      ? data.configuration.credentials
      : {};
    if (data.channel === NotificationChannel.EMAIL && adapter === 'resend') {
      if (typeof (credentials.apiKey || credentials.api_key) !== 'string' || !String(credentials.apiKey || credentials.api_key).trim()
        || typeof (data.configuration.fromEmail || data.configuration.from_email || data.configuration.from) !== 'string'
        || !String(data.configuration.fromEmail || data.configuration.from_email || data.configuration.from).trim()) {
        throw new BadRequestException('Resend configuration requires credentials.apiKey and fromEmail');
      }
    } else if ([NotificationChannel.SMS, NotificationChannel.WHATSAPP].includes(data.channel) && adapter === 'twilio') {
      if (typeof (credentials.accountSid || credentials.account_sid) !== 'string'
        || !/^AC[a-f0-9]{32}$/i.test(String(credentials.accountSid || credentials.account_sid))
        || typeof (credentials.authToken || credentials.auth_token) !== 'string'
        || !String(credentials.authToken || credentials.auth_token).trim()
        || !(data.configuration.fromNumber || data.configuration.from_number || credentials.fromNumber || data.configuration.messagingServiceSid || credentials.messagingServiceSid)) {
        throw new BadRequestException('Twilio configuration requires credentials.accountSid, credentials.authToken, and a from number or messaging service SID');
      }
    } else {
      throw new BadRequestException(`Adapter '${data.provider}' is not supported for channel '${data.channel}'`);
    }
    const organization = await this.organizationRepository.findOneByOrFail({ id: organizationId });
    await this.userRepository.findOneByOrFail({ id: userId, organization_id: organizationId });

    const encryptedConfiguration = { __encrypted: true, ciphertext: this.encryptSecret(JSON.stringify(data.configuration)) };
    const isActive = data.isActive !== false;
    const existingDefault = await this.providerRepository.findOne({ where: { organizationId, channel: data.channel, isActive: true, isDefault: true } });
    const isDefault = isActive && Boolean(data.isDefault || !existingDefault);
    if (isDefault) {
      // Unset other defaults for this channel
      await this.providerRepository
        .createQueryBuilder()
        .update(NotificationProviderEntity)
        .set({ isDefault: false })
        .where('organization_id = :organizationId AND channel = :channel', {
          organizationId,
          channel: data.channel,
        })
        .execute();
    }

    const provider = this.providerRepository.create({
      ...data,
      configuration: encryptedConfiguration,
      organization,
      isDefault,
      isActive,
    });

    const saved = await this.providerRepository.save(provider);
    const { configuration: _secretConfiguration, ...safeProvider } = saved;
    return safeProvider;
  }

  // ==================== WEBHOOK METHODS ====================

  async createWebhook(
    organizationId: string,
    userId: string,
    data: {
      name: string;
      url: string;
      events: string[];
      secret?: string;
      headers?: Record<string, string>;
    },
  ): Promise<Omit<NotificationWebhookEntity, 'secret'>> {
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(data.url);
    } catch {
      throw new BadRequestException('Webhook URL must be a valid HTTPS URL');
    }
    if (parsedUrl.protocol !== 'https:' || parsedUrl.username || parsedUrl.password || !Array.isArray(data.events) || !data.events.length) {
      throw new BadRequestException('Webhooks require an HTTPS URL and at least one event');
    }
    const organization = await this.organizationRepository.findOneByOrFail({ id: organizationId });
    await this.userRepository.findOneByOrFail({ id: userId, organization_id: organizationId });

    const webhook = this.webhookRepository.create({
      ...data,
      secret: data.secret ? this.encryptSecret(data.secret) : undefined,
      organization,
      isActive: true,
    });

    const saved = await this.webhookRepository.save(webhook);
    const { secret: _secret, ...safeWebhook } = saved;
    return safeWebhook;
  }

  async handleWebhookEvent(eventType: string, payload: any): Promise<void> {
    const organizationId = payload?.organizationId || payload?.organization_id || payload?.campaign?.organizationId;
    if (typeof organizationId !== 'string' || !organizationId) return;
    const webhooks = await this.webhookRepository.find({
      where: { organizationId, isActive: true },
    });

    for (const webhook of webhooks) {
      if (webhook.events.includes(eventType) || webhook.events.includes('*')) {
        // Send webhook asynchronously
        this.sendWebhook(webhook, eventType, payload).catch(error => {
          this.logger.error(`Webhook delivery failed for ${webhook.url}: ${error.message}`);
        });
      }
    }
  }

  private async sendWebhook(_webhook: NotificationWebhookEntity, eventType: string, _payload: any): Promise<void> {
    // Delivery is intentionally disabled until an SSRF-safe transport and
    // durable retry queue are configured; never report a log line as delivery.
    throw new ServiceUnavailableException(`Webhook delivery adapter is unavailable for event '${eventType}'`);
  }

  private encryptSecret(value: string): string {
    const key = this.configService.get<string>('DATA_ENCRYPTION_KEY')
      || this.configService.get<string>('CREDENTIAL_ENCRYPTION_KEY');
    if (!key || key.trim().length < 32) {
      throw new ServiceUnavailableException('Configure a 32-character DATA_ENCRYPTION_KEY before storing provider credentials');
    }
    return this.encryptionService.encrypt(value);
  }

  // ==================== ANALYTICS ====================

  async getCampaignAnalytics(organizationId: string, campaignId: string): Promise<any> {
    const campaign = await this.getCampaign(organizationId, campaignId);

    const analytics = await this.analyticsRepository.find({
      where: { campaignId },
      order: { date: 'ASC' },
    });

    const dispatches = await this.dispatchRepository
      .createQueryBuilder('dispatch')
      .select('dispatch.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .where('dispatch.campaign_id = :campaignId', { campaignId })
      .groupBy('dispatch.status')
      .getRawMany();

    const events = await this.eventRepository
      .createQueryBuilder('event')
      .select('event.eventType', 'event_type')
      .addSelect('COUNT(*)', 'count')
      .where('event.dispatch_id IN (SELECT id FROM notification_dispatches WHERE campaign_id = :campaignId)', { campaignId })
      .groupBy('event.eventType')
      .getRawMany();

    return {
      campaign: {
        id: campaign.id,
        name: campaign.name,
        status: campaign.status,
        startedAt: campaign.startedAt,
        completedAt: campaign.completedAt,
      },
      summary: dispatches.reduce((acc, d) => ({ ...acc, [d.status]: parseInt(d.count) }), {}),
      events: events.reduce((acc, e) => ({ ...acc, [e.event_type]: parseInt(e.count) }), {}),
      daily: analytics,
    };
  }

  async completeAbTest(organizationId: string, userId: string, campaignId: string): Promise<NotificationCampaignEntity> {
    const campaign = await this.getCampaign(organizationId, campaignId);
    if (campaign.status !== CampaignStatus.COMPLETED || !campaign.abTest?.enabled) {
      throw new BadRequestException('Only completed A/B test campaigns can select a winner');
    }
    if (campaign.metadata?.winner_variant) throw new BadRequestException('An A/B test winner has already been selected');
    const criteria = campaign.abTest.winnerCriteria;
    if (criteria !== 'open_rate' && criteria !== 'click_rate') {
      throw new BadRequestException(`Winner criterion '${criteria}' requires conversion or revenue tracking, which is not configured`);
    }

    const dispatches = await this.dispatchRepository.find({ where: { campaignId, organizationId } });
    if (dispatches.some((dispatch) => [NotificationStatus.DRAFT, NotificationStatus.SCHEDULED, NotificationStatus.SENDING].includes(dispatch.status))) {
      throw new BadRequestException('Wait for pending delivery retries before completing the A/B test');
    }
    const variants = campaign.abTest.variants.map((variant) => {
      const sent = dispatches.filter((dispatch) => dispatch.abTestVariant === variant.id && dispatch.sentAt);
      const engaged = sent.filter((dispatch) => criteria === 'open_rate' ? dispatch.openedAt : dispatch.clickedAt);
      const rate = sent.length ? engaged.length / sent.length : 0;
      return { id: variant.id, name: variant.name, sample_size: sent.length, engaged: engaged.length, rate };
    });
    const minimumSampleSize = Math.max(1, Number(campaign.abTest.minSampleSize) || 1);
    if (variants.some((variant) => variant.sample_size < minimumSampleSize)) {
      throw new BadRequestException(`Each variant needs at least ${minimumSampleSize} sent messages before selecting a winner`);
    }
    const winner = [...variants].sort((left, right) => right.rate - left.rate || left.id.localeCompare(right.id))[0];
    campaign.metadata = {
      ...campaign.metadata,
      winner_variant: winner.id,
      ab_test_result: { criterion: criteria, variants, selected_at: new Date().toISOString() },
    };
    campaign.updatedBy = await this.userRepository.findOneByOrFail({ id: userId, organization_id: organizationId });
    const saved = await this.campaignRepository.save(campaign);
    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'NOTIFICATION_AB_TEST_COMPLETED',
      resourceType: 'notification_campaign',
      resourceId: campaignId,
      metadata: { winner_variant: winner.id, criterion: criteria },
    });
    this.eventEmitter.emit('notification.ab_test.completed', { campaign: saved, result: campaign.metadata.ab_test_result });
    return saved;
  }

  // ==================== SCHEDULED JOBS ====================

  @Cron(CronExpression.EVERY_MINUTE)
  async processScheduledDispatches(): Promise<void> {
    const now = new Date();
    const campaigns = await this.campaignRepository.find({ where: { status: CampaignStatus.SCHEDULED }, take: 100 });
    for (const campaign of campaigns) {
      const startAt = campaign.schedule?.startAt ? new Date(campaign.schedule.startAt) : undefined;
      if (!startAt || Number.isNaN(startAt.getTime())) {
        campaign.status = CampaignStatus.FAILED;
        await this.campaignRepository.save(campaign);
        this.logger.error(`Scheduled campaign ${campaign.id} has an invalid startAt value`);
        continue;
      }
      if (startAt > now) continue;
      const claim = await this.campaignRepository.update(
        { id: campaign.id, organizationId: campaign.organizationId, status: CampaignStatus.SCHEDULED },
        { status: CampaignStatus.RUNNING, startedAt: now },
      );
      if (!claim.affected) continue;
      this.processCampaignDispatches(campaign.id).catch(async (error) => {
        this.logger.error(`Scheduled campaign processing failed for ${campaign.id}: ${error.message}`);
        await this.campaignRepository.update(
          { id: campaign.id, organizationId: campaign.organizationId, status: CampaignStatus.RUNNING },
          { status: CampaignStatus.FAILED },
        );
      });
    }

    const retryable = await this.dispatchRepository.createQueryBuilder('dispatch')
      .where('dispatch.status = :status', { status: NotificationStatus.DRAFT })
      .andWhere('dispatch.retryCount > 0')
      .andWhere('dispatch.retryCount < dispatch.maxRetries')
      .orderBy('dispatch.updatedAt', 'ASC')
      .take(100)
      .getMany();
    for (const dispatch of retryable) {
      try {
        await this.sendDispatch(dispatch.id);
      } catch (error) {
        this.logger.warn(`Retry ${dispatch.retryCount} failed for dispatch ${dispatch.id}: ${error.message}`);
      }
    }
  }

  @Cron(CronExpression.EVERY_HOUR)
  async updateCampaignAnalytics(): Promise<void> {
    // Aggregate daily analytics for running campaigns
    const runningCampaigns = await this.campaignRepository.find({
      where: { status: CampaignStatus.RUNNING },
    });

    for (const campaign of runningCampaigns) {
      await this.aggregateCampaignAnalytics(campaign.id);
    }
  }

  private async aggregateCampaignAnalytics(campaignId: string): Promise<void> {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const dispatches = await this.dispatchRepository
      .createQueryBuilder('dispatch')
      .where('dispatch.campaign_id = :campaignId', { campaignId })
      .getMany();

    const sent = dispatches.filter(d => d.sentAt && d.sentAt >= today).length;
    const delivered = dispatches.filter(d => d.deliveredAt && d.deliveredAt >= today).length;
    const opened = dispatches.filter(d => d.openedAt && d.openedAt >= today).length;
    const clicked = dispatches.filter(d => d.clickedAt && d.clickedAt >= today).length;
    const bounced = dispatches.filter(d => d.bouncedAt && d.bouncedAt >= today).length;
    const complained = dispatches.filter(d => d.complainedAt && d.complainedAt >= today).length;
    const unsubscribed = dispatches.filter(d => d.unsubscribedAt && d.unsubscribedAt >= today).length;
    const failed = dispatches.filter(d => d.status === NotificationStatus.FAILED).length;

    const analytics = this.analyticsRepository.create({
      campaignId,
      date: today,
      sent,
      delivered,
      opened,
      clicked,
      bounced,
      complained,
      unsubscribed,
      failed,
      openRate: sent > 0 ? (opened / sent) * 100 : 0,
      clickRate: sent > 0 ? (clicked / sent) * 100 : 0,
      bounceRate: sent > 0 ? (bounced / sent) * 100 : 0,
      complaintRate: sent > 0 ? (complained / sent) * 100 : 0,
      unsubscribeRate: sent > 0 ? (unsubscribed / sent) * 100 : 0,
      deliveryRate: sent > 0 ? (delivered / sent) * 100 : 0,
    });

    await this.analyticsRepository
      .createQueryBuilder()
      .insert()
      .into(CampaignAnalyticsEntity)
      .values(analytics)
      .onConflict('(campaign_id, date) DO UPDATE SET sent = EXCLUDED.sent, delivered = EXCLUDED.delivered, opened = EXCLUDED.opened, clicked = EXCLUDED.clicked, bounced = EXCLUDED.bounced, complained = EXCLUDED.complained, unsubscribed = EXCLUDED.unsubscribed, failed = EXCLUDED.failed, open_rate = EXCLUDED.open_rate, click_rate = EXCLUDED.click_rate, bounce_rate = EXCLUDED.bounce_rate, complaint_rate = EXCLUDED.complaint_rate, unsubscribe_rate = EXCLUDED.unsubscribe_rate, delivery_rate = EXCLUDED.delivery_rate')
      .execute();
  }

  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  async recalculateSegments(): Promise<void> {
    const segments = await this.segmentRepository.find({
      where: { type: In([SegmentType.DYNAMIC, SegmentType.BEHAVIORAL, SegmentType.PREDICTIVE]) },
    });

    for (const segment of segments) {
      try {
        await this.recalculateSegment(segment.id);
      } catch (error) {
        this.logger.error(`Failed to recalculate segment ${segment.id}: ${error.message}`);
      }
    }
  }
}
