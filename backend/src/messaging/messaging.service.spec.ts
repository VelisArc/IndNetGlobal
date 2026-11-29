import { BadRequestException, NotFoundException } from '@nestjs/common';
import { MessagingService } from './messaging.service';

describe('MessagingService', () => {
  const actor = { id: 'user-1', organization_id: 'org-1', first_name: 'Asha' };

  const makeRepo = (seed: any[] = []) => ({
    find: jest.fn().mockResolvedValue(seed),
    findOne: jest.fn().mockResolvedValue(seed[0] ?? null),
    create: jest.fn((v) => ({ ...v })),
    save: jest.fn(async (v) => ({ id: '33333333-3333-4333-8333-333333333333', ...v })),
    update: jest.fn().mockResolvedValue({ affected: 1 }),
    createQueryBuilder: jest.fn(() => ({
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getCount: jest.fn().mockResolvedValue(0),
      getMany: jest.fn().mockResolvedValue(seed),
      getManyAndCount: jest.fn().mockResolvedValue([seed, seed.length]),
    })),
  });

  const audit = { log: jest.fn().mockResolvedValue({}) };
  const webhooks = { dispatchEvent: jest.fn().mockResolvedValue(undefined) };

  const build = (channelSeed: any[] = [], templateSeed: any[] = []) =>
    new MessagingService(
      makeRepo(channelSeed) as any,
      makeRepo(templateSeed) as any,
      makeRepo([]) as any,
      audit as any,
      webhooks as any,
    );

  it('stores channel credentials encrypted and never exposes them back', async () => {
    const service = build();
    const saved = await service.saveChannel(actor, {
      channel: 'whatsapp',
      provider: 'meta_cloud',
      sender_id: '919000000000',
      credentials: { access_token: 'EAAG-secret', phone_number_id: '123' },
      daily_cap: 500,
    });
    expect(saved.credentials_encrypted).not.toContain('EAAG-secret');

    const repo = {
      ...makeRepo([
        {
          id: 'ch-1',
          organization_id: 'org-1',
          channel: 'whatsapp',
          provider: 'meta_cloud',
          credentials_encrypted: saved.credentials_encrypted,
        },
      ]),
    };
    const service2 = new MessagingService(
      repo as any,
      makeRepo() as any,
      makeRepo() as any,
      audit as any,
      webhooks as any,
    );
    const listed = await service2.listChannels(actor);
    expect(listed[0].credentials_configured).toBe(true);
    expect(JSON.stringify(listed)).not.toContain('EAAG-secret');

    const roundTrip = service.decryptSecret(saved.credentials_encrypted, 'org-1');
    expect(roundTrip.access_token).toBe('EAAG-secret');
  });

  it('parses template placeholders and requires them at send time', async () => {
    const service = build();
    const template = await service.saveTemplate(actor, {
      name: 'po-created',
      channel: 'sms',
      category: 'transactional',
      body: 'Hi {{name}}, your PO {{po_number}} for INR {{amount}} is confirmed.',
    });
    expect(template.variables.sort()).toEqual(['amount', 'name', 'po_number']);

    const templateRepo = makeRepo([
      {
        id: 'tpl-1',
        organization_id: 'org-1',
        channel: 'sms',
        name: 'po-created',
        body: 'Hi {{name}}, PO {{po_number}} for INR {{amount}} confirmed.',
        variables: ['name', 'po_number', 'amount'],
        is_active: true,
      },
    ]);
    const service2 = new MessagingService(
      makeRepo([
        {
          id: 'ch-1',
          organization_id: 'org-1',
          channel: 'sms',
          provider: 'twilio',
          is_active: true,
          daily_cap: 100,
          credentials_encrypted: service.encryptSecret(
            JSON.stringify({ account_sid: 'AC1', auth_token: 'tok', sender_id: 'TG1' }),
            'org-1',
          ),
        },
      ]) as any,
      templateRepo as any,
      makeRepo([]) as any,
      audit as any,
      webhooks as any,
    );

    await expect(
      service2.sendMessage(actor, {
        channel: 'sms',
        recipient: '9876543210',
        template_name: 'po-created',
        variables: { name: 'Ravi' },
      }),
    ).rejects.toThrow(BadRequestException);

    // Without a pool the fill is deterministic; the send path then records a
    // provider attempt (network failure in unit context → failed, not crash).
    const sent = await service2.sendMessage(actor, {
      channel: 'sms',
      recipient: '9876543210',
      template_name: 'po-created',
      variables: { name: 'Ravi', po_number: 'PO-1', amount: '45,200' },
    });
    expect(sent.recipient).toBe('+919876543210');
    expect(sent.body).toContain('Ravi');
    expect(sent.body).toContain('PO-1');
  });

  it('marks a send as skipped instead of faking an unconfigured channel', async () => {
    const service = new MessagingService(
      makeRepo([]) as any,
      makeRepo([
        {
          id: 'tpl-1',
          organization_id: 'org-1',
          channel: 'whatsapp',
          name: 'dispatch',
          body: 'Your order {{order}} is dispatched.',
          variables: ['order'],
          is_active: true,
        },
      ]) as any,
      makeRepo([]) as any,
      audit as any,
      webhooks as any,
    );
    const result = await service.sendMessage(actor, {
      channel: 'whatsapp',
      recipient: '+919812345678',
      template_name: 'dispatch',
      variables: { order: 'ORD-9' },
    });
    expect(result.status).toBe('skipped');
    expect(result.error).toBe('channel_not_configured');
  });

  it('validates recipients and missing templates', async () => {
    const service = build([], []);
    await expect(
      service.sendMessage(actor, { channel: 'sms', recipient: '12', template_name: 'x' }),
    ).rejects.toThrow(BadRequestException);
    await expect(
      service.sendMessage(actor, {
        channel: 'sms',
        recipient: '+919812345678',
        template_name: 'absent',
      }),
    ).rejects.toThrow(NotFoundException);
  });
});