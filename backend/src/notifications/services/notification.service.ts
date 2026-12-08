import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as nodemailer from 'nodemailer';
import { Notification } from '../entities/notification.entity';
import { NotificationDeliveryLog } from '../entities/notification-delivery-log.entity';
import { User } from '../../iam/entities/user.entity';
import { RealtimeGateway } from '../../realtime/realtime.gateway';

export interface SendOptions {
  to: string | string[];
  subject: string;
  template?: string;
  context?: Record<string, any>;
  html?: string;
  text?: string;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * Backwards-compatible alias.
 *
 * A number of domain services were written against a plural `NotificationsService`
 * name. The implementation was renamed to the singular form, but the old
 * import path is still used in a dozen modules. Exporting the alias keeps a
 * single implementation and one provider registration, so the two spellings
 * can never drift into two divergent notification pipelines.
 */
export { NotificationService as NotificationsService };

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
  private async recordDelivery(entry: {
    channel: 'in_app' | 'email' | 'sms' | 'push';
    status: 'sent' | 'failed' | 'skipped';
    recipient_user_id?: string | null;
    recipient_org_id?: string | null;
    recipient?: string | null;
    notification_type?: string | null;
    subject?: string | null;
    provider?: string | null;
    provider_message_id?: string | null;
    error?: string | null;
    metadata?: Record<string, any> | null;
  }): Promise<void> {
    try {
      await this.deliveryLogRepo.save(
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
      );
    } catch (error) {
      this.logger.warn(
        `Could not persist ${entry.channel} delivery log: ${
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
          },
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
          recipient,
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
          recipient,
          subject: options.subject,
          provider: 'resend',
          error: message,
        });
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
          recipient,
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
        recipient,
        subject: options.subject,
        provider: 'smtp',
        provider_message_id: info?.messageId,
      });
      return true;
    } catch (error) {
      await this.recordDelivery({
        channel: 'email',
        status: 'failed',
        recipient,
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

  async sendSms(phone: string, message: string): Promise<boolean> {
    if (!process.env.SMS_WEBHOOK_URL) {
      this.logger.warn(
        `SMS notification skipped for ${phone}: provider not configured`,
      );
      await this.recordDelivery({
        channel: 'sms',
        status: 'skipped',
        recipient: phone,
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
        recipient: phone,
        provider: 'sms_webhook',
        error: response.ok ? null : `SMS provider returned ${response.status}`,
        metadata: { status_code: response.status },
      });
      return response.ok;
    } catch (error) {
      await this.recordDelivery({
        channel: 'sms',
        status: 'failed',
        recipient: phone,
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

  async createNotification(data: {
    userId: string;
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
    return saved;
  }

  /**
   * Backwards-compatible alias for `createNotification`.
   *
   * Domain services written against an earlier generation call
   * `notificationService.create({ ... message })`; the canonical shape uses
   * `body`. Both spellings are accepted so the payload contract stays single
   * source of truth here.
   */
  async create(data: {
    userId: string;
    type: string;
    title: string;
    body?: string;
    message?: string;
    priority?: string;
    action_data?: Record<string, any>;
  }): Promise<Notification> {
    return this.createNotification({
      userId: data.userId,
      type: data.type,
      title: data.title,
      body: data.body ?? data.message ?? '',
      priority: data.priority,
      action_data: data.action_data,
    });
  }

  /**
   * Alias used by services that call `notificationService.send({ ... })`.
   */
  async send(data: {
    userId: string;
    type: string;
    title: string;
    body?: string;
    message?: string;
    priority?: string;
    action_data?: Record<string, any>;
  }): Promise<Notification> {
    return this.create(data);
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

  // Persisted user preferences are mirrored in memory during the process lifetime.
  private readonly userPreferences: Map<
    string,
    {
      email_enabled: boolean;
      sms_enabled: boolean;
      push_enabled: boolean;
      in_app_enabled: boolean;
      digest_frequency: 'realtime' | 'hourly' | 'daily' | 'weekly' | 'off';
      digest_time?: string;
      quiet_hours?: { start: string; end: string };
      per_type: Record<
        string,
        { email: boolean; sms: boolean; push: boolean; in_app: boolean }
      >;
    }
  > = new Map();

  async getUserPreferences(userId: string): Promise<any> {
    const user = await this.userRepo.findOne({ where: { id: userId } });
    const persisted = user?.preferences?.notifications;
    return (
      persisted ||
      this.userPreferences.get(userId) || {
        email_enabled: true,
        sms_enabled: false,
        push_enabled: true,
        in_app_enabled: true,
        digest_frequency: 'realtime',
        per_type: this.getDefaultPerTypePrefs(),
      }
    );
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
    const current = await this.getUserPreferences(userId);
    const updated = this.normalizePreferences(prefs, current);
    this.userPreferences.set(userId, updated);
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (user) {
      user.preferences = {
        ...(user.preferences || {}),
        notifications: updated,
      };
      await this.userRepo.save(user);
    }
    return updated;
  }

  private static readonly DIGEST_FREQUENCIES = [
    'realtime',
    'hourly',
    'daily',
    'weekly',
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
      if (flag in incoming) updated[flag] = incoming[flag] === true;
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
        if (!channels || typeof channels !== 'object') {
          throw new BadRequestException(`per_type.${type} must be an object`);
        }
        merged[type] = {
          email: channels.email === true,
          sms: channels.sms === true,
          push: channels.push === true,
          in_app: channels.in_app === true,
        };
      }
      updated.per_type = merged;
    }

    if ('push_devices' in incoming) {
      if (!Array.isArray(incoming.push_devices)) {
        throw new BadRequestException('push_devices must be a list of devices');
      }
      updated.push_devices = incoming.push_devices
        .filter((device: any) => device && typeof device === 'object')
        .slice(0, 100);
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
    },
  ): Promise<{ sent: boolean; device_count: number; message_id: string }> {
    const prefs = await this.getUserPreferences(userId);
    const devices = Array.isArray(prefs.push_devices) ? prefs.push_devices : [];
    if (devices.length === 0) {
      await this.recordDelivery({
        channel: 'push',
        status: 'skipped',
        recipient_user_id: userId,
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
    const prefs = await this.getUserPreferences(userId);
    const deviceId = `${deviceData.platform}-${Buffer.from(deviceData.token)
      .toString('base64url')
      .slice(0, 16)}`;
    // Legacy rows may hold a non-array value written before preferences were
    // validated, so read defensively instead of throwing a TypeError.
    const devices = (
      Array.isArray(prefs.push_devices) ? prefs.push_devices : []
    ).filter((device: any) => device && device.device_id !== deviceId);
    devices.push({
      device_id: deviceId,
      ...deviceData,
      registered_at: new Date().toISOString(),
    });
    await this.updateUserPreferences(userId, {
      ...prefs,
      push_devices: devices,
    });
    return { registered: true, device_id: deviceId };
  }

  // ============================================================
  // Real-time notification broadcaster
  // ============================================================

  // ============================================================
  // Trade finance notifications
  // ============================================================

  /**
   * Send a trade finance lifecycle notification.
   *
   * Trade finance events (application submitted, approved, funded, repayment
   * due, credit limit near exhaustion) are organisation-scoped rather than
   * user-scoped, so they are delivered to every active member of the owning
   * tenant. `recipientUserId` narrows the fan-out to a single user when the
   * event is addressed to one party (for example a financier).
   *
   * The `type` is used as the notification type; unknown types are stored
   * verbatim so a new event can be emitted before its template exists.
   */
  async sendTradeFinanceNotification(payload: {
    organization_id: string;
    type: string;
    title: string;
    message: string;
    recipient_user_id?: string | null;
    resource_type?: string;
    resource_id?: string;
  }): Promise<{ sent: number }> {
    const { organization_id, recipient_user_id } = payload;
    const title = String(payload.title || '').slice(0, 300) || 'Notification';
    const body = String(payload.message || '').slice(0, 2000);

    if (recipient_user_id) {
      const recipient = await this.userRepo.findOne({
        where: { id: recipient_user_id },
        select: ['id'],
      });
      if (!recipient) return { sent: 0 };
      const ok = await this.sendInApp(recipient_user_id, {
        title,
        body,
        type: payload.type,
        action: '/workspace/trade-finance',
        metadata: {
          resource_type: payload.resource_type,
          resource_id: payload.resource_id,
        },
      });
      return { sent: ok ? 1 : 0 };
    }

    return this.broadcast(organization_id, {
      type: payload.type,
      title,
      body,
      metadata: {
        action: '/workspace/trade-finance',
        resource_type: payload.resource_type,
        resource_id: payload.resource_id,
      },
    });
  }

  /**
   * Publish an organisation-scoped notification to every active member.
   *
   * Domain services raise events such as "an auction started" or "a critical
   * mobile crash was reported". Those events belong to a resource inside the
   * tenant, so the resource type and id are recorded in `action_data` and the
   * notification can be traced back to what caused it. Delivery is best
   * effort: a failure here must never roll back the business transaction
   * that produced the event, so callers can safely `.catch()` the result.
   */
  async sendNotification(payload: {
    organization_id: string;
    type: string;
    title: string;
    message: string;
    resource_type?: string;
    resource_id?: string;
    priority?: string;
    action_data?: Record<string, any>;
  }): Promise<{ sent: number }> {
    const organizationId = payload.organization_id;
    if (!organizationId) {
      throw new BadRequestException(
        'organization_id is required to send a notification',
      );
    }
    const users = await this.userRepo.find({
      where: { organization_id: organizationId, status: 'active' },
      select: ['id'],
    });
    if (!users.length) return { sent: 0 };

    const actionData = {
      ...(payload.action_data || {}),
      ...(payload.resource_type
        ? { resource_type: payload.resource_type }
        : {}),
      ...(payload.resource_id ? { resource_id: payload.resource_id } : {}),
    };

    const rows = users.map((user) =>
      this.notificationRepo.create({
        user_id: user.id,
        type: payload.type,
        title: payload.title,
        body: payload.message,
        priority: payload.priority || 'normal',
        action_data: Object.keys(actionData).length ? actionData : null,
      }),
    );
    const saved = await this.notificationRepo.save(rows);
    saved.forEach((row) => this.emitToRecipient(row));
    return { sent: saved.length };
  }

  async broadcast(
    orgId: string,
    notification: {
      type: string;
      title: string;
      body: string;
      priority?: string;
      metadata?: any;
    },
  ): Promise<{ sent: number }> {
    const users = await this.userRepo.find({
      where: { organization_id: orgId, status: 'active' },
      select: ['id'],
    });
    if (users.length === 0) return { sent: 0 };
    const rows = users.map((user) =>
      this.notificationRepo.create({
        user_id: user.id,
        type: notification.type,
        title: notification.title,
        body: notification.body,
        priority: notification.priority || 'normal',
        action_data: notification.metadata,
      }),
    );
    const saved = await this.notificationRepo.save(rows);
    saved.forEach((row) => this.emitToRecipient(row));
    return { sent: saved.length };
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
    if (actor.role === 'super_admin' || actor.role === 'owner') return;
    if (!['org_admin', 'workspace_owner'].includes(actor.role)) {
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
      await this.sendInApp(userId, {
        title: rendered.title,
        body: rendered.body,
        type,
        action: context.action,
      });
      channelsDispatched.push('in_app');
    }
    if (perType.email && prefs.email_enabled) {
      const emailTo = user?.email;
      if (emailTo) {
        await this.sendEmail({
          to: emailTo,
          subject: rendered.title,
          text: rendered.body,
          // Context values are user-controlled: escape them so a notification
          // cannot inject HTML/links into the email body.
          html: `<p>${this.escapeHtml(rendered.body)}</p>`,
        });
        channelsDispatched.push('email');
      }
    }
    if (perType.sms && prefs.sms_enabled && user?.phone) {
      await this.sendSms(user.phone, rendered.body);
      channelsDispatched.push('sms');
    }
    if (perType.push && prefs.push_enabled) {
      const pushResult = await this.sendPush(userId, {
        title: rendered.title,
        body: rendered.body,
        click_action: context.action,
        data: context,
      });
      if (pushResult.sent) {
        channelsDispatched.push('push');
      }
    }
    return { channels_dispatched: channelsDispatched, rendered };
  }
}
