import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * CPQ (Configure, Price, Quote) module: product configurations, option groups,
 * compatibility/requirement/exclusion/substitution rules, pricing rules,
 * quotes with lines and approvals, and an append-only event timeline.
 * Additive only; safe to run on existing databases.
 */
export class CpqConfigurePriceQuote20261219000000 implements MigrationInterface {
  name = 'CpqConfigurePriceQuote20261219000000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS cpq_product_configurations (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        code varchar(40) NOT NULL,
        name varchar(200) NOT NULL,
        description text,
        product_type varchar(80) NOT NULL DEFAULT 'standard',
        base_price numeric(16,2) NOT NULL DEFAULT 0 CHECK (base_price >= 0),
        currency varchar(8) NOT NULL DEFAULT 'INR',
        status varchar(40) NOT NULL DEFAULT 'draft',
        tags text[] NOT NULL DEFAULT '{}',
        attributes jsonb,
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS UQ_cpq_product_configurations_org_code ON cpq_product_configurations (organization_id, code)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_cpq_product_configurations_org_status ON cpq_product_configurations (organization_id, status)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS cpq_configuration_options (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        product_id uuid NOT NULL,
        group_code varchar(80) NOT NULL,
        group_name varchar(200) NOT NULL,
        code varchar(80) NOT NULL,
        name varchar(200) NOT NULL,
        description text,
        price_adjustment numeric(16,2) NOT NULL DEFAULT 0,
        sort_order int NOT NULL DEFAULT 0,
        is_default boolean NOT NULL DEFAULT false,
        is_active boolean NOT NULL DEFAULT true,
        tags text[] NOT NULL DEFAULT '{}',
        attributes jsonb,
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS UQ_cpq_configuration_options_org_product_group_code ON cpq_configuration_options (organization_id, product_id, group_code, code)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_cpq_configuration_options_org_product ON cpq_configuration_options (organization_id, product_id)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS cpq_configuration_rules (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        product_id uuid NOT NULL,
        rule_type varchar(40) NOT NULL DEFAULT 'compatibility' CHECK (rule_type IN ('compatibility','requirement','exclusion','substitution')),
        name varchar(200) NOT NULL,
        description text,
        condition jsonb NOT NULL DEFAULT '{}',
        action jsonb NOT NULL DEFAULT '{}',
        priority int NOT NULL DEFAULT 0,
        is_active boolean NOT NULL DEFAULT true,
        status varchar(40) NOT NULL DEFAULT 'draft',
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_cpq_configuration_rules_org_product ON cpq_configuration_rules (organization_id, product_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_cpq_configuration_rules_org_type ON cpq_configuration_rules (organization_id, rule_type)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS cpq_option_constraints (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        option_id uuid NOT NULL,
        target_option_id uuid NOT NULL,
        constraint_type varchar(40) NOT NULL DEFAULT 'compatibility' CHECK (constraint_type IN ('compatibility','requires','forbids','substitution')),
        message text,
        is_active boolean NOT NULL DEFAULT true,
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_cpq_option_constraints_org_option ON cpq_option_constraints (organization_id, option_id)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS cpq_pricing_rules (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        product_id uuid,
        code varchar(80) NOT NULL,
        name varchar(200) NOT NULL,
        description text,
        rule_type varchar(60) NOT NULL,
        condition jsonb NOT NULL DEFAULT '{}',
        adjustment jsonb NOT NULL DEFAULT '{}',
        priority int NOT NULL DEFAULT 0,
        effective_from date,
        effective_to date,
        currency varchar(8) NOT NULL DEFAULT 'INR',
        is_active boolean NOT NULL DEFAULT true,
        status varchar(40) NOT NULL DEFAULT 'draft',
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS UQ_cpq_pricing_rules_org_code ON cpq_pricing_rules (organization_id, code)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_cpq_pricing_rules_org_product ON cpq_pricing_rules (organization_id, product_id)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS cpq_quotes (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        quote_number varchar(40) NOT NULL,
        customer_id varchar(80) NOT NULL,
        customer_name varchar(200),
        customer_email varchar(200),
        product_configuration_id uuid,
        description text,
        status varchar(40) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','submitted','under_review','approved','rejected','expired','converted')),
        subtotal numeric(16,2) NOT NULL DEFAULT 0,
        adjustment_total numeric(16,2) NOT NULL DEFAULT 0,
        tax_total numeric(16,2) NOT NULL DEFAULT 0,
        grand_total numeric(16,2) NOT NULL DEFAULT 0,
        currency varchar(8) NOT NULL DEFAULT 'INR',
        valid_until date,
        terms_conditions text,
        metadata jsonb,
        approved_by uuid,
        approved_at timestamp without time zone,
        approval_reason text,
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS UQ_cpq_quotes_org_number ON cpq_quotes (organization_id, quote_number)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_cpq_quotes_org_status ON cpq_quotes (organization_id, status)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_cpq_quotes_org_customer ON cpq_quotes (organization_id, customer_id)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS cpq_quote_lines (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        quote_id uuid NOT NULL,
        sort_order int NOT NULL DEFAULT 0,
        product_code varchar(200) NOT NULL,
        product_name varchar(400) NOT NULL,
        quantity int NOT NULL DEFAULT 1 CHECK (quantity >= 1),
        unit varchar(40) NOT NULL DEFAULT 'EA',
        base_price numeric(16,2) NOT NULL DEFAULT 0,
        unit_price numeric(16,2) NOT NULL DEFAULT 0,
        adjustment_total numeric(16,2) NOT NULL DEFAULT 0,
        line_total numeric(16,2) NOT NULL DEFAULT 0,
        selected_options jsonb,
        applied_rules jsonb,
        attributes jsonb,
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_cpq_quote_lines_org_quote ON cpq_quote_lines (organization_id, quote_id)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS cpq_quote_configurations (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        line_id uuid NOT NULL UNIQUE,
        selected_options jsonb NOT NULL DEFAULT '{}',
        rule_violations jsonb,
        is_valid boolean NOT NULL DEFAULT false,
        price_breakdown jsonb,
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_cpq_quote_configurations_org_line ON cpq_quote_configurations (organization_id, line_id)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS cpq_quote_approvals (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        quote_id uuid NOT NULL,
        step int NOT NULL DEFAULT 0,
        approver_role varchar(120) NOT NULL,
        approver_user_id uuid,
        status varchar(40) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
        comment text,
        decided_at timestamp without time zone,
        requested_at timestamp without time zone,
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_cpq_quote_approvals_org_quote ON cpq_quote_approvals (organization_id, quote_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_cpq_quote_approvals_org_status ON cpq_quote_approvals (organization_id, status)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS cpq_quote_events (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        quote_id uuid NOT NULL,
        event_type varchar(60) NOT NULL,
        summary varchar(200) NOT NULL,
        detail jsonb,
        actor_id uuid,
        created_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_cpq_quote_events_org_quote ON cpq_quote_events (organization_id, quote_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_cpq_quote_events_org_type ON cpq_quote_events (organization_id, event_type)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    for (const table of [
      'cpq_quote_events',
      'cpq_quote_approvals',
      'cpq_quote_configurations',
      'cpq_quote_lines',
      'cpq_quotes',
      'cpq_pricing_rules',
      'cpq_option_constraints',
      'cpq_configuration_rules',
      'cpq_configuration_options',
      'cpq_product_configurations',
    ]) {
      await runner.query(`DROP TABLE IF EXISTS ${table}`);
    }
  }
}
