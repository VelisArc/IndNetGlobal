import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { DeviceEntity } from '../entities/device.entity';
import webpush from 'web-push';

interface PushPayload {
  title: string;
  body: string;
  icon?: string;
  badge?: string;
  image?: string;
  data?: Record<string, any>;
  actions?: Array<{ action: string; title: string; icon?: string }>;
  tag?: string;
  renotify?: boolean;
  requireInteraction?: boolean;
  silent?: boolean;
  vibrate?: number[];
  timestamp?: number;
}

interface PushSubscription {
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
}

@Injectable()
export class PushNotificationService {
  private readonly logger = new Logger(PushNotificationService.name);
  private vapidKeys: { publicKey: string; privateKey: string } | null = null;

  constructor(
    @InjectRepository(DeviceEntity)
    private readonly deviceRepo: Repository<DeviceEntity>,
  ) {
    this.initializeVapid();
  }

  private initializeVapid(): void {
    const publicKey = process.env.VAPID_PUBLIC_KEY;
    const privateKey = process.env.VAPID_PRIVATE_KEY;
    const subject = process.env.VAPID_SUBJECT || 'mailto:admin@indnet.in';

    if (publicKey && privateKey) {
      this.vapidKeys = { publicKey, privateKey };
      webpush.setVapidDetails(subject, publicKey, privateKey);
      this.logger.log('VAPID keys configured for push notifications');
    } else {
      this.logger.warn('VAPID keys not configured - push notifications will not work');
    }
  }

  async registerDevice(
    organizationId: string,
    userId: string,
    deviceData: {
      deviceName: string;
      platform: string;
      platformVersion?: string;
      appVersion?: string;
      userAgent?: string;
      capabilities?: DeviceEntity['capabilities'];
      pushSubscription?: PushSubscription;
    }
  ): Promise<DeviceEntity> {
    // Check if device already exists (by push subscription endpoint)
    let device: DeviceEntity | null = null;

    if (deviceData.pushSubscription?.endpoint) {
      device = await this.deviceRepo.findOne({
        where: { push_subscription_endpoint: deviceData.pushSubscription.endpoint },
      });
    }

    if (!device) {
      // Check for existing device with same name/platform for this user
      device = await this.deviceRepo.findOne({
        where: {
          organization_id: organizationId,
          user_id: userId,
          device_name: deviceData.deviceName,
          platform: deviceData.platform,
        },
      });
    }

    if (device) {
      // Update existing device
      device.device_name = deviceData.deviceName;
      device.platform_version = deviceData.platformVersion;
      device.app_version = deviceData.appVersion;
      device.user_agent = deviceData.userAgent;
      device.capabilities = deviceData.capabilities;
      device.is_active = true;
      device.last_seen_at = new Date();

      if (deviceData.pushSubscription) {
        device.push_subscription_endpoint = deviceData.pushSubscription.endpoint;
        device.push_subscription_keys = deviceData.pushSubscription.keys;
      }
    } else {
      // Create new device
      device = this.deviceRepo.create({
        organization_id: organizationId,
        user_id: userId,
        device_name: deviceData.deviceName,
        platform: deviceData.platform,
        platform_version: deviceData.platformVersion,
        app_version: deviceData.appVersion,
        user_agent: deviceData.userAgent,
        capabilities: deviceData.capabilities,
        push_subscription_endpoint: deviceData.pushSubscription?.endpoint,
        push_subscription_keys: deviceData.pushSubscription?.keys,
        is_active: true,
        last_seen_at: new Date(),
      });
    }

    return this.deviceRepo.save(device);
  }

  async unregisterDevice(deviceId: string): Promise<void> {
    await this.deviceRepo.update(deviceId, {
      is_active: false,
      push_subscription_endpoint: null,
      push_subscription_keys: null,
    });
  }

  async sendToDevice(deviceId: string, payload: PushPayload): Promise<boolean> {
    const device = await this.deviceRepo.findOne({ where: { id: deviceId, is_active: true } });

    if (!device || !device.push_subscription_endpoint) {
      this.logger.warn(`Device ${deviceId} not found or no push subscription`);
      return false;
    }

    return this.sendPushNotification(
      {
        endpoint: device.push_subscription_endpoint,
        keys: device.push_subscription_keys!,
      },
      payload
    );
  }

  async sendToUser(
    organizationId: string,
    userId: string,
    payload: PushPayload,
    options: { platforms?: string[]; onlyPrimary?: boolean } = {}
  ): Promise<{ sent: number; failed: number }> {
    const query = this.deviceRepo
      .createQueryBuilder('d')
      .where('d.organization_id = :orgId', { orgId: organizationId })
      .andWhere('d.user_id = :userId', { userId })
      .andWhere('d.is_active = :active', { active: true })
      .andWhere('d.push_subscription_endpoint IS NOT NULL');

    if (options.platforms?.length) {
      query.andWhere('d.platform IN (:...platforms)', { platforms: options.platforms });
    }

    if (options.onlyPrimary) {
      query.andWhere('d.is_primary = :primary', { primary: true });
    }

    const devices = await query.getMany();

    let sent = 0;
    let failed = 0;

    for (const device of devices) {
      const success = await this.sendPushNotification(
        {
          endpoint: device.push_subscription_endpoint!,
          keys: device.push_subscription_keys!,
        },
        payload
      );

      if (success) {
        sent++;
      } else {
        failed++;
        // If push failed due to invalid subscription, mark device as inactive
        if (failed > 0) {
          await this.handleFailedPush(device.id);
        }
      }
    }

    return { sent, failed };
  }

  async sendToOrganization(
    organizationId: string,
    payload: PushPayload,
    options: { userIds?: string[]; platforms?: string[] } = {}
  ): Promise<{ sent: number; failed: number }> {
    const query = this.deviceRepo
      .createQueryBuilder('d')
      .where('d.organization_id = :orgId', { orgId: organizationId })
      .andWhere('d.is_active = :active', { active: true })
      .andWhere('d.push_subscription_endpoint IS NOT NULL');

    if (options.userIds?.length) {
      query.andWhere('d.user_id IN (:...userIds)', { userIds: options.userIds });
    }

    if (options.platforms?.length) {
      query.andWhere('d.platform IN (:...platforms)', { platforms: options.platforms });
    }

    const devices = await query.getMany();

    let sent = 0;
    let failed = 0;

    for (const device of devices) {
      const success = await this.sendPushNotification(
        {
          endpoint: device.push_subscription_endpoint!,
          keys: device.push_subscription_keys!,
        },
        payload
      );

      if (success) {
        sent++;
      } else {
        failed++;
        await this.handleFailedPush(device.id);
      }
    }

    return { sent, failed };
  }

  async sendToAll(payload: PushPayload): Promise<{ sent: number; failed: number }> {
    const devices = await this.deviceRepo.find({
      where: {
        is_active: true,
      },
    });

    // Filter devices with push subscriptions
    const subscribedDevices = devices.filter(d => d.push_subscription_endpoint);

    let sent = 0;
    let failed = 0;

    for (const device of subscribedDevices) {
      const success = await this.sendPushNotification(
        {
          endpoint: device.push_subscription_endpoint!,
          keys: device.push_subscription_keys!,
        },
        payload
      );

      if (success) {
        sent++;
      } else {
        failed++;
        await this.handleFailedPush(device.id);
      }
    }

    return { sent, failed };
  }

  private async sendPushNotification(subscription: PushSubscription, payload: PushPayload): Promise<boolean> {
    if (!this.vapidKeys) {
      this.logger.error('VAPID keys not configured');
      return false;
    }

    try {
      const pushPayload = JSON.stringify({
        title: payload.title,
        body: payload.body,
        icon: payload.icon || '/icons/icon-192x192.png',
        badge: payload.badge || '/icons/badge-72x72.png',
        image: payload.image,
        data: payload.data || {},
        actions: payload.actions,
        tag: payload.tag,
        renotify: payload.renotify,
        requireInteraction: payload.requireInteraction,
        silent: payload.silent,
        vibrate: payload.vibrate,
        timestamp: payload.timestamp || Date.now(),
      });

      await webpush.sendNotification(
        {
          endpoint: subscription.endpoint,
          keys: subscription.keys,
        },
        pushPayload
      );

      return true;
    } catch (error) {
      this.logger.error(`Push notification failed: ${error.message}`);

      // Handle specific error codes
      if (error.statusCode === 410 || error.statusCode === 404) {
        // Subscription expired or invalid
        return false;
      }

      return false;
    }
  }

  private async handleFailedPush(deviceId: string): Promise<void> {
    const device = await this.deviceRepo.findOne({ where: { id: deviceId } });
    if (device) {
      // Mark subscription as invalid
      device.push_subscription_endpoint = null;
      device.push_subscription_keys = null;
      await this.deviceRepo.save(device);
    }
  }

  async getUserDevices(organizationId: string, userId: string): Promise<DeviceEntity[]> {
    return this.deviceRepo.find({
      where: {
        organization_id: organizationId,
        user_id: userId,
        is_active: true,
      },
      order: { last_seen_at: 'DESC' },
    });
  }

  async setPrimaryDevice(deviceId: string, userId: string): Promise<void> {
    // Unset current primary
    await this.deviceRepo
      .createQueryBuilder()
      .update(DeviceEntity)
      .set({ is_primary: false })
      .where('user_id = :userId', { userId })
      .andWhere('is_primary = :primary', { primary: true })
      .execute();

    // Set new primary
    await this.deviceRepo.update(deviceId, { is_primary: true });
  }

  async updateDeviceCapabilities(deviceId: string, capabilities: DeviceEntity['capabilities']): Promise<void> {
    await this.deviceRepo.update(deviceId, { capabilities });
  }

  async updateDeviceLastSeen(deviceId: string): Promise<void> {
    await this.deviceRepo.update(deviceId, { last_seen_at: new Date() });
  }

  async cleanupInactiveDevices(daysInactive = 90): Promise<number> {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - daysInactive);

    const result = await this.deviceRepo
      .createQueryBuilder()
      .delete()
      .where('is_active = :active', { active: false })
      .andWhere('updated_at < :cutoff', { cutoff: cutoffDate })
      .execute();

    return result.affected || 0;
  }

  getVapidPublicKey(): string | null {
    return this.vapidKeys?.publicKey || null;
  }
}