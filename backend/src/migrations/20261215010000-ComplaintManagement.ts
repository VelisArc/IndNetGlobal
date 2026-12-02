import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Customer Complaint & Feedback Management System: complaints,
 * escalations, SLA policies, and customer feedback. Additive and reversible;
 * PostgreSQL only, with SQLite parity provided by TypeORM synchronisation
 * in development.
 */
export class ComplaintManagement20261215010000 implements MigrationInterface {
  name = 'ComplaintManagement20261215010000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS complaints (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        complaint_number VARCHAR(60) NOT NULL,
        customer_id UUID,
        customer_name VARCHAR(160) NOT NULL DEFAULT '',
        customer_email VARCHAR(240) NOT NULL DEFAULT '',
        customer_phone VARCHAR(60) NOT NULL DEFAULT '',
        category VARCHAR(40) NOT NULL DEFAULT ''
          CHECK (category IN ('product_quality','delivery_delay','billing_error','service_issue','product_defect','wrong_item','return_issue','pricing_dispute','technical_support','other')),
        priority VARCHAR(20) NOT NULL DEFAULT 'medium'
          CHECK (priority IN ('low','medium','high','critical')),
        status VARCHAR(20) NOT NULL DEFAULT 'open'
          CHECK (status IN ('open','acknowledged','investigating','escalated','resolved','closed','reopened','rejected')),
        channel VARCHAR(30) NOT NULL DEFAULT ''
          CHECK (channel IN ('email','phone','web','chat','portal','social','in_person')),
        subject TEXT NOT NULL DEFAULT '',
        description TEXT NOT NULL DEFAULT '',
        interactions JSONB NOT NULL DEFAULT '[]'::jsonb,
        root_cause TEXT NOT NULL DEFAULT '',
        resolution TEXT NOT NULL DEFAULT '',
        sla JSONB NOT NULL DEFAULT '{}'::jsonb,
        assigned_to UUID,
        assigned_to_team VARCHAR(160) NOT NULL DEFAULT '',
        escalated_to UUID,
        tags JSONB NOT NULL DEFAULT '[]'::jsonb,
        customer_satisfaction_score NUMERIC(5,2) NOT NULL DEFAULT 0,
        satisfaction_feedback TEXT NOT NULL DEFAULT '',
        is_escalated BOOLEAN NOT NULL DEFAULT false,
        is_sla_breached BOOLEAN NOT NULL DEFAULT false,
        acknowledged_at TIMESTAMPTZ,
        resolved_at TIMESTAMPTZ,
        closed_at TIMESTAMPTZ,
        reopened_at TIMESTAMPTZ,
        acknowledged_by UUID,
        resolved_by UUID,
        closed_by UUID,
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_complaint_number" ON complaints (organization_id, complaint_number)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_complaint_org_status" ON complaints (organization_id, status, created_at)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_complaint_org_customer" ON complaints (organization_id, customer_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_complaint_org_priority" ON complaints (organization_id, priority)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS complaint_escalations (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        complaint_id UUID NOT NULL,
        reason VARCHAR(40) NOT NULL DEFAULT '',
        notes TEXT NOT NULL DEFAULT '',
        escalated_from UUID,
        escalated_to UUID,
        priority VARCHAR(20) NOT NULL DEFAULT 'medium',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_complaint_escalation_org_complaint" ON complaint_escalations (organization_id, complaint_id)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS complaint_sla_policies (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        category VARCHAR(40) NOT NULL DEFAULT ''
          CHECK (category IN ('product_quality','delivery_delay','billing_error','service_issue','product_defect','wrong_item','return_issue','pricing_dispute','technical_support','other')),
        priority VARCHAR(20) NOT NULL DEFAULT 'medium'
          CHECK (priority IN ('low','medium','high','critical')),
        first_response_hours INT NOT NULL DEFAULT 4,
        resolution_hours INT NOT NULL DEFAULT 24,
        is_active BOOLEAN NOT NULL DEFAULT true,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_complaint_sla_policy_org_category" ON complaint_sla_policies (organization_id, category, priority)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS complaint_feedback (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        complaint_id UUID NOT NULL,
        rating INT NOT NULL DEFAULT 0,
        comment TEXT NOT NULL DEFAULT '',
        submitted_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_complaint_feedback_org_complaint" ON complaint_feedback (organization_id, complaint_id)`);
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`DROP TABLE IF EXISTS complaint_feedback`);
    await runner.query(`DROP TABLE IF EXISTS complaint_sla_policies`);
    await runner.query(`DROP TABLE IF EXISTS complaint_escalations`);
    await runner.query(`DROP TABLE IF EXISTS complaints`);
  }
}
