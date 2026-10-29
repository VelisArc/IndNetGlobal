import { tag } from '../lib/fixtures.mjs';

const iso = (days = 30) =>
  new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
const dateOnly = (days = 30) => iso(days).slice(0, 10);

export default {
  id: '04-procurement',
  title: 'inquiry → quote → PO, blueprints, budgets and approvals',
  requires: 'workspace',
  async run(ctx) {
    if (!ctx.supplier) {
      ctx.skip('supplier workflow', 'QA_SUPPLIER_API_KEY not configured');
      return;
    }

    const buyerOrg = ctx.config.orgId;
    const supplierOrg = ctx.config.supplierOrgId;
    let blueprintId = null;
    let bomItemId = null;
    let inquiryId = null;
    let quoteId = null;
    let poId = null;
    let budgetId = null;
    let costCenterId = null;
    let approvalId = null;
    let policyId = null;

    await ctx.test('supplier profile resolves', async () => {
      const res = await ctx.supplier.get('/private/procurement/supplier-profile');
      const body = ctx.data(res, 'supplier profile');
      ctx.expect(!!body?.id, 'supplier profile id missing', res);
      ctx.state.supplierProfileId = body.id;
    });

    await ctx.test('create blueprint', async () => {
      const res = await ctx.ws.post('/private/procurement/blueprints', {
        name: tag(ctx.marker, 'Assembly'),
        description: 'QA fixture blueprint',
        estimated_cost: 50000,
        status: 'draft',
        target_completion_date: dateOnly(20),
      });
      const body = ctx.data(res, 'create blueprint');
      blueprintId = body?.id;
      ctx.expect(!!blueprintId, 'blueprint id missing', res);
      ctx.dbRow('procurement_blueprints', blueprintId);
    });

    await ctx.test('add BOM item', async () => {
      const res = await ctx.ws.post(
        `/private/procurement/blueprints/${blueprintId}/bom-items`,
        {
          component_name: tag(ctx.marker, 'SS Coil'),
          quantity: 12,
          unit: 'MT',
          target_cost: 1200,
          target_lead_time_days: 10,
          is_critical: true,
        },
      );
      const body = ctx.data(res, 'add BOM item');
      bomItemId = body?.id;
      ctx.expect(!!bomItemId, 'BOM item id missing', res);
      ctx.dbRow('procurement_bom_items', bomItemId);
    });

    await ctx.test('update and read blueprint', async () => {
      const update = await ctx.ws.put(`/private/procurement/blueprints/${blueprintId}`, {
        status: 'active',
        estimated_cost: 52000,
      });
      ctx.expectStatus(update, 200, 'update blueprint');
      const read = await ctx.ws.get(`/private/procurement/blueprints/${blueprintId}`);
      const body = ctx.data(read, 'read blueprint');
      ctx.expect(body.status === 'active', 'blueprint status not updated', read);
    });

    await ctx.test('create buyer inquiry', async () => {
      const res = await ctx.ws.post('/inquiries', {
        supplier_org_id: supplierOrg,
        subject: tag(ctx.marker, 'RFQ stainless coil'),
        message: 'QA automation inquiry — 12 MT stainless coil, FOB Nhava Sheva.',
        product_name: tag(ctx.marker, 'SS Coil'),
        quantity: 12,
        unit: 'MT',
        metadata: { qa_marker: ctx.marker },
      });
      const body = ctx.data(res, 'create inquiry');
      inquiryId = body?.id;
      ctx.expect(!!inquiryId, 'inquiry id missing', res);
      ctx.expect(body.buyer_org_id === buyerOrg, 'inquiry buyer mismatch', res);
      ctx.dbRow('inquiries', inquiryId);
    });

    await ctx.test('inquiry appears for both sides', async () => {
      const buyerList = await ctx.ws.get('/inquiries', { query: { as: 'buyer' } });
      const buyerBody = ctx.data(buyerList, 'buyer inquiries');
      ctx.expect(
        Array.isArray(buyerBody) && buyerBody.some((item) => item.id === inquiryId),
        'buyer inquiry not listed',
        buyerList,
      );
      const supplierList = await ctx.supplier.get('/inquiries', { query: { as: 'supplier' } });
      const supplierBody = ctx.data(supplierList, 'supplier inquiries');
      ctx.expect(
        Array.isArray(supplierBody) && supplierBody.some((item) => item.id === inquiryId),
        'supplier inquiry not listed',
        supplierList,
      );
    });

    await ctx.test('inquiry replies from both sides', async () => {
      const supplierReply = await ctx.supplier.post(`/inquiries/${inquiryId}/reply`, {
        message: 'Supplier reply: MTCs available, 12 MT ready.',
      });
      ctx.expectStatus(supplierReply, [200, 201], 'supplier reply');
      const buyerReply = await ctx.ws.post(`/inquiries/${inquiryId}/reply`, {
        message: 'Buyer reply: please confirm FOB price.',
      });
      ctx.expectStatus(buyerReply, [200, 201], 'buyer reply');
      const replies = await ctx.ws.get(`/inquiries/${inquiryId}/replies`);
      const body = ctx.data(replies, 'inquiry replies');
      ctx.expect(Array.isArray(body) && body.length >= 2, 'replies missing', replies);
    });

    await ctx.test('inquiry status transition', async () => {
      const res = await ctx.ws.put(`/inquiries/${inquiryId}/status`, {
        status: 'responded',
      });
      const body = ctx.data(res, 'inquiry status');
      ctx.expect(body.status === 'responded', 'status not updated', res);
    });

    await ctx.test('supplier submits quote against inquiry', async () => {
      const res = await ctx.supplier.post('/private/procurement/quotes', {
        quote_request_id: inquiryId,
        line_items: [
          {
            component_name: tag(ctx.marker, 'SS Coil'),
            quantity: 12,
            unit_price: 1200,
            unit: 'MT',
          },
        ],
        shipping_cost: 500,
        tax_amount: 0,
        discounts: 0,
        valid_until: iso(15),
        notes: 'QA quote — safe to delete',
      });
      const body = ctx.data(res, 'submit quote');
      quoteId = body?.id;
      ctx.expect(!!quoteId, 'quote id missing', res);
      ctx.dbRow('procurement_quotes', quoteId);
    });

    await ctx.test('buyer reads and accepts quote', async () => {
      const list = await ctx.ws.get('/private/procurement/quotes');
      const listBody = ctx.data(list, 'quote list');
      ctx.expect(
        Array.isArray(listBody) && listBody.some((item) => item.id === quoteId),
        'quote not listed for buyer',
        list,
      );
      const accept = await ctx.ws.post(`/private/procurement/quotes/${quoteId}/accept`);
      const body = ctx.data(accept, 'accept quote');
      ctx.expect(body.status === 'accepted', 'quote not accepted', accept);
    });

    await ctx.test('approval policy create/list', async () => {
      const res = await ctx.ws.post('/private/procurement/approval-policies', {
        name: tag(ctx.marker, 'Policy'),
        rules: {
          min_amount: 0,
          max_amount: 100000,
          categories: [],
          required_approvers: 1,
          escalation_after_hours: 24,
        },
      });
      const body = ctx.data(res, 'create policy');
      policyId = body?.id;
      ctx.expect(!!policyId, 'policy id missing', res);
      ctx.dbRow('procurement_approval_policies', policyId);
      const list = await ctx.ws.get('/private/procurement/approval-policies');
      ctx.expectStatus(list, 200, 'policy list');
    });

    await ctx.test('purchase order from accepted quote', async () => {
      const res = await ctx.ws.post('/private/procurement/purchase-orders/from-quote', {
        quote_id: quoteId,
      });
      const body = ctx.data(res, 'PO from quote');
      poId = body?.id;
      ctx.expect(!!poId, 'PO id missing', res);
      ctx.expect(
        body.status === 'pending_approval',
        `unexpected PO status ${body.status}`,
        res,
      );
      ctx.dbRow('procurement_purchase_orders', poId);
      ctx.state.poId = poId;
    });

    await ctx.test('approval request and decision', async () => {
      const request = await ctx.ws.post('/private/procurement/approvals', {
        resource_type: 'purchase_order',
        resource_id: poId,
        priority: 'normal',
        notes: 'QA approval — safe to delete',
      });
      const body = ctx.data(request, 'request approval');
      approvalId = body?.id;
      ctx.expect(!!approvalId, 'approval id missing', request);
      ctx.dbRow('procurement_approvals', approvalId);
      const decision = await ctx.ws.post(
        `/private/procurement/approvals/${approvalId}/decision`,
        { status: 'approved', comment: 'QA auto-approval' },
      );
      const decided = ctx.data(decision, 'approval decision');
      ctx.expect(decided.status === 'approved', 'approval not approved', decision);
    });

    await ctx.test('supplier acknowledges purchase order', async () => {
      const res = await ctx.supplier.post(
        `/private/procurement/purchase-orders/${poId}/acknowledge`,
        { acknowledged: true, expected_delivery: iso(10) },
      );
      const body = ctx.data(res, 'acknowledge PO');
      ctx.expect(
        ['acknowledged', 'in_transit', 'pending_acknowledgement'].includes(body.status),
        `unexpected acknowledged status ${body.status}`,
        res,
      );
    });

    await ctx.test('buyer closes purchase order', async () => {
      const res = await ctx.ws.post(`/private/procurement/purchase-orders/${poId}/close`);
      const body = ctx.data(res, 'close PO');
      ctx.expect(body.status === 'closed', 'PO not closed', res);
    });

    await ctx.test('cost center and budget', async () => {
      const cc = await ctx.ws.post('/private/procurement/cost-centers', {
        name: tag(ctx.marker, 'Sourcing'),
        code: `QA-${ctx.marker.slice(-6)}`,
      });
      const ccBody = ctx.data(cc, 'create cost center');
      costCenterId = ccBody?.id;
      ctx.expect(!!costCenterId, 'cost center id missing', cc);
      ctx.dbRow('core_cost_centers', costCenterId);

      const budget = await ctx.ws.post('/private/procurement/budgets', {
        name: tag(ctx.marker, 'Q4 Budget'),
        total_amount: 100000,
        start_date: dateOnly(0),
        end_date: dateOnly(90),
        cost_center_id: costCenterId,
      });
      const budgetBody = ctx.data(budget, 'create budget');
      budgetId = budgetBody?.id;
      ctx.expect(!!budgetId, 'budget id missing', budget);
      ctx.dbRow('core_budgets', budgetId);

      const check = await ctx.ws.post('/private/procurement/budgets/check', {
        amount: 15000,
        cost_center_id: costCenterId,
      });
      ctx.expectStatus(check, [200, 201], 'budget check');
    });

    await ctx.test('delete BOM item', async () => {
      const res = await ctx.ws.del(`/private/procurement/bom-items/${bomItemId}`);
      ctx.expectStatus(res, [200, 204], 'delete BOM item');
      bomItemId = null;
    });
  },
};
