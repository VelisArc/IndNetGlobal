import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Marketing automation: segments, campaigns, variants, send ledger,
 * engagement events and suppression list. Additive and reversible.
 */
export class Campaigns20261218030100 implements MigrationInterface {
  name = 'Campaigns20261218030100';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS campaign_segments (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        segment_number varchar(40) NOT NULL,
        name varchar(240) NOT NULL,
        entity_type varchar(16) NOT NULL
          CHECK (entity_type IN ('customer','supplier','lead','contact')),
        rules jsonb NOT NULL,
        status varchar(12) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','active','archived')),
        last_count integer NOT NULL DEFAULT 0,
        last_evaluated_at timestamptz,
        created_by uuid,
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS UQ_campaign_segment_number ON campaign_segments (organization_id, segment_number)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_campaign_segment_org ON campaign_segments (organization_id, status)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS campaigns (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        campaign_number varchar(40) NOT NULL,
        name varchar(240) NOT NULL,
        objective varchar(20) NOT NULL
          CHECK (objective IN ('awareness','consideration','conversion','retention','reactivation','feedback')),
        channel varchar(12) NOT NULL
          CHECK (channel IN ('email','sms','whatsapp','webhook')),
        segment_id uuid,
        status varchar(16) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','scheduled','running','paused','completed','cancelled')),
        scheduled_at timestamptz,
        started_at timestamptz,
        completed_at timestamptz,
        budget numeric(18,2) NOT NULL DEFAULT 0 CHECK (budget >= 0),
        currency varchar(3) NOT NULL DEFAULT 'INR',
        notes text NOT NULL DEFAULT '',
        created_by uuid,
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS UQ_campaign_number ON campaigns (organization_id, campaign_number)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_campaign_org_status ON campaigns (organization_id, status, created_at)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_campaign_segment ON campaigns (organization_id, segment_id)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS campaign_variants (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        campaign_id uuid NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
        variant_key varchar(16) NOT NULL,
        subject varchar(240) NOT NULL DEFAULT '',
        content text NOT NULL DEFAULT '',
        weight integer NOT NULL DEFAULT 50 CHECK (weight > 0 AND weight <= 100),
        is_control boolean NOT NULL DEFAULT false,
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS UQ_campaign_variant_key ON campaign_variants (organization_id, campaign_id, variant_key)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS campaign_sends (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        send_number varchar(40) NOT NULL,
        campaign_id uuid NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
        variant_key varchar(16) NOT NULL DEFAULT '',
        recipient_type varchar(24) NOT NULL,
        recipient_id uuid,
        recipient_address varchar(320) NOT NULL,
        status varchar(12) NOT NULL DEFAULT 'queued'
          CHECK (status IN ('queued','sent','delivered','bounced','failed','suppressed')),
        sent_at timestamptz,
        delivered_at timestamptz,
        created_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS UQ_campaign_send_number ON campaign_sends (organization_id, send_number)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_send_campaign ON campaign_sends (organization_id, campaign_id, status)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_send_recipient ON campaign_sends (organization_id, recipient_type, recipient_id)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS campaign_events (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        campaign_id uuid NOT NULL,
        send_id uuid NOT NULL REFERENCES campaign_sends(id) ON DELETE CASCADE,
        event_type varchar(16) NOT NULL
          CHECK (event_type IN ('delivered','bounced','failed','opened','clicked','converted','unsubscribed','complained')),
        occurred_at timestamptz,
        revenue numeric(18,2) NOT NULL DEFAULT 0 CHECK (revenue >= 0),
        metadata jsonb,
        created_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_campaign_event_send ON campaign_events (organization_id, send_id, event_type)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_campaign_event_campaign_type ON campaign_events (organization_id, campaign_id, event_type)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS suppression_entries (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        channel varchar(12) NOT NULL,
        address varchar(320) NOT NULL,
        reason varchar(240) NOT NULL DEFAULT '',
        created_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS UQ_suppression_entry ON suppression_entries (organization_id, channel, address)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`DROP TABLE IF EXISTS suppression_entries`);
    await runner.query(`DROP TABLE IF EXISTS campaign_events`);
    await runner.query(`DROP TABLE IF EXISTS campaign_sends`);
    await runner.query(`DROP TABLE IF EXISTS campaign_variants`);
    await runner.query(`DROP TABLE IF EXISTS campaigns`);
    await runner.query(`DROP TABLE IF EXISTS campaign_segments`);
  }
}
