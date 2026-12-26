import { NotificationService } from './notification.service';
import { Notification } from '../entities/notification.entity';
import { NotificationDeliveryJob } from '../entities/notification-delivery-job.entity';
import { User } from '../../iam/entities/user.entity';
import { webhookFingerprint } from '../workspace-webhook';

describe('workspace webhook staging', () => {
  const original = process.env.WORKSPACE_WEBHOOKS_JSON;
  afterEach(() => {
    if (original === undefined) delete process.env.WORKSPACE_WEBHOOKS_JSON;
    else process.env.WORKSPACE_WEBHOOKS_JSON = original;
  });

  it('queues one redacted event for an opted-in administrator of the workspace', async () => {
    const url = 'https://hooks.slack.com/services/T/B/secret';
    process.env.WORKSPACE_WEBHOOKS_JSON = JSON.stringify({ org: url });
    const admin = { id: 'admin', role: 'org_admin', preferences: { webhookConsent: true } };
    const users = { createQueryBuilder: () => {
      let admins = false;
      const q = { select(fields: string[]) { admins = fields.includes('u.role'); return q; },
        where: () => q, andWhere: () => q, orderBy: () => q, take: () => q,
        getMany: async () => admins ? [admin, { ...admin, id: 'second' }] : [] };
      return q;
    } };
    const save = jest.fn(async (value: unknown) => value);
    const jobs = { create: (value: unknown) => value, save };
    const manager = { getRepository: (entity: unknown) => entity === User ? users : entity === NotificationDeliveryJob ? jobs : entity === Notification ? {} : null };
    const service = new NotificationService({} as any, {} as any, {} as any, {} as any);
    const result = await service.stageWorkspaceNotification(manager as any, 'org', {
      type: 'approval_required', title: 'Private title', body: 'Private contents',
    });
    expect(result.queued).toBe(1);
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith(expect.objectContaining({ channel: 'webhook', recipient_org_id: 'org',
      recipient_fingerprint: webhookFingerprint(new URL(url)), body: 'Event type: approval_required' }));
    expect(JSON.stringify(save.mock.calls)).not.toContain('Private');
  });
});
