import { ConflictException, ForbiddenException } from '@nestjs/common';
import { DisputeService } from './dispute.service';

describe('DisputeService', () => {
  let service: DisputeService;
  let disputeRepo: any;
  let orderRepo: any;
  let userRepo: any;
  let auditService: any;
  let notifications: any;

  const order = {
    id: 'order-1',
    order_number: 'ORD-1',
    product_name: 'Control Panel',
    total_amount: 1000,
    currency: 'INR',
    buyer_org_id: 'buyer-org',
    buyer_name: 'Buyer Co',
    seller_org_id: 'seller-org',
    seller_name: 'Seller Co',
    status: 'delivered',
  };

  beforeEach(() => {
    disputeRepo = {
      findOne: jest.fn().mockResolvedValue(null),
      findOneBy: jest.fn(async (where) => disputeRepo.findOne({ where })),
      create: jest.fn((value) => value),
      save: jest.fn(async (value) => ({ ...value, id: 'dispute-1' })),
      createQueryBuilder: jest.fn(() => ({ update() { return this; }, set() { return this; },
        where() { return this; }, async execute() { return { affected: 1 }; } })),
    };
    const manager = { connection: { options: { type: 'postgres' } },
      getRepository: (target) => target === 'orders' ? orderRepo : disputeRepo, transaction: (work) => work(manager) };
    disputeRepo.manager = manager;
    orderRepo = { target: 'orders', createQueryBuilder: () => ({
      where() { return this; }, setLock() { return this; }, async getOne() { return order; },
    }) };
    userRepo = { find: jest.fn().mockResolvedValue([]) };
    auditService = { log: jest.fn() };
    notifications = { createNotification: jest.fn() };
    service = new DisputeService(
      disputeRepo,
      orderRepo,
      userRepo,
      auditService,
      notifications,
    );
  });

  it('opens a dispute for the buyer of a delivered order', async () => {
    const result = await service.create(
      { id: 'user-1', organization_id: 'buyer-org' },
      {
        order_id: 'order-1',
        reason: 'damaged',
        description: 'Panel arrived cracked',
      },
    );

    expect(disputeRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({
        order_id: 'order-1',
        buyer_org_id: 'buyer-org',
        seller_org_id: 'seller-org',
        raised_by_role: 'buyer',
        status: 'open',
      }),
    );
    expect(result.viewer_role).toBe('buyer');
    expect(result.messages).toHaveLength(1);
  });

  it('rejects a caller who is not a party to the order', async () => {
    await expect(
      service.create(
        { id: 'user-2', organization_id: 'other-org' },
        { order_id: 'order-1', reason: 'damaged', description: 'Not my order' },
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('rejects a second active dispute for the same order', async () => {
    disputeRepo.findOne.mockResolvedValue({
      id: 'existing',
      dispute_number: 'DSP-1',
      status: 'open',
    });

    await expect(
      service.create(
        { id: 'user-1', organization_id: 'buyer-org' },
        {
          order_id: 'order-1',
          reason: 'damaged',
          description: 'Duplicate case',
        },
      ),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('lets the seller propose and the buyer accept a resolution', async () => {
    const dispute = {
      id: 'dispute-1',
      order_id: 'order-1',
      buyer_org_id: 'buyer-org',
      seller_org_id: 'seller-org',
      dispute_number: 'DSP-1',
      status: 'open',
      messages: [],
      proposed_resolution: null,
      resolution: null,
    };
    disputeRepo.findOne.mockResolvedValue(dispute);

    const proposal = await service.proposeResolution(
      { id: 'seller-user', organization_id: 'seller-org' },
      'dispute-1',
      { resolution: 'refund', notes: 'Full refund approved' },
    );
    expect(disputeRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 'seller_responded',
        proposed_resolution: 'refund',
      }),
    );

    await service.acceptResolution(
      { id: 'buyer-user', organization_id: 'buyer-org' },
      'dispute-1',
      proposal.proposal_id,
    );
    expect(disputeRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'resolved', resolution: 'refund' }),
    );
  });
});
