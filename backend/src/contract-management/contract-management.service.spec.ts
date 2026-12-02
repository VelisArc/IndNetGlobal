import {
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { ContractManagementService } from './contract-management.service';
import {
  ClmContract,
  ClmContractVersion,
  ClmContractAmendment,
  ClmContractAlert,
  CONTRACT_STATUS,
  CONTRACT_TYPE,
} from './entities/index';

describe('ContractManagementService', () => {
  const actor = {
    id: 'user-1',
    user_id: 'user-1',
    organization_id: 'org-1',
  };

  const makeRepo = () => ({
    find: jest.fn().mockResolvedValue([]),
    findOne: jest.fn().mockResolvedValue(null),
    create: jest.fn((v: any) => ({ id: '11111111-1111-4111-8111-111111111111', ...v })),
    save: jest.fn(async (v: any) => ({ id: v.id || '11111111-1111-4111-8111-111111111111', ...v })),
    createQueryBuilder: jest.fn(() => ({
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      getMany: jest.fn().mockResolvedValue([]),
      getOne: jest.fn().mockResolvedValue(null),
    })),
    count: jest.fn().mockResolvedValue(0),
  });

  const audit = { log: jest.fn().mockResolvedValue({}) };
  const webhooks = { dispatchEvent: jest.fn().mockResolvedValue(undefined) };
  const dataSource = {
    transaction: jest.fn(async (cb: any) => cb({
      getRepository: () => makeRepo(),
    })),
  } as any;

  const contractsRepo = makeRepo();
  const versionsRepo = makeRepo();
  const amendmentsRepo = makeRepo();
  const alertsRepo = makeRepo();

  const service = new ContractManagementService(
    contractsRepo as any,
    versionsRepo as any,
    amendmentsRepo as any,
    alertsRepo as any,
    dataSource,
    audit as any,
    webhooks as any,
  );

  it('creates a draft contract with parties and milestones', async () => {
    contractsRepo.count = jest.fn().mockResolvedValue(0);
    contractsRepo.create = jest.fn((v: any) => ({ ...v }));
    contractsRepo.save = jest.fn(async (v: any) => v);
    dataSource.transaction = jest.fn(async (cb: any) => cb(makeRepo()));

    const res = await service.createContract(actor, {
      title: 'Master Services Agreement',
      type: 'master_service_agreement',
      total_value: 500000,
      currency: 'USD',
      effective_date: '2026-01-01',
      expires_at: '2027-01-01',
      parties: [
        { name: 'Acme Corp', role: 'buyer', contact_name: 'John Doe', contact_email: 'john@acme.com', contact_phone: '+1-555-0100', address: '123 Main St', tax_id: 'US-123' },
        { name: 'Vendor Inc', role: 'seller', contact_name: 'Jane Smith', contact_email: 'jane@vendor.com', contact_phone: '+1-555-0200', address: '456 Oak Ave', tax_id: 'US-456' },
      ],
      milestones: [
        { title: 'Kickoff', description: 'Project kickoff', due_date: '2026-02-01', status: 'pending', owner: 'PM' },
      ],
      obligations: [
        { title: 'Monthly reporting', description: 'Deliver monthly report', due_date: '2026-03-01', status: 'pending', owner: 'Vendor', evidence_url: '' },
      ],
      terms: [
        { title: 'Payment terms', description: 'Net 30', clause_type: 'payment', value: 'Net 30', risk_level: 'medium' },
      ],
      documents: [],
      auto_renew: true,
      renewal_notice_days: 30,
      renewal_term_months: 12,
      renewal_price_change_percent: 5,
    });

    expect(res.status).toBe('draft');
    expect(res.contract_number).toMatch(/^CTR-/);
    expect(res.parties.length).toBe(2);
    expect(res.milestones.length).toBe(1);
    expect(res.obligations.length).toBe(1);
    expect(res.terms.length).toBe(1);
    expect(res.renewal.auto_renew).toBe(true);
    expect(audit.log).toHaveBeenCalled();
    expect(webhooks.dispatchEvent).toHaveBeenCalled();
  });

  it('submits a draft contract for review', async () => {
    const contract = { id: 'ctr-1', status: 'draft', ...makeRepo().create({}) } as any;
    contractsRepo.findOne = jest.fn().mockResolvedValue(contract);
    contractsRepo.save = jest.fn(async (v: any) => v);

    const res = await service.submitForReview(actor, 'ctr-1');
    expect(res.status).toBe('under_review');
  });

  it('approves a pending approval contract', async () => {
    const contract = { id: 'ctr-1', status: 'pending_approval', ...makeRepo().create({}) } as any;
    contractsRepo.findOne = jest.fn().mockResolvedValue(contract);
    contractsRepo.save = jest.fn(async (v: any) => v);

    const res = await service.approveContract(actor, 'ctr-1');
    expect(res.status).toBe('active');
    expect(res.approved_at).toBeTruthy();
    expect(res.approver_id).toBe('user-1');
  });

  it('signs an active contract', async () => {
    const contract = { id: 'ctr-1', status: 'active', ...makeRepo().create({}) } as any;
    contractsRepo.findOne = jest.fn().mockResolvedValue(contract);
    contractsRepo.save = jest.fn(async (v: any) => v);

    const res = await service.signContract(actor, 'ctr-1');
    expect(res.signed_at).toBeTruthy();
  });

  it('renews an active contract', async () => {
    const contract = { id: 'ctr-1', status: 'active', renewal: { auto_renew: true, renewal_term_months: 12, next_review_due: '2026-01-01' }, ...makeRepo().create({}) } as any;
    contractsRepo.findOne = jest.fn().mockResolvedValue(contract);
    contractsRepo.save = jest.fn(async (v: any) => v);

    const res = await service.renewContract(actor, 'ctr-1', {});
    expect(res.status).toBe('renewed');
  });

  it('terminates an active contract', async () => {
    const contract = { id: 'ctr-1', status: 'active', ...makeRepo().create({}) } as any;
    contractsRepo.findOne = jest.fn().mockResolvedValue(contract);
    contractsRepo.save = jest.fn(async (v: any) => v);

    const res = await service.terminateContract(actor, 'ctr-1', { reason: 'Business closure' });
    expect(res.status).toBe('terminated');
    expect(res.termination_reason).toBe('Business closure');
  });

  it('suspends an active contract', async () => {
    const contract = { id: 'ctr-1', status: 'active', ...makeRepo().create({}) } as any;
    contractsRepo.findOne = jest.fn().mockResolvedValue(contract);
    contractsRepo.save = jest.fn(async (v: any) => v);

    const res = await service.suspendContract(actor, 'ctr-1');
    expect(res.status).toBe('suspended');
  });

  it('creates an amendment', async () => {
    const contract = { id: 'ctr-1', ...makeRepo().create({}) } as any;
    contractsRepo.findOne = jest.fn().mockResolvedValue(contract);
    amendmentsRepo.count = jest.fn().mockResolvedValue(0);
    amendmentsRepo.create = jest.fn((v: any) => ({ ...v }));
    amendmentsRepo.save = jest.fn(async (v: any) => v);

    const res = await service.createAmendment(actor, 'ctr-1', {
      title: 'Price increase',
      description: 'Annual price adjustment',
      value_change: 50000,
    });
    expect(res.title).toBe('Price increase');
    expect(res.value_change).toBe(50000);
  });

  it('creates an alert', async () => {
    const contract = { id: 'ctr-1', ...makeRepo().create({}) } as any;
    contractsRepo.findOne = jest.fn().mockResolvedValue(contract);
    alertsRepo.create = jest.fn((v: any) => ({ ...v }));
    alertsRepo.save = jest.fn(async (v: any) => v);

    const res = await service.createAlert(actor, 'ctr-1', {
      type: 'expiry',
      severity: 'high',
      title: 'Contract expiring soon',
      message: 'Contract expires in 30 days',
      due_at: new Date(Date.now() + 30 * 86_400_000).toISOString(),
    });
    expect(res.type).toBe('expiry');
    expect(res.severity).toBe('high');
  });

  it('acknowledges an alert', async () => {
    const alert = { id: 'alert-1', acknowledged: false, ...makeRepo().create({}) } as any;
    alertsRepo.findOne = jest.fn().mockResolvedValue(alert);
    alertsRepo.save = jest.fn(async (v: any) => v);

    const res = await service.acknowledgeAlert(actor, 'alert-1');
    expect(res.acknowledged).toBe(true);
    expect(res.acknowledged_by).toBe('user-1');
  });

  it('checks expirations and marks expired contracts', async () => {
    const now = new Date();
    const expired = {
      id: 'ctr-1',
      status: 'active',
      expires_at: new Date(Date.now() - 86_400_000).toISOString(),
    } as any;
    const expiringSoon = {
      id: 'ctr-2',
      status: 'active',
      expires_at: new Date(Date.now() + 10 * 86_400_000).toISOString(),
    } as any;
    contractsRepo.find = jest.fn().mockResolvedValue([expired, expiringSoon]);
    contractsRepo.save = jest.fn(async (v: any) => v);

    const res = await service.checkExpirations('org-1');
    expect(res.expired).toBe(1);
    expect(res.expiring).toBe(1);
  });

  it('returns summary with value and status counts', async () => {
    contractsRepo.find = jest.fn().mockResolvedValue([
      { status: 'active', type: 'purchase_agreement', total_value: 100000, expires_at: null },
      { status: 'draft', type: 'service_agreement', total_value: 50000, expires_at: null },
    ] as any);

    const summary = await service.getSummary('org-1');
    expect(summary.total_contracts).toBe(2);
    expect(summary.by_status.active).toBe(1);
    expect(summary.by_status.draft).toBe(1);
    expect(summary.total_value).toBe(150000);
  });

  it('throws NotFound for missing contract', async () => {
    contractsRepo.findOne = jest.fn().mockResolvedValue(null);
    await expect(service.getContract('org-1', 'missing')).rejects.toThrow(NotFoundException);
  });
});
