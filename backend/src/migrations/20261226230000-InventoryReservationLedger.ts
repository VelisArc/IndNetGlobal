import { MigrationInterface, QueryRunner } from 'typeorm';

export class InventoryReservationLedger20261226230000 implements MigrationInterface {
  name = 'InventoryReservationLedger20261226230000';
  async up(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE TABLE IF NOT EXISTS inventory_reservations (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      item_id uuid NOT NULL REFERENCES inventory_items(id) ON DELETE RESTRICT,
      reference_type varchar(50) NOT NULL, reference varchar(200) NOT NULL,
      quantity numeric(12,4) NOT NULL, released_quantity numeric(12,4) NOT NULL DEFAULT 0,
      origin varchar(20) NOT NULL DEFAULT 'managed', created_by varchar NULL,
      created_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_inventory_reservation_quantity" CHECK (quantity > 0 AND released_quantity >= 0 AND released_quantity <= quantity)
    )`);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_inventory_reservation_reference"
      ON inventory_reservations (item_id, reference_type, reference)`);
    await runner.query(`CREATE TABLE IF NOT EXISTS inventory_reservation_releases (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      reservation_id uuid NOT NULL REFERENCES inventory_reservations(id) ON DELETE RESTRICT,
      request_id uuid NOT NULL, quantity numeric(12,4) NOT NULL, created_by varchar NULL,
      created_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_inventory_reservation_release_quantity" CHECK (quantity > 0)
    )`);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_inventory_reservation_release_request"
      ON inventory_reservation_releases (reservation_id, request_id)`);
    await runner.query(`CREATE TABLE IF NOT EXISTS inventory_transfers (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(), organization_id varchar NOT NULL,
      reference varchar(100) NOT NULL, request_id uuid NULL, payload_hash varchar(64) NOT NULL,
      from_warehouse_id uuid NOT NULL REFERENCES inventory_warehouses(id) ON DELETE RESTRICT,
      to_warehouse_id uuid NOT NULL REFERENCES inventory_warehouses(id) ON DELETE RESTRICT,
      expected_arrival varchar(40) NULL, carrier varchar(100) NULL, tracking_number varchar(200) NULL,
      notes text NULL, created_by varchar NULL, created_at timestamp NOT NULL DEFAULT now()
    )`);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_inventory_transfer_reference" ON inventory_transfers (reference)`);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_inventory_transfer_request" ON inventory_transfers (organization_id, request_id)`);
    // Protect managed reservations from older application writers during rolling deploys.
    await runner.query(`CREATE OR REPLACE FUNCTION guard_inventory_reservation_balance() RETURNS trigger AS $$
      DECLARE allocated numeric;
      BEGIN
        SELECT COALESCE(SUM(quantity - released_quantity), 0) INTO allocated
          FROM inventory_reservations WHERE item_id = NEW.id;
        IF NEW.quantity_reserved < allocated OR NEW.quantity_on_hand < NEW.quantity_reserved
          OR (NOT NEW.is_active AND NEW.quantity_reserved > 0) THEN
          RAISE EXCEPTION 'Inventory balance conflicts with reservations' USING ERRCODE = '23514';
        END IF;
        RETURN NEW;
      END; $$ LANGUAGE plpgsql`);
    await runner.query(`DROP TRIGGER IF EXISTS inventory_reservation_balance_guard ON inventory_items`);
    await runner.query(`CREATE TRIGGER inventory_reservation_balance_guard
      BEFORE UPDATE OF quantity_reserved, quantity_on_hand, is_active ON inventory_items
      FOR EACH ROW EXECUTE FUNCTION guard_inventory_reservation_balance()`);
  }
  async down(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('DROP TRIGGER IF EXISTS inventory_reservation_balance_guard ON inventory_items');
    await runner.query('DROP FUNCTION IF EXISTS guard_inventory_reservation_balance()');
    await runner.query('DROP TABLE IF EXISTS inventory_transfers');
    await runner.query('DROP TABLE IF EXISTS inventory_reservation_releases');
    await runner.query('DROP TABLE IF EXISTS inventory_reservations');
  }
}
