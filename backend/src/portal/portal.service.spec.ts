import { BadRequestException, NotFoundException } from '@nestjs/common';
import { PortalService } from './portal.service';

describe('PortalService', () => {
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
    create: jest.fn((v) => ({ id: 'row-1', ...v })),
    save: jest.fn(async (v) => ({ id: v.id || 'row-1', ...v })),
    createQueryBuilder: jest.fn(() => ({
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getMany: jest.fn().mockResolvedValue([]),
      getOne: jest.fn().mockResolvedValue(null),
      getCount: jest.fn().mockResolvedValue(0),
    })),
  });

  const buildService = () => {
    const inviteRepo = makeRepo();
    const logRepo = makeRepo();
    const asnRepo = makeRepo();
    const invoiceRepo = makeRepo();
    const messageRepo = makeRepo();
    const poRepo = makeRepo();
    const audit = { log: jest.fn().mockResolvedValue({}) };
    const webhooks = { dispatchEvent: jest.fn().mockResolvedValue(undefined) };
    return {
      service: new PortalService(
        inviteRepo as any,
        logRepo as any,
        asnRepo as any,
        invoiceRepo as any,
        messageRepo as any,
        poRepo as any,
        audit as any,
        webhooks as any,
      ),
      inviteRepo,
      poRepo,
      webhooks,
      audit,
    };
  };

  it('creates an invite, stores only the hashed token, and returns the raw token once', async () => {
    const { service, inviteRepo, audit, webhooks } = buildService();
    const res = await service.createInvite(actor, {
      supplier_name: 'Apex Alloys',
      permissions: ['view_purchase_orders', 'messages'],
    });
    expect(res.token.startsWith('spl_')).toBe(true);
    expect(res.invite.token).not.toBe(res.token);
    expect(res.invite.token).toHaveLength(64); // sha256 hex
    expect(inviteRepo.save).toHaveBeenCalledTimes(1);
    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'portal.invite_created' }),
    );
    expect(webhooks.dispatchEvent).toHaveBeenCalledWith(
      'org-1',
      'portal.invite_created',
      expect.objectContaining({ supplier_name: 'Apex Alloys' }),
    );
  });

  it('rejects invites without a valid permission', async () => {
    const { service } = buildService();
    await expect(
      service.createInvite(actor, {
        supplier_name: 'Apex Alloys',
        permissions: ['delete_everything'],
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects a supplier ASN whose PO does not exist', async () => {
    const { service, inviteRepo, poRepo } = buildService();
    const rawToken = 'spl_test_token';
    inviteRepo.findOne.mockResolvedValue({
      id: 'inv-1',
      organization_id: 'org-1',
      supplier_name: 'Apex Alloys',
      supplier_id: null,
      status: 'active',
      expires_at: null,
      permissions: ['view_purchase_orders', 'submit_asn'],
      token: require('crypto')
        .createHash('sha256')
        .update(rawToken)
        .digest('hex'),
    });
    poRepo.createQueryBuilder.mockReturnValue({
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      getOne: jest.fn().mockResolvedValue(null),
    });
    await expect(
      service.submitAsn(
        rawToken,
        { po_number: 'PO-1', line_items: [{ item_name: 'Pipe', quantity: 10 }] },
        {},
      ),
    ).rejects.toThrow(NotFoundException);
  });

  it('revoked invites stop resolving supplier sessions', async () => {
    const { service, inviteRepo } = buildService();
    inviteRepo.findOne.mockResolvedValue({
      id: 'inv-1',
      organization_id: 'org-1',
      supplier_name: 'Apex Alloys',
      status: 'revoked',
      permissions: [],
      expires_at: null,
    });
    await expect(service.supplierOverview('spl_x', {})).rejects.toThrow(
      NotFoundException,
    );
  });
});