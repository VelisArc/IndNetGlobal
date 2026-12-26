require('reflect-metadata');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { createHmac } = require('node:crypto');
const { openIsolatedDatabase } = require('./support/isolated-database.cjs');
const { AuditService } = require('../dist/audit/audit.service');
const { AuditLog } = require('../dist/audit/entities/audit-log.entity');
const { AuditIntegrityCheckpoint } = require('../dist/audit/entities/audit-integrity-checkpoint.entity');

(async () => {
  const previousKeys = process.env.AUDIT_CHECKPOINT_KEYS;
  const previousActive = process.env.AUDIT_CHECKPOINT_ACTIVE_KEY;
  delete process.env.AUDIT_CHECKPOINT_KEYS;
  delete process.env.AUDIT_CHECKPOINT_ACTIVE_KEY;
  const { db, close } = await openIsolatedDatabase({ prefix: 'audit_lifecycle' });
  try {
    const logs = db.getRepository(AuditLog);
    const service = new AuditService(logs, db.getRepository(AuditIntegrityCheckpoint));
    const org = randomUUID(), other = randomUUID();
    const time = new Date(Date.now() - 60000);
    const entries = Array.from({ length: 1005 }, (_, i) => ({ organization_id: org,
      actor_user_id: 'actor', action: 'orders.update', resource_type: 'order', resource_id: String(i),
      ip_address: '127.0.0.1', user_agent: i === 0 ? '=formula' : 'test', created_at: time }));
    await logs.save(entries, { chunk: 200 });
    await logs.save({ organization_id: other, action: 'private.other', resource_type: 'order', resource_id: 'other' });
    assert.equal((await service.getActionSummary({ organizationId: org })).totalActions, 1005);
    assert.equal((await service.getActionSummary({ organizationId: org, actionKind: "update" })).totalActions, 1005);
    const report = await service.generateReport({ organizationId: org, startDate: new Date(time.getTime() - 1) });
    assert.equal(report.unique_resources, 1005); assert.equal(report.unique_actors, 1);
    assert.equal((await service.getActionSummary({ organizationId: org, endDate: new Date(time.getTime() - 1) })).totalActions, 0);
    let csv = ''; for await (const chunk of service.exportCSV({ organizationId: org })) csv += chunk;
    assert.equal(csv.trimEnd().split('\r\n').length, 1006); assert.ok(csv.includes("'=formula"));
    assert.equal((await service.verifyImmutability(org)).checksum_version, null);
    const checkpoint = await service.verifyImmutability(org, undefined, undefined, undefined, true); assert.equal(checkpoint.checksum_version, 2);
    const first = await logs.findOneByOrFail({ organization_id: org, resource_id: '0' });
    await logs.update(first.id, { ip_address: 'changed' });
    assert.equal((await service.verifyImmutability(org)).verified, false);
    await assert.rejects(service.verifyImmutability(org, undefined, undefined, undefined, true));
    await logs.update(first.id, { ip_address: '127.0.0.1' });
    assert.equal((await service.verifyImmutability(org)).verified, true);
    const history = await service.listCheckpoints(org, 1, 10);
    assert.equal(history.total, 1);
    const checkpointId = history.items[0].id;
    assert.equal((await service.verifyCheckpoint(org, checkpointId)).verified, true);
    await assert.rejects(service.verifyCheckpoint(other, checkpointId));
    await service.verifyImmutability(org, undefined, new Date(time.getTime() - 1), undefined, true);
    await logs.softDelete(first.id);
    assert.equal((await service.verifyCheckpoint(org, checkpointId)).verified, false);
    assert.equal((await service.listCheckpoints(other, 1, 10)).total, 0);
    const key1 = 'independent-test-signing-key-one-0123456789';
    const key2 = 'independent-test-signing-key-two-0123456789';
    process.env.AUDIT_CHECKPOINT_KEYS = JSON.stringify({ first: key1, second: key2 });
    process.env.AUDIT_CHECKPOINT_ACTIVE_KEY = 'first';
    const signed = await service.verifyImmutability(org, undefined, undefined, 'actor', true);
    assert.equal(signed.checksum_version, 3);
    assert.equal(signed.authentication_status, 'valid');
    const signedId = signed.checkpoint_id;
    const verified = await service.verifyCheckpoint(org, signedId);
    assert.equal(verified.verified, true);
    assert.equal(createHmac('sha256', key1).update(verified.evidence.signed_payload).digest('hex'),
      verified.evidence.signature_mac);
    process.env.AUDIT_CHECKPOINT_ACTIVE_KEY = 'second';
    assert.equal((await service.verifyCheckpoint(org, signedId)).authentication_status, 'valid');
    process.env.AUDIT_CHECKPOINT_KEYS = JSON.stringify({ second: key2 });
    assert.equal((await service.verifyCheckpoint(org, signedId)).authentication_status, 'key_unavailable');
    assert.equal((await service.verifyCheckpoint(org, signedId)).verified, false);
    process.env.AUDIT_CHECKPOINT_KEYS = JSON.stringify({ first: key1, second: key2 });
    const checkpoints = db.getRepository(AuditIntegrityCheckpoint);
    await checkpoints.update(signedId, { created_by: 'changed' });
    assert.equal((await service.verifyCheckpoint(org, signedId)).authentication_status, 'invalid');
    await checkpoints.update(signedId, { created_by: 'actor', checksum_version: 2 });
    assert.equal((await service.verifyCheckpoint(org, signedId)).verified, false);
    await checkpoints.update(signedId, { checksum_version: 3 });
    assert.equal((await service.verifyCheckpoint(org, signedId)).verified, true);
    process.env.AUDIT_CHECKPOINT_ACTIVE_KEY = 'missing';
    await assert.rejects(service.verifyImmutability(org, undefined, undefined, 'actor', true));
    const scanOrg = randomUUID();
    const scanTime = new Date(Date.now() - 3600000);
    const scanRows = Array.from({ length: 10063 }, (_, i) => ({
      id: randomUUID(), organization_id: scanOrg, actor_user_id: i < 10005 ? 'busy' : 'review',
      action: i < 10005 ? 'orders.update' : i < 10060 ? 'admin.bulk_delete' : 'auth.failed_login',
      resource_type: 'test', resource_id: String(i), ip_address: '192.0.2.1', created_at: scanTime,
    }));
    for (let i = 0; i < scanRows.length; i += 200) await logs.insert(scanRows.slice(i, i + 200));
    const scan = await service.detectAnomalies(scanOrg, 24);
    assert.equal(scan.coverage.scanned, 10063);
    assert.equal(scan.high_frequency_actors[0].count, 10005);
    assert.equal(scan.high_frequency_actors[0].severity, 'high');
    assert.equal(scan.bulk_operations.length, 50);
    assert.equal(scan.coverage.truncated.bulk_operations, true);
    assert.equal(scan.coverage.truncated.suspicious_actions, true);
    assert.equal(scan.failed_login_clusters[0].count, 3);
    assert.equal(scan.failed_login_clusters[0].first_attempt, scan.failed_login_clusters[0].last_attempt);
    await assert.rejects(service.detectAnomalies(scanOrg, 0));
    const trailOrg = randomUUID();
    const trailRows = Array.from({ length: 7 }, (_, i) => ({
      id: randomUUID(), organization_id: trailOrg, actor_user_id: 'actor',
      action: 'resource.update', resource_type: 'external', resource_id: 'external-123', created_at: scanTime,
    }));
    await logs.insert(trailRows);
    await logs.insert({ ...trailRows[0], id: randomUUID(), organization_id: other });
    const firstPage = await service.resourceHistory(trailOrg, 'external', 'external-123', 3);
    assert.equal(firstPage.items.length, 3);
    assert.ok(firstPage.next_cursor);
    await assert.rejects(service.resourceHistory(other, 'external', 'external-123', 3, firstPage.next_cursor));
    await assert.rejects(service.resourceHistory(trailOrg, 'external', 'external-123', 3, 'invalid'));
    await logs.insert({ ...trailRows[0], id: randomUUID(), created_at: new Date(Date.now() + 60000) });
    const secondPage = await service.resourceHistory(trailOrg, 'external', 'external-123', 3, firstPage.next_cursor);
    const lastPage = await service.resourceHistory(trailOrg, 'external', 'external-123', 3, secondPage.next_cursor);
    assert.equal(lastPage.next_cursor, null);
    assert.equal(lastPage.as_of, firstPage.as_of);
    const ids = [...firstPage.items, ...secondPage.items, ...lastPage.items].map(row => row.id);
    assert.deepEqual(ids, trailRows.map(row => row.id).sort().reverse());
    console.log('Audit lifecycle integration passed');
  } finally {
    if (previousKeys === undefined) delete process.env.AUDIT_CHECKPOINT_KEYS;
    else process.env.AUDIT_CHECKPOINT_KEYS = previousKeys;
    if (previousActive === undefined) delete process.env.AUDIT_CHECKPOINT_ACTIVE_KEY;
    else process.env.AUDIT_CHECKPOINT_ACTIVE_KEY = previousActive;
    await close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
