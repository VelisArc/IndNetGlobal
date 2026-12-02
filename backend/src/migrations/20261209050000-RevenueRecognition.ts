import { MigrationInterface, QueryRunner } from 'typeorm';

export class RevenueRecognition20261209050000 implements MigrationInterface {
  name = 'RevenueRecognition20261209050000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;

    await runner.query(`
      CREATE TABLE IF NOT EXISTS revenue_contracts (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        contract_number varchar(100) NOT NULL,
        title varchar(200) NOT NULL,
        description text DEFAULT '',
        type varchar(40) NOT NULL,
        status varchar(24) DEFAULT 'draft',
        customer_id varchar(200),
        customer_name varchar(200),
        parties jsonb DEFAULT '[]'::jsonb,
        terms jsonb DEFAULT '{}'::jsonb,
        total_contract_value numeric(18,2) DEFAULT 0,
        total_allocated_value numeric(18,2) DEFAULT 0,
        total_recognized_revenue numeric(18,2) DEFAULT 0,
        total_deferred_revenue numeric(18,2) DEFAULT 0,
        start_date date,
        end_date date,
        recognition_start_date date,
        signed_at timestamp without time zone,
        effective_at timestamp without time zone,
        metadata jsonb DEFAULT '{}'::jsonb,
        version int DEFAULT 1,
        created_by uuid,
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(`
      CREATE INDEX IF NOT EXISTS IDX_revenue_contracts_org_status
        ON revenue_contracts (organization_id, status, created_at);
    `);
    await runner.query(`
      CREATE INDEX IF NOT EXISTS IDX_revenue_contracts_org_customer
        ON revenue_contracts (organization_id, customer_id);
    `);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS revenue_performance_obligations (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        contract_id uuid NOT NULL,
        obligation_number varchar(200) NOT NULL,
        title varchar(200) NOT NULL,
        description text DEFAULT '',
        type varchar(40) NOT NULL,
        recognition_method varchar(40) NOT NULL,
        transaction_price numeric(18,2) DEFAULT 0,
        standalone_selling_price numeric(18,2) DEFAULT 0,
        allocated_transaction_price numeric(18,2) DEFAULT 0,
        recognized_revenue numeric(18,2) DEFAULT 0,
        deferred_revenue numeric(18,2) DEFAULT 0,
        unbilled_revenue numeric(18,2) DEFAULT 0,
        status varchar(24) DEFAULT 'pending',
        allocation jsonb DEFAULT '{}'::jsonb,
        progress jsonb DEFAULT '{}'::jsonb,
        start_date date,
        end_date date,
        completion_date date,
        recognition_start_date date,
        criteria jsonb DEFAULT '{}'::jsonb,
        sequence int DEFAULT 0,
        metadata jsonb DEFAULT '{}'::jsonb,
        created_by uuid,
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    // Existing deployments need the additive version column used by the
    // service's optimistic concurrency checks.
    await runner.query(
      `ALTER TABLE revenue_performance_obligations ADD COLUMN IF NOT EXISTS version int NOT NULL DEFAULT 1`,
    );
    await runner.query(`
      ALTER TABLE revenue_performance_obligations
        ADD CONSTRAINT FK_revenue_po_contract
        FOREIGN KEY (contract_id) REFERENCES revenue_contracts(id) ON DELETE CASCADE;
    `);
    await runner.query(`
      CREATE INDEX IF NOT EXISTS IDX_revenue_po_contract
        ON revenue_performance_obligations (contract_id);
    `);
    await runner.query(`
      CREATE INDEX IF NOT EXISTS IDX_revenue_po_org_status
        ON revenue_performance_obligations (organization_id, status, created_at);
    `);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS revenue_recognition_schedules (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        performance_obligation_id uuid NOT NULL,
        schedule_number varchar(100) NOT NULL,
        recognition_date date NOT NULL,
        recognized_amount numeric(18,2) DEFAULT 0,
        reversed_amount numeric(18,2) DEFAULT 0,
        net_amount numeric(18,2) DEFAULT 0,
        status varchar(24) DEFAULT 'pending',
        events jsonb DEFAULT '[]'::jsonb,
        invoice_id varchar(100),
        invoice_number varchar(100),
        notes text DEFAULT '',
        metadata jsonb DEFAULT '{}'::jsonb,
        version int DEFAULT 1,
        created_by uuid,
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(`
      ALTER TABLE revenue_recognition_schedules
        ADD CONSTRAINT FK_revenue_recognition_po
        FOREIGN KEY (performance_obligation_id) REFERENCES revenue_performance_obligations(id) ON DELETE CASCADE;
    `);
    await runner.query(`
      CREATE INDEX IF NOT EXISTS IDX_revenue_recognition_po
        ON revenue_recognition_schedules (performance_obligation_id);
    `);
    await runner.query(`
      CREATE INDEX IF NOT EXISTS IDX_revenue_recognition_org_date
        ON revenue_recognition_schedules (organization_id, recognition_date);
    `);
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`ALTER TABLE revenue_recognition_schedules DROP CONSTRAINT IF EXISTS FK_revenue_recognition_po`);
    await runner.query(`ALTER TABLE revenue_performance_obligations DROP CONSTRAINT IF EXISTS FK_revenue_po_contract`);
    await runner.query(`DROP TABLE IF EXISTS revenue_recognition_schedules`);
    await runner.query(`DROP TABLE IF EXISTS revenue_performance_obligations`);
    await runner.query(`DROP TABLE IF EXISTS revenue_contracts`);
  }
}
