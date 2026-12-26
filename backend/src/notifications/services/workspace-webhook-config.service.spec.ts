import { DataSource } from 'typeorm';
import { WorkspaceWebhookConfig } from '../entities/workspace-webhook-config.entity';
import { WorkspaceWebhookConfigService } from './workspace-webhook-config.service';

describe('workspace webhook configuration', () => {
  const env = { ...process.env };
  const url = 'https://hooks.slack.com/services/T/B/secret';
  let db: DataSource;
  let service: WorkspaceWebhookConfigService;
  const audit = { log: jest.fn().mockResolvedValue({}) };
  beforeAll(async () => {
    db = await new DataSource({ type: 'better-sqlite3', database: ':memory:',
      entities: [WorkspaceWebhookConfig], synchronize: true }).initialize();
    service = new WorkspaceWebhookConfigService(db, audit as any);
  });
  beforeEach(async () => {
    await db.getRepository(WorkspaceWebhookConfig).clear();
    process.env.WORKSPACE_WEBHOOK_ACTIVE_KEY_ID = 'first';
    process.env.WORKSPACE_WEBHOOK_KEYS_JSON = JSON.stringify({ first: Buffer.alloc(32, 1).toString('base64') });
    process.env.WORKSPACE_WEBHOOKS_JSON = JSON.stringify({ org: url });
  });
  afterAll(async () => { process.env = env; await db.destroy(); });

  it('encrypts, binds to the workspace, rotates keys, and disables operator fallback', async () => {
    expect((await service.resolve('org'))?.toString()).toBe(url);
    await service.update('org', 'admin', url);
    const row = await db.getRepository(WorkspaceWebhookConfig).findOneByOrFail({ organization_id: 'org' });
    expect(row.encrypted_url).not.toContain(url);
    await db.getRepository(WorkspaceWebhookConfig).save({ organization_id: 'other', encrypted_url: row.encrypted_url });
    expect(await service.resolve('other')).toBeNull();
    process.env.WORKSPACE_WEBHOOK_KEYS_JSON = JSON.stringify({ first: Buffer.alloc(32, 1).toString('base64'), second: Buffer.alloc(32, 2).toString('base64') });
    process.env.WORKSPACE_WEBHOOK_ACTIVE_KEY_ID = 'second';
    expect((await service.resolve('org'))?.toString()).toBe(url);
    await service.rotate('org', 'admin');
    expect((await db.getRepository(WorkspaceWebhookConfig).findOneByOrFail({ organization_id: 'org' })).encrypted_url).toMatch(/^second\./);
    await service.update('org', 'admin', null);
    expect(await service.resolve('org')).toBeNull();
    expect(audit.log).toHaveBeenCalled();
  });

  it('rejects unsafe destinations and missing encryption keys', async () => {
    await expect(service.update('org', 'admin', 'https://localhost/private')).rejects.toThrow();
    delete process.env.WORKSPACE_WEBHOOK_KEYS_JSON;
    await expect(service.update('org', 'admin', url)).rejects.toThrow();
    expect(await db.getRepository(WorkspaceWebhookConfig).count()).toBe(0);
  });
});
