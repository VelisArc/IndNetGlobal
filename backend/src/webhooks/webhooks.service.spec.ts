import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { WebhooksService } from './webhooks.service';
import { decryptWebhookSecret, encryptWebhookSecret } from './webhook-security.util';

describe('WebhooksService', () => {
  const makeRepo = () => ({
    find: jest.fn().mockResolvedValue([]),
    findOne: jest.fn().mockResolvedValue(null),
    count: jest.fn().mockResolvedValue(0),
    update: jest.fn().mockResolvedValue({ affected: 1 }),
    create: jest.fn((v) => ({ id: 'ep-1', ...v })),
    save: jest.fn(async (v) => ({ id: v.id || 'ep-1', ...v })),
    remove: jest.fn(async (v) => v),
    createQueryBuilder: jest.fn(),
  });

  const makeAudit = () => ({
    log: jest.fn().mockResolvedValue({}),
  });

  it('creates an encrypted webhook endpoint and returns the signing secret once', async () => {
    const endpointRepo = makeRepo();
    const deliveryRepo = makeRepo();
    const audit = makeAudit();
    const service = new WebhooksService(
      endpointRepo as any,
      deliveryRepo as any,
      audit as any,
    );

    const created = await service.createEndpoint(
      'org-1',
      {
        name: 'SAP ERP Sync',
        url: 'https://erp.example.com/webhooks/indnet',
        events: ['po.created', 'inbound.received'],
      },
      'user-1',
    );

    expect(created.signing_secret.startsWith('whsec_')).toBe(true);
    expect(created.secret_preview).toContain('...');
    expect(endpointRepo.create).toHaveBeenCalledTimes(1);
    const persistedArg = endpointRepo.create.mock.calls[0][0];
    expect(persistedArg.signing_secret.startsWith('v1:')).toBe(true);
    expect(decryptWebhookSecret(persistedArg.signing_secret)).toBe(
      created.signing_secret,
    );
    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'webhook.endpoint_create' }),
    );
  });

  it('rejects private IP / localhost webhook URLs and invalid topics', async () => {
    const service = new WebhooksService(
      makeRepo() as any,
      makeRepo() as any,
      makeAudit() as any,
    );

    await expect(
      service.createEndpoint('org-1', {
        name: 'Local SSRF',
        url: 'http://127.0.0.1:8080/hook',
      }),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.createEndpoint('org-1', {
        name: 'Invalid Events',
        url: 'https://erp.example.com/hook',
        events: ['nonexistent.topic'],
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('rotates signing secret and throws NotFoundException for unknown endpoint', async () => {
    const endpointRepo = makeRepo();
    const service = new WebhooksService(
      endpointRepo as any,
      makeRepo() as any,
      makeAudit() as any,
    );

    await expect(service.rotateSecret('org-1', 'missing')).rejects.toThrow(
      NotFoundException,
    );

    const oldCipher = encryptWebhookSecret('whsec_oldsecret0000000000000000');
    endpointRepo.findOne.mockResolvedValue({
      id: 'ep-1',
      organization_id: 'org-1',
      signing_secret: oldCipher,
      secret_preview: 'whsec_old...0000',
      version: 1,
    });

    const rotated = await service.rotateSecret('org-1', 'ep-1', 'user-1');
    expect(rotated.signing_secret.startsWith('whsec_')).toBe(true);
    expect(rotated.signing_secret).not.toBe('whsec_oldsecret0000000000000000');
    expect(endpointRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({ version: 2 }),
    );
  });

  it('atomically claims manual retries before performing network delivery', async () => {
    const endpointRepo = makeRepo();
    const deliveryRepo = makeRepo();
    deliveryRepo.findOne.mockResolvedValue({
      id: 'delivery-1',
      organization_id: 'org-1',
      endpoint_id: 'endpoint-1',
      status: 'dead_letter',
      attempt_count: 5,
    });
    deliveryRepo.update.mockResolvedValue({ affected: 0 });
    const service = new WebhooksService(
      endpointRepo as any,
      deliveryRepo as any,
      makeAudit() as any,
    );

    await expect(
      service.retryDelivery('org-1', 'delivery-1', 'user-1'),
    ).rejects.toThrow(ConflictException);
    expect(endpointRepo.createQueryBuilder).not.toHaveBeenCalled();
  });

  it('computes 24h webhook delivery summary metrics', async () => {
    const endpointRepo = makeRepo();
    endpointRepo.count.mockImplementation(({ where }: any) =>
      Promise.resolve(where.is_active === true ? 1 : 2),
    );
    const deliveryRepo = makeRepo();
    deliveryRepo.count.mockImplementation(({ where }: any) =>
      Promise.resolve(where.status === 'dead_letter' ? 1 : 0),
    );
    deliveryRepo.createQueryBuilder.mockReturnValue({
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      addSelect: jest.fn().mockReturnThis(),
      groupBy: jest.fn().mockReturnThis(),
      getRawMany: jest.fn().mockResolvedValue([
        { status: 'delivered', count: '2', avg_latency: '150', latency_count: '2' },
        { status: 'dead_letter', count: '1', avg_latency: '400', latency_count: '1' },
      ]),
    });

    const service = new WebhooksService(
      endpointRepo as any,
      deliveryRepo as any,
      makeAudit() as any,
    );
    const summary = await service.getSummary('org-1');
    expect(summary).toEqual({
      total_endpoints: 2,
      active_endpoints: 1,
      pending_count: 0,
      delivered_24h: 2,
      failed_24h: 1,
      dead_letter_count: 1,
      avg_latency_ms: 233,
    });
  });
});
