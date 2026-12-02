import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { PushDevice, PushNotification, PushDeliveryLog } from '../entities/push-entities';
import { AuditService } from '../../audit/audit.service';

export interface RegisterDeviceDto {
  platform: 'ios' | 'android' | 'web';
  device_token: string;
  device_name?: string;
  device_model?: string;
  os_version?: string;
  app_version?: string;
  tags?: string[];
}

export interface SendNotificationDto {
  user_id?: string;
  title: string;
  body: string;
  data?: Record<string, any>;
  tags?: string[];
  scheduled_at?: Date;
}

@Injectable()
export class PushNotificationService {
  private readonly logger = new Logger(PushNotificationService.name);

  constructor(
    @InjectRepository(PushDevice)
    private readonly deviceRepo: Repository<PushDevice>,
    @InjectRepository(PushNotification)
    private readonly notificationRepo: Repository<PushNotification>,
    @InjectRepository(PushDeliveryLog)
    private readonly deliveryLogRepo: Repository<PushDeliveryLog>,
    @Inject(forwardRef(() => AuditService))
    private readonly auditService: AuditService,
  ) {}

  async registerDevice(organizationId: string, userId: string, dto: RegisterDeviceDto): Promise<PushDevice> {
    const existing = await this.deviceRepo.findOne({
      where: { organization_id: organizationId, user_id: userId, device_token: dto.device_token },
    });
    if (existing) {
      existing.platform = dto.platform;
      existing.device_name = dto.device_name ?? existing.device_name;
      existing.device_model = dto.device_model ?? existing.device_model;
      existing.os_version = dto.os_version ?? existing.os_version;
      existing.app_version = dto.app_version ?? existing.app_version;
      existing.tags = dto.tags ?? existing.tags;
      existing.status = 'active';
      existing.last_seen_at = new Date();
      return this.deviceRepo.save(existing);
    }

    const device = this.deviceRepo.create({
      organization_id: organizationId,
      user_id: userId,
      platform: dto.platform,
      device_token: dto.device_token,
      device_name: dto.device_name ?? null,
      device_model: dto.device_model ?? null,
      os_version: dto.os_version ?? null,
      app_version: dto.app_version ?? null,
      status: 'active',
      tags: dto.tags || [],
      last_seen_at: new Date(),
    });
    return this.deviceRepo.save(device);
  }

  async listDevices(organizationId: string, userId?: string): Promise<PushDevice[]> {
    const where: any = { organization_id: organizationId };
    if (userId) where.user_id = userId;
    return this.deviceRepo.find({ where, order: { created_at: 'DESC' } });
  }

  async deleteDevice(organizationId: string, userId: string, id: string): Promise<void> {
    const device = await this.deviceRepo.findOne({ where: { id, organization_id: organizationId } });
    if (!device) throw new NotFoundException('Push device not found');
    if (device.user_id !== userId) throw new ForbiddenException('Not your device');
    await this.deviceRepo.remove(device);
  }

  async sendNotification(organizationId: string, actorId: string, dto: SendNotificationDto): Promise<PushNotification> {
    const notification = this.notificationRepo.create({
      organization_id: organizationId,
      user_id: dto.user_id ?? null,
      title: dto.title,
      body: dto.body,
      data: dto.data || {},
      status: 'pending',
      target_count: 0,
      sent_count: 0,
      failed_count: 0,
      scheduled_at: dto.scheduled_at ?? null,
    });
    const saved = await this.notificationRepo.save(notification);

    // Resolve target devices
    const where: any = { organization_id: organizationId, status: 'active' };
    if (dto.user_id) where.user_id = dto.user_id;
    if (dto.tags && dto.tags.length > 0) {
      // devices with any matching tag
    }
    const devices = await this.deviceRepo.find({ where });
    notification.target_count = devices.length;

    let sent = 0, failed = 0;
    for (const device of devices) {
      try {
        // Provider integration point (FCM/APNS/WebPush) — stubbed for now
        await this.deliveryLogRepo.save(this.deliveryLogRepo.create({
          organization_id: organizationId,
          notification_id: saved.id,
          device_id: device.id,
          user_id: device.user_id,
          platform: device.platform,
          status: 'sent',
        }));
        sent++;
      } catch (err: any) {
        failed++;
        await this.deliveryLogRepo.save(this.deliveryLogRepo.create({
          organization_id: organizationId,
          notification_id: saved.id,
          device_id: device.id,
          user_id: device.user_id,
          platform: device.platform,
          status: 'failed',
          error_message: err?.message || 'Unknown error',
        }));
      }
    }

    notification.sent_count = sent;
    notification.failed_count = failed;
    notification.status = sent > 0 ? 'sent' : 'failed';
    notification.sent_at = new Date();
    await this.notificationRepo.save(notification);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: actorId,
      action: 'push.notification.send',
      resource_type: 'push_notification',
      resource_id: saved.id,
      metadata: { title: dto.title, target_count: devices.length, sent, failed },
    });

    return saved;
  }

  async listNotifications(organizationId: string, { page, limit }: { page?: number; limit?: number }) {
    const p = Math.max(page ?? 1, 1);
    const l = Math.min(limit ?? 20, 100);
    const [items, total] = await this.notificationRepo.findAndCount({
      where: { organization_id: organizationId },
      order: { created_at: 'DESC' },
      skip: (p - 1) * l,
      take: l,
    });
    return { items, total, page: p, limit: l };
  }

  async getDeliveryStats(organizationId: string) {
    const totalNotifications = await this.notificationRepo.count({ where: { organization_id: organizationId } });
    const totalSent = await this.deliveryLogRepo.count({ where: { organization_id: organizationId, status: 'sent' } });
    const totalFailed = await this.deliveryLogRepo.count({ where: { organization_id: organizationId, status: 'failed' } });
    return { total_notifications: totalNotifications, total_sent: totalSent, total_failed: totalFailed };
  }
}
