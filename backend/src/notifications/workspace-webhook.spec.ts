import { deliverWorkspaceWebhook, webhookAdminEnabled, webhookFingerprint, workspaceWebhook } from './workspace-webhook';

describe('workspace webhooks', () => {
  const slack = 'https://hooks.slack.com/services/T/B/secret';
  const config = JSON.stringify({ orgA: slack, orgB: 'https://tenant.webhook.office.com/webhookb2/key' });

  it('resolves only the requested organization and rejects unsafe destinations', () => {
    expect(workspaceWebhook('orgA', config)?.hostname).toBe('hooks.slack.com');
    expect(workspaceWebhook('orgB', config)?.hostname).toBe('tenant.webhook.office.com');
    expect(workspaceWebhook('orgC', config)).toBeNull();
    for (const url of ['http://hooks.slack.com/services/a', 'https://hooks.slack.com.evil.test/services/a',
      'https://user@hooks.slack.com/services/a', 'https://127.0.0.1/services/a', 'https://hooks.slack.com:8443/services/a']) {
      expect(workspaceWebhook('org', JSON.stringify({ org: url }))).toBeNull();
    }
    expect(workspaceWebhook('org', '{invalid')).toBeNull();
  });

  it('requires explicit administrator consent and fingerprints the endpoint', () => {
    expect(webhookAdminEnabled({ role: 'org_admin', preferences: { webhookConsent: true } })).toBe(true);
    expect(webhookAdminEnabled({ role: 'member', preferences: { webhookConsent: true } })).toBe(false);
    expect(webhookAdminEnabled({ role: 'org_admin', preferences: { webhookAlerts: true } })).toBe(false);
    expect(webhookFingerprint(new URL(slack))).not.toBe(webhookFingerprint(new URL(slack + '2')));
  });

  it('posts without following redirects and handles provider failures', async () => {
    const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValueOnce({ ok: true } as Response)
      .mockRejectedValueOnce(new Error('offline'));
    try {
      expect(await deliverWorkspaceWebhook(new URL(slack), 'Activity', 'Event type: test', 'event-1')).toBe(true);
      expect(fetchMock.mock.calls[0][1]).toMatchObject({ method: 'POST', redirect: 'error' });
      expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body)).text).toContain('event-1');
      expect(await deliverWorkspaceWebhook(new URL(slack), 'Activity', 'Event type: test', 'event-1')).toBe(false);
    } finally { fetchMock.mockRestore(); }
  });
});
