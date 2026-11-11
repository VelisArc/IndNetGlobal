import { tag } from '../lib/fixtures.mjs';

const dateOnly = (days) =>
  new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);

/**
 * Walks every workspace page's primary API surface beyond the deep workflow
 * suites: dashboard widgets, company-profile records, payment terms/invoices,
 * search, geo saved searches, supplier network and a real connection request.
 */
export default {
  id: '14-surfaces',
  title:
    'workspace pages: dashboards, profile records, payments, search, geo, suppliers and connections',
  requires: 'workspace',
  async run(ctx) {
    const supplierProfileId = ctx.state.supplierProfileId || null;
    let addressId = null;
    let contactId = null;
    let certId = null;
    let specId = null;
    let capId = null;
    let termId = null;
    let invoiceId = null;
    let paymentId = null;
    let savedSearchId = null;
    let connectionId = null;
    let originalOrgType = null;

    ctx.cleanup('delete QA profile records', async () => {
      if (!ctx.supplier) return;
      if (addressId) await ctx.supplier.del(`/me/profile/addresses/${addressId}`);
      if (contactId) await ctx.supplier.del(`/me/profile/contacts/${contactId}`);
      if (certId) await ctx.supplier.del(`/me/profile/certifications/${certId}`);
      if (specId) await ctx.supplier.del(`/me/profile/specializations/${specId}`);
      if (capId) await ctx.supplier.del(`/me/profile/capabilities/${capId}`);
    });
    ctx.cleanup('delete QA payment fixtures', async () => {
      if (termId) await ctx.ws.del(`/private/payment/terms/${termId}`);
    });
    ctx.cleanup('delete QA geo saved search', async () => {
      if (savedSearchId) await ctx.ws.del(`/geo/saved-searches/${savedSearchId}`);
    });
    ctx.cleanup('delete QA connection', async () => {
      if (connectionId) await ctx.ws.del(`/private/iam/connections/${connectionId}`);
    });
    ctx.cleanup('restore organization type', async () => {
      if (originalOrgType) {
        await ctx.platform.patch(
          `/private/admin/organizations/${ctx.config.orgId}`,
          { type: originalOrgType },
        );
      }
    });

    await ctx.test('dashboard widget reads', async () => {
      const paths = [
        '/private/analytics/dashboard',
        '/private/assistant/overview',
        '/private/notifications/count',
        '/private/procurement/approvals',
        '/private/inventory/items/low-stock',
        '/private/chat/unread',
        '/private/documents',
        '/private/shipments',
        '/private/payment/aging-report',
        '/private/favorites',
        '/me/profile/setup-status',
      ];
      const failures = [];
      for (const path of paths) {
        const res = await ctx.ws.get(path);
        if (res.status !== 200) failures.push(`${path} → ${res.status}`);
      }
      ctx.expect(failures.length === 0, failures.join(' | '));
      return `${paths.length} widgets`;
    });

    await ctx.test('company profile records round-trip', async () => {
      if (!ctx.supplier) {
        ctx.skip('company profile records', 'QA_SUPPLIER_API_KEY missing');
        return;
      }
      const profile = await ctx.supplier.get('/private/procurement/supplier-profile');
      ctx.expectStatus(profile, 200, 'supplier profile');

      const address = await ctx.supplier.post('/me/profile/addresses', {
        address_type: 'office',
        address_line_1: tag(ctx.marker, 'QA Address'),
        city: 'Mumbai',
        state: 'Maharashtra',
        country: 'India',
        pin_code: '400001',
      });
      addressId = ctx.data(address, 'address')?.id;
      ctx.expect(!!addressId, 'address id missing', address);
      ctx.dbRow('company_addresses', addressId);
      const addressUpdate = await ctx.supplier.put(`/me/profile/addresses/${addressId}`, {
        city: 'Pune',
      });
      ctx.expectStatus(addressUpdate, 200, 'update address');

      const contact = await ctx.supplier.post('/me/profile/contacts', {
        contact_type: 'sales',
        first_name: 'QA',
        last_name: tag(ctx.marker, 'Contact'),
        email: `qa.${ctx.marker.toLowerCase()}@indnet.in`,
        phone: '9999999999',
        designation: 'QA Lead',
      });
      contactId = ctx.data(contact, 'contact')?.id;
      ctx.expect(!!contactId, 'contact id missing', contact);
      ctx.dbRow('company_contacts', contactId);

      const cert = await ctx.supplier.post('/me/profile/certifications', {
        certification_type: 'ISO 9001',
        certification_number: tag(ctx.marker, 'CERT'),
        issuing_body: 'QA Certification Body',
        issued_date: dateOnly(-365),
        expiry_date: dateOnly(365),
      });
      certId = ctx.data(cert, 'certification')?.id;
      ctx.expect(!!certId, 'certification id missing', cert);
      ctx.dbRow('company_certifications', certId);

      const spec = await ctx.supplier.post('/me/profile/specializations', {
        category_name: tag(ctx.marker, 'Specialization'),
        specialization_type: 'manufacturing',
      });
      specId = ctx.data(spec, 'specialization')?.id;
      ctx.expect(!!specId, 'specialization id missing', spec);
      ctx.dbRow('product_specializations', specId);

      const capability = await ctx.supplier.post('/me/profile/capabilities', {
        name: tag(ctx.marker, 'Capability'),
        category: 'manufacturing',
      });
      capId = ctx.data(capability, 'capability')?.id;
      ctx.expect(!!capId, 'capability id missing', capability);
      ctx.dbRow('company_capabilities', capId);

      for (const [path, key] of [
        [`/me/profile/addresses`, 'addresses'],
        [`/me/profile/contacts`, 'contacts'],
        [`/me/profile/certifications`, 'certifications'],
        [`/me/profile/specializations`, 'specializations'],
        [`/me/profile/capabilities`, 'capabilities'],
      ]) {
        const list = await ctx.supplier.get(path);
        const body = ctx.data(list, `${key} list`);
        ctx.expect(Array.isArray(body), `${key} not an array`, list);
      }

      const dels = [
        [`/me/profile/addresses/${addressId}`, 'address'],
        [`/me/profile/contacts/${contactId}`, 'contact'],
        [`/me/profile/certifications/${certId}`, 'certification'],
        [`/me/profile/specializations/${specId}`, 'specialization'],
        [`/me/profile/capabilities/${capId}`, 'capability'],
      ];
      for (const [path, label] of dels) {
        const res = await ctx.supplier.del(path);
        ctx.expectStatus(res, [200, 204], `delete ${label}`);
      }
      addressId = contactId = certId = specId = capId = null;
    });

    await ctx.test('payment terms CRUD', async () => {
      const create = await ctx.ws.post('/private/payment/terms', {
        name: tag(ctx.marker, 'Net 30'),
        type: 'net',
        days: 30,
      });
      termId = ctx.data(create, 'payment term')?.id;
      ctx.expect(!!termId, 'payment term id missing', create);
      ctx.dbRow('payment_payment_terms', termId);
      const update = await ctx.ws.put(`/private/payment/terms/${termId}`, {
        days: 45,
      });
      const updated = ctx.data(update, 'update term');
      ctx.expect(Number(updated.days) === 45, 'term days not updated', update);
      const read = await ctx.ws.get(`/private/payment/terms/${termId}`);
      ctx.expectStatus(read, 200, 'read term');
    });

    await ctx.test('invoice and payment lifecycle', async () => {
      const create = await ctx.ws.post('/private/payment/invoices', {
        total_amount: 5000,
        currency: 'INR',
        due_date: dateOnly(15),
        notes: tag(ctx.marker, 'QA invoice'),
      });
      invoiceId = ctx.data(create, 'invoice')?.id;
      ctx.expect(!!invoiceId, 'invoice id missing', create);
      ctx.dbRow('payment_invoices', invoiceId);

      const read = await ctx.ws.get(`/private/payment/invoices/${invoiceId}`);
      ctx.expectStatus(read, 200, 'read invoice');
      ctx.expect(Number(read.body?.total_amount) === 5000, 'invoice total wrong', read);

      const sent = await ctx.ws.put(`/private/payment/invoices/${invoiceId}/status`, {
        status: 'sent',
      });
      ctx.expectStatus(sent, 200, 'invoice to sent');

      const payment = await ctx.ws.post('/private/payment/payments', {
        invoice_id: invoiceId,
        amount: 2000,
        payment_method: 'bank_transfer',
        reference_number: tag(ctx.marker, 'UTR'),
      });
      paymentId = ctx.data(payment, 'payment')?.id;
      ctx.expect(!!paymentId, 'payment id missing', payment);
      ctx.dbRow('payment_transactions', paymentId);

      const partial = await ctx.ws.get(`/private/payment/invoices/${invoiceId}`);
      ctx.expect(
        Number(partial.body?.amount_paid) === 2000,
        'invoice amount_paid not updated',
        partial,
      );

      const paid = await ctx.ws.post(`/private/payment/invoices/${invoiceId}/pay`);
      ctx.expectStatus(paid, [200, 201], 'mark invoice paid');

      const receipt = await ctx.ws.get(`/private/payment/invoices/${invoiceId}/receipt`);
      ctx.expectStatus(receipt, 200, 'invoice receipt');

      const payments = await ctx.ws.get('/private/payment/payments', {
        query: { invoiceId },
      });
      const rows = Array.isArray(payments.body) ? payments.body : payments.body?.items || [];
      ctx.expect(
        rows.some((row) => row.id === paymentId),
        'recorded payment missing from list',
        payments,
      );
    });

    await ctx.test('search and discovery endpoints', async () => {
      const cases = [
        ['/private/search', { q: 'coil', limit: 5 }],
        ['/private/search/autocomplete', { q: 'coi' }],
        ['/private/search/popular', { limit: 5 }],
        ['/private/search/zero-results', { limit: 5 }],
        ['/private/search/recent', { limit: 5 }],
        ['/private/search/synonyms', { term: 'coil' }],
      ];
      for (const [path, query] of cases) {
        const res = await ctx.ws.get(path, { query });
        ctx.expectStatus(res, 200, path);
      }
    });

    await ctx.test('geo listings and saved search', async () => {
      const hierarchy = await ctx.ws.get('/geo/hierarchy', { query: { type: 'country' } });
      ctx.expectStatus(hierarchy, 200, 'geo hierarchy');
      const listings = await ctx.ws.get('/geo/listings', { query: { limit: 5 } });
      ctx.expectStatus(listings, 200, 'geo listings');
      const geocode = await ctx.ws.get('/geo/geocode', { query: { address: 'Mumbai' } });
      ctx.expectStatus(geocode, [200, 400], 'geocode');
      const reverse = await ctx.ws.get('/geo/reverse-geocode', {
        query: { lat: 19.076, lng: 72.8777 },
      });
      ctx.expectStatus(reverse, [200, 400], 'reverse geocode');

      const create = await ctx.ws.post('/geo/saved-searches', {
        name: tag(ctx.marker, 'Saved search'),
        filters: { q: 'stainless coil', country: 'India' },
      });
      savedSearchId = ctx.data(create, 'saved search')?.id;
      ctx.expect(!!savedSearchId, 'saved search id missing', create);
      ctx.dbRow('geo_saved_searches', savedSearchId);
      const list = await ctx.ws.get('/geo/saved-searches');
      const rows = Array.isArray(list.body) ? list.body : [];
      ctx.expect(
        rows.some((row) => row.id === savedSearchId),
        'saved search missing from list',
        list,
      );
    });

    await ctx.test('supplier network, scorecard and blacklist', async () => {
      if (!ctx.supplier) {
        ctx.skip('supplier network', 'QA_SUPPLIER_API_KEY missing');
        return;
      }
      const directory = await ctx.ws.get('/private/procurement/suppliers', {
        query: { limit: 5 },
      });
      ctx.expectStatus(directory, 200, 'supplier directory');
      const profile = await ctx.supplier.get('/private/procurement/supplier-profile');
      const id = ctx.data(profile, 'supplier profile')?.id;

      const scorecard = await ctx.ws.get(
        `/private/procurement/suppliers/${id}/scorecard`,
      );
      ctx.expectStatus(scorecard, 200, 'supplier scorecard');

      const blacklist = await ctx.ws.post(
        `/private/procurement/suppliers/${id}/blacklist`,
        { reason: tag(ctx.marker, 'QA blacklist') },
      );
      ctx.expectStatus(blacklist, [200, 201], 'blacklist supplier');
      if (blacklist.body?.id) {
        ctx.dbRow('procurement_supplier_blacklists', blacklist.body.id);
      }
      const listed = await ctx.ws.get('/private/procurement/suppliers/blacklist');
      ctx.expectStatus(listed, 200, 'blacklist list');
      const removed = await ctx.ws.del(
        `/private/procurement/suppliers/${id}/blacklist`,
      );
      ctx.expectStatus(removed, [200, 204], 'unblacklist supplier');
    });

    await ctx.test('quote and purchase-order detail surfaces', async () => {
      const quotes = await ctx.ws.get('/private/procurement/quotes');
      const quoteRows = Array.isArray(quotes.body) ? quotes.body : quotes.body?.items || [];
      if (quoteRows[0]?.id) {
        const detail = await ctx.ws.get(`/private/procurement/quotes/${quoteRows[0].id}`);
        ctx.expectStatus(detail, 200, 'quote detail');
      }
      const orders = await ctx.ws.get('/private/procurement/purchase-orders');
      const poRows = Array.isArray(orders.body) ? orders.body : orders.body?.items || [];
      const po = poRows[0];
      if (po?.id) {
        const detail = await ctx.ws.get(`/private/procurement/purchase-orders/${po.id}`);
        ctx.expectStatus(detail, 200, 'purchase order detail');
        const match = await ctx.ws.get(
          `/private/procurement/purchase-orders/${po.id}/three-way-match`,
        );
        ctx.expectStatus(match, 200, 'three-way match');
      }
    });

    await ctx.test('subscription write validation', async () => {
      const invalid = await ctx.ws.post('/subscription/switch-plan', {
        plan_id: 'qa-not-a-plan',
      });
      ctx.expectStatus(invalid, [400, 404], 'invalid plan switch');
    });

    await ctx.test('connection request from profile to contacts', async () => {
      if (!ctx.supplier || !ctx.platform) {
        ctx.skip(
          'connection lifecycle',
          'QA_SUPPLIER_API_KEY or QA_PLATFORM_API_KEY missing',
        );
        return;
      }
      const org = await ctx.platform.get(
        `/private/admin/organizations/${ctx.config.orgId}/dossier`,
      );
      const orgBody = ctx.data(org, 'organization dossier');
      originalOrgType = orgBody?.organization?.type || null;
      ctx.expect(!!originalOrgType, 'organization type missing', org);

      // Sending an invite requires a completed company profile. This QA
      // workspace is a personal account, so the API must refuse with the
      // onboarding hint rather than creating a half-valid request.
      const setup = await ctx.ws.get('/me/profile/setup-status');
      const hasCompanyProfile = Boolean(
        ctx.data(setup, 'profile setup')?.is_complete,
      );
      const invite = await ctx.ws.post('/private/iam/connections', {
        receiver_org_id: ctx.config.supplierOrgId,
      });
      // The two QA workspaces may already be connected from a real session or
      // an earlier run. 409 is a valid settled state, not a test failure.
      if (invite.status === 409) {
        ctx.warn(
          'connection lifecycle',
          'QA workspaces already share a connection; lifecycle checks skipped',
        );
        return;
      }
      if (!hasCompanyProfile) {
        ctx.expectStatus(invite, 400, 'connection invite');
        ctx.expect(
          String(invite.body?.message || '').includes('company profile'),
          'connection invite is missing the company-profile hint',
          invite,
        );
        ctx.warn(
          'connection lifecycle',
          'QA workspace is personal; invite blocked until a company profile exists',
        );
        return;
      }
      connectionId = ctx.data(invite, 'connection invite')?.id;
      ctx.expect(!!connectionId, 'connection id missing', invite);
      ctx.dbRow('iam_organization_connections', connectionId);

      const incoming = await ctx.supplier.get('/private/iam/connections', {
        query: { status: 'pending' },
      });
      const pending = Array.isArray(incoming.body)
        ? incoming.body
        : incoming.body?.items || incoming.body?.connections || [];
      ctx.expect(
        pending.some((row) => row.id === connectionId),
        'pending connection missing for receiver',
        incoming,
      );

      const accept = await ctx.supplier.put(
        `/private/iam/connections/${connectionId}/accept`,
      );
      ctx.expectStatus(accept, 200, 'accept connection');

      const status = await ctx.ws.get(
        `/private/iam/connections/status/${ctx.config.supplierOrgId}`,
      );
      ctx.expectStatus(status, 200, 'connection status');
      const map = await ctx.ws.get('/private/iam/connections/map');
      ctx.expectStatus(map, 200, 'connection map');

      const theirContacts = await ctx.ws.get(
        `/private/iam/connections/${ctx.config.supplierOrgId}/contacts`,
      );
      ctx.expectStatus(theirContacts, 200, 'partner contacts');

      const adminList = await ctx.platform.get('/private/admin/connections', {
        query: { organization_id: ctx.config.orgId },
      });
      ctx.expectStatus(adminList, 200, 'admin connection list');
      const adminDetail = await ctx.platform.get(
        `/private/admin/connections/${connectionId}`,
      );
      ctx.expectStatus(adminDetail, 200, 'admin connection detail');

      const rejected = await ctx.platform.patch(
        `/private/admin/connections/${connectionId}`,
        { status: 'rejected' },
      );
      ctx.expectStatus(rejected, 200, 'admin reject connection');
      const accepted = await ctx.platform.patch(
        `/private/admin/connections/${connectionId}`,
        { status: 'accepted' },
      );
      ctx.expectStatus(accepted, 200, 'admin re-accept connection');

      const bulk = await ctx.platform.post('/private/admin/connections/bulk-status', {
        ids: [connectionId],
        status: 'accepted',
      });
      ctx.expectStatus(bulk, [200, 201], 'admin bulk connection status');

      const removed = await ctx.platform.del(
        `/private/admin/connections/${connectionId}`,
      );
      ctx.expectStatus(removed, [200, 204], 'admin delete connection');
      connectionId = null;
    });

    await ctx.test('product-level connection lifecycle', async () => {
      // Product pages send listing-level connections; personal workspaces may
      // use them even though company-to-company invites stay gated. Connect
      // from whichever workspace does not own the listing so the flow is
      // always exercised, even when the catalogue only has our own products.
      const catalog = await ctx.ws.get('/public/catalog/products', {
        query: { limit: 20 },
      });
      ctx.expectStatus(catalog, 200, 'public catalog');
      const products = catalog.body?.products || [];
      let product = products[0];
      let fixtureProductId = null;
      if (!product?.id && ctx.supplier) {
        const pRes = await ctx.supplier.post('/public/catalog/admin/products', {
          name: tag(ctx.marker, 'QA Public Product'),
          sku: `QA-PCONN-${Date.now().toString(36).toUpperCase()}`,
          description: 'QA product connection listing',
          base_price: 100,
          currency: 'INR',
          status: 'active',
          visibility: 'public',
        });
        if (pRes.status < 300) {
          product = ctx.data(pRes, 'product');
          fixtureProductId = product?.id;
        }
      }
      if (fixtureProductId) {
        ctx.cleanup('delete QA fixture product', async () => {
          if (!ctx.supplier) return;
          await ctx.supplier
            .del(`/public/catalog/admin/products/${fixtureProductId}`)
            .catch(() => undefined);
        });
      }
      if (!product?.id) {
        ctx.skip('product connection', 'no public product to connect to');
        return;
      }
      const ownerId =
        product.organization_id || product.org_id || product.supplier_id;
      let connector = ctx.ws;
      let accepter = ctx.supplier;
      if (ownerId && ownerId === ctx.config.orgId) {
        if (!ctx.supplier) {
          ctx.skip(
            'product connection',
            'only connectable product belongs to the QA workspace',
          );
          return;
        }
        connector = ctx.supplier;
        accepter = ctx.ws;
      }

      let createdId = null;
      ctx.cleanup('delete QA product connection', async () => {
        if (!createdId) return;
        await connector
          .del(`/private/iam/product-connections/${createdId}`)
          .catch(() => undefined);
      });

      let created = await connector.post('/private/iam/product-connections', {
        product_id: product.id,
      });
      if (created.status === 409) {
        // A connection left by an interrupted run would hide the lifecycle;
        // clear it and retry so this test always proves create → accept → delete.
        const existing = await connector.get(
          `/private/iam/product-connections/status/${product.id}`,
        );
        const existingId =
          existing.body?.connection?.id || existing.body?.id;
        if (existingId) {
          await connector.del(
            `/private/iam/product-connections/${existingId}`,
          );
          created = await connector.post('/private/iam/product-connections', {
            product_id: product.id,
          });
        }
      }
      ctx.expectStatus(created, [200, 201], 'product connection create');
      createdId = ctx.data(created, 'product connection')?.id;
      ctx.expect(!!createdId, 'product connection id missing', created);

      const list = await connector.get('/private/iam/product-connections');
      ctx.expectStatus(list, 200, 'product connection list');
      ctx.expect(
        Array.isArray(list.body) &&
          list.body.some((row) => row.id === createdId),
        'created product connection missing from the list',
        list,
      );

      const status = await connector.get(
        `/private/iam/product-connections/status/${product.id}`,
      );
      ctx.expectStatus(status, 200, 'product connection status');
      ctx.expect(
        ['pending', 'accepted'].includes(status.body?.status),
        'unexpected product connection status',
        status,
      );

      if (accepter) {
        const accepted = await accepter.put(
          `/private/iam/product-connections/${createdId}/accept`,
        );
        ctx.expectStatus(accepted, 200, 'product connection accept');
        const acceptedStatus = await connector.get(
          `/private/iam/product-connections/status/${product.id}`,
        );
        ctx.expectStatus(acceptedStatus, 200, 'accepted connection status');
        ctx.expect(
          acceptedStatus.body?.status === 'accepted',
          'accepted product connection did not stick',
          acceptedStatus,
        );
      }

      const deleted = await connector.del(
        `/private/iam/product-connections/${createdId}`,
      );
      ctx.expectStatus(deleted, [200, 204], 'product connection delete');
      createdId = null;

      const cleared = await connector.get(
        `/private/iam/product-connections/status/${product.id}`,
      );
      ctx.expectStatus(cleared, 200, 'product connection status after delete');
      ctx.expect(
        cleared.body?.status === 'not_connected',
        'product connection was not cleared',
        cleared,
      );
    });
  },
};
