function ids(rows, table) {
  const set = new Set(
    rows
      .filter((row) => row.table === table)
      .map((row) => row.id)
      .filter(Boolean),
  );
  return [...set];
}

function inList(list) {
  return list.map((id) => `'${String(id).replace(/'/g, "''")}'`).join(', ');
}

/**
 * Builds a FK-safe cleanup script for fixtures that have no DELETE endpoint.
 * Every statement is restricted to ids created by this run; nothing is
 * deleted by name or pattern.
 */
export function buildCleanupSql(rows) {
  const q = (table) => `delete from ${table} where`;
  const lines = ['begin;'];
  const used = new Set();

  const statement = (table, sql) => {
    used.add(table);
    lines.push(`-- ${table}`);
    lines.push(`${sql};`);
  };

  const approvals = ids(rows, 'procurement_approvals');
  if (approvals.length) {
    statement('procurement_approvals', `${q('procurement_approvals')} id in (${inList(approvals)})`);
  }

  const policies = ids(rows, 'procurement_approval_policies');
  if (policies.length) {
    statement('procurement_approval_steps', `${q('procurement_approval_steps')} policy_id in (${inList(policies)})`);
    statement('procurement_approval_policies', `${q('procurement_approval_policies')} id in (${inList(policies)})`);
  }

  const shipments = ids(rows, 'shipments');
  if (shipments.length) statement('shipments', `${q('shipments')} id in (${inList(shipments)})`);

  const procurementShipments = ids(rows, 'procurement_shipments');
  if (procurementShipments.length) {
    statement('procurement_shipment_items', `${q('procurement_shipment_items')} shipment_id in (${inList(procurementShipments)})`);
    statement('procurement_shipments', `${q('procurement_shipments')} id in (${inList(procurementShipments)})`);
  }

  const orders = ids(rows, 'procurement_purchase_orders');
  if (orders.length) {
    statement('procurement_order_items', `${q('procurement_order_items')} purchase_order_id in (${inList(orders)})`);
    statement('procurement_purchase_orders', `${q('procurement_purchase_orders')} id in (${inList(orders)})`);
  }

  const quotes = ids(rows, 'procurement_quotes');
  if (quotes.length) {
    statement('procurement_quote_line_items', `${q('procurement_quote_line_items')} quote_id in (${inList(quotes)})`);
    statement('procurement_quotes', `${q('procurement_quotes')} id in (${inList(quotes)})`);
  }

  const rfqs = ids(rows, 'procurement_quote_requests');
  if (rfqs.length) statement('procurement_quote_requests', `${q('procurement_quote_requests')} id in (${inList(rfqs)})`);

  const inquiries = ids(rows, 'inquiries');
  if (inquiries.length) {
    statement('inquiry_replies', `${q('inquiry_replies')} inquiry_id in (${inList(inquiries)})`);
    statement('inquiries', `${q('inquiries')} id in (${inList(inquiries)})`);
  }

  const synonyms = ids(rows, 'search_synonyms');
  if (synonyms.length) statement('search_synonyms', `${q('search_synonyms')} id in (${inList(synonyms)})`);

  const blueprints = ids(rows, 'procurement_blueprints');
  if (blueprints.length) {
    statement('procurement_blueprint_items', `${q('procurement_blueprint_items')} blueprint_id in (${inList(blueprints)})`);
    statement('procurement_blueprints', `${q('procurement_blueprints')} id in (${inList(blueprints)})`);
  }

  const bomItems = ids(rows, 'procurement_bom_items');
  if (bomItems.length) statement('procurement_bom_items', `${q('procurement_bom_items')} id in (${inList(bomItems)})`);

  const budgets = ids(rows, 'core_budgets');
  if (budgets.length) statement('core_budgets', `${q('core_budgets')} id in (${inList(budgets)})`);

  const costCenters = ids(rows, 'core_cost_centers');
  if (costCenters.length) statement('core_cost_centers', `${q('core_cost_centers')} id in (${inList(costCenters)})`);

  const warehouses = ids(rows, 'inventory_warehouses');
  const items = ids(rows, 'inventory_items');
  if (items.length || warehouses.length) {
    const clauses = [];
    if (items.length) clauses.push(`item_id in (${inList(items)})`);
    if (warehouses.length) clauses.push(`warehouse_id in (${inList(warehouses)})`);
    statement('inventory_movements', `${q('inventory_movements')} ${clauses.join(' or ')}`);
    if (items.length) statement('inventory_lots', `${q('inventory_lots')} item_id in (${inList(items)})`);
    if (warehouses.length) statement('inventory_adjustments', `${q('inventory_adjustments')} warehouse_id in (${inList(warehouses)})`);
  }
  if (items.length || warehouses.length) {
    const itemClauses = [];
    if (items.length) itemClauses.push(`id in (${inList(items)})`);
    if (warehouses.length) itemClauses.push(`warehouse_id in (${inList(warehouses)})`);
    statement('inventory_items', `${q('inventory_items')} ${itemClauses.join(' or ')}`);
  }
  if (warehouses.length) statement('inventory_warehouses', `${q('inventory_warehouses')} id in (${inList(warehouses)})`);

  const documents = ids(rows, 'documents');
  if (documents.length) {
    statement('document_versions', `${q('document_versions')} document_id in (${inList(documents)})`);
    statement('documents', `${q('documents')} id in (${inList(documents)})`);
  }

  const products = ids(rows, 'catalog_products');
  if (products.length) {
    statement('catalog_product_images', `${q('catalog_product_images')} product_id in (${inList(products)})`);
    statement('catalog_product_variants', `${q('catalog_product_variants')} product_id in (${inList(products)})`);
    statement('catalog_products', `${q('catalog_products')} id in (${inList(products)})`);
  }

  const categories = ids(rows, 'catalog_categories');
  if (categories.length) statement('catalog_categories', `${q('catalog_categories')} id in (${inList(categories)})`);

  const teams = ids(rows, 'iam_teams');
  if (teams.length) statement('iam_teams', `${q('iam_teams')} id in (${inList(teams)})`);

  const feedback = ids(rows, 'feedback_reports');
  if (feedback.length) statement('feedback_reports', `${q('feedback_reports')} id in (${inList(feedback)})`);

  const reports = ids(rows, 'chat_reports');
  if (reports.length) statement('chat_reports', `${q('chat_reports')} id in (${inList(reports)})`);

  const messages = ids(rows, 'chat_messages');
  if (messages.length) statement('chat_messages', `${q('chat_messages')} id in (${inList(messages)})`);

  const analytics = ids(rows, 'analytics_reports');
  if (analytics.length) statement('analytics_reports', `${q('analytics_reports')} id in (${inList(analytics)})`);

  const dashboards = ids(rows, 'analytics_dashboards');
  if (dashboards.length) statement('analytics_dashboards', `${q('analytics_dashboards')} id in (${inList(dashboards)})`);

  const checklists = ids(rows, 'compliance_checklists');
  if (checklists.length) statement('compliance_checklists', `${q('compliance_checklists')} id in (${inList(checklists)})`);

  const keys = ids(rows, 'api_keys');
  if (keys.length) statement('api_keys', `${q('api_keys')} id in (${inList(keys)})`);

  const connections = ids(rows, 'iam_organization_connections');
  if (connections.length) statement('iam_organization_connections', `${q('iam_organization_connections')} id in (${inList(connections)})`);

  const invoices = ids(rows, 'payment_invoices');
  if (invoices.length) {
    statement('payment_transactions', `${q('payment_transactions')} invoice_id in (${inList(invoices)})`);
    statement('payment_invoices', `${q('payment_invoices')} id in (${inList(invoices)})`);
  }

  const payments = ids(rows, 'payment_transactions');
  if (payments.length) statement('payment_transactions', `${q('payment_transactions')} id in (${inList(payments)})`);

  const terms = ids(rows, 'payment_payment_terms');
  if (terms.length) statement('payment_payment_terms', `${q('payment_payment_terms')} id in (${inList(terms)})`);

  const profileRows = [
    ['company_addresses', 'company_addresses'],
    ['company_contacts', 'company_contacts'],
    ['company_certifications', 'company_certifications'],
    ['product_specializations', 'product_specializations'],
    ['company_capabilities', 'company_capabilities'],
  ];
  for (const [key, table] of profileRows) {
    const list = ids(rows, key);
    if (list.length) statement(table, `${q(table)} id in (${inList(list)})`);
  }

  const savedSearches = ids(rows, 'geo_saved_searches');
  if (savedSearches.length) statement('geo_saved_searches', `${q('geo_saved_searches')} id in (${inList(savedSearches)})`);

  const geoEntities = ids(rows, 'geo_entities');
  if (geoEntities.length) statement('geo_entities', `${q('geo_entities')} id in (${inList(geoEntities)})`);

  const blacklists = ids(rows, 'procurement_supplier_blacklists');
  if (blacklists.length) statement('procurement_supplier_blacklists', `${q('procurement_supplier_blacklists')} id in (${inList(blacklists)})`);

  const plans = ids(rows, 'subscription_plans');
  if (plans.length) statement('subscription_plans', `${q('subscription_plans')} id in (${inList(plans)})`);

  lines.push('commit;');

  return { sql: lines.join('\n'), tables: [...used] };
}
