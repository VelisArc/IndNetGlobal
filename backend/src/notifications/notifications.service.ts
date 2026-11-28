import { Injectable } from '@nestjs/common';
import { NotificationService } from './services/notification.service';

interface NotificationRequest {
  channel?: 'email' | 'in_app' | 'sms' | 'push';
  config?: Record<string, any>;
  template?: string;
  data?: Record<string, any>;
  userId?: string;
  organizationId?: string;
  type?: string;
  title?: string;
  message?: string;
  email?: string;
  metadata?: Record<string, any>;
  priority?: string;
}

/** Compatibility facade for ecosystem modules using the shared send contract. */
@Injectable()
export class NotificationsService {
  constructor(private readonly notificationService: NotificationService) {}

  async send(request: NotificationRequest): Promise<boolean> {
    const data = request.data ?? request.metadata ?? {};
    const templateKey = request.template ?? request.type;
    const rendered = templateKey
      ? this.notificationService.renderTemplate(templateKey, data)
      : null;
    const title = request.title ?? rendered?.title ?? this.humanize(templateKey ?? 'Notification');
    const body =
      request.message ?? rendered?.body ?? this.formatData(data, title);
    const notificationType = templateKey ?? 'system';
    const channel = request.channel;
    const userId = request.userId ?? request.config?.userId;

    if (channel === 'email' || request.email) {
      const recipient = request.config?.to ?? request.email;
      if (!recipient) return false;
      return this.notificationService.sendEmail({
        to: recipient,
        subject: title,
        text: body,
      });
    }

    if (channel === 'sms') {
      const recipient = request.config?.to ?? request.config?.phone;
      return recipient
        ? this.notificationService.sendSms(String(recipient), body)
        : false;
    }

    if (channel === 'push') {
      if (!userId) return false;
      const result = await this.notificationService.sendPush(userId, {
        title,
        body,
        data,
      });
      return result.sent;
    }

    if (channel === 'in_app' || userId) {
      if (!userId) return false;
      return this.notificationService.sendInApp(userId, {
        title,
        body,
        type: notificationType,
        priority: request.priority ?? rendered?.priority,
        metadata: data,
      });
    }

    return false;
  }

  private humanize(value: string): string {
    return value
      .replace(/[_-]+/g, ' ')
      .replace(/\b\w/g, (letter) => letter.toUpperCase());
  }

  private formatData(data: Record<string, any>, title: string): string {
    const entries = Object.entries(data).filter(([, value]) => value != null);
    if (entries.length === 0) return title;
    return entries
      .map(([key, value]) => {
        const readableKey = this.humanize(key);
        const readableValue =
          typeof value === 'string' ? value : JSON.stringify(value);
        return `${readableKey}: ${readableValue}`;
      })
      .join('\n');
  }
}
