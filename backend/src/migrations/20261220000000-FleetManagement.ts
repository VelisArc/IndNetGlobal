import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Fleet & Vehicle Lifecycle Management.
 *
 * Tables:
 *   fleet_vehicles    - vehicle master, depreciation and operating baseline
 *   fleet_drivers     - driver roster
 *   fleet_trips       - trips that consume distance and fuel
 *   fleet_maintenance - scheduled and completed maintenance
 *   fleet_events      - append-only lifecycle timeline
 */
export class FleetManagement20261220000000 implements MigrationInterface {
  name = 'FleetManagement20261220000000';

  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS fleet_vehicles (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        code VARCHAR(40) NOT NULL,
        name VARCHAR(120) NOT NULL,
        registration_number VARCHAR(60) NOT NULL,
        vin VARCHAR(40),
        vehicle_type VARCHAR(40) NOT NULL DEFAULT 'truck',
        fuel_type VARCHAR(20) NOT NULL DEFAULT 'diesel'
          CHECK (fuel_type IN ('diesel','petrol','cng','electric','hybrid')),
        acquisition_cost NUMERIC(16,2) NOT NULL DEFAULT 0 CHECK (acquisition_cost >= 0),
        acquisition_date DATE NOT NULL,
        salvage_value NUMERIC(16,2) NOT NULL DEFAULT 0 CHECK (salvage_value >= 0),
        useful_life_months INTEGER NOT NULL DEFAULT 60 CHECK (useful_life_months >= 1),
        depreciation_method VARCHAR(24) NOT NULL DEFAULT 'straight_line'
          CHECK (depreciation_method IN ('straight_line','declining_balance')),
        declining_rate_pct NUMERIC(7,4) NOT NULL DEFAULT 0 CHECK (declining_rate_pct >= 0),
        odometer_km NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (odometer_km >= 0),
        avg_monthly_km NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (avg_monthly_km >= 0),
        service_interval_km NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (service_interval_km >= 0),
        currency VARCHAR(10) NOT NULL DEFAULT 'INR',
        status VARCHAR(20) NOT NULL DEFAULT 'active'
          CHECK (status IN ('active','idle','maintenance','retired')),
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_fleet_vehicle_code UNIQUE (organization_id, code)
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_fleet_vehicle_org ON fleet_vehicles(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_fleet_vehicle_status ON fleet_vehicles(organization_id, status)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS fleet_drivers (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        code VARCHAR(40) NOT NULL,
        name VARCHAR(160) NOT NULL,
        license_number VARCHAR(80) NOT NULL,
        phone VARCHAR(40),
        status VARCHAR(20) NOT NULL DEFAULT 'active'
          CHECK (status IN ('active','inactive')),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_fleet_driver_code UNIQUE (organization_id, code)
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_fleet_driver_org ON fleet_drivers(organization_id)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS fleet_trips (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        vehicle_id UUID NOT NULL REFERENCES fleet_vehicles(id) ON DELETE CASCADE,
        driver_id UUID REFERENCES fleet_drivers(id) ON DELETE SET NULL,
        start_date DATE NOT NULL,
        end_date DATE,
        distance_km NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (distance_km >= 0),
        fuel_liters NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (fuel_liters >= 0),
        fuel_cost NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (fuel_cost >= 0),
        status VARCHAR(20) NOT NULL DEFAULT 'planned'
          CHECK (status IN ('planned','in_progress','completed','cancelled')),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_fleet_trip_org ON fleet_trips(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_fleet_trip_vehicle ON fleet_trips(organization_id, vehicle_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_fleet_trip_status ON fleet_trips(organization_id, status)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS fleet_maintenance (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        vehicle_id UUID NOT NULL REFERENCES fleet_vehicles(id) ON DELETE CASCADE,
        description VARCHAR(120) NOT NULL,
        due_date DATE NOT NULL,
        due_odometer_km NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (due_odometer_km >= 0),
        cost NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (cost >= 0),
        status VARCHAR(20) NOT NULL DEFAULT 'scheduled'
          CHECK (status IN ('scheduled','in_progress','completed','skipped')),
        completed_date DATE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_fleet_maint_org ON fleet_maintenance(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_fleet_maint_vehicle ON fleet_maintenance(organization_id, vehicle_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_fleet_maint_status ON fleet_maintenance(organization_id, status)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS fleet_events (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        vehicle_id UUID,
        action VARCHAR(80) NOT NULL,
        detail TEXT,
        actor_id VARCHAR(100),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_fleet_event_org ON fleet_events(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_fleet_event_vehicle ON fleet_events(organization_id, vehicle_id)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(`DROP TABLE IF EXISTS fleet_events`);
    await runner.query(`DROP TABLE IF EXISTS fleet_maintenance`);
    await runner.query(`DROP TABLE IF EXISTS fleet_trips`);
    await runner.query(`DROP TABLE IF EXISTS fleet_drivers`);
    await runner.query(`DROP TABLE IF EXISTS fleet_vehicles`);
  }
}