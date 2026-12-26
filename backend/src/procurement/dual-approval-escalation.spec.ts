import { ConflictException } from '@nestjs/common';
import { Approval } from './entities/approval.entity';
import { ProcurementService } from './procurement.service';

describe('escalated dual purchase order approvals', () => {
  function setup(status: string, votes: Array<{ user_id: string }> = []) {
    const approval = {
      id: 'approval', organization_id: 'org', status,
      requested_by_user_id: 'requester', metadata: { approval_votes: votes },
    };
    const approvals = { findOne: jest.fn().mockResolvedValue(approval), save: jest.fn(async value => value) };
    const audit = { save: jest.fn().mockResolvedValue(undefined) };
    const manager = { getRepository: (entity: unknown) => entity === Approval ? approvals : audit };
    const service = Object.create(ProcurementService.prototype) as any;
    service.dataSource = { options: { type: 'sqlite' }, transaction: (run: any) => run(manager) };
    service.notificationService = { publishStaged: jest.fn().mockResolvedValue(undefined) };
    return { service, approval, approvals, audit };
  }

  it('records a vote on an escalated approval', async () => {
    const { service, approvals, audit } = setup('escalated');
    const result = await service.decideDualPurchaseOrderApproval('org', 'approval', { status: 'approved' }, 'approver');
    expect(result.metadata.approval_votes).toEqual([expect.objectContaining({ user_id: 'approver' })]);
    expect(approvals.save).toHaveBeenCalledTimes(1);
    expect(audit.save).toHaveBeenCalledTimes(1);
  });

  it('rejects a duplicate vote after escalation', async () => {
    const { service, approvals } = setup('escalated', [{ user_id: 'approver' }]);
    await expect(service.decideDualPurchaseOrderApproval('org', 'approval', { status: 'approved' }, 'approver'))
      .rejects.toBeInstanceOf(ConflictException);
    expect(approvals.save).not.toHaveBeenCalled();
  });
});
