import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { ProcurementService } from './procurement.service';
import { Approval } from './entities/approval.entity';
import { PurchaseOrder } from './entities/purchase-order.entity';
import { SupplierProfile } from '../public-profile/entities/supplier-profile.entity';
import { AuditLog } from '../audit/entities/audit-log.entity';

describe('purchase order approval policies', () => {
  let service: any;
  let repo: any;
  beforeEach(() => {
    service = Object.create(ProcurementService.prototype);
    repo = {
      create: jest.fn(value => value),
      save: jest.fn(async value => ({ id: 'policy-1', ...value })),
      findOne: jest.fn(),
    };
    service.approvalPolicyRepo = repo;
    service.audit = jest.fn().mockResolvedValue(undefined);
  });

  it('creates a currency-specific policy scoped to the organization', async () => {
    await service.createApprovalPolicy('org-1', {
      name: 'Large orders', organization_id: 'other',
      rules: { min_amount: 100, max_amount: 500, currency: 'inr', required_approvers: 1 },
    }, 'actor');
    expect(repo.create).toHaveBeenCalledWith(expect.objectContaining({
      organization_id: 'org-1', is_active: true,
      rules: expect.objectContaining({ min_amount: 100, max_amount: 500, currency: 'INR', required_approvers: 1 }),
    }));
  });

  it.each([
    { min_amount: -1 },
    { min_amount: 100, max_amount: 50 },
    { currency: 'invalid' },
    { required_approvers: 3 },
    { categories: ['steel'] },
  ])('rejects unsupported or invalid rules %j', async rules => {
    await expect(service.createApprovalPolicy('org-1', { name: 'Policy', rules }))
      .rejects.toBeInstanceOf(BadRequestException);
    expect(repo.save).not.toHaveBeenCalled();
  });

  it('cannot deactivate another organization’s policy', async () => {
    repo.findOne.mockResolvedValue(null);
    await expect(service.deactivateApprovalPolicy('org-1', 'policy-2')).rejects.toBeInstanceOf(NotFoundException);
    expect(repo.findOne).toHaveBeenCalledWith({ where: { id: 'policy-2', organization_id: 'org-1' } });
    expect(repo.save).not.toHaveBeenCalled();
  });

  it('deactivates a policy without deleting its history', async () => {
    repo.findOne.mockResolvedValue({ id: 'policy-1', is_active: true });
    await service.deactivateApprovalPolicy('org-1', 'policy-1', 'actor');
    expect(repo.save).toHaveBeenCalledWith(expect.objectContaining({ is_active: false }));
    expect(service.audit).toHaveBeenCalledWith('org-1', 'actor', 'approval_policy.deactivate', 'approval_policy', 'policy-1', {});
  });

  it('requires two distinct reviewers before releasing a purchase order', async () => {
    const approval: any = { id: 'approval', organization_id: 'org-1', resource_id: 'po',
      requested_by_user_id: 'requester', status: 'pending', metadata: { required_approvers: 2 } };
    const po: any = { id: 'po', status: 'pending_approval', supplier_id: 'supplier' };
    const approvals = { findOne: jest.fn(async () => approval), save: jest.fn(async value => value) };
    const orders = { findOne: jest.fn(async () => po), save: jest.fn(async value => value) };
    const audit = { save: jest.fn(async value => value) };
    const manager = { getRepository: (entity: unknown) => entity === Approval ? approvals
      : entity === PurchaseOrder ? orders : entity === AuditLog ? audit
      : entity === SupplierProfile ? { findOne: async () => null } : null };
    service.dataSource = { options: { type: 'better-sqlite3' }, transaction: async fn => fn(manager) };
    service.ALLOWED_PO_TRANSITIONS = { pending_approval: ['pending_acknowledgement', 'rejected'] };
    service.notificationService = { publishStaged: jest.fn() };
    await expect(service.decideDualPurchaseOrderApproval('org-1', 'approval', { status: 'approved' }, 'requester'))
      .rejects.toBeInstanceOf(ForbiddenException);
    await service.decideDualPurchaseOrderApproval('org-1', 'approval', { status: 'approved' }, 'reviewer-1');
    expect(approval.status).toBe('pending');
    expect(orders.save).not.toHaveBeenCalled();
    await expect(service.decideDualPurchaseOrderApproval('org-1', 'approval', { status: 'approved' }, 'reviewer-1'))
      .rejects.toBeInstanceOf(ConflictException);
    await service.decideDualPurchaseOrderApproval('org-1', 'approval', { status: 'approved' }, 'reviewer-2');
    expect(approval.status).toBe('approved');
    expect(po.status).toBe('pending_acknowledgement');
    expect(audit.save).toHaveBeenCalledTimes(2);
  });
});
