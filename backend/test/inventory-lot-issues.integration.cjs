require('reflect-metadata');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { openIsolatedDatabase } = require('./support/isolated-database.cjs');
const { InventoryLotIssues20261227140000 } = require('../dist/migrations/20261227140000-InventoryLotIssues');
const { LotReservationFulfillment20261227150000 } = require('../dist/migrations/20261227150000-LotReservationFulfillment');
const { InventoryTransferLots20261227170000 } = require('../dist/migrations/20261227170000-InventoryTransferLots');
const { InventoryReservationLedger20261226230000 } = require('../dist/migrations/20261226230000-InventoryReservationLedger');
const { UntrackedReservationFulfillment20270104100000 } = require('../dist/migrations/20270104100000-UntrackedReservationFulfillment');
const { InventoryReservationsService } = require('../dist/inventory/inventory-reservations.service');
const { InventoryItem, InventoryLot, InventoryMovement, Warehouse } = require('../dist/inventory/entities');
const { InventoryConsistencySubscriber } = require('../dist/inventory/inventory-consistency.subscriber');
const { InventoryLotIssuesService } = require('../dist/inventory/inventory-lot-issues.service');
const { InventoryService } = require('../dist/inventory/inventory.service');
const { AuditService } = require('../dist/audit/audit.service');
const { AuditLog } = require('../dist/audit/entities/audit-log.entity');
const { AuditIntegrityCheckpoint } = require('../dist/audit/entities/audit-integrity-checkpoint.entity');
const { Organization } = require('../dist/iam/entities/organization.entity');

(async () => {
  const { db, close } = await openIsolatedDatabase({ prefix: 'lot_issue_test', migrations: [
    InventoryReservationLedger20261226230000, InventoryLotIssues20261227140000, LotReservationFulfillment20261227150000,
    InventoryTransferLots20261227170000, UntrackedReservationFulfillment20270104100000,
  ] });
  new InventoryConsistencySubscriber(db);
  try {
    const organization = await db.getRepository(Organization).save({ name: 'Lot test', type: 'Buyer', status: 'active' });
    const org = organization.id, actor = randomUUID();
    const wh = await db.getRepository(Warehouse).save({ organization_id: org, name: 'Main', code: 'MAIN' });
    const items = db.getRepository(InventoryItem), lots = db.getRepository(InventoryLot);
    const item = await items.save({ warehouse_id: wh.id, sku: 'LOT-A', name: 'Parts',
      quantity_on_hand: 10, quantity_reserved: 3, quantity_available: 7 });
    const lot = await lots.save({ item_id: item.id, lot_number: 'L1', quantity: 6 });
    const expired = await lots.save({ item_id: item.id, lot_number: 'OLD', quantity: 4, expiry_date: new Date('2000-01-01') });
    const audit = new AuditService(db.getRepository(AuditLog), db.getRepository(AuditIntegrityCheckpoint));
    const service = new InventoryLotIssuesService(db, audit);
    const request = { client_request_id: randomUUID(), lot_id: lot.id, quantity: 4, reference: 'SHIP-1', reason: 'Dispatch parts' };
    await assert.rejects(service.issue(randomUUID(), item.id, actor, request));
    await assert.rejects(service.issue(org, item.id, actor, { ...request, lot_id: expired.id }));
    await assert.rejects(service.issue(org, item.id, actor, { ...request, quantity: 7 }));
    const issue = await service.issue(org, item.id, actor, request);
    assert.equal((await service.issue(org, item.id, actor, request)).id, issue.id);
    await assert.rejects(service.issue(org, item.id, actor, { ...request, quantity: 2 }));
    let balance = await items.findOneBy({ id: item.id });
    assert.equal(Number(balance.quantity_on_hand), 6);
    assert.equal(Number(balance.quantity_reserved), 3);
    assert.equal(Number((await lots.findOneBy({ id: lot.id })).quantity), 2);
    balance.quantity_on_hand = 5;
    await assert.rejects(items.save(balance), /tracked lots/);
    if (db.options.type === 'postgres') {
      await assert.rejects(db.query('DELETE FROM inventory_lot_issues WHERE id = $1', [issue.id]));
      await assert.rejects(db.query('UPDATE inventory_movements SET quantity = 1 WHERE id = $1', [issue.movement_id]));
      await assert.rejects(db.query('UPDATE inventory_items SET quantity_on_hand = 5, version = version + 1 WHERE id = $1', [item.id]));
    }
    await assert.rejects(service.reverse(org, item.id, issue.id, actor, 'Returned', false));
    const reversed = await service.reverse(org, item.id, issue.id, actor, 'Physical return verified', true);
    assert.ok(reversed.reversed_at);
    assert.equal((await service.reverse(org, item.id, issue.id, actor, 'Retry reversal', true)).id, issue.id);
    balance = await items.findOneBy({ id: item.id });
    assert.equal(Number(balance.quantity_on_hand), 10);
    assert.equal(Number((await lots.findOneBy({ id: lot.id })).quantity), 6);
    assert.equal((await service.list(org, item.id)).total, 1);
    const trace = await service.trace(org, item.id, lot.id);
    assert.equal(trace.issue_count, 1);
    assert.ok(trace.issues[0].reversed_at);
    await assert.rejects(service.trace(randomUUID(), item.id, lot.id));
    assert.equal(await db.getRepository(InventoryMovement).countBy({ reference: 'SHIP-1' }), 2);
    assert.equal(await db.getRepository(AuditLog).countBy({ organization_id: org }), 2);
    const reservations = new InventoryReservationsService(db);
    await reservations.reserve(org, item.id, 2, 'ORDER-1', 'sales_order', actor);
    const reservation = (await reservations.list(org, item.id)).reservations[0];
    const fulfillmentRequest = { ...request, client_request_id: randomUUID(), reservation_id: reservation.id, quantity: 2 };
    const fulfillment = await service.issue(org, item.id, actor, fulfillmentRequest);
    const firstTracePage = await service.tracePage(org, item.id, lot.id, 'issues', 1, 1);
    const secondTracePage = await service.tracePage(org, item.id, lot.id, 'issues', 2, 1);
    assert.equal(firstTracePage.total, 2);
    assert.equal(secondTracePage.total, 2);
    assert.notEqual(firstTracePage.items[0].id, secondTracePage.items[0].id);
    assert.equal((await service.tracePage(org, item.id, lot.id, 'issues', 3, 1)).items.length, 0);
    await assert.rejects(service.tracePage(randomUUID(), item.id, lot.id, 'issues'));
    await assert.rejects(service.tracePage(org, item.id, lot.id, 'unknown'));
    assert.equal((await service.issue(org, item.id, actor, fulfillmentRequest)).id, fulfillment.id);
    assert.equal(Number((await items.findOneBy({ id: item.id })).quantity_reserved), 3);
    assert.equal((await service.fulfillments(org, item.id, reservation.id)).total, 1);
    await assert.rejects(service.issue(org, item.id, actor, { ...fulfillmentRequest, client_request_id: randomUUID() }));
    await service.reverse(org, item.id, fulfillment.id, actor, 'Returned to original reservation', true);
    assert.equal(Number((await items.findOneBy({ id: item.id })).quantity_reserved), 5);
    assert.equal(Number((await reservations.list(org, item.id)).reservations[0].released_quantity), 0);
    await reservations.release(org, item.id, 2, 'ORDER-1', actor, 'sales_order', randomUUID());
    assert.equal(Number((await items.findOneBy({ id: item.id })).quantity_reserved), 3);
    const dest = await db.getRepository(Warehouse).save({ organization_id: org, name: 'Destination', code: 'DEST' });
    const transfers = Object.assign(Object.create(InventoryService.prototype), {
      dataSource: db, movementRepo: db.getRepository(InventoryMovement), auditService: audit,
    });
    const transferRequest = { from_warehouse_id: wh.id, to_warehouse_id: dest.id, request_id: randomUUID(),
      items: [{ item_id: item.id, lot_id: lot.id, quantity: 2 }] };
    await assert.rejects(transfers.createTransferOrder(org, { ...transferRequest, items: [{ item_id: item.id, quantity: 1 }] }, actor));
    await assert.rejects(transfers.createTransferOrder(org, { ...transferRequest, items: [{ item_id: item.id, lot_id: expired.id, quantity: 1 }] }, actor));
    const transfer = await transfers.createTransferOrder(org, transferRequest, actor);
    assert.equal((await transfers.createTransferOrder(org, transferRequest, actor)).transfer_id, transfer.transfer_id);
    assert.equal(Number((await items.findOneBy({ id: item.id })).quantity_on_hand), 8);
    assert.equal(Number((await lots.findOneBy({ id: lot.id })).quantity), 4);
    assert.equal((await service.trace(org, item.id, lot.id)).transfer_count, 1);
    const listed = (await transfers.listTransferOrders(org)).transfers.find(t => t.transfer_id === transfer.transfer_id);
    assert.equal(listed.lines[0].lot_transfer.lot_number, 'L1');
    if (db.options.type === 'postgres') {
      await assert.rejects(db.query('DELETE FROM inventory_transfer_lots WHERE movement_id = $1', [transfer.movements[0].id]));
      await assert.rejects(db.query('UPDATE inventory_movements SET quantity = 1 WHERE id = $1', [transfer.movements[0].id]));
      await assert.rejects(db.query("UPDATE inventory_lots SET lot_number = 'OTHER' WHERE id = $1", [lot.id]));
    }
    await transfers.receiveTransferOrder(org, transfer.transfer_id, actor);
    assert.equal((await transfers.receiveTransferOrder(org, transfer.transfer_id, actor)).already_received, true);
    const destItem = await items.findOneBy({ warehouse_id: dest.id, sku: 'LOT-A' });
    const destLot = await lots.findOneBy({ item_id: destItem.id, lot_number: 'L1' });
    assert.equal(Number(destItem.quantity_on_hand), 2);
    assert.equal(Number(destLot.quantity), 2);
    assert.equal((await service.trace(org, destItem.id, destLot.id)).transfer_count, 1);
    const mixed = await items.save({ warehouse_id: wh.id, sku: 'MIXED', name: 'Mixed stock',
      quantity_on_hand: 10, quantity_reserved: 0, quantity_available: 10 });
    await lots.save({ item_id: mixed.id, lot_number: 'M1', quantity: 4 });
    await reservations.reserve(org, mixed.id, 6, 'ORDER-2', 'sales_order', actor);
    const mixedReservation = (await reservations.list(org, mixed.id)).reservations[0];
    const untracked = { client_request_id: randomUUID(), quantity: 3, reference: 'SHIP-2', reason: 'Dispatch untracked stock' };
    await assert.rejects(service.fulfillUntracked(randomUUID(), mixed.id, mixedReservation.id, actor, untracked));
    await assert.rejects(service.fulfillUntracked(org, mixed.id, mixedReservation.id, actor, { ...untracked, quantity: 7 }));
    const fulfilled = await service.fulfillUntracked(org, mixed.id, mixedReservation.id, actor, untracked);
    assert.equal(fulfilled.lot_id, null);
    assert.equal((await service.fulfillUntracked(org, mixed.id, mixedReservation.id, actor, untracked)).id, fulfilled.id);
    await assert.rejects(service.fulfillUntracked(org, mixed.id, mixedReservation.id, actor, { ...untracked, quantity: 2 }));
    await assert.rejects(service.fulfillUntracked(org, mixed.id, mixedReservation.id, actor, { ...untracked, client_request_id: randomUUID(), quantity: 4 }));
    let mixedBalance = await items.findOneBy({ id: mixed.id });
    assert.equal(Number(mixedBalance.quantity_on_hand), 7);
    assert.equal(Number(mixedBalance.quantity_reserved), 3);
    assert.equal((await service.fulfillments(org, mixed.id, mixedReservation.id)).total, 1);
    await service.reverse(org, mixed.id, fulfilled.id, actor, 'Physical return verified', true);
    mixedBalance = await items.findOneBy({ id: mixed.id });
    assert.equal(Number(mixedBalance.quantity_on_hand), 10);
    assert.equal(Number(mixedBalance.quantity_reserved), 6);
    console.log('Inventory lot issue integration passed (' + db.options.type + ')');
  } finally { await close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
