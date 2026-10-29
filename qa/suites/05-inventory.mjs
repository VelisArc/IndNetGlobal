import { sku, tag } from '../lib/fixtures.mjs';

export default {
  id: '05-inventory',
  title: 'warehouses, stock, movements, lots, transfers and reports',
  async run(ctx) {
    let wh1 = null;
    let wh2 = null;
    let itemId = null;
    let transferId = null;

    ctx.cleanup('delete QA inventory fixtures', async () => {
      if (itemId) await ctx.ws.del(`/private/inventory/items/${itemId}`);
      if (wh1) await ctx.ws.del(`/private/inventory/warehouses/${wh1}`);
      if (wh2) await ctx.ws.del(`/private/inventory/warehouses/${wh2}`);
    });

    await ctx.test('create two warehouses', async () => {
      // Codes are unique per run: a stale row from an interrupted earlier run
      // must not turn this suite into a cascade of null-id failures.
      const runCode = `${ctx.marker.replace(/[^A-Za-z0-9]/g, '').slice(-5)}${Math.random()
        .toString(36)
        .slice(2, 5)
        .toUpperCase()}`;
      const a = await ctx.ws.post('/private/inventory/warehouses', {
        name: tag(ctx.marker, 'Warehouse A'),
        code: `QA-${runCode}A`,
        city: 'Mumbai',
        state: 'Maharashtra',
        country: 'India',
      });
      wh1 = ctx.data(a, 'warehouse A')?.id;
      ctx.expect(!!wh1, 'warehouse A id missing', a);
      ctx.dbRow('inventory_warehouses', wh1);

      const b = await ctx.ws.post('/private/inventory/warehouses', {
        name: tag(ctx.marker, 'Warehouse B'),
        code: `QA-${runCode}B`,
        city: 'Pune',
        state: 'Maharashtra',
        country: 'India',
      });
      wh2 = ctx.data(b, 'warehouse B')?.id;
      ctx.expect(!!wh2, 'warehouse B id missing', b);
      ctx.dbRow('inventory_warehouses', wh2);
    });

    await ctx.test('create inventory item with stock', async () => {
      const res = await ctx.ws.post('/private/inventory/items', {
        warehouse_id: wh1,
        sku: sku(ctx.marker, 'INV'),
        name: tag(ctx.marker, 'SS Coil'),
        description: 'QA inventory fixture',
        quantity_on_hand: 20,
        unit_cost: 1000,
        selling_price: 1200,
        unit_of_measure: 'MT',
        reorder_point: 5,
        reorder_quantity: 10,
      });
      const body = ctx.data(res, 'create item');
      itemId = body?.id;
      ctx.expect(!!itemId, 'item id missing', res);
      ctx.expect(Number(body.quantity_on_hand) === 20, 'opening stock wrong', res);
      ctx.dbRow('inventory_items', itemId);
    });

    await ctx.test('read item and warehouse summary', async () => {
      const item = await ctx.ws.get(`/private/inventory/items/${itemId}`);
      ctx.expectStatus(item, 200, 'read item');
      const summary = await ctx.ws.get(`/private/inventory/warehouses/${wh1}/summary`);
      ctx.expectStatus(summary, 200, 'warehouse summary');
    });

    await ctx.test('record outbound movement', async () => {
      const res = await ctx.ws.post('/private/inventory/movements', {
        item_id: itemId,
        warehouse_id: wh1,
        movement_type: 'out',
        quantity: 3,
        reference: ctx.marker,
        reference_type: 'adjustment',
        notes: 'QA movement',
      });
      const body = ctx.data(res, 'stock movement');
      ctx.expect(!!body?.id, 'movement id missing', res);
      ctx.dbRow('inventory_movements', body.id);
    });

    await ctx.test('stock adjustment', async () => {
      const res = await ctx.ws.post('/private/inventory/adjustments', {
        warehouse_id: wh1,
        reason: 'QA cycle correction',
        adjustment_type: 'manual',
        adjustments: [{ item_id: itemId, quantity_change: -2, reason: 'QA shrinkage' }],
      });
      const body = ctx.data(res, 'stock adjustment');
      ctx.expect(!!body?.id, 'adjustment id missing', res);
      ctx.dbRow('inventory_adjustments', body.id);
    });

    await ctx.test('create lot', async () => {
      const res = await ctx.ws.post('/private/inventory/lots', {
        item_id: itemId,
        batch_number: `B-${ctx.marker.slice(-6)}`,
        quantity: 4,
        expiry_date: new Date(Date.now() + 90 * 86400000).toISOString().slice(0, 10),
      });
      const body = ctx.data(res, 'create lot');
      ctx.expect(!!body?.id, 'lot id missing', res);
      ctx.dbRow('inventory_lots', body.id);
    });

    await ctx.test('reserve and release stock', async () => {
      const reserve = await ctx.ws.post(`/private/inventory/items/${itemId}/reserve`, {
        quantity: 2,
        reference: ctx.marker,
        reference_type: 'purchase_order',
      });
      ctx.expectStatus(reserve, [200, 201], 'reserve');
      const release = await ctx.ws.post(
        `/private/inventory/items/${itemId}/release-reservation`,
        { quantity: 2, reference: ctx.marker },
        { retry: 1 },
      );
      ctx.expectStatus(release, [200, 201], 'release');
    });

    await ctx.test('cycle count', async () => {
      const res = await ctx.ws.post('/private/inventory/cycle-counts', {
        warehouse_id: wh1,
        counts: [{ item_id: itemId, counted_quantity: 18 }],
        notes: 'QA count',
      });
      ctx.expectStatus(res, [200, 201], 'cycle count');
    });

    await ctx.test('transfer between warehouses', async () => {
      const res = await ctx.ws.post('/private/inventory/transfers', {
        from_warehouse_id: wh1,
        to_warehouse_id: wh2,
        items: [{ item_id: itemId, quantity: 1 }],
        carrier: 'QA carrier',
        notes: 'QA transfer',
      });
      const body = ctx.data(res, 'transfer');
      transferId = body?.transfer_id || body?.id;
      ctx.expect(!!transferId, 'transfer id missing', res);
    });

    await ctx.test('receive transfer', async () => {
      const res = await ctx.ws.post(`/private/inventory/transfers/${transferId}/receive`, {});
      ctx.expectStatus(res, [200, 201], 'receive transfer');
    });

    for (const [name, path, query] of [
      ['inventory list', '/private/inventory/items', {}],
      ['low stock', '/private/inventory/items/low-stock', {}],
      ['valuation', `/private/inventory/valuation/${wh1}`, {}],
      ['movements list', '/private/inventory/movements', { warehouseId: wh1 }],
      ['expiring lots', '/private/inventory/lots/expiring', { days: 120 }],
      ['reorder suggestions', '/private/inventory/reorder-suggestions', {}],
      ['abc analysis', '/private/inventory/abc-analysis', {}],
      ['aging report', '/private/inventory/aging-report', {}],
      ['turnover', '/private/inventory/turnover', {}],
      ['alerts', '/private/inventory/alerts', {}],
    ]) {
      await ctx.test(name, async () => {
        const res = await ctx.ws.get(path, { query });
        ctx.expectStatus(res, 200, name);
      });
    }

    await ctx.test('delete item', async () => {
      const res = await ctx.ws.del(`/private/inventory/items/${itemId}`);
      ctx.expectStatus(res, [200, 204], 'delete item');
      itemId = null;
    });

    await ctx.test('delete warehouses', async () => {
      const a = await ctx.ws.del(`/private/inventory/warehouses/${wh1}`);
      ctx.expectStatus(a, [200, 204], 'delete warehouse A');
      wh1 = null;
      const b = await ctx.ws.del(`/private/inventory/warehouses/${wh2}`);
      ctx.expectStatus(b, [200, 204], 'delete warehouse B');
      wh2 = null;
    });
  },
};
