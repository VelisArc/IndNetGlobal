import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Warehouse Execution System: locations, slotting rules, waves, pick/pack
 * tasks, putaway, cycle counts, dock appointments and the location stock
 * ledger. Additive and reversible; PostgreSQL only, with SQLite parity
 * provided by TypeORM synchronisation in development.
 */
export class WarehouseExecution20261209000000 implements MigrationInterface {
  name = 'WarehouseExecution20261209000000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS wms_locations (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        warehouse_id UUID,
        zone VARCHAR(20) NOT NULL,
        aisle VARCHAR(20) NOT NULL,
        bay VARCHAR(20) NOT NULL,
        level VARCHAR(20) NOT NULL DEFAULT '1',
        barcode VARCHAR(100) NOT NULL,
        location_type VARCHAR(20) NOT NULL DEFAULT 'storage'
          CHECK (location_type IN ('storage','pick','staging','dock','returns','quarantine')),
        velocity_class VARCHAR(10) NOT NULL DEFAULT 'medium'
          CHECK (velocity_class IN ('fast','medium','slow')),
        status VARCHAR(12) NOT NULL DEFAULT 'active'
          CHECK (status IN ('active','blocked','disabled')),
        max_weight_kg NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (max_weight_kg >= 0),
        max_volume_m3 NUMERIC(12,3) NOT NULL DEFAULT 0 CHECK (max_volume_m3 >= 0),
        pick_sequence INT NOT NULL DEFAULT 0,
        notes TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_wms_location_barcode" ON wms_locations (organization_id, barcode)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_wms_location_org_warehouse" ON wms_locations (organization_id, warehouse_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_wms_location_org_status" ON wms_locations (organization_id, status)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS wms_slotting_rules (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        name VARCHAR(160) NOT NULL,
        category VARCHAR(120) NOT NULL DEFAULT '*',
        velocity_class VARCHAR(10) NOT NULL DEFAULT 'medium'
          CHECK (velocity_class IN ('fast','medium','slow')),
        preferred_zone VARCHAR(20) NOT NULL DEFAULT 'A',
        max_weight_kg NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (max_weight_kg >= 0),
        max_volume_m3 NUMERIC(12,3) NOT NULL DEFAULT 0 CHECK (max_volume_m3 >= 0),
        priority INT NOT NULL DEFAULT 100,
        is_active BOOLEAN NOT NULL DEFAULT true,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_wms_slotting_org_priority" ON wms_slotting_rules (organization_id, priority)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS wms_waves (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        wave_number VARCHAR(60) NOT NULL,
        warehouse_id UUID,
        priority VARCHAR(10) NOT NULL DEFAULT 'normal'
          CHECK (priority IN ('low','normal','high','urgent')),
        status VARCHAR(12) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','released','picking','completed','cancelled')),
        order_refs JSONB NOT NULL DEFAULT '[]'::jsonb,
        total_lines INT NOT NULL DEFAULT 0 CHECK (total_lines >= 0),
        total_units NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (total_units >= 0),
        picked_lines INT NOT NULL DEFAULT 0 CHECK (picked_lines >= 0),
        short_lines INT NOT NULL DEFAULT 0 CHECK (short_lines >= 0),
        assigned_pickers JSONB NOT NULL DEFAULT '[]'::jsonb,
        released_at TIMESTAMPTZ,
        completed_at TIMESTAMPTZ,
        notes TEXT NOT NULL DEFAULT '',
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_wms_wave_number" ON wms_waves (organization_id, wave_number)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_wms_wave_org_status" ON wms_waves (organization_id, status, created_at)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS wms_pick_tasks (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        wave_id UUID NOT NULL,
        task_number VARCHAR(60) NOT NULL,
        location_id UUID NOT NULL,
        location_code VARCHAR(100) NOT NULL,
        sku VARCHAR(100) NOT NULL,
        product_name VARCHAR(240) NOT NULL DEFAULT '',
        quantity NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (quantity >= 0),
        picked_quantity NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (picked_quantity >= 0),
        sequence INT NOT NULL DEFAULT 0,
        aisle VARCHAR(20) NOT NULL DEFAULT '0',
        bay VARCHAR(20) NOT NULL DEFAULT '0',
        level VARCHAR(20) NOT NULL DEFAULT '1',
        status VARCHAR(12) NOT NULL DEFAULT 'pending'
          CHECK (status IN ('pending','assigned','picked','short','skipped','cancelled')),
        assigned_to VARCHAR(160) NOT NULL DEFAULT '',
        picked_at TIMESTAMPTZ,
        notes TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_wms_pick_number" ON wms_pick_tasks (organization_id, task_number)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_wms_pick_org_wave" ON wms_pick_tasks (organization_id, wave_id, sequence)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_wms_pick_org_status" ON wms_pick_tasks (organization_id, status)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS wms_pack_tasks (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        wave_id UUID,
        pack_number VARCHAR(60) NOT NULL,
        order_ref VARCHAR(160) NOT NULL DEFAULT '',
        items JSONB NOT NULL DEFAULT '[]'::jsonb,
        carton_count INT NOT NULL DEFAULT 1 CHECK (carton_count > 0),
        gross_weight_kg NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (gross_weight_kg >= 0),
        status VARCHAR(12) NOT NULL DEFAULT 'pending'
          CHECK (status IN ('pending','packed','shipped','cancelled')),
        packed_by VARCHAR(160) NOT NULL DEFAULT '',
        packed_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_wms_pack_number" ON wms_pack_tasks (organization_id, pack_number)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_wms_pack_org_wave" ON wms_pack_tasks (organization_id, wave_id)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS wms_putaway_tasks (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        putaway_number VARCHAR(60) NOT NULL,
        warehouse_id UUID,
        inbound_ref VARCHAR(160) NOT NULL DEFAULT '',
        sku VARCHAR(100) NOT NULL,
        quantity NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (quantity >= 0),
        source_location VARCHAR(100) NOT NULL DEFAULT '',
        suggested_location_id UUID,
        suggested_location_code VARCHAR(100) NOT NULL DEFAULT '',
        actual_location_id UUID,
        status VARCHAR(12) NOT NULL DEFAULT 'pending'
          CHECK (status IN ('pending','assigned','completed','cancelled')),
        assigned_to VARCHAR(160) NOT NULL DEFAULT '',
        completed_at TIMESTAMPTZ,
        notes TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_wms_putaway_number" ON wms_putaway_tasks (organization_id, putaway_number)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_wms_putaway_org_status" ON wms_putaway_tasks (organization_id, status)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS wms_cycle_counts (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        count_number VARCHAR(60) NOT NULL,
        warehouse_id UUID,
        location_id UUID NOT NULL,
        location_code VARCHAR(100) NOT NULL,
        sku VARCHAR(100) NOT NULL DEFAULT '',
        expected_quantity NUMERIC(14,2) NOT NULL DEFAULT 0,
        counted_quantity NUMERIC(14,2) NOT NULL DEFAULT 0,
        variance NUMERIC(14,2) NOT NULL DEFAULT 0,
        blind BOOLEAN NOT NULL DEFAULT false,
        status VARCHAR(14) NOT NULL DEFAULT 'scheduled'
          CHECK (status IN ('scheduled','in_progress','reconciled','skipped')),
        assigned_to VARCHAR(160) NOT NULL DEFAULT '',
        counted_at TIMESTAMPTZ,
        reconciled_at TIMESTAMPTZ,
        notes TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_wms_count_number" ON wms_cycle_counts (organization_id, count_number)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_wms_count_org_status" ON wms_cycle_counts (organization_id, status, created_at)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS wms_dock_appointments (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        appointment_number VARCHAR(60) NOT NULL,
        warehouse_id UUID,
        dock_code VARCHAR(40) NOT NULL,
        direction VARCHAR(10) NOT NULL DEFAULT 'inbound'
          CHECK (direction IN ('inbound','outbound')),
        carrier_name VARCHAR(160) NOT NULL DEFAULT '',
        vehicle_number VARCHAR(60) NOT NULL DEFAULT '',
        driver_name VARCHAR(160) NOT NULL DEFAULT '',
        scheduled_start TIMESTAMPTZ NOT NULL,
        scheduled_end TIMESTAMPTZ NOT NULL,
        status VARCHAR(14) NOT NULL DEFAULT 'scheduled'
          CHECK (status IN ('scheduled','checked_in','loading','completed','cancelled','no_show')),
        notes TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT CHK_wms_appointment_window CHECK (scheduled_end > scheduled_start)
      )
    `);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_wms_appointment_number" ON wms_dock_appointments (organization_id, appointment_number)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_wms_appointment_org_start" ON wms_dock_appointments (organization_id, scheduled_start)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_wms_appointment_dock_window" ON wms_dock_appointments (organization_id, dock_code, scheduled_start, scheduled_end)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS wms_location_stock (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        location_id UUID NOT NULL,
        location_code VARCHAR(100) NOT NULL,
        sku VARCHAR(100) NOT NULL,
        lot_number VARCHAR(100) NOT NULL DEFAULT 'DEFAULT',
        quantity NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (quantity >= 0),
        reserved NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (reserved >= 0),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_wms_location_stock" ON wms_location_stock (organization_id, location_id, sku, lot_number)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_wms_stock_org_sku" ON wms_location_stock (organization_id, sku)`);
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('DROP TABLE IF EXISTS wms_location_stock');
    await runner.query('DROP TABLE IF EXISTS wms_dock_appointments');
    await runner.query('DROP TABLE IF EXISTS wms_cycle_counts');
    await runner.query('DROP TABLE IF EXISTS wms_putaway_tasks');
    await runner.query('DROP TABLE IF EXISTS wms_pack_tasks');
    await runner.query('DROP TABLE IF EXISTS wms_pick_tasks');
    await runner.query('DROP TABLE IF EXISTS wms_waves');
    await runner.query('DROP TABLE IF EXISTS wms_slotting_rules');
    await runner.query('DROP TABLE IF EXISTS wms_locations');
  }
}
