import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Yard & Dock Scheduling Management.
 *
 * Tables:
 *   yd_doors        - physical dock doors at a warehouse
 *   yd_appointments - carrier slot reservations against a door
 *   yd_spots        - yard parking/staging locations
 *   yd_check_ins    - trailer arrivals, dwell and departures
 *   yd_moves        - jockey tasks moving trailers between spots
 *   yd_detentions   - free-time overrun charges against a carrier
 */
export class YardDock20261231060000 implements MigrationInterface {
  name = 'YardDock20261231060000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS yd_doors (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        warehouse_id UUID NOT NULL,
        code VARCHAR(40) NOT NULL,
        name VARCHAR(200) NOT NULL DEFAULT '',
        door_type VARCHAR(16) NOT NULL DEFAULT 'dock_leveler'
          CHECK (door_type IN ('dock_leveler','drive_in','rail','cross_dock','bulk')),
        status VARCHAR(16) NOT NULL DEFAULT 'available'
          CHECK (status IN ('available','occupied','maintenance','blocked')),
        supports_cold_chain BOOLEAN NOT NULL DEFAULT FALSE,
        max_trailer_length_ft INTEGER NOT NULL DEFAULT 0 CHECK (max_trailer_length_ft >= 0),
        temperature_zone VARCHAR(40) NOT NULL DEFAULT '',
        trailer_no VARCHAR(60) NOT NULL DEFAULT '',
        notes TEXT NOT NULL DEFAULT '',
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_yd_door_code UNIQUE (organization_id, code)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_yd_door_org ON yd_doors(organization_id)`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_yd_door_org_status ON yd_doors(organization_id, status, created_at)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_yd_door_org_warehouse ON yd_doors(organization_id, warehouse_id, status)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS yd_appointments (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        appointment_number VARCHAR(40) NOT NULL,
        warehouse_id UUID NOT NULL,
        door_id UUID REFERENCES yd_doors(id) ON DELETE CASCADE,
        carrier VARCHAR(160) NOT NULL DEFAULT '',
        carrier_code VARCHAR(60) NOT NULL DEFAULT '',
        direction VARCHAR(12) NOT NULL DEFAULT 'inbound'
          CHECK (direction IN ('inbound','outbound')),
        bol_number VARCHAR(60) NOT NULL DEFAULT '',
        po_number VARCHAR(60) NOT NULL DEFAULT '',
        asn_number VARCHAR(60) NOT NULL DEFAULT '',
        so_number VARCHAR(60) NOT NULL DEFAULT '',
        trailer_no VARCHAR(60) NOT NULL DEFAULT '',
        driver_name VARCHAR(160) NOT NULL DEFAULT '',
        driver_phone VARCHAR(40) NOT NULL DEFAULT '',
        window_start TIMESTAMPTZ NOT NULL,
        window_end TIMESTAMPTZ NOT NULL,
        priority VARCHAR(10) NOT NULL DEFAULT 'medium'
          CHECK (priority IN ('low','medium','high','critical')),
        status VARCHAR(16) NOT NULL DEFAULT 'requested'
          CHECK (status IN ('requested','confirmed','checked_in','at_door','completed','no_show','cancelled','rescheduled')),
        confirmed_at TIMESTAMPTZ,
        arrived_at TIMESTAMPTZ,
        departed_at TIMESTAMPTZ,
        reschedule_count INTEGER NOT NULL DEFAULT 0 CHECK (reschedule_count >= 0),
        rescheduled_from_id UUID REFERENCES yd_appointments(id) ON DELETE SET NULL,
        notes TEXT NOT NULL DEFAULT '',
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_yd_appointment_number UNIQUE (organization_id, appointment_number),
        CONSTRAINT "CHK_yd_appointment_window" CHECK (window_end > window_start)
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_yd_appointment_org ON yd_appointments(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_yd_appointment_org_status ON yd_appointments(organization_id, status, created_at)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_yd_appointment_org_door ON yd_appointments(organization_id, door_id, window_start)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_yd_appointment_org_window ON yd_appointments(organization_id, window_start, window_end)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_yd_appointment_org_carrier ON yd_appointments(organization_id, carrier)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS yd_spots (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        warehouse_id UUID NOT NULL,
        code VARCHAR(60) NOT NULL,
        zone VARCHAR(60) NOT NULL DEFAULT '',
        spot_type VARCHAR(16) NOT NULL DEFAULT 'trailer'
          CHECK (spot_type IN ('trailer','chassis','docked','stage','overflow')),
        status VARCHAR(16) NOT NULL DEFAULT 'empty'
          CHECK (status IN ('empty','occupied','reserved','blocked','maintenance')),
        trailer_no VARCHAR(60) NOT NULL DEFAULT '',
        asset_ref VARCHAR(120) NOT NULL DEFAULT '',
        temperature_zone VARCHAR(40) NOT NULL DEFAULT '',
        supports_cold_chain BOOLEAN NOT NULL DEFAULT FALSE,
        max_trailer_length_ft INTEGER NOT NULL DEFAULT 0 CHECK (max_trailer_length_ft >= 0),
        occupied_since TIMESTAMPTZ,
        notes TEXT NOT NULL DEFAULT '',
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_yd_spot_code UNIQUE (organization_id, code)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_yd_spot_org ON yd_spots(organization_id)`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_yd_spot_org_status ON yd_spots(organization_id, status, created_at)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_yd_spot_org_zone ON yd_spots(organization_id, warehouse_id, zone)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS yd_check_ins (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        check_in_number VARCHAR(40) NOT NULL,
        warehouse_id UUID NOT NULL,
        appointment_id UUID REFERENCES yd_appointments(id) ON DELETE SET NULL,
        trailer_no VARCHAR(60) NOT NULL DEFAULT '',
        chassis_no VARCHAR(60) NOT NULL DEFAULT '',
        seal_no VARCHAR(60) NOT NULL DEFAULT '',
        driver_name VARCHAR(160) NOT NULL DEFAULT '',
        driver_phone VARCHAR(40) NOT NULL DEFAULT '',
        carrier VARCHAR(160) NOT NULL DEFAULT '',
        direction VARCHAR(12) NOT NULL DEFAULT 'inbound'
          CHECK (direction IN ('inbound','outbound')),
        check_in_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        check_out_at TIMESTAMPTZ,
        assigned_spot_id UUID REFERENCES yd_spots(id) ON DELETE SET NULL,
        status VARCHAR(16) NOT NULL DEFAULT 'waiting'
          CHECK (status IN ('checked_in','moved','at_door','loading','unloading','departed','rejected','waiting')),
        dwell_minutes INTEGER NOT NULL DEFAULT 0 CHECK (dwell_minutes >= 0),
        detention_flag BOOLEAN NOT NULL DEFAULT FALSE,
        temperature_zone VARCHAR(40) NOT NULL DEFAULT '',
        supports_cold_chain BOOLEAN NOT NULL DEFAULT FALSE,
        notes TEXT NOT NULL DEFAULT '',
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_yd_check_in_number UNIQUE (organization_id, check_in_number)
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_yd_check_in_org ON yd_check_ins(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_yd_check_in_org_status ON yd_check_ins(organization_id, status, created_at)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_yd_check_in_org_appointment ON yd_check_ins(organization_id, appointment_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_yd_check_in_org_spot ON yd_check_ins(organization_id, assigned_spot_id, status)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_yd_check_in_org_trailer ON yd_check_ins(organization_id, trailer_no)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS yd_moves (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        move_number VARCHAR(40) NOT NULL,
        warehouse_id UUID NOT NULL,
        check_in_id UUID REFERENCES yd_check_ins(id) ON DELETE CASCADE,
        trailer_no VARCHAR(60) NOT NULL DEFAULT '',
        from_spot_id UUID REFERENCES yd_spots(id) ON DELETE SET NULL,
        to_spot_id UUID REFERENCES yd_spots(id) ON DELETE SET NULL,
        from_spot_code VARCHAR(60) NOT NULL DEFAULT '',
        to_spot_code VARCHAR(60) NOT NULL DEFAULT '',
        move_type VARCHAR(16) NOT NULL DEFAULT 'spot_to_spot'
          CHECK (move_type IN ('spot_to_spot','drop','hook','live_load')),
        status VARCHAR(16) NOT NULL DEFAULT 'queued'
          CHECK (status IN ('queued','assigned','in_progress','completed','cancelled')),
        assigned_to UUID,
        assigned_name VARCHAR(160) NOT NULL DEFAULT '',
        reason TEXT NOT NULL DEFAULT '',
        requested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        assigned_at TIMESTAMPTZ,
        completed_at TIMESTAMPTZ,
        dwell_avoided_minutes INTEGER NOT NULL DEFAULT 0 CHECK (dwell_avoided_minutes >= 0),
        notes TEXT NOT NULL DEFAULT '',
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_yd_move_number UNIQUE (organization_id, move_number)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_yd_move_org ON yd_moves(organization_id)`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_yd_move_org_status ON yd_moves(organization_id, status, created_at)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_yd_move_org_check_in ON yd_moves(organization_id, check_in_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_yd_move_org_assigned ON yd_moves(organization_id, assigned_to, status)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS yd_detentions (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        detention_number VARCHAR(40) NOT NULL,
        warehouse_id UUID NOT NULL,
        carrier VARCHAR(160) NOT NULL DEFAULT '',
        trailer_no VARCHAR(60) NOT NULL DEFAULT '',
        container_no VARCHAR(60) NOT NULL DEFAULT '',
        bol_number VARCHAR(60) NOT NULL DEFAULT '',
        free_time_hours NUMERIC(8,2) NOT NULL DEFAULT 0 CHECK (free_time_hours >= 0),
        started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        ended_at TIMESTAMPTZ,
        billable_hours NUMERIC(8,2) NOT NULL DEFAULT 0 CHECK (billable_hours >= 0),
        minimum_hours NUMERIC(8,2) NOT NULL DEFAULT 0 CHECK (minimum_hours >= 0),
        rate NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (rate >= 0),
        currency VARCHAR(3) NOT NULL DEFAULT 'INR',
        amount NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (amount >= 0),
        status VARCHAR(16) NOT NULL DEFAULT 'pending'
          CHECK (status IN ('pending','approved','invoiced','waived','disputed','paid')),
        waiver_reason TEXT NOT NULL DEFAULT '',
        decided_by UUID,
        decided_at TIMESTAMPTZ,
        notes TEXT NOT NULL DEFAULT '',
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_yd_detention_number UNIQUE (organization_id, detention_number)
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_yd_detention_org ON yd_detentions(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_yd_detention_org_status ON yd_detentions(organization_id, status, created_at)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_yd_detention_org_trailer ON yd_detentions(organization_id, trailer_no)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_yd_detention_org_carrier ON yd_detentions(organization_id, carrier)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`DROP TABLE IF EXISTS yd_detentions`);
    await runner.query(`DROP TABLE IF EXISTS yd_moves`);
    await runner.query(`DROP TABLE IF EXISTS yd_check_ins`);
    await runner.query(`DROP TABLE IF EXISTS yd_spots`);
    await runner.query(`DROP TABLE IF EXISTS yd_appointments`);
    await runner.query(`DROP TABLE IF EXISTS yd_doors`);
  }
}