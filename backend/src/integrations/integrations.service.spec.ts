import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { IntegrationsService } from './integrations.service';

describe('IntegrationsService', () => {
  const actor = {
    id: 'user-1',
    organization_id: 'org-1',
    role: 'owner',
    first_name: 'Asha',
    last_name: 'Patel',
  };

  const makeRepo = () => ({
    find: jest.fn().mockResolvedValue([]),
    findOne: jest.fn().mockResolvedValue(null),
    create: jest.fn((v) => ({ id: 'conn-1', ...v })),
    save: jest.fn(async (v) => ({ id: v.id || 'conn-1', ...v })),
    remove: jest.fn().mockResolvedValue(undefined),
    createQueryBuilder: jest.fn(() => ({
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getMany: jest.fn().mockResolvedValue([]),
      getCount: jest.fn().mockResolvedValue(0),
    })),
    manager: { query: jest.fn().mockResolvedValue([{ count: 2 }]) },
  });

  const buildService = () => {
    const connectionRepo = makeRepo();
    const runRepo = makeRepo();
    const audit = { log: jest.fn().mockResolvedValue({}) };
    const webhooks = { dispatchEvent: jest.fn().mockResolvedValue(undefined) };
    return {
      service: new IntegrationsService(
        connectionRepo as any,
        runRepo as any,
        audit as any,
        webhooks as any,
      ),
      connectionRepo,
      runRepo,
      audit,
      webhooks,
    };
  };

  it('exposes the connector catalog with credential schemas', () => {
    const { service } = buildService();
    const catalog = service.listCatalog();
    expect(catalog.find((c) => c.key === 'tally')).toBeTruthy();
    expect(catalog.find((c) => c.key === 'custom_rest')?.credential_fields[0].key).toBe(
      'endpoint_url',
    );
    // Secrets are marked so the UI can mask them.
    expect(catalog.find((c) => c.key === 'zoho_books')?.credential_fields[1].secret).toBe(true);
  });

  it('creates a connection, encrypting credentials and auditing', async () => {
    const { service, connectionRepo, audit } = buildService();
    const created = await service.createConnection(actor, {
      connector_key: 'zoho_books',
      name: 'Acme Books',
      credentials: {
        client_id: 'pub-id',
        client_secret: 'super-secret-value',
        refresh_token: 'refresh-token',
        organization_id: 'org-77',
      },
      settings: { region: 'in' },
    });
    expect(created.connector_key).toBe('zoho_books');
    expect(connectionRepo.save).toHaveBeenCalledTimes(1);
    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'integration.connection_created' }),
    );
    // The encrypted blob never contains the plaintext secret.
    const saved = connectionRepo.save.mock.calls[0][0];
    expect(saved.credentials_encrypted).not.toContain('super-secret-value');
  });

  it('rejects unknown connectors and missing required credentials', async () => {
    const { service } = buildService();
    await expect(
      service.createConnection(actor, { connector_key: 'magic', name: 'x' }),
    ).rejects.toThrow(BadRequestException);
    await expect(
      service.createConnection(actor, { connector_key: 'tally', name: 'x', credentials: {} }),
    ).rejects.toThrow(BadRequestException);
  });

  it('refuses to sync a paused connection', async () => {
    const { service, connectionRepo } = buildService();
    connectionRepo.findOne.mockResolvedValue({
      id: 'conn-1',
      organization_id: 'org-1',
      connector_key: 'custom_rest',
      name: 'Edge',
      status: 'paused',
      direction: 'outbound',
      credentials_encrypted: '',
    });
    await expect(service.runSync(actor, 'conn-1')).rejects.toThrow(ConflictException);
  });

  it('records a failed run and marks the connection errored', async () => {
    const { service, connectionRepo, runRepo, webhooks } = buildService();
    connectionRepo.findOne.mockResolvedValue({
      id: 'conn-1',
      organization_id: 'org-1',
      connector_key: 'custom_rest',
      name: 'Edge',
      status: 'active',
      direction: 'outbound',
      credentials_encrypted: '',
      failure_count: 0,
    });
    // custom_rest without a stored endpoint_url: the run fails and the
    // connection degrades to error, which is surfaced to the workspace.
    const run = await service.runSync(actor, 'conn-1');
    expect(run.status).toBe('failed');
    expect(runRepo.save).toHaveBeenCalled();
    expect(connectionRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'error', failure_count: 1 }),
    );
    expect(webhooks.dispatchEvent).toHaveBeenCalledWith(
      'org-1',
      'integration.sync_failed',
      expect.objectContaining({ connection_id: 'conn-1' }),
    );
  });

  it('tenant-isolates connection reads', async () => {
    const { service, connectionRepo } = buildService();
    connectionRepo.findOne.mockResolvedValue({
      id: 'conn-1',
      organization_id: 'other-org',
      connector_key: 'custom_rest',
    });
    await expect(service.getConnection(actor, 'conn-1')).rejects.toThrow(NotFoundException);
  });
});