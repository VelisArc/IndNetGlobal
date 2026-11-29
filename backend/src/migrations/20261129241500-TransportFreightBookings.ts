import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Transport & Freight Bookings: carrier master, lane rate cards and
 * consignment bookings with status lifecycle and landed-cost linkage.
 * Table namespace is transport_* (the freight_* namespace belongs to the
 * freight/logistics workspace module).
 */
export class TransportFreightBookings20261129241500
  implements MigrationInterface
{
  name = 'TransportFreightBookings20261129241500';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;

    await runner.query(`CREATE TABLE IF NOT EXISTS transport_carriers (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      name varchar(200) NOT NULL,
      code varchar(20) NOT NULL DEFAULT '',
      gstin varchar(15) NOT NULL DEFAULT '',
      contact_name varchar(120) NOT NULL DEFAULT '',
      contact_phone varchar(20) NOT NULL DEFAULT '',
      contact_email varchar(150) NOT NULL DEFAULT '',
      modes text NOT NULL DEFAULT '[]',
      is_active boolean NOT NULL DEFAULT true,
      notes text NOT NULL DEFAULT '',
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now()
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_transport_carriers_org_active" ON transport_carriers (organization_id, is_active)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS transport_rate_cards (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      carrier_id uuid,
      origin_zone varchar(40) NOT NULL,
      dest_zone varchar(40) NOT NULL,
      vehicle_type varchar(20) NOT NULL,
      basis varchar(20) NOT NULL DEFAULT 'per_kg',
      rate numeric(12,2) NOT NULL DEFAULT 0,
      min_charge numeric(12,2) NOT NULL DEFAULT 0,
      fuel_surcharge_percent numeric(5,2) NOT NULL DEFAULT 8,
      docket_charge numeric(10,2) NOT NULL DEFAULT 60,
      transit_days integer NOT NULL DEFAULT 3,
      is_active boolean NOT NULL DEFAULT true,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_transport_card_vehicle" CHECK (vehicle_type IN ('tata_ace','pickup','tempo_14ft','truck_17ft','truck_22ft','truck_32ft','container_20ft','container_40ft','trailer_40ft')),
      CONSTRAINT "CHK_transport_card_basis" CHECK (basis IN ('per_trip','per_kg','per_quintal','per_km')),
      CONSTRAINT "CHK_transport_card_rate" CHECK (rate >= 0)
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_transport_rate_cards_lane" ON transport_rate_cards (organization_id, origin_zone, dest_zone, vehicle_type)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS transport_bookings (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      booking_number varchar(40) NOT NULL,
      lr_number varchar(30) NOT NULL DEFAULT '',
      carrier_id uuid,
      carrier_name varchar(200) NOT NULL DEFAULT '',
      vehicle_type varchar(20) NOT NULL,
      mode varchar(20) NOT NULL DEFAULT 'road',
      status varchar(24) NOT NULL DEFAULT 'booked',
      from_pincode varchar(15) NOT NULL,
      from_city varchar(120) NOT NULL DEFAULT '',
      from_state varchar(60) NOT NULL DEFAULT '',
      to_pincode varchar(15) NOT NULL,
      to_city varchar(120) NOT NULL DEFAULT '',
      to_state varchar(60) NOT NULL DEFAULT '',
      consignment_weight_kg numeric(12,2) NOT NULL,
      chargeable_weight_kg numeric(12,2) NOT NULL DEFAULT 0,
      declared_value numeric(15,2) NOT NULL DEFAULT 0,
      distance_km numeric(12,2) NOT NULL DEFAULT 0,
      transit_days integer NOT NULL DEFAULT 3,
      booking_date date NOT NULL,
      expected_delivery date,
      delivered_at timestamp,
      freight_subtotal numeric(15,2) NOT NULL DEFAULT 0,
      gst_amount numeric(15,2) NOT NULL DEFAULT 0,
      grand_total numeric(15,2) NOT NULL DEFAULT 0,
      reverse_charge boolean NOT NULL DEFAULT false,
      charge_breakdown text,
      vehicle_number varchar(20) NOT NULL DEFAULT '',
      driver_name varchar(120) NOT NULL DEFAULT '',
      driver_phone varchar(20) NOT NULL DEFAULT '',
      pod_document_url varchar(500) NOT NULL DEFAULT '',
      linked_inbound_plan_id uuid,
      linked_inbound_receipt_id uuid,
      linked_reference varchar(500) NOT NULL DEFAULT '',
      notes text NOT NULL DEFAULT '',
      status_note text NOT NULL DEFAULT '',
      version integer NOT NULL DEFAULT 1,
      created_by uuid,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_transport_booking_vehicle" CHECK (vehicle_type IN ('tata_ace','pickup','tempo_14ft','truck_17ft','truck_22ft','truck_32ft','container_20ft','container_40ft','trailer_40ft')),
      CONSTRAINT "CHK_transport_booking_status" CHECK (status IN ('booked','assigned','picked_up','in_transit','at_destination','delivered','cancelled')),
      CONSTRAINT "CHK_transport_booking_weight" CHECK (consignment_weight_kg > 0)
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_transport_booking_number" ON transport_bookings (organization_id, booking_number)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_transport_bookings_org_status" ON transport_bookings (organization_id, status, booking_date DESC)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`DROP TABLE IF EXISTS transport_bookings`);
    await runner.query(`DROP TABLE IF EXISTS transport_rate_cards`);
    await runner.query(`DROP TABLE IF EXISTS transport_carriers`);
  }
}