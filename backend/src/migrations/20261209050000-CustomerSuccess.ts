import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Customer Success Management: customers, interactions, health snapshots,
 * success plans and churn cases. Additive and reversible; PostgreSQL only,
 * with SQLite parity provided by TypeORM synchronisation in development.
 */
export class CustomerSuccess20261209050000 implements MigrationInterface {
  name = 'CustomerSuccess20261209050000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS cs_customers (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        customer_number VARCHAR(80) NOT NULL,
        company_name VARCHAR(200) NOT NULL,
        website VARCHAR(160),
        segment VARCHAR(30) NOT NULL DEFAULT 'enterprise',
        status VARCHAR(30) NOT NULL DEFAULT 'prospect',
        health_score VARCHAR(20) NOT NULL DEFAULT 'unknown',
        health_value INT NOT NULL DEFAULT 0 CHECK (health_value >= 0 AND health_value <= 100),
        owner VARCHAR(160),
        owner_email VARCHAR(240),
        primary_contact_email VARCHAR(240),
        primary_contact_phone VARCHAR(60),
        address TEXT NOT NULL DEFAULT '',
        industry TEXT NOT NULL DEFAULT '',
        annual_revenue NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (annual_revenue >= 0),
        lifetime_value NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (lifetime_value >= 0),
        monthly_recurring_revenue NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (monthly_recurring_revenue >= 0),
        contract_value NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (contract_value >= 0),
        contract_start_date TIMESTAMPTZ,
        contract_end_date TIMESTAMPTZ,
        last_activity_date TIMESTAMPTZ,
        last_contact_date TIMESTAMPTZ,
        open_support_tickets INT NOT NULL DEFAULT 0 CHECK (open_support_tickets >= 0),
        nps_score INT NOT NULL DEFAULT 0,
        notes TEXT NOT NULL DEFAULT '',
        is_key_account BOOLEAN NOT NULL DEFAULT false,
        custom_attributes TEXT NOT NULL DEFAULT '',
        created_by VARCHAR(160),
        updated_by VARCHAR(160),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_cs_customer_number" ON cs_customers (organization_id, customer_number)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_cs_customer_org_status" ON cs_customers (organization_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_cs_customer_org_segment" ON cs_customers (organization_id, segment)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_cs_customer_org_health" ON cs_customers (organization_id, health_score)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS cs_customer_interactions (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        customer_id UUID NOT NULL,
        interaction_type VARCHAR(40) NOT NULL,
        title VARCHAR(200) NOT NULL,
        summary TEXT NOT NULL DEFAULT '',
        interaction_date TIMESTAMPTZ NOT NULL,
        outcome VARCHAR(30) NOT NULL DEFAULT 'neutral',
        conducted_by VARCHAR(160),
        attendees VARCHAR(160),
        action_items TEXT NOT NULL DEFAULT '',
        follow_up_date TIMESTAMPTZ,
        notes TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT FK_cs_interaction_customer FOREIGN KEY (customer_id) REFERENCES cs_customers(id) ON DELETE CASCADE
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_cs_interaction_customer" ON cs_customer_interactions (customer_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_cs_interaction_type" ON cs_customer_interactions (interaction_type)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_cs_interaction_date" ON cs_customer_interactions (interaction_date)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS cs_customer_health_snapshots (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        customer_id UUID NOT NULL,
        snapshot_date TIMESTAMPTZ NOT NULL,
        health_value INT NOT NULL DEFAULT 0 CHECK (health_value >= 0 AND health_value <= 100),
        status VARCHAR(20) NOT NULL DEFAULT 'unknown',
        factors TEXT NOT NULL DEFAULT '',
        recommendations TEXT NOT NULL DEFAULT '',
        is_alert BOOLEAN NOT NULL DEFAULT false,
        alert_message TEXT NOT NULL DEFAULT '',
        generated_by VARCHAR(160),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT FK_cs_health_customer FOREIGN KEY (customer_id) REFERENCES cs_customers(id) ON DELETE CASCADE
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_cs_health_customer" ON cs_customer_health_snapshots (customer_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_cs_health_date" ON cs_customer_health_snapshots (snapshot_date)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_cs_health_status" ON cs_customer_health_snapshots (status)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS cs_customer_success_plans (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        customer_id UUID NOT NULL,
        plan_number VARCHAR(60) NOT NULL,
        title VARCHAR(200) NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        status VARCHAR(30) NOT NULL DEFAULT 'draft',
        start_date TIMESTAMPTZ,
        target_date TIMESTAMPTZ,
        completed_date TIMESTAMPTZ,
        progress_percent INT NOT NULL DEFAULT 0 CHECK (progress_percent >= 0 AND progress_percent <= 100),
        objectives TEXT NOT NULL DEFAULT '',
        success_criteria TEXT NOT NULL DEFAULT '',
        owner TEXT NOT NULL DEFAULT '',
        notes TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT FK_cs_plan_customer FOREIGN KEY (customer_id) REFERENCES cs_customers(id) ON DELETE CASCADE
      )
    `);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_cs_plan_number" ON cs_customer_success_plans (customer_id, plan_number)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_cs_plan_customer" ON cs_customer_success_plans (customer_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_cs_plan_status" ON cs_customer_success_plans (status)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS cs_customer_churn (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        customer_id UUID NOT NULL,
        churn_case_number VARCHAR(60) NOT NULL,
        reason VARCHAR(200) NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        risk_level VARCHAR(20) NOT NULL DEFAULT 'low',
        status VARCHAR(30) NOT NULL DEFAULT 'identified',
        identified_date TIMESTAMPTZ,
        target_retention_date TIMESTAMPTZ,
        resolved_date TIMESTAMPTZ,
        retention_plan TEXT NOT NULL DEFAULT '',
        estimated_loss NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (estimated_loss >= 0),
        recovered_value NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (recovered_value >= 0),
        root_cause TEXT NOT NULL DEFAULT '',
        corrective_action TEXT NOT NULL DEFAULT '',
        lessons_learned TEXT NOT NULL DEFAULT '',
        owner VARCHAR(160),
        notes TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT FK_cs_churn_customer FOREIGN KEY (customer_id) REFERENCES cs_customers(id) ON DELETE CASCADE
      )
    `);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_cs_churn_number" ON cs_customer_churn (customer_id, churn_case_number)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_cs_churn_customer" ON cs_customer_churn (customer_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_cs_churn_status" ON cs_customer_churn (status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_cs_churn_risk" ON cs_customer_churn (risk_level)`);
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('DROP TABLE IF EXISTS cs_customer_churn');
    await runner.query('DROP TABLE IF EXISTS cs_customer_success_plans');
    await runner.query('DROP TABLE IF EXISTS cs_customer_health_snapshots');
    await runner.query('DROP TABLE IF EXISTS cs_customer_interactions');
    await runner.query('DROP TABLE IF EXISTS cs_customers');
  }
}
