import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Purchase requisitions, order-to-cash sales orders with RMA returns, and
 * tenant-bound barcode labels. Additive only; never drops or retypes existing
 * objects. SQLite development databases are built from the entities directly.
 */
export class RequisitionSalesOrderBarcode20261216000000 implements MigrationInterface {
  name = 'RequisitionSalesOrderBarcode20261216000000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;

    // ---- Purchase requisitions ------------------------------------------------
    await runner.query(`CREATE TABLE IF NOT EXISTS purchase_requisitions (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      pr_number varchar(40) NOT NULL,
      title varchar(255) NOT NULL,
      description text,
      requester_id uuid,
      requester_name varchar(200),
      department varchar(100),
      priority varchar(20) NOT NULL DEFAULT 'normal',
      status varchar(20) NOT NULL DEFAULT 'draft',
      currency varchar(10) NOT NULL DEFAULT 'INR',
      estimated_total numeric(15,2) NOT NULL DEFAULT 0,
      needed_by date,
      suggested_supplier_id varchar(100),
      suggested_supplier_name varchar(300),
      purchase_order_id uuid,
      submitted_at timestamp,
      reviewed_by uuid,
      reviewed_at timestamp,
      review_note text,
      converted_at timestamp,
      converted_by uuid,
      notes text,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_requisition_status" CHECK (status IN ('draft','submitted','under_review','approved','rejected','converted','cancelled')),
      CONSTRAINT "CHK_requisition_priority" CHECK (priority IN ('low','normal','high','urgent')),
      CONSTRAINT "CHK_requisition_total" CHECK (estimated_total >= 0)
    )`);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_requisition_org_number" ON purchase_requisitions (organization_id, pr_number)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_requisition_org_status" ON purchase_requisitions (organization_id, status, created_at)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_requisition_org_requester" ON purchase_requisitions (organization_id, requester_id)`);

    await runner.query(`CREATE TABLE IF NOT EXISTS purchase_requisition_items (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      requisition_id uuid NOT NULL,
      description varchar(300) NOT NULL,
      sku varchar(100),
      quantity numeric(15,4) NOT NULL,
      unit varchar(30),
      estimated_unit_price numeric(15,2) NOT NULL DEFAULT 0,
      estimated_total numeric(15,2) NOT NULL DEFAULT 0,
      needed_by date,
      status varchar(20) NOT NULL DEFAULT 'pending',
      purchase_order_item_id uuid,
      notes text,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_requisition_item_status" CHECK (status IN ('pending','ordered','cancelled')),
      CONSTRAINT "CHK_requisition_item_qty" CHECK (quantity > 0),
      CONSTRAINT "CHK_requisition_item_price" CHECK (estimated_unit_price >= 0)
    )`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_requisition_item_parent" ON purchase_requisition_items (requisition_id)`);

    // ---- Sales orders ---------------------------------------------------------
    await runner.query(`CREATE TABLE IF NOT EXISTS sales_orders (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      so_number varchar(40) NOT NULL,
      customer_name varchar(300) NOT NULL,
      customer_id varchar(100),
      customer_email varchar(200),
      customer_phone varchar(30),
      status varchar(30) NOT NULL DEFAULT 'draft',
      currency varchar(10) NOT NULL DEFAULT 'INR',
      subtotal numeric(15,2) NOT NULL DEFAULT 0,
      discount_amount numeric(15,2) NOT NULL DEFAULT 0,
      tax_amount numeric(15,2) NOT NULL DEFAULT 0,
      shipping_amount numeric(15,2) NOT NULL DEFAULT 0,
      total_amount numeric(15,2) NOT NULL DEFAULT 0,
      payment_terms varchar(30) NOT NULL DEFAULT 'net_30',
      due_date timestamp,
      shipping_address jsonb,
      billing_address jsonb,
      expected_delivery_date date,
      confirmed_at timestamp,
      shipped_at timestamp,
      delivered_at timestamp,
      invoiced_at timestamp,
      invoice_number varchar(100),
      tracking_number varchar(100),
      carrier varchar(100),
      source varchar(30) NOT NULL DEFAULT 'manual',
      notes text,
      created_by uuid,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_sales_order_status" CHECK (status IN ('draft','confirmed','partially_shipped','shipped','delivered','invoiced','closed','cancelled','on_hold')),
      CONSTRAINT "CHK_sales_order_totals" CHECK (total_amount >= 0 AND subtotal >= 0)
    )`);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_sales_order_org_number" ON sales_orders (organization_id, so_number)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_sales_order_org_status" ON sales_orders (organization_id, status, created_at)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_sales_order_org_customer" ON sales_orders (organization_id, customer_name)`);

    await runner.query(`CREATE TABLE IF NOT EXISTS sales_order_items (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      sales_order_id uuid NOT NULL,
      product_id varchar(100),
      variant_id varchar(100),
      item_id uuid,
      sku varchar(100),
      description varchar(300) NOT NULL,
      quantity numeric(15,4) NOT NULL,
      unit_price numeric(15,2) NOT NULL DEFAULT 0,
      discount_percent numeric(5,2) NOT NULL DEFAULT 0,
      tax_percent numeric(5,2) NOT NULL DEFAULT 0,
      total_price numeric(15,2) NOT NULL DEFAULT 0,
      quantity_allocated numeric(15,4) NOT NULL DEFAULT 0,
      quantity_shipped numeric(15,4) NOT NULL DEFAULT 0,
      quantity_returned numeric(15,4) NOT NULL DEFAULT 0,
      status varchar(20) NOT NULL DEFAULT 'pending',
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_sales_order_item_status" CHECK (status IN ('pending','allocated','shipped','returned','cancelled')),
      CONSTRAINT "CHK_sales_order_item_qty" CHECK (quantity > 0),
      CONSTRAINT "CHK_sales_order_item_discount" CHECK (discount_percent >= 0 AND discount_percent <= 100),
      CONSTRAINT "CHK_sales_order_item_tax" CHECK (tax_percent >= 0 AND tax_percent <= 100)
    )`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_sales_order_item_parent" ON sales_order_items (sales_order_id)`);

    await runner.query(`CREATE TABLE IF NOT EXISTS sales_order_events (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      sales_order_id uuid NOT NULL,
      type varchar(60) NOT NULL,
      message text NOT NULL,
      actor_id uuid,
      actor_name varchar(200),
      metadata jsonb,
      created_at timestamp NOT NULL DEFAULT now()
    )`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_sales_order_event_parent" ON sales_order_events (sales_order_id, created_at)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_sales_order_event_org_type" ON sales_order_events (organization_id, type)`);

    // ---- Customer returns -----------------------------------------------------
    await runner.query(`CREATE TABLE IF NOT EXISTS sales_returns (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      return_number varchar(40) NOT NULL,
      sales_order_id uuid NOT NULL,
      customer_name varchar(300) NOT NULL,
      status varchar(30) NOT NULL DEFAULT 'requested',
      reason varchar(60) NOT NULL,
      refund_amount numeric(15,2) NOT NULL DEFAULT 0,
      refund_method varchar(30),
      requested_by uuid,
      approved_by uuid,
      approved_at timestamp,
      received_at timestamp,
      refunded_at timestamp,
      notes text,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_sales_return_status" CHECK (status IN ('requested','approved','rejected','received','refunded','closed','cancelled')),
      CONSTRAINT "CHK_sales_return_refund" CHECK (refund_amount >= 0)
    )`);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_sales_return_org_number" ON sales_returns (organization_id, return_number)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_sales_return_org_status" ON sales_returns (organization_id, status, created_at)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_sales_return_order" ON sales_returns (sales_order_id)`);

    await runner.query(`CREATE TABLE IF NOT EXISTS sales_return_items (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      return_id uuid NOT NULL,
      sales_order_item_id uuid NOT NULL,
      sku varchar(100),
      description varchar(300) NOT NULL,
      quantity numeric(15,4) NOT NULL,
      condition varchar(20) NOT NULL,
      restocked boolean NOT NULL DEFAULT false,
      created_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_sales_return_item_qty" CHECK (quantity > 0),
      CONSTRAINT "CHK_sales_return_condition" CHECK (condition IN ('resellable','quarantine','damaged','scrap'))
    )`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_sales_return_item_parent" ON sales_return_items (return_id)`);

    // ---- Barcode labels -------------------------------------------------------
    await runner.query(`CREATE TABLE IF NOT EXISTS barcode_labels (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      code varchar(80) NOT NULL,
      symbology varchar(20) NOT NULL DEFAULT 'code128',
      payload text NOT NULL,
      entity_type varchar(40) NOT NULL,
      entity_id varchar(100) NOT NULL,
      label_text varchar(300),
      copies integer NOT NULL DEFAULT 1,
      printed_count integer NOT NULL DEFAULT 0,
      created_by uuid,
      created_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_barcode_symbology" CHECK (symbology IN ('code128','ean13','qr','code39')),
      CONSTRAINT "CHK_barcode_entity_type" CHECK (entity_type IN ('product','variant','inventory_item','lot','serial','purchase_order','sales_order','shipment','requisition')),
      CONSTRAINT "CHK_barcode_copies" CHECK (copies >= 1 AND printed_count >= 0)
    )`);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_barcode_org_code" ON barcode_labels (organization_id, code)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_barcode_org_entity" ON barcode_labels (organization_id, entity_type, created_at)`);
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    for (const table of [
      'barcode_labels',
      'sales_return_items',
      'sales_returns',
      'sales_order_events',
      'sales_order_items',
      'sales_orders',
      'purchase_requisition_items',
      'purchase_requisitions',
    ]) {
      await runner.query(`DROP TABLE IF EXISTS ${table}`);
    }
  }
}
