require('reflect-metadata');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { openIsolatedDatabase } = require('./support/isolated-database.cjs');
const { DocumentService } = require('../dist/document/document.service');
const { NotificationService } = require('../dist/notifications/services/notification.service');
const { OperationsService } = require('../dist/operations/operations.service');
const { Document, DocumentVersion, DocumentAccess, ComplianceChecklist, ComplianceReview,
  DocumentOcr, DocumentWatermark, DocumentSignatureRequest } = require('../dist/document/entities');
const { Notification } = require('../dist/notifications/entities/notification.entity');
const { NotificationDeliveryLog } = require('../dist/notifications/entities/notification-delivery-log.entity');
const { User } = require('../dist/iam/entities/user.entity');
const { Organization } = require('../dist/iam/entities/organization.entity');

(async () => {
  const { db, close } = await openIsolatedDatabase({ prefix: 'compliance' });
  try {
    const repo = (entity) => db.getRepository(entity);
    const org = await repo(Organization).save({ name: 'Compliance A', type: 'Buyer', status: 'active' });
    const other = await repo(Organization).save({ name: 'Compliance B', type: 'Buyer', status: 'active' });
    const user = await repo(User).save({
      organization_id: org.id, email: 'reviewer@example.test', first_name: 'Review',
      last_name: 'User', password_hash: 'test-only', role: 'org_admin', status: 'active',
    });
    const audit = { log: async () => {} };
    const docs = new DocumentService(...[
      Document, DocumentVersion, DocumentAccess, ComplianceChecklist, ComplianceReview,
      DocumentOcr, DocumentWatermark, DocumentSignatureRequest, User,
    ].map(repo), audit, {});
    const checklist = await docs.createComplianceChecklist({
      organization_id: org.id, name: 'Safety review', items: ['Certificate', 'Inspection'],
      assigned_to: user.id, due_date: new Date(Date.now() + 86400000),
    }, user.id);
    const review = checklist.items.map((item) => ({ item_id: item.id, outcome: 'passed' }));
    await assert.rejects(docs.reviewCompliance(checklist.id, {
      reviewed_by: user.id, review_data: review,
    }, other.id), /not found/i);
    await assert.rejects(docs.reviewCompliance(checklist.id, {
      reviewed_by: user.id, review_data: [review[0], review[0]],
    }, org.id), /duplicate/i);
    const ops = new OperationsService(db, {});
    const actor = { id: user.id, organization_id: org.id, role: 'org_admin' };
    assert.equal((await ops.signals(actor)).totals.compliance_checklist, 1);
    assert.equal((await docs.reviewCompliance(checklist.id, {
      reviewed_by: user.id, review_data: [review[0]],
    }, org.id)).result, 'partial');
    assert.equal((await docs.reviewCompliance(checklist.id, {
      reviewed_by: user.id, review_data: review,
    }, org.id)).result, 'passed');
    assert.equal((await ops.signals(actor)).totals.compliance_checklist, 0);
    await assert.rejects(docs.reviewCompliance(checklist.id, {
      reviewed_by: user.id, review_data: review,
    }, org.id), /reopen/i);
    await docs.reopenCompliance(checklist.id, org.id, user.id, 'New evidence');
    assert.equal((await docs.complianceReviews(checklist.id, org.id)).length, 2);
    await assert.rejects(docs.complianceReviews(checklist.id, other.id), /not found/i);

    const notifications = new NotificationService(repo(Notification), repo(User), repo(NotificationDeliveryLog), {});
    const device = await notifications.registerPushDevice(user.id, { token: 'secret-device-token', platform: 'web' });
    const prefs = await notifications.updateUserPreferences(user.id, { in_app_enabled: false, push_devices: [] });
    assert.equal(prefs.push_devices.length, 1);
    assert.equal(notifications.publicPreferences(prefs).push_devices[0].token, undefined);
    await notifications.removePushDevice(user.id, device.device_id);
    assert.equal((await notifications.getUserPreferences(user.id)).push_devices.length, 0);
    await assert.rejects(notifications.assertCanDispatch({
      id: randomUUID(), organization_id: other.id, role: 'org_admin',
    }, user.id), /not found/i);
    console.log('Compliance and notification integration passed');
  } finally { await close(); }
})().catch((error) => { console.error(error); process.exitCode = 1; });
