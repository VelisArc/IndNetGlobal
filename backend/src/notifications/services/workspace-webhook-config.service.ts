import { BadRequestException, ConflictException, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { DataSource, EntityManager } from 'typeorm';
import { AuditService } from '../../audit/audit.service';
import { WorkspaceWebhookConfig } from '../entities/workspace-webhook-config.entity';
import { validateWorkspaceWebhook, workspaceWebhook } from '../workspace-webhook';

/** Versioned authenticated encryption binds every endpoint to its workspace. */
@Injectable()
export class WorkspaceWebhookConfigService {
  constructor(private readonly db: DataSource, private readonly audit: AuditService) {}

  private keys(): { active: string; keys: Record<string, Buffer> } | null {
    try {
      const active = process.env.WORKSPACE_WEBHOOK_ACTIVE_KEY_ID || '';
      const raw = JSON.parse(process.env.WORKSPACE_WEBHOOK_KEYS_JSON || '{}');
      const keys: Record<string, Buffer> = Object.create(null);
      for (const [id, value] of Object.entries(raw)) {
        if (!/^[a-zA-Z0-9_-]{1,40}$/.test(id) || typeof value !== 'string') return null;
        const key = Buffer.from(value, 'base64');
        if (key.length !== 32 || key.toString('base64') !== value) return null;
        keys[id] = key;
      }
      return keys[active] ? { active, keys } : null;
    } catch { return null; }
  }

  private encrypt(orgId: string, url: URL): string {
    const ring = this.keys();
    if (!ring) throw new ServiceUnavailableException('Webhook encryption is not configured');
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', ring.keys[ring.active], iv);
    cipher.setAAD(Buffer.from(`workspace-webhook:${orgId}`));
    const ciphertext = Buffer.concat([cipher.update(url.toString(), 'utf8'), cipher.final()]);
    return [ring.active, iv.toString('base64'), cipher.getAuthTag().toString('base64'), ciphertext.toString('base64')].join('.');
  }

  private decrypt(orgId: string, value: string): URL | null {
    try {
      const [id, iv, tag, ciphertext, extra] = value.split('.');
      const key = this.keys()?.keys[id];
      if (!key || !iv || !tag || !ciphertext || extra !== undefined) return null;
      const ivBytes = Buffer.from(iv, 'base64');
      const tagBytes = Buffer.from(tag, 'base64');
      if (ivBytes.length !== 12 || tagBytes.length !== 16) return null;
      const decipher = createDecipheriv('aes-256-gcm', key, ivBytes, { authTagLength: 16 });
      decipher.setAAD(Buffer.from(`workspace-webhook:${orgId}`));
      decipher.setAuthTag(tagBytes);
      return validateWorkspaceWebhook(Buffer.concat([decipher.update(Buffer.from(ciphertext, 'base64')), decipher.final()]).toString('utf8'));
    } catch { return null; }
  }

  async resolve(orgId: string, manager: EntityManager = this.db.manager): Promise<URL | null> {
    if (!orgId) return null;
    const row = await manager.getRepository(WorkspaceWebhookConfig).findOneBy({ organization_id: orgId });
    if (!row) return workspaceWebhook(orgId);
    return row.encrypted_url ? this.decrypt(orgId, row.encrypted_url) : null;
  }

  async status(orgId: string) {
    if (!orgId) return { configured: false, source: 'disabled', canConfigure: false };
    const row = await this.db.getRepository(WorkspaceWebhookConfig).findOneBy({ organization_id: orgId });
    return { configured: !!(row ? row.encrypted_url && this.decrypt(orgId, row.encrypted_url) : workspaceWebhook(orgId)),
      source: row ? (row.encrypted_url ? 'workspace' : 'disabled') : 'operator', canConfigure: !!this.keys() };
  }

  async update(orgId: string, actorId: string, value: string | null) {
    if (!orgId || !actorId) throw new BadRequestException('Workspace and actor are required');
    const url = value === null ? null : validateWorkspaceWebhook(value);
    if (value !== null && !url) throw new BadRequestException('Use an approved HTTPS Slack or Teams webhook URL');
    const encrypted = url ? this.encrypt(orgId, url) : null;
    await this.db.transaction(async manager => {
      await manager.getRepository(WorkspaceWebhookConfig).upsert({ organization_id: orgId, encrypted_url: encrypted }, ['organization_id']);
      await this.audit.log({ organization_id: orgId, actor_user_id: actorId,
        action: url ? 'workspace.webhook.configured' : 'workspace.webhook.disabled',
        resource_type: 'workspace_webhook', resource_id: orgId }, manager);
    });
    return this.status(orgId);
  }

  async rotate(orgId: string, actorId: string) {
    if (!orgId || !actorId) throw new BadRequestException('Workspace and actor are required');
    await this.db.transaction(async manager => {
      const repo = manager.getRepository(WorkspaceWebhookConfig);
      const row = await repo.findOneBy({ organization_id: orgId });
      if (!row?.encrypted_url) throw new NotFoundException('Managed webhook not found');
      const url = this.decrypt(orgId, row.encrypted_url);
      if (!url) throw new ServiceUnavailableException('Existing webhook encryption key is unavailable');
      const encrypted = this.encrypt(orgId, url);
      const result = await repo.update({ organization_id: orgId, encrypted_url: row.encrypted_url }, { encrypted_url: encrypted });
      if (result.affected !== 1) throw new ConflictException('Webhook configuration changed; reload and retry');
      await this.audit.log({ organization_id: orgId, actor_user_id: actorId,
        action: 'workspace.webhook.key_rotated', resource_type: 'workspace_webhook', resource_id: orgId }, manager);
    });
    return this.status(orgId);
  }
}
