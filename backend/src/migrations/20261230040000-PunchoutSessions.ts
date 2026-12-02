import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Punchout / e-procurement: buyer endpoints, catalogue sessions, basket lines,
 * return messages and the append-only punchout event log. Additive only;
 * SQLite builds its schema from the entities.
 */
export class PunchoutSessions20261230040000 implements MigrationInterface {
  name = 'PunchoutSessions20261230040000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS punchout_endpoints (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        code varchar(40) NOT NULL,
        name varchar(200) NOT NULL,
        protocol varchar(16) NOT NULL DEFAULT 'cxml'
          CHECK (protocol IN ('oci','cxml')),
        buyer_identity varchar(120) NOT NULL,
        secret_ref varchar(200) NOT NULL DEFAULT '',
        return_url varchar(500) NOT NULL,
        network_id varchar(120) NOT NULL DEFAULT '',
        from_domain varchar(80) NOT NULL DEFAULT 'IndNetGlobal',
        to_domain varchar(80) NOT NULL DEFAULT 'DUNS',
        currency varchar(8) NOT NULL DEFAULT 'INR',
        session_ttl_minutes integer NOT NULL DEFAULT 60
          CHECK (session_ttl_minutes >= 5 AND session_ttl_minutes <= 1440),
        status varchar(16) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','active','suspended')),
        notes text NOT NULL DEFAULT '',
        created_by uuid,
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW(),
        CONSTRAINT CHK_punchout_endpoint_return_url CHECK (return_url LIKE 'https://%')
      );
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS UQ_punchout_endpoint_code ON punchout_endpoints (organization_id, code)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_punchout_endpoint_org_status ON punchout_endpoints (organization_id, status)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS punchout_sessions (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        session_number varchar(40) NOT NULL,
        session_token varchar(64) NOT NULL,
        endpoint_id uuid NOT NULL,
        protocol varchar(16) NOT NULL DEFAULT 'cxml'
          CHECK (protocol IN ('oci','cxml')),
        requester_id varchar(120) NOT NULL DEFAULT '',
        requester_name varchar(200) NOT NULL DEFAULT '',
        cost_centre varchar(200) NOT NULL DEFAULT '',
        unique_interface_id varchar(40) NOT NULL DEFAULT '',
        opened_at timestamp without time zone NOT NULL DEFAULT NOW(),
        expires_at timestamp without time zone NOT NULL,
        browsed_at timestamp without time zone,
        returned_at timestamp without time zone,
        closed_at timestamp without time zone,
        item_count integer NOT NULL DEFAULT 0 CHECK (item_count >= 0),
        total_amount numeric(16,2) NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
        currency varchar(8) NOT NULL DEFAULT 'INR',
        status varchar(16) NOT NULL DEFAULT 'open'
          CHECK (status IN ('open','browsing','returned','expired','cancelled')),
        notes text NOT NULL DEFAULT '',
        created_by uuid,
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW(),
        CONSTRAINT CHK_punchout_session_window CHECK (expires_at > opened_at)
      );
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS UQ_punchout_session_number ON punchout_sessions (organization_id, session_number)`,
    );
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS UQ_punchout_session_token ON punchout_sessions (session_token)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_punchout_session_org_status ON punchout_sessions (organization_id, status, expires_at)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_punchout_session_endpoint ON punchout_sessions (organization_id, endpoint_id)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS punchout_basket_items (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        session_id uuid NOT NULL,
        supplier_part_id varchar(80) NOT NULL,
        supplier_part_aux_id varchar(80) NOT NULL DEFAULT '',
        description varchar(240) NOT NULL DEFAULT '',
        unit varchar(40) NOT NULL DEFAULT 'EA',
        quantity numeric(14,3) NOT NULL CHECK (quantity > 0),
        unit_price numeric(16,2) NOT NULL CHECK (unit_price >= 0),
        currency varchar(8) NOT NULL DEFAULT 'INR',
        buyer_part_id varchar(80) NOT NULL DEFAULT '',
        notes text NOT NULL DEFAULT '',
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS UQ_punchout_item_line ON punchout_basket_items (organization_id, session_id, supplier_part_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_punchout_item_session ON punchout_basket_items (organization_id, session_id)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS punchout_returns (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        return_number varchar(40) NOT NULL,
        session_id uuid NOT NULL,
        protocol varchar(16) NOT NULL DEFAULT 'cxml',
        buyer_identity varchar(120) NOT NULL,
        return_url varchar(500) NOT NULL,
        requester_id varchar(120) NOT NULL DEFAULT '',
        item_count integer NOT NULL DEFAULT 0 CHECK (item_count >= 0),
        total_amount numeric(16,2) NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
        currency varchar(8) NOT NULL DEFAULT 'INR',
        status varchar(16) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','sent','acknowledged','rejected')),
        payload text NOT NULL DEFAULT '',
        response_note text NOT NULL DEFAULT '',
        sent_at timestamp without time zone,
        created_by uuid,
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS UQ_punchout_return_number ON punchout_returns (organization_id, return_number)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_punchout_return_session ON punchout_returns (organization_id, session_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_punchout_return_status ON punchout_returns (organization_id, status)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS punchout_events (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        endpoint_id uuid,
        session_id uuid,
        return_id uuid,
        event_type varchar(24) NOT NULL
          CHECK (event_type IN ('endpoint_created','endpoint_activated','endpoint_suspended','session_opened','session_browsed','item_added','item_removed','session_cancelled','session_expired','return_generated','return_sent','return_acknowledged','return_rejected')),
        summary varchar(240) NOT NULL DEFAULT '',
        detail text NOT NULL DEFAULT '',
        actor_id uuid,
        created_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_punchout_event_org ON punchout_events (organization_id, created_at)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_punchout_event_session ON punchout_events (organization_id, session_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_punchout_event_endpoint ON punchout_events (organization_id, endpoint_id)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    for (const table of [
      'punchout_events',
      'punchout_returns',
      'punchout_basket_items',
      'punchout_sessions',
      'punchout_endpoints',
    ]) {
      await runner.query(`DROP TABLE IF EXISTS ${table}`);
    }
  }
}