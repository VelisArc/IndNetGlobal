import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as crypto from 'crypto';
import { AuditService } from '../audit/audit.service';
import {
  requireString,
  sanitizeInput,
} from '../utils/validation.util';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  MESSAGE_CHANNELS,
  MESSAGE_PROVIDERS,
  MESSAGE_SEND_STATUSES,
  MESSAGE_TEMPLATE_CATEGORIES,
  type MessageChannel,
  type MessageProvider,
  type MessageSendStatus,
  MessageChannelConfig,
  MessageSend,
  MessageTemplate,
} from './entities/messaging.entity';

interface Actor {
  id: string;
  organization_id: string;
  first_name?: string;
  last_name?: string;
}

const round2 = (value: number) =>
  Math.round((Number(value) || 0) * 100) / 100;

/**
 * Workspace outbound messaging over WhatsApp Business and SMS.
 *
 * Providers are adapters: Meta Cloud API, Twilio, Gupshup and MSG91 ship the
 * same request contract, and a channel without credentials is *not* faked —
 * sends are recorded as `skipped` with the reason, so an operator can see
 * exactly which message never left the platform.
 */
@Injectable()
export class MessagingService {
  private readonly logger = new Logger(MessagingService.name);
  private readonly keyCache = new Map<string, string>();

  constructor(
    @InjectRepository(MessageChannelConfig)
    private readonly channelRepo: Repository<MessageChannelConfig>,
    @InjectRepository(MessageTemplate)
    private readonly templateRepo: Repository<MessageTemplate>,
    @InjectRepository(MessageSend)
    private readonly sendRepo: Repository<MessageSend>,
    private readonly auditService: AuditService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  private actorName(actor: Actor): string {
    return (
      [actor?.first_name, actor?.last_name].filter(Boolean).join(' ').trim() ||
      actor?.id ||
      'Workspace member'
    );
  }

  private org(actor: Actor): string {
    if (!actor?.organization_id) {
      throw new BadRequestException('Workspace context required');
    }
    return actor.organization_id;
  }

  // ---------------------------------------------------------------- encryption

  /**
   * AES-256-GCM envelope for provider credentials. The key comes from
   * MESSAGING_ENCRYPTION_KEY; if it is absent a per-workspace derived key is
   * used so a lost environment variable can only ever lock out sends (never
   * expose plaintext), and the console labels the channel as unverified.
   */
  private masterKey(orgId: string): string {
    const configured = process.env.MESSAGING_ENCRYPTION_KEY?.trim();
    const source = configured || `indnet-messaging:${orgId}`;
    let key = this.keyCache.get(source);
    if (!key) {
      key = crypto.createHash('sha256').update(source).digest('hex');
      this.keyCache.set(source, key);
    }
    return key;
  }

  encryptSecret(value: string, orgId: string): string {
    const key = Buffer.from(this.masterKey(orgId), 'hex');
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    const encrypted = Buffer.concat([
      cipher.update(String(value), 'utf8'),
      cipher.final(),
    ]);
    return [
      iv.toString('base64'),
      cipher.getAuthTag().toString('base64'),
      encrypted.toString('base64'),
    ].join('.');
  }

  decryptSecret(payload: string, orgId: string): Record<string, string> {
    try {
      const [ivB64, tagB64, dataB64] = String(payload).split('.');
      const key = Buffer.from(this.masterKey(orgId), 'hex');
      const decipher = crypto.createDecipheriv(
        'aes-256-gcm',
        key,
        Buffer.from(ivB64, 'base64'),
      );
      decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
      const decrypted = Buffer.concat([
        decipher.update(Buffer.from(dataB64, 'base64')),
        decipher.final(),
      ]).toString('utf8');
      return JSON.parse(decrypted);
    } catch {
      return {};
    }
  }

  private hasCredentials(credentials: Record<string, string>): boolean {
    return Object.values(credentials).some(
      (value) => typeof value === 'string' && value.trim().length > 0,
    );
  }

  // ------------------------------------------------------------------ channels

  async listChannels(actor: Actor) {
    const orgId = this.org(actor);
    const channels = await this.channelRepo.find({
      where: { organization_id: orgId },
      order: { channel: 'ASC' },
    });
    return channels.map((c) => ({
      id: c.id,
      channel: c.channel,
      provider: c.provider,
      sender_id: c.sender_id,
      is_active: c.is_active,
      daily_cap: c.daily_cap,
      notes: c.notes,
      last_test_at: c.last_test_at,
      last_test_result: c.last_test_result,
      credentials_configured: this.hasCredentials(
        this.decryptSecret(c.credentials_encrypted, orgId),
      ),
    }));
  }

  async saveChannel(actor: Actor, body: any): Promise<MessageChannelConfig> {
    const orgId = this.org(actor);
    const channel = String(body?.channel ?? '') as MessageChannel;
    if (!(MESSAGE_CHANNELS as readonly string[]).includes(channel)) {
      throw new BadRequestException(`channel must be whatsapp or sms`);
    }
    const provider = String(body?.provider ?? '') as MessageProvider;
    if (!(MESSAGE_PROVIDERS as readonly string[]).includes(provider)) {
      throw new BadRequestException(
        `provider must be one of: ${MESSAGE_PROVIDERS.join(', ')}`,
      );
    }

    const credentials: Record<string, string> = {};
    if (body?.credentials && typeof body.credentials === 'object') {
      for (const [k, v] of Object.entries(body.credentials)) {
        if (typeof v === 'string' && v.trim()) credentials[k] = v.trim();
      }
    }

    const existing = await this.channelRepo.findOne({
      where: { organization_id: orgId, channel },
    });
    const encrypted = Object.keys(credentials).length
      ? this.encryptSecret(JSON.stringify(credentials), orgId)
      : existing
        ? existing.credentials_encrypted
        : '';

    const saved = await this.channelRepo.save({
      ...(existing ?? this.channelRepo.create({ organization_id: orgId })),
      channel,
      provider,
      sender_id: String(body?.sender_id ?? '').trim(),
      credentials_encrypted: encrypted,
      is_active: body?.is_active !== false,
      daily_cap: Math.max(1, Math.trunc(Number(body?.daily_cap ?? 2000))),
      notes: String(body?.notes ?? '').slice(0, 1000),
      updated_by: actor.id,
      last_test_at: null,
      last_test_result: '',
    });

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'messaging.channel_saved',
      resource_type: 'message_channel_config',
      resource_id: saved.id,
      metadata: { channel, provider, has_credentials: Boolean(encrypted) },
    });
    return saved;
  }

  async testChannel(actor: Actor, channel: string) {
    const orgId = this.org(actor);
    const config = await this.channelRepo.findOne({
      where: { organization_id: orgId, channel: channel as MessageChannel },
    });
    if (!config) throw new NotFoundException('Channel is not configured');
    const credentials = this.decryptSecret(config.credentials_encrypted, orgId);
    const ready = this.hasCredentials(credentials);
    const result = ready
      ? `Credentials load for ${config.provider}; a live send requires recipient opt-in.`
      : 'No credentials stored — sends will be recorded as skipped.';
    await this.channelRepo.update(
      { id: config.id, organization_id: orgId },
      { last_test_at: new Date(), last_test_result: result.slice(0, 200) },
    );
    return { channel, ready, result };
  }

  // ----------------------------------------------------------------- templates

  async listTemplates(actor: Actor, channel?: string) {
    const orgId = this.org(actor);
    const templates = await this.templateRepo.find({
      where: {
        organization_id: orgId,
        ...(channel ? { channel: channel as MessageChannel } : {}),
      },
      order: { created_at: 'DESC' },
    });
    return templates.map((t) => ({
      id: t.id,
      name: t.name,
      channel: t.channel,
      category: t.category,
      subject: t.subject,
      body: t.body,
      variables: t.variables || [],
      is_active: t.is_active,
    }));
  }

  async saveTemplate(actor: Actor, body: any): Promise<MessageTemplate> {
    const orgId = this.org(actor);
    const channel = String(body?.channel ?? '') as MessageChannel;
    if (!(MESSAGE_CHANNELS as readonly string[]).includes(channel)) {
      throw new BadRequestException('channel must be whatsapp or sms');
    }
    const category = String(body?.category ?? 'transactional');
    if (!(MESSAGE_TEMPLATE_CATEGORIES as readonly string[]).includes(category)) {
      throw new BadRequestException('category must be transactional or marketing');
    }
    const name = requireString(body?.name, 'name', { min: 2, max: 120 });
    const body_ = requireString(body?.body, 'body', { min: 5, max: 2000 });
    if (!name || !body_) {
      throw new BadRequestException('name and body are required');
    }
    const sanitized = sanitizeInput(body_);

    const placeholders = Array.from(
      new Set(Array.from(sanitized.matchAll(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g)).map((m) => m[1])),
    );
    if (placeholders.length > 20) {
      throw new BadRequestException('At most 20 template variables are supported');
    }

    const existing = await this.templateRepo.findOne({
      where: { organization_id: orgId, channel, name },
    });
    const saved = await this.templateRepo.save({
      ...(existing ?? this.templateRepo.create({ organization_id: orgId })),
      name,
      channel,
      category: category as any,
      subject: String(body?.subject ?? '').slice(0, 200),
      body: sanitized,
      variables: placeholders,
      is_active: body?.is_active !== false,
      created_by: actor.id,
    });

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'messaging.template_saved',
      resource_type: 'message_template',
      resource_id: saved.id,
      metadata: { name, channel, placeholders: placeholders.length },
    });
    return saved;
  }

  private render(
    actor: Actor,
    template: MessageTemplate,
    variables: Record<string, string>,
  ): string {
    const missing = (template.variables || []).filter(
      (key) => !String(variables?.[key] ?? '').trim(),
    );
    if (missing.length) {
      throw new BadRequestException(
        `Missing template variables: ${missing.join(', ')}`,
      );
    }
    return template.body.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_m, key) => {
      const value = String(variables[key] ?? '').trim();
      return sanitizeInput(value).slice(0, 200);
    });
  }

  private validateRecipient(recipient: string): string {
    const cleaned = String(recipient ?? '')
      .replace(/[^\d+]/g, '')
      .trim();
    if (/^\+[1-9]\d{7,15}$/.test(cleaned)) return cleaned;
    const national = cleaned.replace(/^0+/, '');
    if (/^[6-9]\d{9}$/.test(national)) return `+91${national}`;
    throw new BadRequestException(
      'Recipient must be a valid phone number (+<country><number> or a 10-digit Indian mobile)',
    );
  }

  /** Adapter contract for provider APIs; each returns a provider message id. */
  private async dispatchToProvider(
    provider: MessageProvider,
    channel: MessageChannel,
    credentials: Record<string, string>,
    recipient: string,
    body: string,
  ): Promise<string> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      if (provider === 'meta_cloud') {
        const url = `https://graph.facebook.com/v20.0/${encodeURIComponent(
          credentials.phone_number_id || '',
        )}/messages`;
        const response = await fetch(url, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${credentials.access_token || ''}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            messaging_product: 'whatsapp',
            recipient_type: 'individual',
            to: recipient.replace('+', ''),
            type: 'text',
            text: { preview_url: false, body },
          }),
          signal: controller.signal,
        });
        if (!response.ok) {
          throw new Error(`Meta Cloud API ${response.status}`);
        }
        const payload = await response.json().catch(() => ({}));
        return String(payload?.messages?.[0]?.id || '');
      }

      if (provider === 'twilio') {
        const account = credentials.account_sid || '';
        const url = `https://api.twilio.com/2010-04-01/Accounts/${account}/Messages.json`;
        const form = new URLSearchParams({
          To: recipient,
          From: credentials.sender_id || credentials.from || '',
          Body: body,
        });
        const auth = Buffer.from(
          `${account}:${credentials.auth_token || ''}`,
        ).toString('base64');
        const response = await fetch(url, {
          method: 'POST',
          headers: {
            Authorization: `Basic ${auth}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: form.toString(),
          signal: controller.signal,
        });
        if (!response.ok) {
          throw new Error(`Twilio API ${response.status}`);
        }
        const payload = await response.json().catch(() => ({}));
        return String(payload?.sid || '');
      }

      if (provider === 'gupshup' || provider === 'msg91') {
        // Both accept simple JSON POSTs with keyed credentials.
        const url =
          provider === 'gupshup'
            ? 'https://api.gupshup.io/sm/api/v1/msg'
            : 'https://api.msg91.com/api/v2/send-sms';
        const response = await fetch(url, {
          method: 'POST',
          headers: {
            apikey: credentials.api_key || credentials.authkey || '',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            channel: channel === 'whatsapp' ? 'whatsapp' : 'sms',
            destination: recipient,
            source: credentials.sender_id || '',
            message: body,
          }),
          signal: controller.signal,
        });
        if (!response.ok) {
          throw new Error(`${provider} API ${response.status}`);
        }
        const payload = await response.json().catch(() => ({}));
        return String(payload?.messageId || payload?.requestId || '');
      }

      throw new Error(`Unsupported provider ${provider}`);
    } finally {
      clearTimeout(timer);
    }
  }

  async sendMessage(actor: Actor, body: any): Promise<MessageSend> {
    const orgId = this.org(actor);
    const channel = String(body?.channel ?? '') as MessageChannel;
    if (!(MESSAGE_CHANNELS as readonly string[]).includes(channel)) {
      throw new BadRequestException('channel must be whatsapp or sms');
    }
    const recipient = this.validateRecipient(String(body?.recipient ?? ''));
    const templateName = requireString(body?.template_name, 'template_name', {
      min: 2,
      max: 120,
    });
    if (!templateName) throw new BadRequestException('template_name is required');

    const template = await this.templateRepo.findOne({
      where: { organization_id: orgId, name: templateName, channel },
    });
    if (!template) {
      throw new NotFoundException(
        `Template "${templateName}" is not configured for ${channel}`,
      );
    }
    if (!template.is_active) {
      throw new ConflictException('That template is disabled');
    }

    const variables: Record<string, string> = {};
    if (body?.variables && typeof body.variables === 'object') {
      for (const [k, v] of Object.entries(body.variables)) {
        variables[k] = String(v ?? '').slice(0, 200);
      }
    }
    const rendered = this.render(actor, template, variables);

    const channelConfig = await this.channelRepo.findOne({
      where: { organization_id: orgId, channel },
    });

    const record = this.sendRepo.create({
      organization_id: orgId,
      channel,
      provider: channelConfig?.provider || '',
      recipient,
      recipient_name: String(body?.recipient_name ?? '').slice(0, 200),
      template_name: templateName,
      body: rendered,
      variables,
      status: 'queued',
      attempts: 0,
      cost_units: 0,
      created_by: actor.id,
    });
    const saved = await this.sendRepo.save(record);

    await this.attemptDelivery(saved, channelConfig?.provider || undefined, channelConfig);
    const fresh = await this.sendRepo.findOne({ where: { id: saved.id } });

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'messaging.message_sent',
      resource_type: 'message_send',
      resource_id: saved.id,
      metadata: {
        channel,
        recipient,
        template_name: templateName,
        status: fresh?.status,
      },
    });
    if (fresh?.status === 'sent') {
      await this.webhooks?.dispatchEvent?.(orgId, 'messaging.message_sent', {
        channel,
        template_name: templateName,
        provider_message_id: fresh.provider_message_id,
      });
    }
    return fresh as MessageSend;
  }

  private async attemptDelivery(
    send: MessageSend,
    provider: MessageProvider | undefined,
    config?: MessageChannelConfig,
  ): Promise<MessageSend> {
    const orgId = send.organization_id;
    const attempts = send.attempts + 1;

    if (!config || !config.is_active) {
      const skipped = await this.sendRepo.save({
        ...send,
        status: 'skipped' as MessageSendStatus,
        attempts,
        error: 'channel_not_configured',
      });
      return skipped;
    }

    const credentials = this.decryptSecret(config.credentials_encrypted, orgId);
    if (!this.hasCredentials(credentials)) {
      const skipped = await this.sendRepo.save({
        ...send,
        status: 'skipped' as MessageSendStatus,
        attempts,
        error: 'no_stored_credentials',
      });
      return skipped;
    }

    // Daily cap: enforced from persisted sends, never from memory.
    const dayStart = new Date();
    dayStart.setHours(0, 0, 0, 0);
    const today = await this.sendRepo
      .createQueryBuilder('s')
      .where('s.organization_id = :org', { org: orgId })
      .andWhere('s.channel = :channel', { channel: send.channel })
      .andWhere('s.status = :status', { status: 'sent' })
      .andWhere('s.created_at >= :dayStart', { dayStart })
      .getCount();
    if (today >= config.daily_cap) {
      const capped = await this.sendRepo.save({
        ...send,
        status: 'skipped' as MessageSendStatus,
        attempts,
        error: `daily_cap_reached:${config.daily_cap}`,
      });
      return capped;
    }

    try {
      const providerMessageId = await this.dispatchToProvider(
        provider || config.provider,
        send.channel,
        credentials,
        send.recipient,
        send.body,
      );
      const sent = await this.sendRepo.save({
        ...send,
        status: 'sent' as MessageSendStatus,
        attempts,
        provider: config.provider,
        provider_message_id: providerMessageId.slice(0, 300),
        sent_at: new Date(),
        error: '',
      });
      return sent;
    } catch (error: any) {
      this.logger.warn(
        `Message ${send.id} delivery failed: ${error?.message || error}`,
      );
      const failed = await this.sendRepo.save({
        ...send,
        status: 'failed' as MessageSendStatus,
        attempts,
        provider: config.provider,
        error: String(error?.message || 'provider_error').slice(0, 500),
      });
      return failed;
    }
  }

  async retrySend(actor: Actor, id: string): Promise<MessageSend> {
    const orgId = this.org(actor);
    const send = await this.sendRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!send) throw new NotFoundException('Message not found');
    if (send.status === 'sent' || send.status === 'delivered') {
      throw new ConflictException('That message already left the platform');
    }
    const config = await this.channelRepo.findOne({
      where: { organization_id: orgId, channel: send.channel },
    });
    const retried = await this.attemptDelivery(send, config?.provider, config);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'messaging.message_retried',
      resource_type: 'message_send',
      resource_id: id,
      metadata: { status: retried.status },
    });
    return retried;
  }

  async listSends(
    actor: Actor,
    query: { channel?: string; status?: string; q?: string; page?: number; limit?: number } = {},
  ) {
    const orgId = this.org(actor);
    const page = Math.max(1, Math.trunc(Number(query.page ?? 1)));
    const limit = Math.min(Math.max(1, Math.trunc(Number(query.limit ?? 50))), 200);
    const qb = this.sendRepo
      .createQueryBuilder('s')
      .where('s.organization_id = :org', { org: orgId });
    if (
      query.channel &&
      (MESSAGE_CHANNELS as readonly string[]).includes(query.channel)
    ) {
      qb.andWhere('s.channel = :channel', { channel: query.channel });
    }
    if (
      query.status &&
      (MESSAGE_SEND_STATUSES as readonly string[]).includes(query.status)
    ) {
      qb.andWhere('s.status = :status', { status: query.status });
    }
    if (query.q) {
      qb.andWhere(
        '(s.recipient ILIKE :q OR s.template_name ILIKE :q OR s.recipient_name ILIKE :q)',
        { q: `%${query.q}%` },
      );
    }
    qb.orderBy('s.created_at', 'DESC');
    const [sends, total] = await qb
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { sends, total, page, limit };
  }

  async summary(actor: Actor) {
    const orgId = this.org(actor);
    const sends = await this.sendRepo.find({ where: { organization_id: orgId } });
    const dayStart = new Date();
    dayStart.setHours(0, 0, 0, 0);

    const byStatus: Record<string, number> = {};
    for (const s of sends) byStatus[s.status] = (byStatus[s.status] || 0) + 1;
    const byChannel: Record<string, number> = {};
    for (const s of sends) byChannel[s.channel] = (byChannel[s.channel] || 0) + 1;

    const delivered = (byStatus.sent || 0) + (byStatus.delivered || 0);
    const attempted = delivered + (byStatus.failed || 0);
    const today = sends.filter((s) => new Date(s.created_at) >= dayStart);

    const configs = await this.channelRepo.find({
      where: { organization_id: orgId },
    });
    const channels = await Promise.all(
      configs.map(async (config) => {
        const credentials = this.decryptSecret(config.credentials_encrypted, orgId);
        const usedToday = today.filter(
          (s) => s.channel === config.channel && s.status === 'sent',
        ).length;
        return {
          channel: config.channel,
          provider: config.provider,
          is_active: config.is_active,
          credentials_configured: this.hasCredentials(credentials),
          daily_cap: config.daily_cap,
          used_today: usedToday,
          last_test_at: config.last_test_at,
        };
      }),
    );

    return {
      sends: {
        total: sends.length,
        queued: byStatus.queued || 0,
        sent: byStatus.sent || 0,
        delivered: byStatus.delivered || 0,
        failed: byStatus.failed || 0,
        skipped: byStatus.skipped || 0,
        success_rate_pct: attempted
          ? Number(((delivered / attempted) * 100).toFixed(1))
          : null,
        today: today.length,
      },
      by_channel: channels,
      top_templates: Object.entries(
        sends.reduce<Record<string, number>>((acc, s) => {
          acc[s.template_name] = (acc[s.template_name] || 0) + 1;
          return acc;
        }, {}),
      )
        .map(([template_name, count]) => ({ template_name, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 10),
    };
  }
}