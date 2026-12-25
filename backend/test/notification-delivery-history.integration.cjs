require('reflect-metadata');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { openIsolatedDatabase } = require('./support/isolated-database.cjs');
const { NotificationService } = require('../dist/notifications/services/notification.service');
const { Notification } = require('../dist/notifications/entities/notification.entity');
const { NotificationDeliveryLog } = require('../dist/notifications/entities/notification-delivery-log.entity');
const { User } = require('../dist/iam/entities/user.entity');

(async () => {
  const { db, close } = await openIsolatedDatabase({ prefix: 'notify_history' });
  try {
    const repo = entity => db.getRepository(entity);
    const userId = randomUUID();
    const otherUserId = randomUUID();
    const logs = repo(NotificationDeliveryLog);
    await logs.save([
      logs.create({ recipient_user_id: userId, channel: 'email', status: 'failed',
        notification_type: 'approval_required', subject: 'Review contract', recipient: 'private@example.test',
        error: 'provider secret diagnostic', metadata: { token: 'private' }, created_at: new Date(Date.now() - 1000) }),
      logs.create({ recipient_user_id: otherUserId, channel: 'push', status: 'sent', subject: 'Other user' }),
      logs.create({ recipient_user_id: userId, channel: 'in_app', status: 'sent', subject: 'New quote', created_at: new Date(Date.now() + 1000) }),
    ]);
    const service = new NotificationService(repo(Notification), repo(User), logs, {});
    const firstPage = await service.getUserDeliveryHistory(userId, 1, 1);
    assert.equal(firstPage.total, 2);
    assert.equal(firstPage.total_pages, 2);
    assert.equal(firstPage.items.length, 1);
    assert.equal(firstPage.items[0].channel, 'in_app');
    assert.equal(firstPage.items[0].summary, 'Accepted by the delivery channel');
    assert.equal('recipient' in firstPage.items[0], false);
    assert.equal('error' in firstPage.items[0], false);
    assert.equal('metadata' in firstPage.items[0], false);
    const secondPage = await service.getUserDeliveryHistory(userId, 2, 1);
    assert.equal(secondPage.items[0].channel, 'email');
    assert.equal(secondPage.items[0].summary, 'Delivery attempt failed. Review your channel settings and try again.');
    assert.equal((await service.getUserDeliveryHistory(otherUserId)).total, 1);
    console.log('Notification delivery history integration passed');
  } finally { await close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
