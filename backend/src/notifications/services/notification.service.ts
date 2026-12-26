import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import * as nodemailer from 'nodemailer';
import { createHash, randomUUID } from 'crypto';
import { Notification } from '../entities/notification.entity';
import { NotificationDeliveryLog } from '../entities/notification-delivery-log.entity';
import { User } from '../../iam/entities/user.entity';
import { RealtimeGateway } from '../../realtime/realtime.gateway';
import { NotificationDeliveryJob } from '../entities/notification-delivery-job.entity';
import { workspaceNotificationChannels, workspaceEmailRequiresOptIn } from '../notification-channel-policy';
import { webhookAdminEnabled, webhookFingerprint, workspaceWebhook } from '../workspace-webhook';
import { WorkspaceWebhookConfigService } from './workspace-webhook-config.service';

export interface SendOptions {
  to: string | string[];
  subject: string;
  /** Internal attribution used to show this attempt to the signed-in recipient. */
  recipient_user_id?: string;
  notification_type?: string;
  idempotencyKey?: string;
  template?: string;
  context?: Record<string, any>;
  html?: string;
  text?: string;
}

type DeliveryEntry = {
  channel: 'in_app' | 'email' | 'sms' | 'push' | 'webhook';
  status: 'queued' | 'sent' | 'failed' | 'skipped';
  recipient_user_id?: string | null;
  recipient_org_id?: string | null;
  recipient?: string | null;
  notification_type?: string | null;
  subject?: string | null;
  provider?: string | null;
  provider_message_id?: string | null;
  error?: string | null;
  metadata?: Record<string, any> | null;
};

export interface WorkspaceNotification {
  type: string;
  title: string;
  body: string;
  priority?: string;
  metadata?: Record<string, any>;
}

export interface StagedNotifications {
  organizationId: string;
  rows: Notification[];
  queued: number;
  title: string;
  type: string;
  deliveries: DeliveryEntry[];
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

@Injectable()
export class NotificationService {
  private readonly logger = new Logger(NotificationService.name);

  constructor(
    @InjectRepository(Notification)
    private readonly notificationRepo: Repository<Notification>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(NotificationDeliveryLog)
    private readonly deliveryLogRepo: Repository<NotificationDeliveryLog>,
    private readonly realtime: RealtimeGateway,
    @Optional() private readonly webhookConfig?: WorkspaceWebhookConfigService,
  ) {}

  /**
   * Push a persisted notification to the recipient's open sockets. The header
   * bell subscribes to `notification:new`, so without this every notification
   * only appeared after the 60-second poll (or a refresh). Failures must never
   * break persistence.
   */
  private emitToRecipient(notification: Notification): void {
    try {
      this.realtime.emitNotification(notification.user_id, notification);
    } catch (err) {
      this.logger.warn(
        `Realtime notification push failed: ${
          err instanceof Error ? err.message : 'unknown error'
        }`,
      );
    }
  }

  /**
   * Persist one delivery attempt. Logging must never break the delivery path,
   * so every failure here is swallowed after being reported.
   */
  private async recordDelivery(entry: DeliveryEntry): Promise<void> {
    await this.recordDeliveries([entry]);
  }

  private async recordDeliveries(entries: DeliveryEntry[]): Promise<void> {
    if (entries.length === 0) return;
    try {
      await this.deliveryLogRepo.save(entries.map((entry) =>
        this.deliveryLogRepo.create({
          channel: entry.channel,
          status: entry.status,
          recipient_user_id: entry.recipient_user_id || null,
          recipient_org_id: entry.recipient_org_id || null,
          recipient: entry.recipient
            ? String(entry.recipient).slice(0, 320)
            : null,
          notification_type: entry.notification_type || null,
          subject: entry.subject ? String(entry.subject).slice(0, 300) : null,
          provider: entry.provider || null,
          provider_message_id: entry.provider_message_id || null,
          error: entry.error ? String(entry.error).slice(0, 2000) : null,
          metadata: entry.metadata || null,
        }),
      ), { chunk: 200 });
    } catch (error) {
      this.logger.warn(
        `Could not persist ${entries.length} notification delivery log(s): ${
          error instanceof Error ? error.message : 'unknown error'
        }`,
      );
    }
  }

  async sendInApp(
    userId: string,
    data: {
      title: string;
      body: string;
      type: string;
      action?: string;
      priority?: string;
      metadata?: Record<string, any>;
    },
  ): Promise<boolean> {
    try {
      const notification = this.notificationRepo.create({
        user_id: userId,
        type: data.type,
        title: data.title,
        body: data.body,
        priority: data.priority || 'normal',
        action_data:
          data.action || data.metadata
            ? { ...(data.metadata || {}), action: data.action }
            : undefined,
      });
      await this.notificationRepo.save(notification);
      this.emitToRecipient(notification);
      await this.recordDelivery({
        channel: 'in_app',
        status: 'sent',
        recipient_user_id: userId,
        recipient: userId,
        notification_type: data.type,
        subject: data.title,
        provider: 'in_app',
      });
      return true;
    } catch (err) {
      this.logger.error(`Failed to send in-app notification: ${err.message}`);
      await this.recordDelivery({
        channel: 'in_app',
        status: 'failed',
        recipient_user_id: userId,
        recipient: userId,
        notification_type: data.type,
        subject: data.title,
        provider: 'in_app',
        error: err.message,
      });
      return false;
    }
  }

  private transporter: nodemailer.Transporter | null = null;

  private getTransporter(): nodemailer.Transporter | null {
    if (
      !process.env.SMTP_HOST ||
      !process.env.SMTP_USER ||
      !process.env.SMTP_PASS
    ) {
      return null;
    }
    if (!this.transporter) {
      this.transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT || 587),
        secure: process.env.SMTP_SECURE === 'true',
        connectionTimeout: 15000,
        greetingTimeout: 15000,
        socketTimeout: 30000,
        auth: {
          user: process.env.SMTP_USER,
          pass: process.env.SMTP_PASS,
        },
      });
    }
    return this.transporter;
  }

  /**
   * Resend HTTP API. Preferred over SMTP because only the API key is required
   * and it reports a provider message id; falls back to SMTP when absent.
   */
  private async sendViaResend(
    to: string[],
    options: SendOptions,
  ): Promise<string | null> {
    const apiKey = process.env.RESEND_API_KEY;
    if (!apiKey) return null;
    let lastError: Error | null = null;
    // Resend allows ~2 requests/second; a burst is answered with 429. Retry
    // transient failures with backoff so a bulk broadcast does not silently
    // mark recipients as failed.
    for (let attempt = 0; attempt < 3; attempt += 1) {
      if (attempt > 0) {
        await new Promise((resolve) => setTimeout(resolve, 800 * attempt));
      }
      let response: Response;
      try {
        response = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
            ...(options.idempotencyKey ? { 'Idempotency-Key': options.idempotencyKey } : {}),
          },
          signal: AbortSignal.timeout(15000),
          body: JSON.stringify({
            from: process.env.EMAIL_FROM || 'noreply@indnet.in',
            to,
            subject: options.subject,
            ...(options.html ? { html: options.html } : {}),
            ...(options.text ? { text: options.text } : {}),
          }),
        });
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error));
        continue;
      }
      const payload: any = await response.json().catch(() => ({}));
      if (!response.ok) {
        const message =
          payload?.message ||
          payload?.error ||
          `Resend responded ${response.status}`;
        // A malformed request or rejected domain will never succeed; only
        // throttling and server errors are worth another attempt.
        if (response.status !== 429 && response.status < 500) {
          throw new Error(message);
        }
        lastError = new Error(message);
        const retryAfter = Number(response.headers.get('retry-after') || 0);
        if (retryAfter > 0) {
          await new Promise((resolve) =>
            setTimeout(resolve, Math.min(retryAfter * 1000, 5000)),
          );
        }
        continue;
      }
      return payload?.id || 'resend';
    }
    throw lastError ?? new Error('Resend send failed');
  }

  async sendEmail(options: SendOptions): Promise<boolean> {
    const to = Array.isArray(options.to) ? options.to : [options.to];
    const recipient = to.join(',');
    if (!options.text && !options.html) {
      this.logger.warn(`Email to ${recipient} skipped because it has no body`);
      return false;
    }

    if (process.env.RESEND_API_KEY) {
      try {
        const messageId = await this.sendViaResend(to, options);
        await this.recordDelivery({
          channel: 'email',
          status: 'sent',
          recipient_user_id: options.recipient_user_id,
          recipient,
          notification_type: options.notification_type,
          subject: options.subject,
          provider: 'resend',
          provider_message_id: messageId,
        });
        this.logger.log(`Resend: email sent to ${recipient} (id=${messageId})`);
        return true;
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        this.logger.error(`Resend send failed for ${recipient}: ${message}`);
        await this.recordDelivery({
          channel: 'email',
          status: 'failed',
          recipient_user_id: options.recipient_user_id,
          recipient,
          notification_type: options.notification_type,
          subject: options.subject,
          provider: 'resend',
          error: message,
        });
        // A timed-out provider may already have accepted this message. Retry
        // the same idempotency key instead of falling back to a second provider.
        if (options.idempotencyKey) return false;
        // Fall through to SMTP when it is independently configured.
      }
    }

    const transporter = this.getTransporter();
    if (!transporter) {
      if (!process.env.RESEND_API_KEY) {
        this.logger.warn(
          'Email notification skipped because no email provider is configured',
        );
        await this.recordDelivery({
          channel: 'email',
          status: 'skipped',
          recipient_user_id: options.recipient_user_id,
          recipient,
          notification_type: options.notification_type,
          subject: options.subject,
          provider: 'smtp',
          error: 'No email provider configured',
        });
      }
      return false;
    }
    try {
      const info = await transporter.sendMail({
        from: process.env.EMAIL_FROM || process.env.SMTP_USER,
        to: recipient,
        subject: options.subject,
        text: options.text,
        html: options.html,
      });
      await this.recordDelivery({
        channel: 'email',
        status: 'sent',
        recipient_user_id: options.recipient_user_id,
        recipient,
        notification_type: options.notification_type,
        subject: options.subject,
        provider: 'smtp',
        provider_message_id: info?.messageId,
      });
      return true;
    } catch (error) {
      await this.recordDelivery({
        channel: 'email',
        status: 'failed',
        recipient_user_id: options.recipient_user_id,
        recipient,
        notification_type: options.notification_type,
        subject: options.subject,
        provider: 'smtp',
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  /**
   * Private one-to-one delivery. A recipient must never see another address,
   * so each email goes out in its own request with a single `to` entry.
   * Logs are written per recipient by sendEmail().
   */
  async sendEmailToEach(
    recipients: string[],
    subject: string,
    body: { text?: string; html?: string },
  ): Promise<{ sent: number; failed: number }> {
    const unique = [
      ...new Set(
        recipients
          .map((email) =>
            String(email || '')
              .trim()
              .toLowerCase(),
          )
          .filter((email) => EMAIL_PATTERN.test(email)),
      ),
    ];
    let sent = 0;
    let failed = 0;
    // Sequential with a gap keeps the fan-out under Resend's default
    // 2 requests/second limit instead of firing five in parallel.
    for (let index = 0; index < unique.length; index += 1) {
      if (index > 0) {
        await new Promise((resolve) => setTimeout(resolve, 550));
      }
      try {
        const delivered = await this.sendEmail({
          to: unique[index],
          subject,
          text: body.text,
          html: body.html,
        });
        if (delivered) sent += 1;
        else failed += 1;
      } catch {
        failed += 1;
      }
    }
    return { sent, failed };
  }

  async sendSms(
    phone: string,
    message: string,
    recipientUserId?: string,
    notificationType?: string,
  ): Promise<boolean> {
    if (!process.env.SMS_WEBHOOK_URL) {
      this.logger.warn(
        `SMS notification skipped for ${phone}: provider not configured`,
      );
      await this.recordDelivery({
        channel: 'sms',
        status: 'skipped',
        recipient_user_id: recipientUserId,
        recipient: phone,
        notification_type: notificationType,
        provider: 'sms_webhook',
        error: 'SMS_WEBHOOK_URL is not configured',
      });
      return false;
    }
    try {
      const response = await fetch(process.env.SMS_WEBHOOK_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, message }),
      });
      await this.recordDelivery({
        channel: 'sms',
        status: response.ok ? 'sent' : 'failed',
        recipient_user_id: recipientUserId,
        recipient: phone,
        notification_type: notificationType,
        provider: 'sms_webhook',
        error: response.ok ? null : `SMS provider returned ${response.status}`,
        metadata: { status_code: response.status },
      });
      return response.ok;
    } catch (error) {
      await this.recordDelivery({
        channel: 'sms',
        status: 'failed',
        recipient_user_id: recipientUserId,
        recipient: phone,
        notification_type: notificationType,
        provider: 'sms_webhook',
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  async notifyVerificationChange(
    userId: string,
    status: string,
  ): Promise<void> {
    await this.sendInApp(userId, {
      title: 'Verification Status Updated',
      body: `Your organization verification status has been changed to: ${status}`,
      type: 'verification_update',
    });
  }

  async notifyNewQuote(organizationId: string, rfqId: string): Promise<void> {
    const users = await this.userRepo.find({
      where: { organization_id: organizationId, status: 'active' },
      select: ['id'],
    });
    for (const user of users) {
      await this.sendInApp(user.id, {
        title: 'New Quote Received',
        body: `A new quote has been submitted for RFQ ${rfqId}`,
        type: 'new_quote',
        // There is no per-RFQ route; sending users to the quote workspace is
        // the only target that resolves.
        action: '/workspace/quotes',
      });
    }
  }

  async notifyApprovalRequest(
    organizationId: string,
    resourceType: string,
    approverId: string,
  ): Promise<void> {
    await this.sendInApp(approverId, {
      title: 'Approval Required',
      body: `A new ${resourceType} requires your approval.`,
      type: 'approval_request',
      action: '/workspace/approvals',
    });
  }

  async getUserNotifications(
    userId: string,
    unreadOnly: boolean = false,
    limit: number = 50,
    skip: number = 0,
  ): Promise<Notification[]> {
    const where: any = { user_id: userId };
    if (unreadOnly) where.is_read = false;
    return this.notificationRepo.find({
      where,
      order: { created_at: 'DESC' },
      take: limit,
      skip,
    });
  }

  async getUnreadCount(userId: string): Promise<number> {
    return this.notificationRepo.count({
      where: { user_id: userId, is_read: false },
    });
  }

  /**
   * Paginated feed for the workspace notifications page. The header dropdown
   * keeps using the lightweight 50-item list above.
   */
  async getNotificationPage(
    userId: string,
    page: number = 1,
    limit: number = 20,
    unreadOnly: boolean = false,
    type?: string,
  ): Promise<{
    items: Notification[];
    total: number;
    page: number;
    limit: number;
    total_pages: number;
    unread_count: number;
    announcement_unread: number;
  }> {
    const where: any = { user_id: userId };
    if (unreadOnly) where.is_read = false;
    if (type) where.type = type;

    const [items, total] = await this.notificationRepo.findAndCount({
      where,
      order: { created_at: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });
    const unread_count = await this.getUnreadCount(userId);
    const announcement_unread = await this.notificationRepo.count({
      where: {
        user_id: userId,
        type: 'platform_broadcast',
        is_read: false,
      },
    });

    return {
      items,
      total,
      page,
      limit,
      total_pages: Math.max(1, Math.ceil(total / limit)),
      unread_count,
      announcement_unread,
    };
  }

  /** A privacy-limited view of the current user's own channel attempts. */
  async getUserDeliveryHistory(
    userId: string,
    page = 1,
    limit = 20,
  ): Promise<{
    items: Array<{
      id: string;
      channel: string;
      status: string;
      notification_type: string | null;
      subject: string | null;
      created_at: Date;
      summary: string;
    }>;
    total: number;
    page: number;
    limit: number;
    total_pages: number;
  }> {
    const safePage = Math.max(1, Math.min(10000, Math.trunc(Number(page)) || 1));
    const safeLimit = Math.max(1, Math.min(100, Math.trunc(Number(limit)) || 20));
    const [rows, total] = await this.deliveryLogRepo.findAndCount({
      where: { recipient_user_id: userId },
      select: {
        id: true,
        channel: true,
        status: true,
        notification_type: true,
        subject: true,
        created_at: true,
      },
      order: { created_at: 'DESC', id: 'DESC' },
      skip: (safePage - 1) * safeLimit,
      take: safeLimit,
    });
    const items = rows.map((row) => ({
      id: row.id,
      channel: row.channel,
      status: row.status,
      notification_type: row.notification_type || null,
      subject: row.subject || null,
      created_at: row.created_at,
      summary: row.status === 'sent'
        ? 'Accepted by the delivery channel'
        : row.status === 'queued'
          ? 'Waiting for delivery'
        : row.status === 'skipped'
          ? 'Skipped because the channel or destination was unavailable'
          : 'Delivery attempt failed. Review your channel settings and try again.',
    }));
    return {
      items,
      total,
      page: safePage,
      limit: safeLimit,
      total_pages: Math.max(1, Math.ceil(total / safeLimit)),
    };
  }

  async createNotification(data: {
    user_id: string;
    type: string;
    title: string;
    body: string;
    priority?: string;
    action_data?: Record<string, any>;
  }): Promise<Notification> {
    const notification = this.notificationRepo.create({
      ...data,
      priority: data.priority || 'normal',
    });
    const saved = await this.notificationRepo.save(notification);
    this.emitToRecipient(saved);
    await this.recordDelivery({
      channel: 'in_app',
      status: 'sent',
      recipient_user_id: saved.user_id,
      notification_type: saved.type,
      subject: saved.title,
      provider: 'in_app',
    });
    return saved;
  }

  async markAsRead(
    notificationId: string,
    userId: string,
  ): Promise<Notification> {
    const notification = await this.notificationRepo.findOne({
      where: { id: notificationId },
    });
    if (!notification) throw new NotFoundException('Notification not found');
    if (notification.user_id !== userId) {
      throw new ForbiddenException(
        'Not authorized to update this notification',
      );
    }

    notification.is_read = true;
    notification.read_at = new Date();
    return this.notificationRepo.save(notification);
  }

  async markAllAsRead(userId: string): Promise<void> {
    await this.notificationRepo.update(
      { user_id: userId, is_read: false },
      { is_read: true, read_at: new Date() },
    );
  }

  async deleteNotification(
    notificationId: string,
    userId: string,
  ): Promise<void> {
    const notification = await this.notificationRepo.findOne({
      where: { id: notificationId },
    });
    if (!notification) throw new NotFoundException('Notification not found');
    if (notification.user_id !== userId)
      throw new ForbiddenException(
        'Not authorized to delete this notification',
      );

    await this.notificationRepo.remove(notification);
  }

  // ============================================================
  // Notification Templates
  // ============================================================

  private readonly templates: Map<
    string,
    {
      title: string;
      body: string;
      channels: ('in_app' | 'email' | 'sms' | 'push')[];
      default_priority: string;
    }
  > = new Map([
    [
      'rfq_received',
      {
        title: 'New RFQ Available',
        body: 'A new RFQ matching your products has been posted: {{rfq_title}}',
        channels: ['in_app', 'email', 'push'],
        default_priority: 'high',
      },
    ],
    [
      'quote_received',
      {
        title: 'New Quote Received',
        body: 'You received a new quote from {{supplier_name}} for RFQ {{rfq_id}}',
        channels: ['in_app', 'email'],
        default_priority: 'normal',
      },
    ],
    [
      'po_approved',
      {
        title: 'PO Approved',
        body: 'Purchase Order {{po_number}} has been approved and sent to supplier',
        channels: ['in_app', 'email', 'push'],
        default_priority: 'high',
      },
    ],
    [
      'po_rejected',
      {
        title: 'PO Rejected',
        body: 'Purchase Order {{po_number}} was rejected by {{approver_name}}. Reason: {{reason}}',
        channels: ['in_app', 'email'],
        default_priority: 'high',
      },
    ],
    [
      'payment_received',
      {
        title: 'Payment Received',
        body: 'Payment of {{amount}} {{currency}} received from {{payer_name}}',
        channels: ['in_app', 'email'],
        default_priority: 'normal',
      },
    ],
    [
      'payment_overdue',
      {
        title: 'Payment Overdue',
        body: 'Invoice {{invoice_number}} is {{days_overdue}} days overdue',
        channels: ['in_app', 'email', 'sms'],
        default_priority: 'high',
      },
    ],
    [
      'low_stock',
      {
        title: 'Low Stock Alert',
        body: 'Item {{item_name}} is below reorder point ({{current_stock}} {{unit}} remaining)',
        channels: ['in_app', 'push'],
        default_priority: 'high',
      },
    ],
    [
      'shipment_delivered',
      {
        title: 'Shipment Delivered',
        body: 'Shipment {{tracking_number}} has been delivered to {{destination}}',
        channels: ['in_app', 'email', 'push'],
        default_priority: 'normal',
      },
    ],
    [
      'supplier_verified',
      {
        title: 'Supplier Verified',
        body: '{{supplier_name}} has been verified successfully',
        channels: ['in_app', 'email'],
        default_priority: 'normal',
      },
    ],
    [
      'mention',
      {
        title: 'You were mentioned',
        body: '{{user_name}} mentioned you in {{context}}',
        channels: ['in_app', 'push'],
        default_priority: 'normal',
      },
    ],
    [
      'approval_required',
      {
        title: 'Approval Required',
        body: 'A new {{resource_type}} is awaiting your approval',
        channels: ['in_app', 'email', 'push'],
        default_priority: 'high',
      },
    ],
    [
      'contract_expiring',
      {
        title: 'Contract Expiring Soon',
        body: 'Contract {{contract_number}} expires in {{days_remaining}} days',
        channels: ['in_app', 'email'],
        default_priority: 'normal',
      },
    ],
  ]);

  private escapeHtml(value: string): string {
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  renderTemplate(
    templateKey: string,
    context: Record<string, any>,
  ): {
    title: string;
    body: string;
    channels: string[];
    priority: string;
  } | null {
    const tpl = this.templates.get(templateKey);
    if (!tpl) return null;
    let title = tpl.title;
    let body = tpl.body;
    for (const [key, value] of Object.entries(context)) {
      // Context keys come from request bodies: escape regex metacharacters so
      // a hostile key cannot throw (500) or hijack other placeholders.
      const escapedKey = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const placeholder = new RegExp(`{{${escapedKey}}}`, 'g');
      title = title.replace(placeholder, String(value));
      body = body.replace(placeholder, String(value));
    }
    return {
      title,
      body,
      channels: tpl.channels,
      priority: tpl.default_priority,
    };
  }

  listTemplates(): Array<{
    key: string;
    title: string;
    body: string;
    channels: string[];
    priority: string;
  }> {
    return Array.from(this.templates.entries()).map(([key, tpl]) => ({
      key,
      title: tpl.title,
      body: tpl.body,
      channels: tpl.channels,
      priority: tpl.default_priority,
    }));
  }

  // ============================================================
  // Notification Preferences
  // ============================================================

  async getUserPreferences(userId: string): Promise<any> {
    const user = await this.userRepo.findOne({ where: { id: userId } });
    const persisted = user?.preferences?.notifications;
    return (
      persisted ||
      {
        email_enabled: false,
        sms_enabled: false,
        push_enabled: true,
        in_app_enabled: true,
        digest_frequency: 'realtime',
        per_type: this.getDefaultPerTypePrefs(),
      }
    );
  }

  publicPreferences(prefs: any) {
    return {
      ...prefs,
      push_devices: (Array.isArray(prefs.push_devices) ? prefs.push_devices : [])
        .filter((device: any) => device && typeof device === 'object')
        .map(({ device_id, platform, device_name, registered_at }: any) => ({
          device_id, platform, device_name, registered_at,
        })),
    };
  }

  private getDefaultPerTypePrefs(): Record<
    string,
    { email: boolean; sms: boolean; push: boolean; in_app: boolean }
  > {
    const prefs: Record<
      string,
      { email: boolean; sms: boolean; push: boolean; in_app: boolean }
    > = {};
    for (const key of this.templates.keys()) {
      prefs[key] = { email: true, sms: false, push: true, in_app: true };
    }
    return prefs;
  }

  async updateUserPreferences(userId: string, prefs: any): Promise<any> {
    return this.mutatePreferences(userId, (current) => this.normalizePreferences(prefs, current));
  }

  private async mutatePreferences(userId: string, change: (current: any) => any): Promise<any> {
    return this.userRepo.manager.transaction(async (manager) => {
      const repo = manager.getRepository(User);
      const query = repo.createQueryBuilder('u').where('u.id = :id', { id: userId });
      if (manager.connection.options.type === 'postgres') query.setLock('pessimistic_write');
      const user = await query.getOne();
      if (!user) throw new NotFoundException('User not found');
      const current = user.preferences?.notifications || {
        email_enabled: false, sms_enabled: false, push_enabled: true, in_app_enabled: true,
        digest_frequency: 'realtime', per_type: this.getDefaultPerTypePrefs(),
      };
      const updated = change(current);
      user.preferences = { ...(user.preferences || {}), notifications: updated };
      await repo.save(user);
      return updated;
    });
  }

  private static readonly DIGEST_FREQUENCIES = [
    'realtime',
    'hourly',
    'daily',
    'weekly',
    'off',
  ];

  private static readonly PREFERENCE_FLAGS = [
    'email_enabled',
    'sms_enabled',
    'push_enabled',
    'in_app_enabled',
  ];

  /**
   * Merge a client payload into the stored preferences.
   *
   * The handler used to spread the raw body over the stored object, so any
   * value shape was persisted. That is what made `registerPushDevice` crash
   * with a TypeError (HTTP 500) as soon as someone saved
   * `{"push_devices": 5}`, because the device list is read with `.filter()`.
   * Known keys are validated and coerced here; unrecognised keys are ignored.
   */
  private normalizePreferences(incoming: any, current: any): any {
    if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) {
      throw new BadRequestException(
        'Notification preferences must be an object',
      );
    }

    const updated: any = { ...current };

    for (const flag of NotificationService.PREFERENCE_FLAGS) {
      if (flag in incoming) {
        if (typeof incoming[flag] !== 'boolean') throw new BadRequestException(`${flag} must be boolean`);
        updated[flag] = incoming[flag];
      }
    }

    if ('digest_frequency' in incoming) {
      const frequency = String(incoming.digest_frequency ?? '');
      if (!NotificationService.DIGEST_FREQUENCIES.includes(frequency)) {
        throw new BadRequestException(
          `digest_frequency must be one of ${NotificationService.DIGEST_FREQUENCIES.join(', ')}`,
        );
      }
      updated.digest_frequency = frequency;
    }

    if ('per_type' in incoming) {
      const perType = incoming.per_type;
      if (!perType || typeof perType !== 'object' || Array.isArray(perType)) {
        throw new BadRequestException('per_type must be an object');
      }
      const merged: any = { ...(current.per_type || {}) };
      for (const [type, channels] of Object.entries<any>(perType)) {
        if (!/^[a-z][a-z0-9_]{0,99}$/.test(type) || type === 'constructor' || type === 'prototype' ||
            !channels || typeof channels !== 'object' || Array.isArray(channels)) {
          throw new BadRequestException(`per_type.${type} must be an object`);
        }
        const next = { email: !workspaceEmailRequiresOptIn(type), sms: false, push: true, in_app: true, ...(merged[type] || {}) };
        for (const channel of ['email', 'sms', 'push', 'in_app']) {
          if (channel in channels) {
            if (typeof channels[channel] !== 'boolean') throw new BadRequestException(`${type}.${channel} must be boolean`);
            next[channel] = channels[channel];
          }
        }
        merged[type] = next;
      }
      updated.per_type = merged;
    }

    return updated;
  }

  // ============================================================
  // Digest Generation
  // ============================================================

  async generateDigest(
    userId: string,
    period: 'hourly' | 'daily' | 'weekly' = 'daily',
  ): Promise<any> {
    const cutoff = new Date();
    if (period === 'hourly') cutoff.setHours(cutoff.getHours() - 1);
    else if (period === 'daily') cutoff.setDate(cutoff.getDate() - 1);
    else cutoff.setDate(cutoff.getDate() - 7);
    const notifications = await this.notificationRepo
      .createQueryBuilder('n')
      .where('n.user_id = :userId', { userId })
      .andWhere('n.created_at >= :cutoff', { cutoff: cutoff.toISOString() })
      .orderBy('n.created_at', 'DESC')
      .getMany();
    const byType: Record<string, number> = {};
    for (const n of notifications) {
      byType[n.type] = (byType[n.type] || 0) + 1;
    }
    return {
      period,
      user_id: userId,
      since: cutoff,
      until: new Date(),
      total_notifications: notifications.length,
      unread_count: notifications.filter((n) => !n.is_read).length,
      by_type: byType,
      top_notifications: notifications.slice(0, 10),
    };
  }

  // ============================================================
  // Push Notifications
  // ============================================================

  async sendPush(
    userId: string,
    payload: {
      title: string;
      body: string;
      icon?: string;
      click_action?: string;
      data?: any;
      notification_type?: string;
    },
  ): Promise<{ sent: boolean; device_count: number; message_id: string }> {
    const prefs = await this.getUserPreferences(userId);
    const devices = Array.isArray(prefs.push_devices) ? prefs.push_devices : [];
    if (devices.length === 0) {
      await this.recordDelivery({
        channel: 'push',
        status: 'skipped',
        recipient_user_id: userId,
        notification_type: payload.notification_type,
        subject: payload.title,
        provider: 'push_webhook',
        error: 'No registered push devices',
      });
      return { sent: false, device_count: 0, message_id: '' };
    }

    if (!process.env.PUSH_WEBHOOK_URL) {
      this.logger.warn(
        `Push notification skipped for ${userId}: provider not configured`,
      );
      await this.recordDelivery({
        channel: 'push',
        status: 'skipped',
        recipient_user_id: userId,
        notification_type: payload.notification_type,
        subject: payload.title,
        provider: 'push_webhook',
        error: 'PUSH_WEBHOOK_URL is not configured',
        metadata: { device_count: devices.length },
      });
      return { sent: false, device_count: devices.length, message_id: '' };
    }

    try {
      const response = await fetch(process.env.PUSH_WEBHOOK_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_id: userId,
          devices,
          notification: payload,
        }),
      });

      if (!response.ok) {
        throw new Error(`Push provider returned ${response.status}`);
      }

      const body = await response.json().catch(() => ({}));
      const messageId = String(body.message_id || body.id || '');
      await this.recordDelivery({
        channel: 'push',
        status: 'sent',
        recipient_user_id: userId,
        notification_type: payload.notification_type,
        subject: payload.title,
        provider: 'push_webhook',
        provider_message_id: messageId,
        metadata: { device_count: devices.length },
      });
      return {
        sent: true,
        device_count: devices.length,
        message_id: messageId,
      };
    } catch (error) {
      this.logger.error(
        `Push notification failed for ${userId}: ${
          error instanceof Error ? error.message : 'unknown error'
        }`,
      );
      await this.recordDelivery({
        channel: 'push',
        status: 'failed',
        recipient_user_id: userId,
        notification_type: payload.notification_type,
        subject: payload.title,
        provider: 'push_webhook',
        error: error instanceof Error ? error.message : String(error),
        metadata: { device_count: devices.length },
      });
      return { sent: false, device_count: devices.length, message_id: '' };
    }
  }

  async registerPushDevice(
    userId: string,
    deviceData: {
      token: string;
      platform: 'ios' | 'android' | 'web';
      device_name?: string;
    },
  ): Promise<{ registered: boolean; device_id: string }> {
    const deviceId = `${deviceData.platform}-${createHash('sha256')
      .update(deviceData.token).digest('hex').slice(0, 32)}`;
    await this.mutatePreferences(userId, (prefs) => {
      const devices = (Array.isArray(prefs.push_devices) ? prefs.push_devices : [])
        .filter((device: any) => device && device.device_id !== deviceId &&
          !(device.platform === deviceData.platform && device.token === deviceData.token));
      if (devices.length >= 100) throw new BadRequestException('Remove an unused push device before registering another');
      devices.push({ device_id: deviceId, ...deviceData, registered_at: new Date().toISOString() });
      return { ...prefs, push_devices: devices };
    });
    return { registered: true, device_id: deviceId };
  }

  async removePushDevice(userId: string, deviceId: string) {
    await this.mutatePreferences(userId, (prefs) => {
      const devices = Array.isArray(prefs.push_devices) ? prefs.push_devices : [];
      const remaining = devices.filter((device: any) => device?.device_id !== deviceId);
      if (remaining.length === devices.length) throw new NotFoundException('Push device not found');
      return { ...prefs, push_devices: remaining };
    });
    return { removed: true };
  }

  // ============================================================
  // Real-time notification broadcaster
  // ============================================================

  /** Persist delivery work with the business transaction. Publish sockets only after commit. */
  async stageWorkspaceNotification(
    manager: EntityManager,
    orgId: string,
    notification: WorkspaceNotification,
    audience: { userId?: string; roles?: string[]; excludeUserId?: string; workspaceWebhook?: boolean } = {},
  ): Promise<StagedNotifications> {
    if (!orgId || !/^[a-z][a-z0-9_]{0,99}$/.test(notification.type || '') ||
        !notification.title || !notification.body) {
      throw new BadRequestException('A workspace, notification type, title and body are required');
    }
    const eventId = randomUUID();
    const title = notification.title.replace(/[\r\n]+/g, ' ').slice(0, 300);
    const body = notification.body.slice(0, 10000);
    const notifications = manager.getRepository(Notification);
    const jobs = manager.getRepository(NotificationDeliveryJob);
    const users = manager.getRepository(User);
    const staged: StagedNotifications = { organizationId: orgId, rows: [], queued: 0, title, type: notification.type, deliveries: [] };
    if (audience.roles && !audience.roles.length) return staged;
    let after: string | undefined;
    while (true) {
      const query = users.createQueryBuilder('u')
        .select(['u.id', 'u.email', 'u.email_verified', 'u.preferences'])
        .where('u.organization_id = :orgId AND u.status = :status', { orgId, status: 'active' })
        .orderBy('u.id', 'ASC').take(250);
      if (audience.userId) query.andWhere('u.id = :userId', { userId: audience.userId });
      if (audience.excludeUserId) query.andWhere('u.id <> :excluded', { excluded: audience.excludeUserId });
      if (audience.roles) query.andWhere('u.role IN (:...roles)', { roles: audience.roles });
      if (after) query.andWhere('u.id > :after', { after });
      const page = await query.getMany();
      if (!page.length) break;
      const inApp: Notification[] = [];
      const emailJobs: NotificationDeliveryJob[] = [];
      for (const user of page) {
        const channels = workspaceNotificationChannels(user.preferences, notification.type);
        if (channels.inApp) inApp.push(notifications.create({
          user_id: user.id, type: notification.type, title, body,
          priority: notification.priority || 'normal', action_data: notification.metadata,
        }));
        if (channels.email && user.email_verified && user.email) {
          emailJobs.push(jobs.create({
            event_id: eventId, recipient_user_id: user.id, recipient_org_id: orgId,
            recipient_fingerprint: createHash('sha256').update(user.email.trim().toLowerCase()).digest('hex'),
            channel: 'email', status: 'pending', notification_type: notification.type,
            subject: title, body, attempts: 0, available_at: new Date(),
          }));
          staged.deliveries.push({ channel: 'email', status: 'queued', recipient_user_id: user.id,
            recipient_org_id: orgId, notification_type: notification.type, subject: title, provider: 'queue' });
        }
      }
      if (inApp.length) staged.rows.push(...await notifications.save(inApp, { chunk: 100 }));
      if (emailJobs.length) await jobs.save(emailJobs, { chunk: 100 });
      staged.queued += emailJobs.length;
      after = page[page.length - 1].id;
      if (page.length < 250) break;
    }
    // One privacy-preserving summary per event, even when several admins opt in.
    const webhook = audience.workspaceWebhook === false ? null :
      this.webhookConfig ? await this.webhookConfig.resolve(orgId, manager) : workspaceWebhook(orgId);
    if (webhook) {
      const admins = await users.createQueryBuilder('u')
        .select(['u.id', 'u.role', 'u.preferences'])
        .where('u.organization_id = :orgId AND u.status = :status', { orgId, status: 'active' })
        .andWhere('u.role IN (:...roles)', { roles: ['org_admin', 'workspace_owner'] })
        .orderBy('u.id', 'ASC').getMany();
      const admin = admins.find(webhookAdminEnabled);
      if (admin) {
        await jobs.save(jobs.create({ event_id: eventId, recipient_user_id: admin.id,
          recipient_org_id: orgId, recipient_fingerprint: webhookFingerprint(webhook), channel: 'webhook',
          status: 'pending', notification_type: notification.type, subject: 'Workspace activity',
          body: `Event type: ${notification.type}`, attempts: 0, available_at: new Date() }));
        staged.queued++;
        staged.deliveries.push({ channel: 'webhook', status: 'queued', recipient_user_id: admin.id,
          recipient_org_id: orgId, notification_type: notification.type, subject: 'Workspace activity', provider: 'queue' });
      }
    }
    return staged;
  }

  async recordWebhookDelivery(job: NotificationDeliveryJob, status: 'sent' | 'failed' | 'skipped') {
    await this.recordDelivery({ channel: 'webhook', status, recipient_user_id: job.recipient_user_id,
      recipient_org_id: job.recipient_org_id, notification_type: job.notification_type,
      subject: job.subject, provider: 'workspace_webhook' });
  }

  /** Best-effort socket delivery and delivery history after the transaction succeeds. */
  async publishStaged(staged: StagedNotifications[]): Promise<void> {
    for (const batch of staged) {
      batch.rows.forEach(row => this.emitToRecipient(row));
      await this.recordDeliveries([
        ...batch.rows.map((row): DeliveryEntry => ({ channel: 'in_app', status: 'sent',
          recipient_user_id: row.user_id, recipient_org_id: batch.organizationId,
          notification_type: row.type, subject: row.title, provider: 'in_app' })),
        ...batch.deliveries,
      ]);
    }
  }

  async broadcast(
    orgId: string,
    notification: WorkspaceNotification,
  ): Promise<{ sent: number; queued: number }> {
    const staged = await this.notificationRepo.manager.transaction(manager =>
      this.stageWorkspaceNotification(manager, orgId, notification));
    await this.publishStaged([staged]);
    return { sent: staged.rows.length, queued: staged.queued };
  }

  // ============================================================
  // Multi-channel dispatch
  // ============================================================

  /**
   * Guards multi-channel dispatch. A member may only dispatch to their own
   * account; organisation admins may target users inside their own tenant.
   * Everything else is a cross-tenant notification/abuse vector.
   */
  async assertCanDispatch(
    actor: { id: string; organization_id: string; role: string },
    targetUserId: string,
  ): Promise<void> {
    if (targetUserId === actor.id) return;
    // The platform owner and legacy super admin have global access in RolesGuard.
    if (actor.role === 'super_admin' || actor.role === 'owner') return;
    if (!actor.organization_id || !['org_admin', 'workspace_owner'].includes(actor.role)) {
      throw new ForbiddenException(
        'You can only dispatch notifications to your own account',
      );
    }
    const target = await this.userRepo.findOne({
      where: { id: targetUserId, organization_id: actor.organization_id },
    });
    if (!target) throw new NotFoundException('Recipient not found');
  }

  async dispatch(
    userId: string,
    type: string,
    context: Record<string, any>,
  ): Promise<{ channels_dispatched: string[]; rendered: any }> {
    const rendered = this.renderTemplate(type, context);
    if (!rendered) return { channels_dispatched: [], rendered: null };
    const prefs = await this.getUserPreferences(userId);
    // Delivery destinations always come from the account, never from the
    // request body: otherwise any signed-in user could use this endpoint as
    // an email/SMS relay.
    const user = await this.userRepo.findOne({ where: { id: userId } });
    const perType = prefs.per_type?.[type] || {
      email: true,
      sms: false,
      push: true,
      in_app: true,
    };
    const channelsDispatched: string[] = [];
    if (perType.in_app && prefs.in_app_enabled) {
      const sent = await this.sendInApp(userId, {
        title: rendered.title,
        body: rendered.body,
        type,
        action: context.action,
      });
      if (sent) channelsDispatched.push('in_app');
    }
    if (perType.email && prefs.email_enabled) {
      const emailTo = user?.email;
      if (emailTo) {
        try {
          const sent = await this.sendEmail({
            to: emailTo,
            subject: rendered.title,
            recipient_user_id: userId,
            notification_type: type,
            text: rendered.body,
            // Context values are user-controlled: escape them for HTML.
            html: `<p>${this.escapeHtml(rendered.body)}</p>`,
          });
          if (sent) channelsDispatched.push('email');
        } catch {
          this.logger.warn('Email dispatch failed; continuing other channels');
        }
      }
    }
    if (perType.sms && prefs.sms_enabled && user?.phone) {
      try {
        if (await this.sendSms(user.phone, rendered.body, userId, type)) channelsDispatched.push('sms');
      } catch {
        this.logger.warn('SMS dispatch failed; continuing other channels');
      }
    }
    if (perType.push && prefs.push_enabled) {
      const pushResult = await this.sendPush(userId, {
        title: rendered.title,
        body: rendered.body,
        click_action: context.action,
        data: context,
        notification_type: type,
      });
      if (pushResult.sent) {
        channelsDispatched.push('push');
      }
    }
    return { channels_dispatched: channelsDispatched, rendered };
  }
}
