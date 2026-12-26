import { isOpenApproval } from './approval-state';
import { ProcurementService } from './procurement.service';

describe('approval lifecycle', () => {
  it.each(['pending', 'escalated'])('keeps %s open for a decision', status => {
    expect(isOpenApproval(status)).toBe(true);
  });
  it.each(['approved', 'rejected', 'cancelled', ''])('closes %s', status => {
    expect(isOpenApproval(status)).toBe(false);
  });
});

describe('approval escalation transitions', () => {
  const makeService = (status: string) => {
    const approval = { id: 'approval', status, resource_type: 'other' };
    const service = Object.create(ProcurementService.prototype) as ProcurementService;
    const save = jest.fn(async value => value);
    Object.assign(service, {
      approvalRepo: { findOne: jest.fn(async () => approval), save },
      audit: jest.fn(async () => undefined),
    });
    return { service, approval, save };
  };

  it('allows an escalated approval to be decided', async () => {
    const { service, approval } = makeService('escalated');
    await service.decideApproval('org', 'approval', { status: 'approved' }, 'actor');
    expect(approval.status).toBe('approved');
  });

  it('cannot reopen a completed approval by escalating it', async () => {
    const { service, approval, save } = makeService('approved');
    await expect(service.escalateApproval('org', 'approval', 'review', 'actor')).rejects.toThrow();
    expect(approval.status).toBe('approved');
    expect(save).not.toHaveBeenCalled();
  });
});
