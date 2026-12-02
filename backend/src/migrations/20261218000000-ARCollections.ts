import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * AR collections: policies, cases, immutable aging snapshots, dunning
 * campaigns/notices, promises to pay and the collector timeline. Additive only;
 * SQLite uses entity-driven synchronize.
 */
export class ARCollections20261218000000 implements MigrationInterface {
  name = 'ARCollections20261218000000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS collection_policies (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        code varchar(40) NOT NULL,
        name varchar(200) NOT NULL,
        currency varchar(3) NOT NULL DEFAULT 'INR',
        channel varchar(16) NOT NULL DEFAULT 'email'
          CHECK (channel IN ('email','sms','letter','manual')),
        grace_days integer NOT NULL DEFAULT 5 CHECK (grace_days >= 0),
        notice_interval_days integer NOT NULL DEFAULT 7 CHECK (notice_interval_days >= 1),
        max_notices integer NOT NULL DEFAULT 3 CHECK (max_notices >= 1 AND max_notices <= 12),
        escalate_after_days integer NOT NULL DEFAULT 30 CHECK (escalate_after_days >= 0),
        escalation_amount numeric(18,2) NOT NULL DEFAULT 0,
        auto_escalate boolean NOT NULL DEFAULT true,
        ptp_required boolean NOT NULL DEFAULT true,
        status varchar(16) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','active','inactive')),
        notes text NOT NULL DEFAULT '',
        created_by uuid,
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS UQ_collection_policy_code ON collection_policies (organization_id, code)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_collection_policy_org_status ON collection_policies (organization_id, status)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS collection_cases (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        case_number varchar(40) NOT NULL,
        customer_id uuid NOT NULL,
        customer_name varchar(240) NOT NULL DEFAULT '',
        invoice_id uuid,
        invoice_number varchar(80) NOT NULL DEFAULT '',
        currency varchar(3) NOT NULL DEFAULT 'INR',
        original_amount numeric(18,2) NOT NULL DEFAULT 0,
        outstanding_amount numeric(18,2) NOT NULL DEFAULT 0,
        days_past_due integer NOT NULL DEFAULT 0 CHECK (days_past_due >= 0),
        aging_bucket varchar(12) NOT NULL DEFAULT 'current'
          CHECK (aging_bucket IN ('current','1_30','31_60','61_90','over_90')),
        status varchar(16) NOT NULL DEFAULT 'open'
          CHECK (status IN ('open','in_dispute','promise','escalated','closed')),
        priority varchar(12) NOT NULL DEFAULT 'medium'
          CHECK (priority IN ('low','medium','high','critical')),
        risk_score numeric(5,2) NOT NULL DEFAULT 0,
        policy_id uuid,
        assigned_to uuid,
        assigned_name varchar(200) NOT NULL DEFAULT '',
        next_action_date date,
        notice_count integer NOT NULL DEFAULT 0,
        notes text NOT NULL DEFAULT '',
        closed_at date,
        created_by uuid,
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW(),
        CONSTRAINT "CHK_collection_case_amounts" CHECK (outstanding_amount >= 0 AND original_amount >= 0)
      );
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS UQ_collection_case_number ON collection_cases (organization_id, case_number)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_collection_case_org_status ON collection_cases (organization_id, status, created_at)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_collection_case_org_bucket ON collection_cases (organization_id, aging_bucket)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_collection_case_assigned ON collection_cases (organization_id, assigned_to, status)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS aging_snapshots (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        snapshot_number varchar(40) NOT NULL,
        as_of date NOT NULL,
        bucket varchar(12) NOT NULL
          CHECK (bucket IN ('current','1_30','31_60','61_90','over_90')),
        case_count integer NOT NULL DEFAULT 0 CHECK (case_count >= 0),
        amount numeric(18,2) NOT NULL DEFAULT 0 CHECK (amount >= 0),
        currency varchar(3) NOT NULL DEFAULT 'INR',
        created_by uuid,
        created_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS UQ_aging_snapshot ON aging_snapshots (organization_id, as_of, bucket)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_aging_snapshot_org_date ON aging_snapshots (organization_id, as_of)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS dunning_campaigns (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        campaign_number varchar(40) NOT NULL,
        name varchar(200) NOT NULL,
        policy_id uuid NOT NULL,
        channel varchar(16) NOT NULL DEFAULT 'email',
        notice_level integer NOT NULL DEFAULT 1 CHECK (notice_level >= 1 AND notice_level <= 12),
        bucket_filter varchar(12),
        min_amount numeric(18,2) NOT NULL DEFAULT 0,
        include_disputed boolean NOT NULL DEFAULT false,
        status varchar(16) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','active','completed','cancelled')),
        notice_count integer NOT NULL DEFAULT 0,
        failed_count integer NOT NULL DEFAULT 0,
        executed_at date,
        created_by uuid,
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS UQ_dunning_campaign_number ON dunning_campaigns (organization_id, campaign_number)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_dunning_campaign_org_status ON dunning_campaigns (organization_id, status)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS dunning_notices (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        notice_number varchar(40) NOT NULL,
        campaign_id uuid NOT NULL,
        case_id uuid NOT NULL,
        customer_name varchar(240) NOT NULL DEFAULT '',
        notice_level integer NOT NULL DEFAULT 1 CHECK (notice_level >= 1 AND notice_level <= 12),
        channel varchar(16) NOT NULL DEFAULT 'email',
        due_date date NOT NULL,
        status varchar(16) NOT NULL DEFAULT 'pending'
          CHECK (status IN ('pending','sent','acknowledged','failed','cancelled')),
        message text NOT NULL DEFAULT '',
        sent_at date,
        created_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS UQ_dunning_notice_number ON dunning_notices (organization_id, notice_number)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_dunning_notice_campaign ON dunning_notices (organization_id, campaign_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_dunning_notice_case ON dunning_notices (organization_id, case_id)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS promises_to_pay (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        ptp_number varchar(40) NOT NULL,
        case_id uuid NOT NULL,
        promised_amount numeric(18,2) NOT NULL CHECK (promised_amount > 0),
        promised_date date NOT NULL,
        status varchar(16) NOT NULL DEFAULT 'active'
          CHECK (status IN ('active','fulfilled','breached','cancelled')),
        fulfilled_amount numeric(18,2) NOT NULL DEFAULT 0 CHECK (fulfilled_amount >= 0),
        notes text NOT NULL DEFAULT '',
        created_by uuid,
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS UQ_ptp_number ON promises_to_pay (organization_id, ptp_number)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_ptp_org_status ON promises_to_pay (organization_id, status, promised_date)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_ptp_case ON promises_to_pay (organization_id, case_id, status)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS collection_activities (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        case_id uuid NOT NULL,
        activity_type varchar(16) NOT NULL
          CHECK (activity_type IN ('note','call','email','escalation','promise','notice','status')),
        summary varchar(240) NOT NULL DEFAULT '',
        detail text NOT NULL DEFAULT '',
        actor_id uuid,
        created_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_collection_activity_case ON collection_activities (organization_id, case_id, created_at)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    for (const table of [
      'collection_activities',
      'promises_to_pay',
      'dunning_notices',
      'dunning_campaigns',
      'aging_snapshots',
      'collection_cases',
      'collection_policies',
    ]) {
      await runner.query(`DROP TABLE IF EXISTS ${table}`);
    }
  }
}
