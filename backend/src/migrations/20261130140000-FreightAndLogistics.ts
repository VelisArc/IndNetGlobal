import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Freight & Logistics — lane rate cards, multi-carrier rating, bookings and
 * carrier freight invoice reconciliation.
 */
export class FreightAndLogistics20261130140000 implements MigrationInterface {
  name = 'FreightAndLogistics20261130140000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;

    await runner.query(`CREATE TABLE IF NOT EXISTS freight_lanes (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      origin varchar(200) NOT NULL,
      destination varchar(200) NOT NULL,
      origin_state varchar(80),
      destination_state varchar(80),
      distance_km integer NOT NULL DEFAULT 0,
      mode varchar(20) NOT NULL DEFAULT 'road',
      carrier_name varchar(200) NOT NULL,
      carrier_code varchar(40),
      service_level varchar(20) NOT NULL DEFAULT 'standard',
      rate_basis varchar(20) NOT NULL DEFAULT 'per_kg',
      rate numeric(14,4) NOT NULL DEFAULT 0,
      min_charge numeric(14,2) NOT NULL DEFAULT 0,
      fuel_surcharge_pct numeric(6,2) NOT NULL DEFAULT 0,
      surcharge_type varchar(20) NOT NULL DEFAULT 'none',
      transit_days integer NOT NULL DEFAULT 1,
      is_active boolean NOT NULL DEFAULT true,
      notes text,
      version integer NOT NULL DEFAULT 1,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_freight_lane_mode" CHECK (mode IN ('road','rail','air','sea','courier')),
      CONSTRAINT "CHK_freight_lane_service_level" CHECK (service_level IN ('economy','standard','express','same_day')),
      CONSTRAINT "CHK_freight_lane_rate_basis" CHECK (rate_basis IN ('per_kg','per_cwt','per_cbm','per_km','flat')),
      CONSTRAINT "CHK_freight_lane_surcharge_type" CHECK (surcharge_type IN ('fuel','infrastructure','none')),
      CONSTRAINT "CHK_freight_lane_rate_positive" CHECK (rate > 0),
      CONSTRAINT "CHK_freight_lane_min_charge" CHECK (min_charge >= 0),
      CONSTRAINT "CHK_freight_lane_transit" CHECK (transit_days >= 0),
      CONSTRAINT "CHK_freight_lane_fuel_pct" CHECK (fuel_surcharge_pct >= 0 AND fuel_surcharge_pct <= 100)
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_freight_lane_org_lane" ON freight_lanes (organization_id, origin, destination, carrier_name)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_freight_lane_org_active" ON freight_lanes (organization_id, is_active, mode)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS freight_bookings (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      booking_number varchar(80) NOT NULL,
      lane_id uuid REFERENCES freight_lanes(id) ON DELETE SET NULL,
      shipment_id uuid,
      origin varchar(200) NOT NULL,
      destination varchar(200) NOT NULL,
      mode varchar(20) NOT NULL DEFAULT 'road',
      carrier_name varchar(200) NOT NULL,
      service_level varchar(20) NOT NULL DEFAULT 'standard',
      actual_weight_kg numeric(12,3) NOT NULL DEFAULT 0,
      chargeable_weight_kg numeric(12,3) NOT NULL DEFAULT 0,
      length_cm numeric(10,2) NOT NULL DEFAULT 0,
      width_cm numeric(10,2) NOT NULL DEFAULT 0,
      height_cm numeric(10,2) NOT NULL DEFAULT 0,
      pieces integer NOT NULL DEFAULT 1,
      volumetric_weight_kg numeric(12,3) NOT NULL DEFAULT 0,
      declared_value numeric(14,2) NOT NULL DEFAULT 0,
      freight_cost numeric(14,2) NOT NULL DEFAULT 0,
      fuel_surcharge numeric(14,2) NOT NULL DEFAULT 0,
      tax_rate numeric(6,2) NOT NULL DEFAULT 18,
      tax_amount numeric(14,2) NOT NULL DEFAULT 0,
      total_cost numeric(14,2) NOT NULL DEFAULT 0,
      status varchar(20) NOT NULL DEFAULT 'quote',
      vehicle_number varchar(40),
      lr_number varchar(80),
      booking_date date,
      expected_delivery date,
      delivered_at timestamp,
      notes text,
      created_by uuid,
      version integer NOT NULL DEFAULT 1,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_freight_booking_status" CHECK (status IN ('quote','booked','in_transit','delivered','cancelled')),
      CONSTRAINT "CHK_freight_booking_mode" CHECK (mode IN ('road','rail','air','sea','courier')),
      CONSTRAINT "CHK_freight_booking_service_level" CHECK (service_level IN ('economy','standard','express','same_day'))
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_freight_booking_number" ON freight_bookings (organization_id, booking_number)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_freight_booking_org_status" ON freight_bookings (organization_id, status, created_at DESC)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_freight_booking_org_lane" ON freight_bookings (organization_id, lane_id)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS freight_invoices (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      booking_id uuid REFERENCES freight_bookings(id) ON DELETE SET NULL,
      invoice_number varchar(80) NOT NULL,
      carrier_name varchar(200) NOT NULL,
      invoice_date date NOT NULL,
      due_date date,
      invoiced_amount numeric(14,2) NOT NULL DEFAULT 0,
      reconciled_amount numeric(14,2) NOT NULL DEFAULT 0,
      variance numeric(14,2) NOT NULL DEFAULT 0,
      status varchar(20) NOT NULL DEFAULT 'unreconciled',
      settled_at timestamp,
      notes text,
      version integer NOT NULL DEFAULT 1,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_freight_invoice_status" CHECK (status IN ('unreconciled','matched','variance','disputed','settled'))
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_freight_invoice_number" ON freight_invoices (organization_id, invoice_number)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_freight_invoice_org_status" ON freight_invoices (organization_id, status, created_at DESC)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_freight_invoice_org_booking" ON freight_invoices (organization_id, booking_id)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('DROP TABLE IF EXISTS freight_invoices');
    await runner.query('DROP TABLE IF EXISTS freight_bookings');
    await runner.query('DROP TABLE IF EXISTS freight_lanes');
  }
}