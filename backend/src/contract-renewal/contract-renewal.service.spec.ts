import { ContractRenewalScheduler } from './contract-renewal.scheduler';
import { ContractRenewalService } from './contract-renewal.service';

describe('ContractRenewalService & ContractRenewalScheduler', () => {
  function build() {
    let seq = 1;
    const renewals: any[] = [];
    const alerts: any[] = [];
    const quotes: any[] = [];

    const renewalRepo = {
      create: jest.fn((d) => ({ id: `ren-${seq++}`, ...d })),
      save: jest.fn(async (e) => {
        const idx = renewals.findIndex((r) => r.id === e.id);
        if (idx >= 0) renewals[idx] = e;
        else renewals.push(e);
        return e;
      }),
      find: jest.fn(async ({ where }: any) => {
        return renewals.filter((r) => r.organization_id === where.organization_id);
      }),
      findOne: jest.fn(async ({ where }: any) => {
        return renewals.find((r) => r.id === where.id && r.organization_id === where.organization_id) ?? null;
      }),
      createQueryBuilder: jest.fn(() => ({
        select: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        getRawMany: jest.fn().mockResolvedValue([{ organization_id: 'org-1' }]),
      })),
    };

    const alertRepo = {
      create: jest.fn((d) => ({ id: `al-${seq++}`, ...d })),
      save: jest.fn(async (e) => {
        alerts.push(e);
        return e;
      }),
      findOne: jest.fn(async ({ where }: any) => {
        return (
          alerts.find(
            (a) =>
              a.organization_id === where.organization_id &&
              a.contract_renewal_id === where.contract_renewal_id &&
              a.status === where.status,
          ) ?? null
        );
      }),
    };

    const quoteRepo = {
      create: jest.fn((d) => ({ id: `q-${seq++}`, ...d })),
      save: jest.fn(async (e) => {
        quotes.push(e);
        return e;
      }),
      findOne: jest.fn(),
    };

    const audit = { log: jest.fn().mockResolvedValue({}) };
    const webhooks = { dispatchEvent: jest.fn().mockResolvedValue(undefined) };
    const notifications = { broadcast: jest.fn().mockResolvedValue({ sent: 1 }) };
    const decisions = { createDecision: jest.fn().mockResolvedValue({ id: 'dec-1' }) };

    const service = new ContractRenewalService(
      renewalRepo as any,
      alertRepo as any,
      quoteRepo as any,
      {} as any,
      audit as any,
      webhooks as any,
      notifications as any,
      decisions as any,
    );
    const scheduler = new ContractRenewalScheduler(renewalRepo as any, service);
    return { service, scheduler, renewals, alerts, webhooks, notifications, decisions };
  }

  it('creates critical expiry alert, notifies, dispatches webhook, and bridges to DecisionRegister', async () => {
    const { service, renewals, alerts, webhooks, notifications, decisions } = build();
    renewals.push({
      id: '11111111-1111-4111-8111-111111111111',
      organization_id: 'org-1',
      source_contract_id: '22222222-2222-4222-8222-222222222222',
      contract_name: 'Cloud ERP Enterprise MSA',
      counter_party: 'Acme Cloud Corp',
      renewal_type: 'manual',
      renewal_status: 'draft',
      current_expiry_date: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000),
      notified_user_ids: ['u-1'],
    });

    const outcome = await service.scanExpiringContracts('org-1', 90);
    expect(outcome).toEqual({ scanned: 1, alertsCreated: 1, autoRenewed: 0 });
    expect(alerts[0].severity).toBe('critical');
    expect(alerts[0].alert_type).toBe('expiry_7d');
    expect(webhooks.dispatchEvent).toHaveBeenCalledWith(
      'org-1',
      'contract_renewal.expiry_alert',
      expect.objectContaining({ severity: 'critical' }),
    );
    expect(notifications.broadcast).toHaveBeenCalled();
    expect(decisions.createDecision).toHaveBeenCalledWith(
      expect.objectContaining({ organization_id: 'org-1' }),
      expect.objectContaining({ category: 'compliance', impact: 'high' }),
    );
  });

  it('automatically transitions approved auto-renewals on expiry', async () => {
    const { service, renewals, webhooks } = build();
    renewals.push({
      id: '33333333-3333-4333-8333-333333333333',
      organization_id: 'org-1',
      contract_name: 'Logistics SaaS',
      renewal_type: 'auto',
      renewal_status: 'approved',
      current_expiry_date: new Date(Date.now() - 24 * 60 * 60 * 1000),
    });

    const outcome = await service.scanExpiringContracts('org-1', 90);
    expect(outcome).toEqual({ scanned: 1, alertsCreated: 0, autoRenewed: 1 });
    expect(renewals[0].renewal_status).toBe('auto_renewed');
    expect(webhooks.dispatchEvent).toHaveBeenCalledWith(
      'org-1',
      'contract_renewal.auto_renewed',
      expect.objectContaining({ contract_name: 'Logistics SaaS' }),
    );
  });

  it('scheduler runs sweep across organizations', async () => {
    const { scheduler, renewals } = build();
    renewals.push({
      id: '44444444-4444-4444-8444-444444444444',
      organization_id: 'org-1',
      contract_name: 'Warehouse Lease',
      renewal_type: 'manual',
      renewal_status: 'under_review',
      current_expiry_date: new Date(Date.now() + 20 * 24 * 60 * 60 * 1000),
    });
    const res = await scheduler.scanAllOrganizations();
    expect(res).toEqual({
      organizations: 1,
      scanned: 1,
      alertsCreated: 1,
      autoRenewed: 0,
      failed: 0,
    });
  });
});
