import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Records retention & legal hold: policies, governed records, holds, hold
 * membership, disposal batches and the compliance event log. Additive only;
 * SQLite builds its schema from the entities.
 */
export class RecordsRetention20261230010000 implements MigrationInterface {
  name = 'RecordsRetention20261230010000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS retention_policies (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        code varchar(40) NOT NULL,
        name varchar(200) NOT NULL,
        category varchar(20) NOT NULL
          CHECK (category IN ('invoice','contract','customer','supplier','quality','hr','general')),
        retention_days integer NOT NULL DEFAULT 2555
          CHECK (retention_days >= 1 AND retention_days <= 36500),
        action varchar(16) NOT NULL DEFAULT 'archive'
          CHECK (action IN ('archive','delete','anonymize')),
        legal_basis varchar(200) NOT NULL DEFAULT '',
        status varchar(16) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','active','inactive')),
        notes text NOT NULL DEFAULT '',
        created_by uuid,
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS UQ_retention_policy_code ON retention_policies (organization_id, code)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_retention_policy_org_status ON retention_policies (organization_id, status)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS retained_records (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        record_number varchar(40) NOT NULL,
        policy_id uuid,
        category varchar(20) NOT NULL DEFAULT 'general'
          CHECK (category IN ('invoice','contract','customer','supplier','quality','hr','general')),
        title varchar(240) NOT NULL,
        reference_id varchar(160) NOT NULL DEFAULT '',
        owner_id uuid,
        created_on date NOT NULL,
        retention_due date NOT NULL,
        status varchar(16) NOT NULL DEFAULT 'active'
          CHECK (status IN ('active','held','archived','disposed')),
        hold_count integer NOT NULL DEFAULT 0 CHECK (hold_count >= 0),
        notes text NOT NULL DEFAULT '',
        created_by uuid,
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS UQ_retained_record_number ON retained_records (organization_id, record_number)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_retained_record_org_status ON retained_records (organization_id, status, retention_due)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_retained_record_category ON retained_records (organization_id, category)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS legal_holds (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        hold_number varchar(40) NOT NULL,
        matter varchar(240) NOT NULL,
        description text NOT NULL DEFAULT '',
        status varchar(16) NOT NULL DEFAULT 'active'
          CHECK (status IN ('active','released')),
        issued_on date NOT NULL,
        released_on date,
        issued_by uuid,
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS UQ_legal_hold_number ON legal_holds (organization_id, hold_number)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_legal_hold_org_status ON legal_holds (organization_id, status, issued_on)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS legal_hold_records (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        hold_id uuid NOT NULL,
        record_id uuid NOT NULL,
        added_on date NOT NULL,
        released_on date,
        created_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS UQ_legal_hold_record ON legal_hold_records (organization_id, hold_id, record_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_legal_hold_record_hold ON legal_hold_records (organization_id, hold_id)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS disposal_runs (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        run_number varchar(40) NOT NULL,
        executed_on date NOT NULL,
        action varchar(16) NOT NULL DEFAULT 'archive'
          CHECK (action IN ('archive','delete','anonymize')),
        requested_count integer NOT NULL DEFAULT 0 CHECK (requested_count >= 0),
        disposed_count integer NOT NULL DEFAULT 0 CHECK (disposed_count >= 0),
        skipped_count integer NOT NULL DEFAULT 0 CHECK (skipped_count >= 0),
        status varchar(16) NOT NULL DEFAULT 'completed'
          CHECK (status IN ('draft','completed','cancelled')),
        notes text NOT NULL DEFAULT '',
        executed_by uuid,
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS UQ_disposal_run_number ON disposal_runs (organization_id, run_number)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_disposal_run_org ON disposal_runs (organization_id, created_at)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS retention_events (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        record_id uuid,
        event_type varchar(24) NOT NULL
          CHECK (event_type IN ('policy_created','policy_activated','record_registered','hold_placed','hold_extended','hold_released','disposal_run','record_archived','record_disposed')),
        summary varchar(240) NOT NULL DEFAULT '',
        detail text NOT NULL DEFAULT '',
        actor_id uuid,
        created_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_retention_event_org ON retention_events (organization_id, created_at)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_retention_event_record ON retention_events (organization_id, record_id)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    for (const table of [
      'retention_events',
      'disposal_runs',
      'legal_hold_records',
      'legal_holds',
      'retained_records',
      'retention_policies',
    ]) {
      await runner.query(`DROP TABLE IF EXISTS ${table}`);
    }
  }
}