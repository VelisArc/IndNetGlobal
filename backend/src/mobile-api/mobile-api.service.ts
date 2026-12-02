import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, LessThan, MoreThan, Between } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import * as crypto from 'crypto';

import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';

import {
  MobileDevice,
  MobilePlatform,
  DeviceStatus,
  PushNotification,
  PushNotificationStatus,
  PushCampaign,
  AppVersion,
  AppVersionStatus,
  MobileFeatureFlag,
  MobileAnalyticsEvent,
  MobileSession,
  MobileCrashReport,
  MobileAbTest,
} from './entities';

import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/services/notification.service';

interface PushProviderConfig {
  apns?: {
    keyId: string;
    teamId: string;
    bundleId: string;
    privateKey: string;
    production: boolean;
  };
  fcm?: {
    projectId: string;
    privateKey: string;
    clientEmail: string;
  };
}

@Injectable()
export class MobileApiService {
  private readonly logger = new Logger(MobileApiService.name);
  private pushConfigs = new Map<string, PushProviderConfig>();

  constructor(
    @InjectRepository(MobileDevice)
    private readonly deviceRepo: Repository<MobileDevice>,
    @InjectRepository(PushNotification)
    private readonly notificationRepo: Repository<PushNotification>,
    @InjectRepository(PushCampaign)
    private readonly campaignRepo: Repository<PushCampaign>,
    @InjectRepository(AppVersion)
    private readonly appVersionRepo: Repository<AppVersion>,
    @InjectRepository(MobileFeatureFlag)
    private readonly featureFlagRepo: Repository<MobileFeatureFlag>,
    @InjectRepository(MobileAnalyticsEvent)
    private readonly analyticsEventRepo: Repository<MobileAnalyticsEvent>,
    @InjectRepository(MobileSession)
    private readonly sessionRepo: Repository<MobileSession>,
    @InjectRepository(MobileCrashReport)
    private readonly crashReportRepo: Repository<MobileCrashReport>,
    @InjectRepository(MobileAbTest)
    private readonly abTestRepo: Repository<MobileAbTest>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
    private readonly httpService: HttpService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  // ==================== DEVICE MANAGEMENT ====================

  async registerDevice(
    organizationId: string,
    userId: string,
    data: {
      platform: MobilePlatform;
      pushToken: string;
      deviceId?: string;
      deviceModel?: string;
      osVersion?: string;
      appVersion?: string;
      buildNumber?: string;
      capabilities?: Record<string, any>;
    },
  ): Promise<MobileDevice> {
    await this.validateOrgAccess(userId, organizationId);

    // Check if device already registered
    let device = await this.deviceRepo.findOne({
      where: { organization_id: organizationId, user_id: userId, device_id: data.deviceId },
    });

    if (device) {
      // Update existing device
      device.push_token = data.pushToken;
      device.device_model = data.deviceModel || device.device_model;
      device.os_version = data.osVersion || device.os_version;
      device.app_version = data.appVersion || device.app_version;
      device.build_number = data.buildNumber || device.build_number;
      device.capabilities = data.capabilities || device.capabilities;
      device.status = DeviceStatus.ACTIVE;
      device.last_active_at = new Date();
      device.unregistered_at = null;
    } else {
      device = this.deviceRepo.create({
        organization_id: organizationId,
        user_id: userId,
        platform: data.platform,
        push_token: data.pushToken,
        device_id: data.deviceId,
        device_model: data.deviceModel,
        os_version: data.osVersion,
        app_version: data.appVersion,
        build_number: data.buildNumber,
        capabilities: data.capabilities,
        status: DeviceStatus.ACTIVE,
        registered_at: new Date(),
        last_active_at: new Date(),
      });
    }

    const saved = await this.deviceRepo.save(device);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'mobile_device_registered',
      resource_type: 'mobile_device',
      resource_id: saved.id,
      metadata: { platform: data.platform },
    });

    return saved;
  }

  async unregisterDevice(organizationId: string, userId: string, deviceId: string): Promise<void> {
    const device = await this.deviceRepo.findOne({
      where: { organization_id: organizationId, user_id: userId, device_id: deviceId },
    });
    if (!device) throw new NotFoundException('Device not found');

    device.status = DeviceStatus.UNREGISTERED;
    device.unregistered_at = new Date();
    await this.deviceRepo.save(device);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'mobile_device_unregistered',
      resource_type: 'mobile_device',
      resource_id: device.id,
    });
  }

  async getDevices(organizationId: string, userId?: string): Promise<MobileDevice[]> {
    const qb = this.deviceRepo.createQueryBuilder('d').where('d.organization_id = :orgId', { orgId: organizationId });
    if (userId) qb.andWhere('d.user_id = :userId', { userId });
    return qb.orderBy('d.last_active_at', 'DESC').getMany();
  }

  async updateDeviceActivity(organizationId: string, deviceId: string): Promise<void> {
    await this.deviceRepo.update(
      { id: deviceId, organization_id: organizationId },
      { last_active_at: new Date(), status: DeviceStatus.ACTIVE },
    );
  }

  // ==================== PUSH NOTIFICATIONS ====================

  async configurePushProvider(organizationId: string, config: PushProviderConfig): Promise<void> {
    this.pushConfigs.set(organizationId, config);
  }

  async sendPushNotification(
    organizationId: string,
    data: {
      deviceIds?: string[];
      userIds?: string[];
      title: string;
      body: string;
      data?: Record<string, any>;
      options?: Record<string, any>;
      apnsConfig?: Record<string, any>;
      fcmConfig?: Record<string, any>;
      campaignId?: string;
    },
  ): Promise<PushNotification[]> {
    const config = this.pushConfigs.get(organizationId);
    if (!config) throw new BadRequestException('Push provider not configured');

    let devices: MobileDevice[] = [];

    if (data.deviceIds?.length) {
      devices = await this.deviceRepo.find({
        where: { id: In(data.deviceIds), organization_id: organizationId, status: DeviceStatus.ACTIVE },
      });
    } else if (data.userIds?.length) {
      devices = await this.deviceRepo.find({
        where: { user_id: In(data.userIds), organization_id: organizationId, status: DeviceStatus.ACTIVE },
      });
    } else {
      throw new BadRequestException('Either deviceIds or userIds must be provided');
    }

    const notifications: PushNotification[] = [];

    for (const device of devices) {
      const notification = this.notificationRepo.create({
        organization_id: organizationId,
        device_id: device.id,
        campaign_id: data.campaignId,
        title: data.title,
        body: data.body,
        data: data.data,
        options: data.options,
        apns_config: data.apnsConfig,
        fcm_config: data.fcmConfig,
        status: PushNotificationStatus.PENDING,
      });

      notifications.push(notification);
    }

    const saved = await this.notificationRepo.save(notifications);

    // Send asynchronously
    this.processPushNotifications(saved, config).catch((err) => {
      this.logger.error(`Push notification processing failed: ${err.message}`);
    });

    return saved;
  }

  private async processPushNotifications(notifications: PushNotification[], config: PushProviderConfig): Promise<void> {
    for (const notification of notifications) {
      try {
        const device = await this.deviceRepo.findOne({ where: { id: notification.device_id } });
        if (!device || device.status !== DeviceStatus.ACTIVE) {
          notification.status = PushNotificationStatus.FAILED;
          notification.error_message = 'Device not active';
          await this.notificationRepo.save(notification);
          continue;
        }

        let success = false;

        if (device.platform === MobilePlatform.IOS && config.apns) {
          success = await this.sendApnsNotification(device.push_token, notification, config.apns);
        } else if (device.platform === MobilePlatform.ANDROID && config.fcm) {
          success = await this.sendFcmNotification(device.push_token, notification, config.fcm);
        }

        notification.status = success ? PushNotificationStatus.SENT : PushNotificationStatus.FAILED;
        notification.sent_at = new Date();
        if (!success) notification.error_message = 'Provider returned error';
        await this.notificationRepo.save(notification);
      } catch (error) {
        notification.status = PushNotificationStatus.FAILED;
        notification.error_message = error.message;
        notification.retry_count++;
        await this.notificationRepo.save(notification);
      }
    }
  }

  private async sendApnsNotification(
    token: string,
    notification: PushNotification,
    config: PushProviderConfig['apns'],
  ): Promise<boolean> {
    // Simplified APNs implementation - in production use proper JWT auth
    this.logger.log(`Sending APNs notification to ${token.substring(0, 20)}...`);
    return true; // Mock success
  }

  private async sendFcmNotification(
    token: string,
    notification: PushNotification,
    config: PushProviderConfig['fcm'],
  ): Promise<boolean> {
    // Simplified FCM implementation
    this.logger.log(`Sending FCM notification to ${token.substring(0, 20)}...`);
    return true; // Mock success
  }

  // ==================== PUSH CAMPAIGNS ====================

  async createPushCampaign(
    organizationId: string,
    userId: string,
    data: {
      type: PushCampaign['type'];
      name: string;
      description?: string;
      title: string;
      body: string;
      data?: Record<string, any>;
      targeting?: Record<string, any>;
      abTestConfig?: Record<string, any>;
      scheduledAt?: Date;
    },
  ): Promise<PushCampaign> {
    await this.validateOrgAccess(userId, organizationId);

    const campaign = this.campaignRepo.create({
      organization_id: organizationId,
      type: data.type,
      name: data.name,
      description: data.description,
      title: data.title,
      body: data.body,
      data: data.data,
      targeting: data.targeting,
      ab_test_config: data.abTestConfig,
      scheduled_at: data.scheduledAt,
      status: data.scheduledAt ? 'scheduled' : 'draft',
      created_by: userId,
    });

    const saved = await this.campaignRepo.save(campaign);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'push_campaign_created',
      resource_type: 'push_campaign',
      resource_id: saved.id,
      metadata: { type: data.type, name: data.name },
    });

    return saved;
  }

  async startPushCampaign(organizationId: string, campaignId: string, userId: string): Promise<PushCampaign> {
    const campaign = await this.campaignRepo.findOne({
      where: { id: campaignId, organization_id: organizationId },
    });
    if (!campaign) throw new NotFoundException('Campaign not found');

    if (campaign.status !== 'draft' && campaign.status !== 'scheduled') {
      throw new BadRequestException('Campaign cannot be started');
    }

    campaign.status = 'running';
    campaign.started_at = new Date();
    await this.campaignRepo.save(campaign);

    // Execute campaign
    this.executeCampaign(campaign).catch((err) => {
      this.logger.error(`Campaign execution failed: ${err.message}`);
    });

    return campaign;
  }

  private async executeCampaign(campaign: PushCampaign): Promise<void> {
    const config = this.pushConfigs.get(campaign.organization_id);
    if (!config) return;

    // Get target devices based on targeting criteria
    const devices = await this.getTargetedDevices(campaign.organization_id, campaign.targeting);

    // Handle A/B test
    if (campaign.ab_test_config) {
      this.executeAbTestCampaign(campaign, devices, config).catch(() => {});
      return;
    }

    // Send to all targeted devices
    const batchSize = 100;
    for (let i = 0; i < devices.length; i += batchSize) {
      const batch = devices.slice(i, i + batchSize);
      await this.sendPushNotification(campaign.organization_id, {
        deviceIds: batch.map((d) => d.id),
        title: campaign.title,
        body: campaign.body,
        data: campaign.data,
        campaignId: campaign.id,
      });
    }

    campaign.status = 'completed';
    campaign.completed_at = new Date();
    await this.campaignRepo.save(campaign);
  }

  private async executeAbTestCampaign(
    campaign: PushCampaign,
    devices: MobileDevice[],
    config: PushProviderConfig,
  ): Promise<void> {
    const variants = campaign.ab_test_config.variants || [];
    const totalWeight = variants.reduce((sum, v) => sum + (v.weight || 0), 0);

    for (const variant of variants) {
      const variantDevices = devices.filter(() => Math.random() < (variant.weight || 0) / totalWeight);
      await this.sendPushNotification(campaign.organization_id, {
        deviceIds: variantDevices.map((d) => d.id),
        title: campaign.title,
        body: campaign.body,
        data: { ...campaign.data, ab_variant: variant.key },
        campaignId: campaign.id,
      });
    }
  }

  private async getTargetedDevices(organizationId: string, targeting: Record<string, any>): Promise<MobileDevice[]> {
    const qb = this.deviceRepo
      .createQueryBuilder('d')
      .where('d.organization_id = :orgId', { orgId: organizationId })
      .andWhere('d.status = :status', { status: DeviceStatus.ACTIVE });

    if (targeting?.platforms?.length) {
      qb.andWhere('d.platform IN (:...platforms)', { platforms: targeting.platforms });
    }
    if (targeting?.appVersions?.length) {
      qb.andWhere('d.app_version IN (:...appVersions)', { appVersions: targeting.appVersions });
    }
    if (targeting?.osVersions?.length) {
      qb.andWhere('d.os_version IN (:...osVersions)', { osVersions: targeting.osVersions });
    }
    if (targeting?.deviceModels?.length) {
      qb.andWhere('d.device_model IN (:...deviceModels)', { deviceModels: targeting.deviceModels });
    }
    if (targeting?.lastActiveAfter) {
      qb.andWhere('d.last_active_at >= :date', { date: new Date(targeting.lastActiveAfter) });
    }
    if (targeting?.userSegments?.length) {
      // Would join with user segments
    }

    return qb.getMany();
  }

  async getPushCampaigns(
    organizationId: string,
    filters?: { status?: string; type?: string; limit?: number; offset?: number },
  ): Promise<{ data: PushCampaign[]; total: number }> {
    const qb = this.campaignRepo
      .createQueryBuilder('c')
      .leftJoinAndSelect('c.creator', 'u')
      .where('c.organization_id = :orgId', { orgId: organizationId });

    if (filters?.status) qb.andWhere('c.status = :status', { status: filters.status });
    if (filters?.type) qb.andWhere('c.type = :type', { type: filters.type });

    const total = await qb.getCount();
    qb.orderBy('c.created_at', 'DESC');
    if (filters?.limit) qb.limit(filters.limit);
    if (filters?.offset) qb.offset(filters.offset);

    const data = await qb.getMany();
    return { data, total };
  }

  // ==================== APP VERSIONS ====================

  async createAppVersion(
    organizationId: string,
    userId: string,
    data: {
      platform: MobilePlatform;
      versionName: string;
      versionCode: number;
      releaseNotes?: string;
      changelog?: string;
      isMandatory?: boolean;
      isBeta?: boolean;
      minimumSupportedVersion?: Record<string, any>;
      rolloutPercentage?: number;
      rolloutCountries?: string[];
      downloadUrl?: string;
      packageName?: string;
      signatureHash?: string;
    },
  ): Promise<AppVersion> {
    await this.validateOrgAccess(userId, organizationId);

    // Check for duplicate version code
    const existing = await this.appVersionRepo.findOne({
      where: { organization_id: organizationId, platform: data.platform, version_code: data.versionCode },
    });
    if (existing) throw new BadRequestException('Version code already exists for this platform');

    const version = this.appVersionRepo.create({
      organization_id: organizationId,
      platform: data.platform,
      version_name: data.versionName,
      version_code: data.versionCode,
      release_notes: data.releaseNotes,
      changelog: data.changelog,
      is_mandatory: data.isMandatory || false,
      is_beta: data.isBeta || false,
      minimum_supported_version: data.minimumSupportedVersion,
      rollout_percentage: data.rolloutPercentage || 100,
      rollout_countries: data.rolloutCountries,
      download_url: data.downloadUrl,
      package_name: data.packageName,
      signature_hash: data.signatureHash,
      status: AppVersionStatus.DRAFT,
    });

    const saved = await this.appVersionRepo.save(version);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'app_version_created',
      resource_type: 'app_version',
      resource_id: saved.id,
      metadata: { platform: data.platform, version: data.versionName },
    });

    return saved;
  }

  async releaseAppVersion(
    organizationId: string,
    versionId: string,
    userId: string,
  ): Promise<AppVersion> {
    const version = await this.appVersionRepo.findOne({
      where: { id: versionId, organization_id: organizationId },
    });
    if (!version) throw new NotFoundException('App version not found');

    // Deprecate previous live version
    await this.appVersionRepo.update(
      { organization_id: organizationId, platform: version.platform, status: AppVersionStatus.LIVE },
      { status: AppVersionStatus.DEPRECATED },
    );

    version.status = AppVersionStatus.LIVE;
    version.released_by = userId;
    version.released_at = new Date();

    const saved = await this.appVersionRepo.save(version);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'app_version_released',
      resource_type: 'app_version',
      resource_id: versionId,
    });

    // Notify devices that need update
    this.notifyUpdateAvailable(saved).catch(() => {});

    return saved;
  }

  private async notifyUpdateAvailable(version: AppVersion): Promise<void> {
    const devices = await this.deviceRepo.find({
      where: {
        organization_id: version.organization_id,
        platform: version.platform,
        status: DeviceStatus.ACTIVE,
      },
    });

    const outdatedDevices = devices.filter((d) => {
      const deviceVersion = parseInt(d.build_number || '0');
      return deviceVersion < version.version_code;
    });

    if (outdatedDevices.length > 0) {
      await this.sendPushNotification(version.organization_id, {
        deviceIds: outdatedDevices.map((d) => d.id),
        title: 'App Update Available',
        body: `Version ${version.version_name} is now available with new features and improvements.`,
        data: { type: 'app_update', version: version.version_name, mandatory: version.is_mandatory },
      });
    }
  }

  async getAppVersions(
    organizationId: string,
    filters?: { platform?: MobilePlatform; status?: AppVersionStatus; limit?: number; offset?: number },
  ): Promise<{ data: AppVersion[]; total: number }> {
    const qb = this.appVersionRepo
      .createQueryBuilder('v')
      .leftJoinAndSelect('v.releaser', 'u')
      .where('v.organization_id = :orgId', { orgId: organizationId });

    if (filters?.platform) qb.andWhere('v.platform = :platform', { platform: filters.platform });
    if (filters?.status) qb.andWhere('v.status = :status', { status: filters.status });

    const total = await qb.getCount();
    qb.orderBy('v.version_code', 'DESC');
    if (filters?.limit) qb.limit(filters.limit);
    if (filters?.offset) qb.offset(filters.offset);

    const data = await qb.getMany();
    return { data, total };
  }

  async checkForUpdate(
    organizationId: string,
    data: { platform: MobilePlatform; currentVersionCode: number; country?: string },
  ): Promise<{ updateAvailable: boolean; version?: AppVersion; isMandatory: boolean }> {
    const qb = this.appVersionRepo
      .createQueryBuilder('v')
      .where('v.organization_id = :orgId', { orgId: organizationId })
      .andWhere('v.platform = :platform', { platform: data.platform })
      .andWhere('v.status = :status', { status: AppVersionStatus.LIVE })
      .andWhere('v.version_code > :currentVersion', { currentVersion: data.currentVersionCode });

    if (data.country) {
      qb.andWhere('(v.rollout_countries IS NULL OR :country = ANY(v.rollout_countries))', { country: data.country });
    }

    qb.andWhere('(v.rollout_percentage IS NULL OR v.rollout_percentage >= :random)', { random: Math.random() * 100 });

    const version = await qb.orderBy('v.version_code', 'ASC').getOne();

    if (version) {
      return { updateAvailable: true, version, isMandatory: version.is_mandatory };
    }

    return { updateAvailable: false, isMandatory: false };
  }

  // ==================== FEATURE FLAGS ====================

  async createFeatureFlag(
    organizationId: string,
    userId: string,
    data: {
      key: string;
      name: string;
      description?: string;
      variants: Record<string, any>;
      targeting?: Record<string, any>;
      rolloutPercentage?: number;
      defaultVariant?: string;
    },
  ): Promise<MobileFeatureFlag> {
    await this.validateOrgAccess(userId, organizationId);

    const existing = await this.featureFlagRepo.findOne({
      where: { organization_id: organizationId, key: data.key },
    });
    if (existing) throw new BadRequestException('Feature flag key already exists');

    const flag = this.featureFlagRepo.create({
      organization_id: organizationId,
      key: data.key,
      name: data.name,
      description: data.description,
      variants: data.variants,
      targeting: data.targeting,
      rollout_percentage: data.rolloutPercentage,
      default_variant: data.defaultVariant,
      is_active: true,
    });

    const saved = await this.featureFlagRepo.save(flag);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'feature_flag_created',
      resource_type: 'mobile_feature_flag',
      resource_id: saved.id,
      metadata: { key: data.key },
    });

    return saved;
  }

  async getFeatureFlags(organizationId: string, context?: Record<string, any>): Promise<MobileFeatureFlag[]> {
    const flags = await this.featureFlagRepo.find({
      where: { organization_id: organizationId, is_active: true },
    });

    // Evaluate targeting for each flag
    return flags.map((flag) => {
      const evaluated = this.evaluateFeatureFlag(flag, context);
      return { ...flag, evaluated_variant: evaluated };
    });
  }

  private evaluateFeatureFlag(flag: MobileFeatureFlag, context?: Record<string, any>): string {
    // Check targeting rules
    if (flag.targeting && context) {
      // Simplified targeting evaluation
      for (const [key, value] of Object.entries(flag.targeting)) {
        if (context[key] !== value) {
          return flag.default_variant || 'control';
        }
      }
    }

    // Check rollout percentage
    if (flag.rollout_percentage && flag.rollout_percentage < 100) {
      const hash = crypto.createHash('md5').update(`${flag.key}:${context?.user_id || 'anonymous'}`).digest('hex');
      const bucket = parseInt(hash.substring(0, 8), 16) % 100;
      if (bucket >= flag.rollout_percentage) {
        return flag.default_variant || 'control';
      }
    }

    // Return treatment variant (first non-default)
    const variants = Object.keys(flag.variants || {});
    return variants.find((v) => v !== flag.default_variant) || flag.default_variant || 'control';
  }

  // ==================== ANALYTICS ====================

  async trackEvent(
    organizationId: string,
    data: {
      userId?: string;
      deviceId?: string;
      sessionId: string;
      eventName: string;
      eventProperties?: Record<string, any>;
      userProperties?: Record<string, any>;
      deviceProperties?: Record<string, any>;
      appProperties?: Record<string, any>;
    },
  ): Promise<MobileAnalyticsEvent> {
    const event = this.analyticsEventRepo.create({
      organization_id: organizationId,
      user_id: data.userId,
      device_id: data.deviceId,
      session_id: data.sessionId,
      event_name: data.eventName,
      event_properties: data.eventProperties,
      user_properties: data.userProperties,
      device_properties: data.deviceProperties,
      app_properties: data.appProperties,
    });

    return this.analyticsEventRepo.save(event);
  }

  async startSession(
    organizationId: string,
    data: { userId?: string; deviceId?: string; sessionId: string; metadata?: Record<string, any> },
  ): Promise<MobileSession> {
    const session = this.sessionRepo.create({
      organization_id: organizationId,
      user_id: data.userId,
      device_id: data.deviceId,
      session_id: data.sessionId,
      started_at: new Date(),
      metadata: data.metadata,
    });

    return this.sessionRepo.save(session);
  }

  async endSession(organizationId: string, sessionId: string): Promise<void> {
    const session = await this.sessionRepo.findOne({
      where: { organization_id: organizationId, session_id: sessionId, ended_at: null },
    });
    if (session) {
      session.ended_at = new Date();
      session.duration_seconds = Math.floor((session.ended_at.getTime() - session.started_at.getTime()) / 1000);
      await this.sessionRepo.save(session);
    }
  }

  async reportCrash(
    organizationId: string,
    data: {
      userId?: string;
      deviceId?: string;
      appVersion: string;
      osVersion: string;
      deviceModel: string;
      crashType: string;
      crashMessage: string;
      stackTrace: string;
      threads?: Record<string, any>;
      binaryImages?: Record<string, any>;
      systemInfo?: Record<string, any>;
    },
  ): Promise<MobileCrashReport> {
    // Check for existing similar crash
    const existing = await this.crashReportRepo.findOne({
      where: {
        organization_id: organizationId,
        crash_type: data.crashType,
        crash_message: data.crashMessage,
        app_version: data.appVersion,
        status: In(['new', 'investigating']),
      },
    });

    if (existing) {
      existing.occurrences++;
      existing.last_occurred_at = new Date();
      if (data.userId) existing.user_id = data.userId;
      if (data.deviceId) existing.device_id = data.deviceId;
      return this.crashReportRepo.save(existing);
    }

    const crash = this.crashReportRepo.create({
      organization_id: organizationId,
      user_id: data.userId,
      device_id: data.deviceId,
      app_version: data.appVersion,
      os_version: data.osVersion,
      device_model: data.deviceModel,
      crash_type: data.crashType,
      crash_message: data.crashMessage,
      stack_trace: data.stackTrace,
      threads: data.threads,
      binary_images: data.binaryImages,
      system_info: data.systemInfo,
      first_occurred_at: new Date(),
      last_occurred_at: new Date(),
    });

    const saved = await this.crashReportRepo.save(crash);

    // Alert if critical
    if (data.crashType === 'fatal' || data.crashType === 'native') {
      this.notificationsService.sendNotification({
        organization_id: organizationId,
        type: 'mobile_crash_alert',
        title: 'Critical Crash Reported',
        message: `${data.crashType}: ${data.crashMessage} in v${data.appVersion}`,
        resource_type: 'mobile_crash_report',
        resource_id: saved.id,
      }).catch(() => {});
    }

    return saved;
  }

  async getCrashReports(
    organizationId: string,
    filters?: { status?: string; appVersion?: string; limit?: number; offset?: number },
  ): Promise<{ data: MobileCrashReport[]; total: number }> {
    const qb = this.crashReportRepo
      .createQueryBuilder('c')
      .leftJoinAndSelect('c.assignee', 'a')
      .where('c.organization_id = :orgId', { orgId: organizationId });

    if (filters?.status) qb.andWhere('c.status = :status', { status: filters.status });
    if (filters?.appVersion) qb.andWhere('c.app_version = :appVersion', { appVersion: filters.appVersion });

    const total = await qb.getCount();
    qb.orderBy('c.last_occurred_at', 'DESC');
    if (filters?.limit) qb.limit(filters.limit);
    if (filters?.offset) qb.offset(filters.offset);

    const data = await qb.getMany();
    return { data, total };
  }

  // ==================== A/B TESTING ====================

  async createAbTest(
    organizationId: string,
    userId: string,
    data: {
      key: string;
      name: string;
      description?: string;
      variants: Array<{ key: string; name: string; weight: number; config: Record<string, any> }>;
      targeting?: Record<string, any>;
      goals: Array<{
        event_name: string;
        metric_type: 'revenue' | 'conversion' | 'engagement' | 'retention';
        target_variant?: string;
      }>;
    },
  ): Promise<MobileAbTest> {
    await this.validateOrgAccess(userId, organizationId);

    const totalWeight = data.variants.reduce((sum, v) => sum + v.weight, 0);
    if (totalWeight !== 100) throw new BadRequestException('Variant weights must sum to 100');

    const test = this.abTestRepo.create({
      organization_id: organizationId,
      key: data.key,
      name: data.name,
      description: data.description,
      variants: data.variants,
      targeting: data.targeting,
      goals: data.goals,
      status: 'draft',
    });

    const saved = await this.abTestRepo.save(test);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'ab_test_created',
      resource_type: 'mobile_ab_test',
      resource_id: saved.id,
      metadata: { key: data.key },
    });

    return saved;
  }

  async startAbTest(organizationId: string, testId: string, userId: string): Promise<MobileAbTest> {
    const test = await this.abTestRepo.findOne({ where: { id: testId, organization_id: organizationId } });
    if (!test) throw new NotFoundException('A/B test not found');

    test.status = 'running';
    test.started_at = new Date();
    return this.abTestRepo.save(test);
  }

  async getAbTestVariant(
    organizationId: string,
    testKey: string,
    context: Record<string, any>,
  ): Promise<{ variant: string; config: Record<string, any> }> {
    const test = await this.abTestRepo.findOne({
      where: { organization_id: organizationId, key: testKey, status: 'running' },
    });

    if (!test) return { variant: 'control', config: {} };

    // Check targeting
    if (test.targeting) {
      for (const [key, value] of Object.entries(test.targeting)) {
        if (context[key] !== value) return { variant: 'control', config: {} };
      }
    }

    // Assign variant based on weights
    const hash = crypto.createHash('md5').update(`${test.key}:${context.user_id || context.device_id || 'anonymous'}`).digest('hex');
    const bucket = parseInt(hash.substring(0, 8), 16) % 100;

    let cumulative = 0;
    for (const variant of test.variants) {
      cumulative += variant.weight;
      if (bucket < cumulative) {
        return { variant: variant.key, config: variant.config };
      }
    }

    return { variant: test.variants[0].key, config: test.variants[0].config };
  }

  // ==================== SCHEDULED JOBS ====================

  @Cron(CronExpression.EVERY_HOUR)
  async processScheduledCampaigns(): Promise<void> {
    const now = new Date();
    const campaigns = await this.campaignRepo.find({
      where: { status: 'scheduled', scheduled_at: LessThan(now) },
    });

    for (const campaign of campaigns) {
      campaign.status = 'running';
      campaign.started_at = now;
      await this.campaignRepo.save(campaign);
      this.executeCampaign(campaign).catch(() => {});
    }
  }

  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  async cleanupOldData(): Promise<void> {
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    // Clean up old analytics events (keep aggregated)
    await this.analyticsEventRepo
      .createQueryBuilder()
      .delete()
      .where('created_at < :date', { date: thirtyDaysAgo })
      .execute();

    // Clean up old sessions
    await this.sessionRepo
      .createQueryBuilder()
      .delete()
      .where('ended_at < :date', { date: thirtyDaysAgo })
      .execute();

    // Clean up delivered notifications older than 7 days
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    await this.notificationRepo
      .createQueryBuilder()
      .delete()
      .where('status IN (:...statuses)', { statuses: [PushNotificationStatus.DELIVERED, PushNotificationStatus.OPENED] })
      .andWhere('delivered_at < :date', { date: sevenDaysAgo })
      .execute();
  }

  // ==================== UTILITIES ====================

  private async validateOrgAccess(userId: string, organization_id: string): Promise<void> {
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user || user.organization_id !== organization_id) {
      throw new ForbiddenException('Access denied to organization');
    }
  }
}
