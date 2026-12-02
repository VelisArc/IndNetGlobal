import { MigrationInterface, QueryRunner } from 'typeorm';

export class FinancialManagement20261205000000 implements MigrationInterface {
  name = 'FinancialManagement20261205000000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS fx_rates (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        base_currency VARCHAR(3) NOT NULL,
        target_currency VARCHAR(3) NOT NULL,
        rate NUMERIC(20,6) NOT NULL,
        source VARCHAR(20) NOT NULL,
        effective_date DATE NOT NULL,
        fetched_at TIMESTAMPTZ,
        fetched_by UUID,
        raw_response TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_fx_rates_org_currencies ON fx_rates(organization_id, base_currency, target_currency, effective_date)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS tax_rules (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        rule_name VARCHAR(100) NOT NULL,
        tax_type VARCHAR(20) NOT NULL CHECK (tax_type IN ('gst','vat','sales_tax','withholding','custom')),
        rate_percent NUMERIC(10,4) NOT NULL,
        country_code VARCHAR(10),
        state_code VARCHAR(10),
        tax_code VARCHAR(20),
        is_inclusive BOOLEAN NOT NULL DEFAULT false,
        applies_to_goods BOOLEAN NOT NULL DEFAULT true,
        applies_to_services BOOLEAN NOT NULL DEFAULT true,
        effective_from DATE NOT NULL,
        effective_to DATE,
        status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active','inactive')),
        exemptions JSONB DEFAULT '{}',
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_tax_rules_org_type ON tax_rules(organization_id, tax_type, status)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS dunning_rules (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        dunning_level VARCHAR(20) NOT NULL CHECK (dunning_level IN ('l1_reminder','l2_follow_up','l3_final_notice','l4_legal_action')),
        level_name VARCHAR(100) NOT NULL,
        days_overdue_from INTEGER NOT NULL,
        days_overdue_to INTEGER NOT NULL,
        reminder_interval_days INTEGER NOT NULL DEFAULT 7,
        max_reminders INTEGER NOT NULL DEFAULT 3,
        email_subject_template VARCHAR(200) NOT NULL,
        email_body_template TEXT NOT NULL,
        send_email BOOLEAN NOT NULL DEFAULT true,
        send_sms BOOLEAN NOT NULL DEFAULT false,
        escalate_to_collection BOOLEAN NOT NULL DEFAULT false,
        status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active','inactive')),
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_dunning_rules_org_level ON dunning_rules(organization_id, dunning_level)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS aging_buckets (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        aging_type VARCHAR(10) NOT NULL CHECK (aging_type IN ('ar','ap')),
        bucket_name VARCHAR(50) NOT NULL,
        days_from INTEGER NOT NULL,
        days_to INTEGER NOT NULL,
        total_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
        invoice_count INTEGER NOT NULL DEFAULT 0,
        as_of_date DATE NOT NULL,
        frequency VARCHAR(20) NOT NULL DEFAULT 'monthly' CHECK (frequency IN ('monthly','quarterly')),
        invoices JSONB DEFAULT '{}',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_aging_buckets_org ON aging_buckets(organization_id, aging_type, bucket_name)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS multi_currency_accounts (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        account_name VARCHAR(100) NOT NULL,
        account_type VARCHAR(20) NOT NULL DEFAULT 'operating',
        currency VARCHAR(3) NOT NULL,
        balance NUMERIC(18,2) NOT NULL DEFAULT 0,
        blocked_balance NUMERIC(18,2) NOT NULL DEFAULT 0,
        status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active','frozen','closed')),
        bank_name VARCHAR(100),
        account_number VARCHAR(100),
        ifsc_code VARCHAR(100),
        swift_code VARCHAR(100),
        metadata JSONB DEFAULT '{}',
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_multi_currency_accounts_org ON multi_currency_accounts(organization_id, currency, status)`);
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(`DROP TABLE IF EXISTS multi_currency_accounts`);
    await runner.query(`DROP TABLE IF EXISTS aging_buckets`);
    await runner.query(`DROP TABLE IF EXISTS dunning_rules`);
    await runner.query(`DROP TABLE IF EXISTS tax_rules`);
    await runner.query(`DROP TABLE IF EXISTS fx_rates`);
  }
}
