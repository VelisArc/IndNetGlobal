import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { NotificationTemplate } from './entities/notification-template.entity';
import { NotificationPreference } from './entities/notification-preference.entity';
import { NotificationBroadcast } from './entities/notification-broadcast.entity';
import { AuditService } from '../audit/audit.service';

@Injectable()
export class AdvancedNotificationsService {
  constructor(
    @InjectRepository(NotificationTemplate)
    private readonly templateRepo: Repository<NotificationTemplate>,
    @InjectRepository(NotificationPreference)
    private readonly preferenceRepo: Repository<NotificationPreference>,
    @InjectRepository(NotificationBroadcast)
    private readonly broadcastRepo: Repository<NotificationBroadcast>,
    private readonly auditService: AuditService,
  ) {}

  // ==================== TEMPLATES ====================

  async createTemplate(
    orgId: string,
    userId: string,
    dto: {
      template_name: string;
      channel: string;
      subject: string;
      body: string;
      variables?: Record<string, any>;
      default_values?: Record<string, any>;
      localization?: Record<string, any>;
      metadata?: Record<string, any>;
    },
  ) {
    const validChannels = ['email', 'sms', 'push', 'in_app', 'slack', 'teams', 'webhook'];
    if (!validChannels.includes(dto.channel)) {
      throw new BadRequestException(`Invalid channel. Valid: ${validChannels.join(', ')}`);
    }

    const template = this.templateRepo.create({
      organization_id: orgId,
      template_name: dto.template_name,
      channel: dto.channel,
      subject: dto.subject,
      body: dto.body,
      variables: dto.variables || {},
      default_values: dto.default_values || {},
      localization: dto.localization || {},
      metadata: dto.metadata || {},
    });

    return this.templateRepo.save(template);
  }

  async getTemplates(orgId: string, channel?: string) {
    const where: any = { organization_id: orgId, is_active: true };
    if (channel) where.channel = channel;

    return this.templateRepo.find({ where, order: { template_name: 'ASC' } });
  }

  async renderTemplate(
    orgId: string,
    templateId: string,
    variables: Record<string, any>,
  ) {
    const template = await this.templateRepo.findOne({
      where: { id: templateId, organization_id: orgId, is_active: true },
    });
    if (!template) throw new NotFoundException('Template not found');

    let renderedBody = template.body;
    let renderedSubject = template.subject;

    // Replace variables in body and subject
    const allVars = { ...template.default_values, ...variables };
    for (const [key, value] of Object.entries(allVars)) {
      const regex = new RegExp(`{{\\s*${key}\\s*}}`, 'g');
      renderedBody = renderedBody.replace(regex, String(value));
      renderedSubject = renderedSubject.replace(regex, String(value));
    }

    return {
      template_id: templateId,
      channel: template.channel,
      subject: renderedSubject,
      body: renderedBody,
      variables_used: Object.keys(allVars),
    };
  }

  // ==================== PREFERENCES ====================

  async setPreference(
    orgId: string,
    userId: string,
    dto: {
      notification_category: string;
      channel: string;
      is_enabled: boolean;
      quiet_hours?: Record<string, any>;
    },
  ) {
    let preference = await this.preferenceRepo.findOne({
      where: {
        organization_id: orgId,
        user_id: userId,
        notification_category: dto.notification_category,
        channel: dto.channel,
      },
    });

    if (preference) {
      Object.assign(preference, {
        is_enabled: dto.is_enabled,
        quiet_hours: dto.quiet_hours || {},
      });
    } else {
      preference = this.preferenceRepo.create({
        organization_id: orgId,
        user_id: userId,
        notification_category: dto.notification_category,
        channel: dto.channel,
        is_enabled: dto.is_enabled,
        quiet_hours: dto.quiet_hours || {},
      });
    }

    return this.preferenceRepo.save(preference);
  }

  async getPreferences(orgId: string, user_id: string) {
    return this.preferenceRepo.find({
      where: { organization_id: orgId, user_id: user_id },
    });
  }

  // ==================== BROADCASTS ====================

  async createBroadcast(
    orgId: string,
    userId: string,
    dto: {
      title: string;
      message: string;
      channels: string[];
      target_users?: string[];
      target_roles?: string[];
      target_filters?: Record<string, any>;
      scheduled_at?: Date;
    },
  ) {
    const broadcast = this.broadcastRepo.create({
      organization_id: orgId,
      title: dto.title,
      message: dto.message,
      channels: dto.channels,
      target_users: dto.target_users || [],
      target_roles: dto.target_roles || [],
      target_filters: dto.target_filters || {},
      status: dto.scheduled_at ? 'scheduled' : 'draft',
      scheduled_at: dto.scheduled_at,
    });

    return this.broadcastRepo.save(broadcast);
  }

  async getBroadcasts(orgId: string) {
    return this.broadcastRepo.find({
      where: { organization_id: orgId },
      order: { created_at: 'DESC' },
    });
  }

  async sendBroadcast(orgId: string, broadcastId: string, user_id: string) {
    const broadcast = await this.broadcastRepo.findOne({
      where: { id: broadcastId, organization_id: orgId },
    });
    if (!broadcast) throw new NotFoundException('Broadcast not found');

    broadcast.status = 'sending';
    broadcast.sent_at = new Date();

    // Simulate sending
    broadcast.recipient_count = broadcast.target_users.length || 100;
    broadcast.delivered_count = broadcast.recipient_count;
    broadcast.failed_count = 0;
    broadcast.status = 'sent';

    return this.broadcastRepo.save(broadcast);
  }

  // ==================== NOTIFICATION DASHBOARD ====================

  async getNotificationDashboard(orgId: string) {
    const [templates, preferences, broadcasts] = await Promise.all([
      this.templateRepo.find({ where: { organization_id: orgId } }),
      this.preferenceRepo.find({ where: { organization_id: orgId } }),
      this.broadcastRepo.find({ where: { organization_id: orgId } }),
    ]);

    return {
      total_templates: templates.length,
      templates_by_channel: {},
      total_preferences: preferences.length,
      enabled_preferences: preferences.filter((p) => p.is_enabled).length,
      total_broadcasts: broadcasts.length,
      sent_broadcasts: broadcasts.filter((b) => b.status === 'sent').length,
      draft_broadcasts: broadcasts.filter((b) => b.status === 'draft').length,
      scheduled_broadcasts: broadcasts.filter((b) => b.status === 'scheduled').length,
      total_delivered: broadcasts.reduce((a, b) => a + b.delivered_count, 0),
      total_failed: broadcasts.reduce((a, b) => a + b.failed_count, 0),
    };
  }
}
