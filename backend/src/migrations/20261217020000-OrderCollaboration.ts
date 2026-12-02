import { MigrationInterface, QueryRunner } from 'typeorm';

/** Supplier acknowledgement, ASN packages, dock appointments and event timeline. */
export class OrderCollaboration20261217020000 implements MigrationInterface {
  name = 'OrderCollaboration20261217020000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS order_acknowledgements (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        acknowledgement_number varchar(40) NOT NULL,
        purchase_order_id uuid NOT NULL,
        po_number varchar(80) NOT NULL DEFAULT '',
        supplier_id uuid NOT NULL,
        supplier_name varchar(240) NOT NULL DEFAULT '',
        status varchar(16) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','confirmed','rejected')),
        confirmed_date date,
        reconciliation jsonb NOT NULL DEFAULT '{}'::jsonb,
        reason text NOT NULL DEFAULT '',
        created_by uuid,
        confirmed_at timestamp without time zone,
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS UQ_ack_po ON order_acknowledgements (organization_id, purchase_order_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_ack_org_status ON order_acknowledgements (organization_id, status, created_at)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS acknowledgement_lines (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        acknowledgement_id uuid NOT NULL REFERENCES order_acknowledgements(id) ON DELETE CASCADE,
        po_line_id uuid,
        product_sku varchar(120) NOT NULL,
        product_name varchar(300) NOT NULL DEFAULT '',
        ordered_qty numeric(18,4) NOT NULL CHECK (ordered_qty > 0),
        confirmed_qty numeric(18,4) NOT NULL DEFAULT 0 CHECK (confirmed_qty >= 0),
        confirmed_date date,
        status varchar(20) NOT NULL DEFAULT 'pending'
          CHECK (status IN ('pending','confirmed','backordered','rejected')),
        notes text NOT NULL DEFAULT '',
        created_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_ack_line_ack ON acknowledgement_lines (organization_id, acknowledgement_id)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS advance_shipping_notices (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        asn_number varchar(40) NOT NULL,
        purchase_order_id uuid NOT NULL,
        acknowledgement_id uuid,
        supplier_name varchar(240) NOT NULL DEFAULT '',
        carrier_name varchar(120) NOT NULL DEFAULT '',
        tracking_number varchar(120) NOT NULL DEFAULT '',
        shipment_date date NOT NULL,
        estimated_arrival date,
        package_count integer NOT NULL DEFAULT 0,
        total_quantity numeric(18,4) NOT NULL DEFAULT 0,
        total_weight_kg numeric(18,4) NOT NULL DEFAULT 0,
        validation_issues jsonb NOT NULL DEFAULT '[]'::jsonb,
        status varchar(16) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','sent','received','cancelled')),
        notes text NOT NULL DEFAULT '',
        created_by uuid,
        sent_at timestamp without time zone,
        received_at timestamp without time zone,
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS UQ_asn_number ON advance_shipping_notices (organization_id, asn_number)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_asn_org_status ON advance_shipping_notices (organization_id, status, created_at)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_asn_po ON advance_shipping_notices (organization_id, purchase_order_id)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS asn_packages (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        asn_id uuid NOT NULL REFERENCES advance_shipping_notices(id) ON DELETE CASCADE,
        package_number varchar(80) NOT NULL,
        length_cm numeric(18,4) NOT NULL DEFAULT 0,
        width_cm numeric(18,4) NOT NULL DEFAULT 0,
        height_cm numeric(18,4) NOT NULL DEFAULT 0,
        weight_kg numeric(18,4) NOT NULL DEFAULT 0,
        quantity numeric(18,4) NOT NULL CHECK (quantity > 0),
        contents jsonb NOT NULL DEFAULT '[]'::jsonb,
        tracking_number varchar(120) NOT NULL DEFAULT '',
        created_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_asn_package_parent ON asn_packages (organization_id, asn_id)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS delivery_appointments (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        asn_id uuid NOT NULL REFERENCES advance_shipping_notices(id) ON DELETE CASCADE,
        site_code varchar(120) NOT NULL,
        dock_code varchar(80) NOT NULL,
        slot_start timestamp without time zone NOT NULL,
        slot_end timestamp without time zone NOT NULL,
        status varchar(16) NOT NULL DEFAULT 'requested'
          CHECK (status IN ('requested','confirmed','checked_in','completed','missed','cancelled')),
        punctuality_score numeric(5,2) NOT NULL DEFAULT 0,
        checked_in_at timestamp without time zone,
        notes text NOT NULL DEFAULT '',
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(`
      CREATE INDEX IF NOT EXISTS IDX_appointment_site_dock
        ON delivery_appointments (organization_id, site_code, dock_code, slot_start)
    `);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS order_collaboration_events (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        entity_type varchar(40) NOT NULL,
        entity_id uuid NOT NULL,
        event_type varchar(80) NOT NULL,
        summary varchar(500) NOT NULL DEFAULT '',
        actor_user_id uuid,
        created_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(`
      CREATE INDEX IF NOT EXISTS IDX_collab_event_entity
        ON order_collaboration_events (organization_id, entity_type, entity_id, created_at)
    `);
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    for (const table of [
      'order_collaboration_events',
      'delivery_appointments',
      'asn_packages',
      'advance_shipping_notices',
      'acknowledgement_lines',
      'order_acknowledgements',
    ]) {
      await runner.query(`DROP TABLE IF EXISTS ${table}`);
    }
  }
}
