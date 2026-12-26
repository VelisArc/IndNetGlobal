import { NotificationDeliveryWorker } from './notification-delivery-worker.service';
import { webhookFingerprint } from '../workspace-webhook';

describe('workspace webhook delivery worker', () => {
  const url = 'https://hooks.slack.com/services/T/B/secret';
  const original = process.env.WORKSPACE_WEBHOOKS_JSON;
  const job = { id: 'job', event_id: 'event', recipient_user_id: 'admin', recipient_org_id: 'org',
    recipient_fingerprint: webhookFingerprint(new URL(url)), channel: 'webhook', attempts: 1,
    subject: 'Workspace activity', body: 'Event type: test', created_at: new Date(), lease_token: 'lease' };

  beforeEach(() => { process.env.WORKSPACE_WEBHOOKS_JSON = JSON.stringify({ org: url }); });
  afterEach(() => {
    if (original === undefined) delete process.env.WORKSPACE_WEBHOOKS_JSON;
    else process.env.WORKSPACE_WEBHOOKS_JSON = original;
    jest.restoreAllMocks();
  });

  function worker(consent: boolean, anotherAdminConsents = false) {
    const update = jest.fn().mockResolvedValue(undefined);
    const recordWebhookDelivery = jest.fn().mockResolvedValue(undefined);
    const instance = new NotificationDeliveryWorker({ update } as any,
      { find: async () => [
        { id: 'admin', role: 'org_admin', preferences: { webhookConsent: consent } },
        { id: 'other', role: 'workspace_owner', preferences: { webhookConsent: anotherAdminConsents } },
      ] } as any,
      { recordWebhookDelivery } as any, {} as any, {} as any);
    return { instance: instance as any, update, recordWebhookDelivery };
  }

  it('skips revoked consent and changed endpoints without sending', async () => {
    const fetchMock = jest.spyOn(global, 'fetch');
    const { instance, update } = worker(false);
    expect(await instance.deliver(job, new Date())).toBe('skipped');
    expect(update).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ status: 'skipped' }));
    process.env.WORKSPACE_WEBHOOKS_JSON = JSON.stringify({ org: url + 'changed' });
    expect(await worker(true).instance.deliver(job, new Date())).toBe('skipped');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('sends opted-in events and retries transient failures', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValueOnce({ ok: true } as Response).mockRejectedValueOnce(new Error('offline'));
    const { instance, update, recordWebhookDelivery } = worker(true);
    expect(await instance.deliver(job, new Date())).toBe('sent');
    expect(recordWebhookDelivery).toHaveBeenCalledWith(job, 'sent');
    expect(await instance.deliver(job, new Date())).toBe('retried');
    expect(update).toHaveBeenLastCalledWith(expect.anything(), expect.objectContaining({ status: 'pending' }));
  });

  it('uses current workspace consent when the original administrator opts out', async () => {
    const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValueOnce({ ok: true } as Response);
    expect(await worker(false, true).instance.deliver(job, new Date())).toBe('sent');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
