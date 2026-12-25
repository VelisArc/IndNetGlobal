require('reflect-metadata');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { openIsolatedDatabase } = require('./support/isolated-database.cjs');
const { AuditService } = require('../dist/audit/audit.service');
const { AuditLog } = require('../dist/audit/entities/audit-log.entity');
const { AuditIntegrityCheckpoint } = require('../dist/audit/entities/audit-integrity-checkpoint.entity');

(async () => {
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
    console.log('Audit lifecycle integration passed');
  } finally { await close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
