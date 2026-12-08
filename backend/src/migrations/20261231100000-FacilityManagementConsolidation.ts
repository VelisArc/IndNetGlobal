import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Facility management consolidation.
 *
 * The facility domain shipped two mutually incompatible definitions during the
 * December 2026 expansion cycle:
 *
 *   legacy  : `facilities`, `facility_spaces`, `facility_work_orders`
 *             (`wo_type`, `space_id`, `estimated_cost`), `facility_assets`
 *             (`asset_code`, `asset_name`, `asset_type`) ...
 *   service : `facility_facilities`, `facility_rooms`, `facility_desks`,
 *             `facility_visitors`, plus a different `facility_work_orders`
 *             and `facility_assets`.
 *
 * Both wrote to the same table names, and the second used
 * `CREATE TABLE IF NOT EXISTS`, so on any database where the first had
 * already run the second was silently skipped. The TypeORM entity metadata
 * then pointed at columns that were never created, so every read or write on
 * those tables failed at runtime.
 *
 * This migration establishes one canonical schema, preserves the ids and rows
 * of the legacy tables (renamed to `*_legacy_superseded`) so nothing is
 * destroyed, and rolls everything back in reverse order.
 *
 * Canonical tables:
 *   facility_facilities             - physical sites/buildings
 *   facility_rooms                  - bookable spaces within a facility
 *   facility_desks                  - workstations within a room
 *   facility_visitors               - visitor registration & check-in/out
 *   facility_room_bookings          - confirmed room reservations
 *   facility_work_orders            - maintenance/service work orders
 *   facility_assets                 - physical assets located in a facility
 *   facility_spaces                 - operational zones/bays within a facility
 *   facility_preventive_maintenance - PM schedules per asset
 *   facility_vendors                - external service vendors
 */
export class FacilityManagementConsolidation20261231100000
  implements MigrationInterface
{
  name = 'FacilityManagementConsolidation20261231100000';

  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    /* ------------------------------------------------------------------
     * 1. Park the legacy tables so their data survives the consolidation.
     * ---------------------------------------------------------------- */
    await runner.query(`ALTER TABLE IF EXISTS facilities RENAME TO facilities_legacy_superseded`);
    await runner.query(
      `ALTER TABLE IF EXISTS facility_work_orders RENAME TO facility_work_orders_legacy_superseded`,
    );
    await runner.query(
      `ALTER TABLE IF EXISTS facility_assets RENAME TO facility_assets_legacy_superseded`,
    );
    await runner.query(
      `ALTER TABLE IF EXISTS facility_spaces RENAME TO facility_spaces_legacy_superseded`,
    );
    await runner.query(
      `ALTER TABLE IF EXISTS facility_preventive_maintenance RENAME TO facility_preventive_maintenance_legacy_superseded`,
    );
    await runner.query(
      `ALTER TABLE IF EXISTS facility_vendors RENAME TO facility_vendors_legacy_superseded`,
    );

    /* ------------------------------------------------------------------
     * 2. Facilities (canonical parent table).
     * ---------------------------------------------------------------- */
    await runner.query(`
      CREATE TABLE IF NOT EXISTS facility_facilities (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        code VARCHAR(40) NOT NULL,
        name VARCHAR(160) NOT NULL,
        description TEXT,
        facility_type VARCHAR(20) NOT NULL DEFAULT 'office'
          CHECK (facility_type IN ('office','warehouse','plant','retail','datacenter','other')),
        status VARCHAR(20) NOT NULL DEFAULT 'active'
          CHECK (status IN ('active','inactive','maintenance','closed')),
        street_address TEXT,
        city VARCHAR(120),
        state_province VARCHAR(120),
        postal_code VARCHAR(40),
        country VARCHAR(80),
        timezone VARCHAR(80),
        phone VARCHAR(40),
        email VARCHAR(160),
        site_manager VARCHAR(160),
        total_floor_area NUMERIC(12,2),
        operating_hours TEXT,
        is_headquarters BOOLEAN NOT NULL DEFAULT FALSE,
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_facility_code UNIQUE (organization_id, code)
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_facility_org_status ON facility_facilities(organization_id, status)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_facility_org_type ON facility_facilities(organization_id, facility_type)`,
    );

    /* ------------------------------------------------------------------
     * 3. Rooms, desks and visitors.
     * ---------------------------------------------------------------- */
    await runner.query(`
      CREATE TABLE IF NOT EXISTS facility_rooms (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        facility_id UUID NOT NULL REFERENCES facility_facilities(id) ON DELETE CASCADE,
        code VARCHAR(40) NOT NULL,
        name VARCHAR(160) NOT NULL,
        description TEXT,
        room_type VARCHAR(20) NOT NULL DEFAULT 'meeting'
          CHECK (room_type IN ('meeting','conference','huddle','training','desk','private_office','storage','other')),
        status VARCHAR(20) NOT NULL DEFAULT 'available'
          CHECK (status IN ('available','occupied','maintenance','out_of_order')),
        capacity INTEGER NOT NULL DEFAULT 1 CHECK (capacity > 0),
        floor_number INTEGER,
        wing_section VARCHAR(60),
        has_projector BOOLEAN NOT NULL DEFAULT FALSE,
        has_whiteboard BOOLEAN NOT NULL DEFAULT FALSE,
        has_video_conference BOOLEAN NOT NULL DEFAULT FALSE,
        has_phone BOOLEAN NOT NULL DEFAULT FALSE,
        air_conditioning BOOLEAN NOT NULL DEFAULT FALSE,
        hourly_rate NUMERIC(10,2),
        is_bookable BOOLEAN NOT NULL DEFAULT TRUE,
        booking_lead_time_hours INTEGER NOT NULL DEFAULT 0,
        booking_max_hours INTEGER,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_facility_room_code UNIQUE (organization_id, facility_id, code)
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_facility_rooms_org_facility ON facility_rooms(organization_id, facility_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_facility_rooms_org_status ON facility_rooms(organization_id, status)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_facility_rooms_org_type ON facility_rooms(organization_id, room_type)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS facility_desks (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        room_id UUID NOT NULL REFERENCES facility_rooms(id) ON DELETE CASCADE,
        code VARCHAR(40) NOT NULL,
        name VARCHAR(160) NOT NULL,
        description TEXT,
        desk_type VARCHAR(20) NOT NULL DEFAULT 'hot'
          CHECK (desk_type IN ('dedicated','hot','visitor','accessible')),
        status VARCHAR(20) NOT NULL DEFAULT 'available'
          CHECK (status IN ('available','assigned','occupied','maintenance')),
        floor_number INTEGER,
        row_label VARCHAR(20),
        has_monitor BOOLEAN NOT NULL DEFAULT FALSE,
        has_docking_station BOOLEAN NOT NULL DEFAULT FALSE,
        has_phone BOOLEAN NOT NULL DEFAULT FALSE,
        assigned_to VARCHAR(160),
        assigned_to_email VARCHAR(160),
        assigned_at TIMESTAMPTZ,
        is_accessible BOOLEAN NOT NULL DEFAULT FALSE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_facility_desk_code UNIQUE (organization_id, room_id, code)
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_facility_desks_org_room ON facility_desks(organization_id, room_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_facility_desks_org_status ON facility_desks(organization_id, status)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS facility_visitors (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        facility_id UUID NOT NULL REFERENCES facility_facilities(id) ON DELETE CASCADE,
        visitor_code VARCHAR(40) NOT NULL,
        full_name VARCHAR(160) NOT NULL,
        email VARCHAR(160) NOT NULL,
        phone VARCHAR(40),
        visitor_type VARCHAR(20) NOT NULL DEFAULT 'guest'
          CHECK (visitor_type IN ('guest','vendor','candidate','contractor','partner','other')),
        company VARCHAR(160),
        purpose TEXT,
        host_name VARCHAR(160),
        host_email VARCHAR(160),
        host_phone VARCHAR(40),
        id_type VARCHAR(20) NOT NULL DEFAULT 'none'
          CHECK (id_type IN ('passport','driving_license','national_id','employee_id','business_card','none')),
        id_number VARCHAR(80),
        photo_url TEXT,
        scheduled_at TIMESTAMPTZ,
        expected_duration_minutes INTEGER,
        status VARCHAR(20) NOT NULL DEFAULT 'scheduled'
          CHECK (status IN ('scheduled','checked_in','in_meeting','checked_out','cancelled')),
        checked_in_at TIMESTAMPTZ,
        checked_out_at TIMESTAMPTZ,
        check_in_by VARCHAR(160),
        badge_issued BOOLEAN NOT NULL DEFAULT FALSE,
        badge_number VARCHAR(40),
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_facility_visitor_code UNIQUE (organization_id, visitor_code)
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_facility_visitors_org_facility ON facility_visitors(organization_id, facility_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_facility_visitors_org_status ON facility_visitors(organization_id, status)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_facility_visitors_org_email ON facility_visitors(organization_id, email)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_facility_visitors_checkin ON facility_visitors(organization_id, checked_in_at)`,
    );

    /* ------------------------------------------------------------------
     * 4. Room bookings (new): first-class reservations with overlap checks.
     * ---------------------------------------------------------------- */
    await runner.query(`
      CREATE TABLE IF NOT EXISTS facility_room_bookings (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        room_id UUID NOT NULL REFERENCES facility_rooms(id) ON DELETE CASCADE,
        facility_id UUID NOT NULL REFERENCES facility_facilities(id) ON DELETE CASCADE,
        title VARCHAR(200) NOT NULL,
        purpose TEXT,
        start_at TIMESTAMPTZ NOT NULL,
        end_at TIMESTAMPTZ NOT NULL,
        booked_by VARCHAR(160) NOT NULL,
        booked_by_email VARCHAR(160) NOT NULL,
        attendee_count INTEGER NOT NULL DEFAULT 1 CHECK (attendee_count > 0),
        status VARCHAR(20) NOT NULL DEFAULT 'confirmed'
          CHECK (status IN ('confirmed','cancelled','completed','no_show')),
        cancelled_reason TEXT,
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT chk_room_booking_window CHECK (end_at > start_at)
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_room_bookings_org_room ON facility_room_bookings(organization_id, room_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_room_bookings_org_window ON facility_room_bookings(organization_id, start_at, end_at)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_room_bookings_org_status ON facility_room_bookings(organization_id, status)`,
    );

    /* ------------------------------------------------------------------
     * 5. Work orders and assets (canonical definitions).
     * ---------------------------------------------------------------- */
    await runner.query(`
      CREATE TABLE IF NOT EXISTS facility_work_orders (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        facility_id UUID NOT NULL REFERENCES facility_facilities(id) ON DELETE CASCADE,
        room_id UUID REFERENCES facility_rooms(id) ON DELETE SET NULL,
        desk_id UUID REFERENCES facility_desks(id) ON DELETE SET NULL,
        work_order_number VARCHAR(40) NOT NULL,
        title VARCHAR(200) NOT NULL,
        description TEXT,
        work_order_type VARCHAR(30) NOT NULL DEFAULT 'maintenance'
          CHECK (work_order_type IN ('maintenance','repair','cleaning','installation','inspection','relocation','other')),
        priority VARCHAR(10) NOT NULL DEFAULT 'medium'
          CHECK (priority IN ('low','medium','high','urgent')),
        status VARCHAR(20) NOT NULL DEFAULT 'open'
          CHECK (status IN ('open','assigned','in_progress','pending_parts','resolved','closed','cancelled')),
        reported_by VARCHAR(160),
        reported_by_email VARCHAR(160),
        assigned_to VARCHAR(160),
        assigned_to_email VARCHAR(160),
        assigned_at TIMESTAMPTZ,
        due_at TIMESTAMPTZ,
        started_at TIMESTAMPTZ,
        resolved_at TIMESTAMPTZ,
        closed_at TIMESTAMPTZ,
        estimated_hours NUMERIC(8,2),
        actual_hours NUMERIC(8,2),
        cost_estimate NUMERIC(14,2),
        cost_actual NUMERIC(14,2),
        resolution_notes TEXT,
        parts_required TEXT,
        vendor_name VARCHAR(160),
        vendor_contact VARCHAR(160),
        is_recurring BOOLEAN NOT NULL DEFAULT FALSE,
        recurrence_cron VARCHAR(80),
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS uq_facility_work_order_number ON facility_work_orders(organization_id, work_order_number)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_facility_work_orders_org_facility ON facility_work_orders(organization_id, facility_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_facility_work_orders_org_status ON facility_work_orders(organization_id, status)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_facility_work_orders_org_priority ON facility_work_orders(organization_id, priority)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_facility_work_orders_assignee ON facility_work_orders(organization_id, assigned_to)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS facility_assets (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        facility_id UUID NOT NULL REFERENCES facility_facilities(id) ON DELETE CASCADE,
        room_id UUID REFERENCES facility_rooms(id) ON DELETE SET NULL,
        desk_id UUID REFERENCES facility_desks(id) ON DELETE SET NULL,
        asset_tag VARCHAR(60) NOT NULL,
        name VARCHAR(160) NOT NULL,
        description TEXT,
        category VARCHAR(100),
        condition VARCHAR(20) NOT NULL DEFAULT 'good'
          CHECK (condition IN ('new','good','fair','poor','retired')),
        status VARCHAR(20) NOT NULL DEFAULT 'available'
          CHECK (status IN ('in_use','available','maintenance','retired','lost')),
        manufacturer VARCHAR(160),
        model VARCHAR(160),
        serial_number VARCHAR(160),
        purchase_date DATE,
        purchase_cost NUMERIC(14,2),
        warranty_expiry DATE,
        assigned_to VARCHAR(160),
        assigned_to_email VARCHAR(160),
        assigned_at TIMESTAMPTZ,
        last_maintenance_at TIMESTAMPTZ,
        next_maintenance_due TIMESTAMPTZ,
        photo_url TEXT,
        location_notes TEXT,
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_facility_asset_tag UNIQUE (organization_id, facility_id, asset_tag)
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_facility_assets_org_facility ON facility_assets(organization_id, facility_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_facility_assets_org_status ON facility_assets(organization_id, status)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_facility_assets_org_condition ON facility_assets(organization_id, condition)`,
    );

    /* ------------------------------------------------------------------
     * 6. Operational zones, preventive maintenance and vendors.
     * ---------------------------------------------------------------- */
    await runner.query(`
      CREATE TABLE IF NOT EXISTS facility_spaces (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        facility_id UUID NOT NULL REFERENCES facility_facilities(id) ON DELETE CASCADE,
        space_code VARCHAR(60) NOT NULL,
        space_name VARCHAR(200) NOT NULL,
        space_type VARCHAR(40) NOT NULL
          CHECK (space_type IN ('storage','office','cold_room','dock','assembly','packing','parking','common')),
        status VARCHAR(20) NOT NULL DEFAULT 'available'
          CHECK (status IN ('available','occupied','reserved','maintenance')),
        area_sqm NUMERIC(10,2) NOT NULL DEFAULT 0,
        capacity INTEGER NOT NULL DEFAULT 0,
        min_temperature_c NUMERIC(5,2) NOT NULL DEFAULT 0,
        max_temperature_c NUMERIC(5,2) NOT NULL DEFAULT 0,
        attributes JSONB NOT NULL DEFAULT '{}'::jsonb,
        notes TEXT NOT NULL DEFAULT '',
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT chk_facility_space_temp CHECK (max_temperature_c >= min_temperature_c),
        CONSTRAINT uq_facility_space_code UNIQUE (organization_id, facility_id, space_code)
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_fs_org_facility ON facility_spaces(organization_id, facility_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_fs_org_type ON facility_spaces(organization_id, space_type)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_fs_org_status ON facility_spaces(organization_id, status)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS facility_preventive_maintenance (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        plan_name VARCHAR(120) NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        asset_id UUID NOT NULL REFERENCES facility_assets(id) ON DELETE CASCADE,
        frequency VARCHAR(20) NOT NULL
          CHECK (frequency IN ('daily','weekly','monthly','quarterly','biannual','annual')),
        status VARCHAR(20) NOT NULL DEFAULT 'active'
          CHECK (status IN ('active','paused','completed','cancelled')),
        last_due_date DATE,
        next_due_date DATE,
        last_completed_date DATE,
        completion_count INTEGER NOT NULL DEFAULT 0,
        procedure TEXT NOT NULL DEFAULT '',
        notes TEXT NOT NULL DEFAULT '',
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_fpm_org_asset ON facility_preventive_maintenance(organization_id, asset_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_fpm_org_status ON facility_preventive_maintenance(organization_id, status)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_fpm_next_due ON facility_preventive_maintenance(organization_id, next_due_date)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS facility_vendors (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        vendor_code VARCHAR(60) NOT NULL,
        vendor_name VARCHAR(200) NOT NULL,
        vendor_type VARCHAR(40) NOT NULL
          CHECK (vendor_type IN ('maintenance','cleaning','security','hvac','elevator','fire_safety','pest_control','other')),
        status VARCHAR(20) NOT NULL DEFAULT 'active'
          CHECK (status IN ('active','inactive','suspended','blacklisted')),
        contact_name VARCHAR(120),
        contact_email VARCHAR(120),
        contact_phone VARCHAR(120),
        address TEXT NOT NULL DEFAULT '',
        scope_of_work TEXT NOT NULL DEFAULT '',
        slas TEXT NOT NULL DEFAULT '',
        contract_start DATE,
        contract_end DATE,
        notes TEXT NOT NULL DEFAULT '',
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_facility_vendor_code UNIQUE (organization_id, vendor_code)
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_fv_org_type ON facility_vendors(organization_id, vendor_type)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_fv_org_status ON facility_vendors(organization_id, status)`,
    );

    /* ------------------------------------------------------------------
     * 7. Salvage the legacy rows into the canonical tables.
     *
     * Every statement is guarded by `to_regclass` so the migration is safe
     * on a fresh install (where no legacy table exists) and on a partially
     * migrated database.
     * ---------------------------------------------------------------- */
    await runner.query(`
      DO $$
      BEGIN
        IF to_regclass('facilities_legacy_superseded') IS NOT NULL THEN
          INSERT INTO facility_facilities (
            id, organization_id, code, name, description, facility_type, status,
            city, state_province, postal_code, country, total_floor_area,
            operating_hours, is_headquarters, created_at, updated_at
          )
          SELECT
            f.id,
            f.organization_id,
            LEFT(f.facility_code, 40),
            LEFT(f.facility_name, 160),
            NULL,
            CASE f.facility_type
              WHEN 'warehouse' THEN 'warehouse'
              WHEN 'office' THEN 'office'
              WHEN 'factory' THEN 'plant'
              WHEN 'retail_store' THEN 'retail'
              ELSE 'other'
            END,
            CASE f.status
              WHEN 'active' THEN 'active'
              WHEN 'inactive' THEN 'inactive'
              WHEN 'under_maintenance' THEN 'maintenance'
              WHEN 'closed' THEN 'closed'
              ELSE 'active'
            END,
            f.city,
            f.state,
            f.postal_code,
            f.country,
            f.total_area_sqm,
            NULL,
            FALSE,
            f.created_at,
            f.updated_at
          FROM facilities_legacy_superseded f
          WHERE NOT EXISTS (SELECT 1 FROM facility_facilities ff WHERE ff.id = f.id);
        END IF;
      END $$;
    `);

    await runner.query(`
      DO $$
      BEGIN
        IF to_regclass('facility_spaces_legacy_superseded') IS NOT NULL THEN
          INSERT INTO facility_spaces (
            id, organization_id, facility_id, space_code, space_name, space_type,
            status, area_sqm, capacity, min_temperature_c, max_temperature_c,
            attributes, notes, created_at, updated_at
          )
          SELECT
            s.id,
            s.organization_id,
            s.facility_id,
            s.space_code,
            s.space_name,
            s.space_type,
            s.status,
            s.area_sqm,
            s.capacity,
            s.min_temperature_c,
            s.max_temperature_c,
            COALESCE(s.attributes, '{}'::jsonb),
            COALESCE(s.notes, ''),
            s.created_at,
            s.updated_at
          FROM facility_spaces_legacy_superseded s
          WHERE EXISTS (SELECT 1 FROM facility_facilities f WHERE f.id = s.facility_id)
            AND NOT EXISTS (SELECT 1 FROM facility_spaces fs WHERE fs.id = s.id);
        END IF;
      END $$;
    `);

    await runner.query(`
      DO $$
      BEGIN
        IF to_regclass('facility_assets_legacy_superseded') IS NOT NULL THEN
          INSERT INTO facility_assets (
            id, organization_id, facility_id, asset_tag, name, description,
            category, condition, status, manufacturer, model, serial_number,
            purchase_date, purchase_cost, warranty_expiry, location_notes,
            created_at, updated_at
          )
          SELECT
            a.id,
            a.organization_id,
            a.facility_id,
            LEFT(a.asset_code, 60),
            LEFT(a.asset_name, 160),
            NULL,
            a.asset_type,
            'good',
            CASE a.status
              WHEN 'operational' THEN 'available'
              WHEN 'maintenance' THEN 'maintenance'
              WHEN 'faulty' THEN 'maintenance'
              WHEN 'decommissioned' THEN 'retired'
              ELSE 'available'
            END,
            a.manufacturer,
            a.model,
            a.serial_number,
            a.installation_date,
            a.purchase_cost,
            a.warranty_expiry,
            a.notes,
            a.created_at,
            a.updated_at
          FROM facility_assets_legacy_superseded a
          WHERE EXISTS (SELECT 1 FROM facility_facilities f WHERE f.id = a.facility_id)
            AND NOT EXISTS (SELECT 1 FROM facility_assets fa WHERE fa.id = a.id);
        END IF;
      END $$;
    `);

    await runner.query(`
      DO $$
      BEGIN
        IF to_regclass('facility_work_orders_legacy_superseded') IS NOT NULL THEN
          INSERT INTO facility_work_orders (
            id, organization_id, facility_id, work_order_number, title,
            description, work_order_type, priority, status, assigned_to,
            due_at, started_at, resolved_at, closed_at, cost_estimate,
            cost_actual, resolution_notes, created_at, updated_at
          )
          SELECT
            w.id,
            w.organization_id,
            w.facility_id,
            LEFT(w.work_order_number, 40),
            LEFT(w.title, 200),
            w.description,
            CASE w.wo_type
              WHEN 'maintenance' THEN 'maintenance'
              WHEN 'repair' THEN 'repair'
              WHEN 'cleaning' THEN 'cleaning'
              WHEN 'installation' THEN 'installation'
              WHEN 'inspection' THEN 'inspection'
              WHEN 'upgrade' THEN 'relocation'
              ELSE 'other'
            END,
            CASE w.priority
              WHEN 'low' THEN 'low'
              WHEN 'medium' THEN 'medium'
              WHEN 'high' THEN 'high'
              WHEN 'urgent' THEN 'urgent'
              ELSE 'medium'
            END,
            CASE w.status
              WHEN 'completed' THEN 'resolved'
              ELSE w.status
            END,
            CASE WHEN w.assigned_to IS NULL THEN NULL ELSE w.assigned_to::text END,
            w.scheduled_end,
            w.actual_start,
            w.actual_end,
            CASE WHEN w.status = 'closed' THEN w.actual_end ELSE NULL END,
            w.estimated_cost,
            w.actual_cost,
            w.notes,
            w.created_at,
            w.updated_at
          FROM facility_work_orders_legacy_superseded w
          WHERE EXISTS (SELECT 1 FROM facility_facilities f WHERE f.id = w.facility_id)
            AND NOT EXISTS (SELECT 1 FROM facility_work_orders fw WHERE fw.id = w.id);
        END IF;
      END $$;
    `);

    await runner.query(`
      DO $$
      BEGIN
        IF to_regclass('facility_preventive_maintenance_legacy_superseded') IS NOT NULL THEN
          INSERT INTO facility_preventive_maintenance (
            id, organization_id, plan_name, description, asset_id, frequency,
            status, last_due_date, next_due_date, last_completed_date,
            completion_count, procedure, notes, created_at, updated_at
          )
          SELECT
            p.id,
            p.organization_id,
            p.plan_name,
            COALESCE(p.description, ''),
            p.asset_id,
            p.frequency,
            p.status,
            p.last_due_date,
            p.next_due_date,
            p.last_completed_date,
            p.completion_count,
            COALESCE(p.procedure, ''),
            COALESCE(p.notes, ''),
            p.created_at,
            p.updated_at
          FROM facility_preventive_maintenance_legacy_superseded p
          WHERE EXISTS (SELECT 1 FROM facility_assets a WHERE a.id = p.asset_id)
            AND NOT EXISTS (
              SELECT 1 FROM facility_preventive_maintenance fp WHERE fp.id = p.id
            );
        END IF;
      END $$;
    `);

    await runner.query(`
      DO $$
      BEGIN
        IF to_regclass('facility_vendors_legacy_superseded') IS NOT NULL THEN
          INSERT INTO facility_vendors (
            id, organization_id, vendor_code, vendor_name, vendor_type, status,
            contact_name, contact_email, contact_phone, address, scope_of_work,
            slas, contract_start, contract_end, notes, created_at, updated_at
          )
          SELECT
            v.id,
            v.organization_id,
            v.vendor_code,
            v.vendor_name,
            v.vendor_type,
            v.status,
            v.contact_name,
            v.contact_email,
            v.contact_phone,
            COALESCE(v.address, ''),
            COALESCE(v.scope_of_work, ''),
            COALESCE(v.slas, ''),
            v.contract_start,
            v.contract_end,
            COALESCE(v.notes, ''),
            v.created_at,
            v.updated_at
          FROM facility_vendors_legacy_superseded v
          WHERE NOT EXISTS (SELECT 1 FROM facility_vendors fv WHERE fv.id = v.id);
        END IF;
      END $$;
    `);
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(`DROP TABLE IF EXISTS facility_room_bookings`);
    await runner.query(`DROP TABLE IF EXISTS facility_preventive_maintenance`);
    await runner.query(`DROP TABLE IF EXISTS facility_vendors`);
    await runner.query(`DROP TABLE IF EXISTS facility_assets`);
    await runner.query(`DROP TABLE IF EXISTS facility_work_orders`);
    await runner.query(`DROP TABLE IF EXISTS facility_spaces`);
    await runner.query(`DROP TABLE IF EXISTS facility_visitors`);
    await runner.query(`DROP TABLE IF EXISTS facility_desks`);
    await runner.query(`DROP TABLE IF EXISTS facility_rooms`);
    await runner.query(`DROP TABLE IF EXISTS facility_facilities`);

    // Restore the parked legacy tables under their original names.
    await runner.query(
      `ALTER TABLE IF EXISTS facilities_legacy_superseded RENAME TO facilities`,
    );
    await runner.query(
      `ALTER TABLE IF EXISTS facility_work_orders_legacy_superseded RENAME TO facility_work_orders`,
    );
    await runner.query(
      `ALTER TABLE IF EXISTS facility_assets_legacy_superseded RENAME TO facility_assets`,
    );
    await runner.query(
      `ALTER TABLE IF EXISTS facility_spaces_legacy_superseded RENAME TO facility_spaces`,
    );
    await runner.query(
      `ALTER TABLE IF EXISTS facility_preventive_maintenance_legacy_superseded RENAME TO facility_preventive_maintenance`,
    );
    await runner.query(
      `ALTER TABLE IF EXISTS facility_vendors_legacy_superseded RENAME TO facility_vendors`,
    );
  }
}
