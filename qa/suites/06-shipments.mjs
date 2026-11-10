import { tag } from '../lib/fixtures.mjs';

export default {
  id: '06-shipments',
  title: 'shipment creation, tracking, containers and rates',
  async run(ctx) {
    let poId = ctx.state.poId;
    if (!poId) {
      const existing = await ctx.ws.get('/private/procurement/purchase-orders');
      if (existing.status < 400) {
        const list = ctx.data(existing, 'purchase-orders');
        const orders = Array.isArray(list) ? list : list?.items || list?.orders || [];
        if (orders.length > 0 && orders[0]?.id) {
          poId = orders[0].id;
        }
      }
    }
    if (!poId) {
      ctx.skip('shipment workflow', 'no purchase order from the procurement suite');
      return;
    }

    let shipmentId = null;

    await ctx.test('carrier directory', async () => {
      const res = await ctx.ws.get('/private/carriers');
      if (res.status === 403) {
        ctx.warn('carrier scope gap', 'Workspace API keys cannot call /private/carriers');
        return;
      }
      const body = ctx.data(res, 'carriers');
      const carriers = Array.isArray(body) ? body : body?.carriers;
      ctx.expect(Array.isArray(carriers) && carriers.length > 0, 'no carriers returned', res);
    });

    await ctx.test('create shipment for QA purchase order', async () => {
      const res = await ctx.ws.post('/private/shipments', {
        po_id: poId,
        carrier: 'BlueDart',
        origin_country: 'India',
        destination_country: 'India',
        transport_mode: 'sea',
        origin_city: 'Mumbai',
        destination_city: 'Pune',
        weight_kg: 100,
        volume_cbm: 1,
        notes: tag(ctx.marker, 'QA shipment'),
      });
      const body = ctx.data(res, 'create shipment');
      shipmentId = body?.id;
      ctx.expect(!!shipmentId, 'shipment id missing', res);
      ctx.expect(typeof body.tracking_number === 'string', 'tracking number missing', res);
      ctx.dbRow('shipments', shipmentId);
    });

    await ctx.test('status update and tracking history', async () => {
      const update = await ctx.ws.post(`/private/shipments/${shipmentId}/status`, {
        status: 'in_transit',
        location: 'Mumbai hub',
        description: 'QA scan',
      });
      ctx.expectStatus(update, [200, 201], 'status update');
      const tracking = await ctx.ws.get(`/private/shipments/${shipmentId}/tracking`);
      const events = ctx.data(tracking, 'tracking');
      ctx.expect(Array.isArray(events) && events.length > 0, 'tracking events missing', tracking);
    });

    await ctx.test('container and customs details', async () => {
      const container = await ctx.ws.post(`/private/shipments/${shipmentId}/container`, {
        container_type: '20ft_std',
        container_number: `QA${ctx.marker.slice(-6)}`,
      });
      ctx.expectStatus(container, [200, 201], 'container');
      const customs = await ctx.ws.post(`/private/shipments/${shipmentId}/customs`, {
        hs_code: '7219',
        declared_value: 15000,
        duty_paid: 0,
      });
      ctx.expectStatus(customs, [200, 201], 'customs');
    });

    await ctx.test('manifest and expedite quote', async () => {
      const manifest = await ctx.ws.get(`/private/shipments/${shipmentId}/manifest`);
      ctx.expectStatus(manifest, 200, 'manifest');
      const quote = await ctx.ws.get(`/private/shipments/${shipmentId}/expedite-quote`);
      ctx.expectStatus(quote, 200, 'expedite quote');
    });

    await ctx.test('rate calculation', async () => {
      const res = await ctx.ws.post('/private/shipments/rates', {
        carrier: 'BlueDart',
        weight_kg: 100,
        volume_cbm: 1,
        origin_country: 'India',
        destination_country: 'India',
      });
      const body = ctx.data(res, 'rates');
      ctx.expect(Array.isArray(body?.rates) && body.rates.length > 0, 'no rates returned', res);
    });

    await ctx.test('carrier performance analytics', async () => {
      const res = await ctx.ws.get('/private/shipments/analytics/carrier-performance');
      ctx.expectStatus(res, 200, 'carrier performance');
    });

    await ctx.test('deliver shipment', async () => {
      const res = await ctx.ws.post(`/private/shipments/${shipmentId}/status`, {
        status: 'delivered',
        location: 'Pune',
        description: 'QA delivered',
      });
      const body = ctx.data(res, 'deliver');
      ctx.expect(body.status === 'delivered', 'shipment not delivered', res);
    });
  },
};
