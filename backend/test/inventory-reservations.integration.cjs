require('reflect-metadata');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { openIsolatedDatabase } = require('./support/isolated-database.cjs');
const { Warehouse, InventoryItem, InventoryMovement, InventoryAdjustment, InventoryLot } = require('../dist/inventory/entities');
const { InventoryReservation } = require('../dist/inventory/entities/reservation.entity');
const { InventoryReservationsService } = require('../dist/inventory/inventory-reservations.service');
const { InventoryService } = require('../dist/inventory/inventory.service');
const { InventoryConsistencySubscriber } = require('../dist/inventory/inventory-consistency.subscriber');
const { InventoryReservationLedger20261226230000 } = require('../dist/migrations/20261226230000-InventoryReservationLedger');
const { Organization } = require('../dist/iam/entities/organization.entity');

(async () => {
  const { db, close } = await openIsolatedDatabase({ prefix: 'reservation_test',
    migrations: [InventoryReservationLedger20261226230000] });
  try {
    new InventoryConsistencySubscriber(db);
    const orgs = db.getRepository(Organization);
    const org = await orgs.save({ name: 'Buyer', type: 'Buyer', status: 'active' });
    const other = await orgs.save({ name: 'Other', type: 'Buyer', status: 'active' });
    const warehouses = db.getRepository(Warehouse);
    const from = await warehouses.save({ organization_id: org.id, name: 'Source', code: 'SRC' });
    const to = await warehouses.save({ organization_id: org.id, name: 'Destination', code: 'DST' });
    const items = db.getRepository(InventoryItem);
    const item = await items.save({ warehouse_id: from.id, sku: 'A', name: 'Bolt',
      quantity_on_hand: 10, quantity_reserved: 3, quantity_available: 7 });
    const reservations = new InventoryReservationsService(db);
    await assert.rejects(reservations.reserve(other.id, item.id, 1, 'SO-1', 'sales_order'), /not found/i);
    await reservations.reserve(org.id, item.id, 2.0001, 'SO-1', 'sales_order');
    if (db.options.type === 'postgres') {
      await assert.rejects(db.query(`UPDATE inventory_items SET quantity_reserved = 0,
        quantity_available = quantity_on_hand, version = version + 1 WHERE id = $1`, [item.id]), /conflicts with reservations/);
    }
    await reservations.reserve(org.id, item.id, 2.0001, 'SO-1', 'sales_order');
    await assert.rejects(reservations.reserve(org.id, item.id, 2, 'SO-1', 'sales_order'), /different details/);
    await assert.rejects(reservations.reserve(org.id, item.id, 5, 'SO-2', 'sales_order'), /Insufficient/);
    assert.equal((await reservations.list(org.id, item.id)).unallocated_quantity, 3);
    await assert.rejects(reservations.release(org.id, item.id, 1, 'unknown'), /not found/i);
    await reservations.reserve(org.id, item.id, 3, 'OLD-1', 'sales_order', undefined, true);
    assert.equal((await reservations.list(org.id, item.id)).unallocated_quantity, 0);
    const request = randomUUID();
    await reservations.release(org.id, item.id, 1, 'SO-1', undefined, 'sales_order', request);
    await reservations.release(org.id, item.id, 1, 'SO-1', undefined, 'sales_order', request);
    await assert.rejects(reservations.release(org.id, item.id, 0.5, 'SO-1', undefined, 'sales_order', request), /different quantity/);
    await assert.rejects(reservations.release(org.id, item.id, 2, 'SO-1'), /exceeds/);
    const row = await db.getRepository(InventoryReservation).findOneBy({ item_id: item.id, reference: 'SO-1' });
    assert.equal((await reservations.releases(org.id, item.id, row.id)).total, 1);
    assert.equal(Number((await items.findOneBy({ id: item.id })).quantity_reserved), 4.0001);
    const inventory = new InventoryService(warehouses, items, db.getRepository(InventoryMovement),
      db.getRepository(InventoryAdjustment), db.getRepository(InventoryLot), { log: async () => {} }, db);
    await assert.rejects(inventory.deleteInventoryItem(item.id, org.id), /reserved stock/);
    await assert.rejects(inventory.recordStockMovement({ item_id: item.id, warehouse_id: from.id,
      movement_type: 'out', quantity: 6 }, undefined, org.id), /unreserved/);
    await assert.rejects(inventory.createTransferOrder(org.id, { from_warehouse_id: from.id, to_warehouse_id: to.id,
      items: [{ item_id: item.id, quantity: 2 }, { item_id: randomUUID(), quantity: 1 }] }), /not found/i);
    assert.equal(Number((await items.findOneBy({ id: item.id })).quantity_on_hand), 10);
    const transferInput = { from_warehouse_id: from.id, to_warehouse_id: to.id,
      items: [{ item_id: item.id, quantity: 2 }], request_id: randomUUID(), carrier: 'Carrier',
      expected_arrival: '2027-01-01T12:00:00Z', tracking_number: 'TRACK-1' };
    const transfer = await inventory.createTransferOrder(org.id, transferInput);
    assert.equal((await inventory.createTransferOrder(org.id, transferInput)).transfer_id, transfer.transfer_id);
    await assert.rejects(inventory.createTransferOrder(org.id, { ...transferInput, carrier: 'Other' }), /different details/);
    assert.equal((await inventory.listTransferOrders(other.id)).total, 0);
    assert.equal((await inventory.listTransferOrders(org.id)).transfers[0].tracking_number, 'TRACK-1');
    await assert.rejects(inventory.receiveTransferOrder(other.id, transfer.transfer_id), /not found/i);
    if (db.options.type === 'postgres') {
      const received = await Promise.all([inventory.receiveTransferOrder(org.id, transfer.transfer_id),
        inventory.receiveTransferOrder(org.id, transfer.transfer_id)]);
      assert.equal(received.filter(r => r.already_received).length, 1);
    } else await inventory.receiveTransferOrder(org.id, transfer.transfer_id);
    assert.equal((await inventory.receiveTransferOrder(org.id, transfer.transfer_id)).already_received, true);
    assert.equal((await inventory.createTransferOrder(org.id, transferInput)).status, 'completed');
    assert.equal(Number((await items.findOneBy({ warehouse_id: to.id, sku: 'A' })).quantity_on_hand), 2);
    assert.equal(Number((await items.findOneBy({ id: item.id })).quantity_available), 3.9999);
    if (db.options.type === 'postgres') {
      const attempts = await Promise.allSettled([
        reservations.reserve(org.id, item.id, 3, 'SO-2', 'sales_order'),
        reservations.reserve(org.id, item.id, 3, 'SO-3', 'sales_order'),
      ]);
      assert.equal(attempts.filter(r => r.status === 'fulfilled').length, 1);
    }
    console.log('Inventory reservation and transfer integration passed');
  } finally { await close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
