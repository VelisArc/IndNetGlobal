import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Configure-Price-Quote (CPQ) canonical schema.
 *
 * cpq_product_configurations        sellable configurable products (base price,
 *                                   status, option groups & rules)
 * cpq_configuration_options         selectable options within a group
 * cpq_configuration_rules           compatibility / requirement / exclusion /
 *                                   substitution rules
 * cpq_option_constraints            pairwise option constraints
 * cpq_pricing_rules                 volume/segment/contract price adjustments
 * cpq_quotes                        quotes (quote_number, lifecycle, totals)
 * cpq_quote_lines                   line items on a quote
 * cpq_quote_configurations          resolved configuration per line
 * cpq_quote_approvals               approval steps (self-approval blocked)
 * cpq_quote_events                  append-only quote event timeline
 *
 * All tables are tenant-scoped via organization_id.
 */
export class CpqConfigurePriceQuote20261201160000 implements MigrationInterface {
  name = 'CpqConfigurePriceQuote20261201160000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;

    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`CREATE TABLE IF NOT EXISTS cpq_product_configurations (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar(100) NOT NULL,
      code varchar(40) NOT NULL,
      name varchar(200) NOT NULL,
      description text,
      product_type varchar(80) NOT NULL DEFAULT 'standard',
      base_price numeric(16,2) NOT NULL DEFAULT 0,
      currency varchar(8) NOT NULL DEFAULT 'INR',
      status varchar(40) NOT NULL DEFAULT 'draft',
      tags simple_array,
      attributes jsonb,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now()
    )`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_cpq_product_configurations_org ON cpq_product_configurations (organization_id)`);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS idx_cpq_product_configurations_org_code ON cpq_product_configurations (organization_id, code)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_cpq_product_configurations_org_status ON cpq_product_configurations (organization_id, status)`);

    await runner.query(`CREATE TABLE IF NOT EXISTS cpq_configuration_options (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar(100) NOT NULL,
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
      tags simple_array,
      attributes jsonb,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      CONSTRAINT fk_cpq_configuration_options_product FOREIGN KEY (product_id) REFERENCES cpq_product_configurations (id) ON DELETE CASCADE
    )`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_cpq_configuration_options_org ON cpq_configuration_options (organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_cpq_configuration_options_org_product ON cpq_configuration_options (organization_id, product_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_cpq_configuration_options_org_group ON cpq_configuration_options (organization_id, group_code)`);

    await runner.query(`CREATE TABLE IF NOT EXISTS cpq_configuration_rules (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar(100) NOT NULL,
      product_id uuid NOT NULL,
      rule_type varchar(40) NOT NULL DEFAULT 'compatibility',
      name varchar(200) NOT NULL,
      description text,
      condition jsonb NOT NULL DEFAULT '{}'::jsonb,
      action jsonb NOT NULL DEFAULT '{}'::jsonb,
      priority int NOT NULL DEFAULT 0,
      is_active boolean NOT NULL DEFAULT true,
      status varchar(40) NOT NULL DEFAULT 'draft',
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      CONSTRAINT fk_cpq_configuration_rules_product FOREIGN KEY (product_id) REFERENCES cpq_product_configurations (id) ON DELETE CASCADE
    )`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_cpq_configuration_rules_org ON cpq_configuration_rules (organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_cpq_configuration_rules_org_product ON cpq_configuration_rules (organization_id, product_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_cpq_configuration_rules_org_type ON cpq_configuration_rules (organization_id, rule_type)`);

    await runner.query(`CREATE TABLE IF NOT EXISTS cpq_option_constraints (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar(100) NOT NULL,
      option_id uuid NOT NULL,
      target_option_id uuid NOT NULL,
      constraint_type varchar(40) NOT NULL DEFAULT 'compatibility',
      message text,
      is_active boolean NOT NULL DEFAULT true,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      CONSTRAINT fk_cpq_option_constraints_option FOREIGN KEY (option_id) REFERENCES cpq_configuration_options (id) ON DELETE CASCADE,
      CONSTRAINT fk_cpq_option_constraints_target FOREIGN KEY (target_option_id) REFERENCES cpq_configuration_options (id) ON DELETE CASCADE
    )`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_cpq_option_constraints_org ON cpq_option_constraints (organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_cpq_option_constraints_org_option ON cpq_option_constraints (organization_id, option_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_cpq_option_constraints_org_type ON cpq_option_constraints (organization_id, constraint_type)`);

    await runner.query(`CREATE TABLE IF NOT EXISTS cpq_pricing_rules (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar(100) NOT NULL,
      product_id uuid,
      code varchar(80) NOT NULL,
      name varchar(200) NOT NULL,
      description text,
      rule_type varchar(40) NOT NULL DEFAULT 'volume_discount',
      condition jsonb NOT NULL DEFAULT '{}'::jsonb,
      adjustment jsonb NOT NULL DEFAULT '{}'::jsonb,
      priority int NOT NULL DEFAULT 0,
      effective_from date,
      effective_to date,
      currency varchar(8) NOT NULL DEFAULT 'INR',
      is_active boolean NOT NULL DEFAULT true,
      status varchar(40) NOT NULL DEFAULT 'draft',
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      CONSTRAINT fk_cpq_pricing_rules_product FOREIGN KEY (product_id) REFERENCES cpq_product_configurations (id) ON DELETE SET NULL
    )`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_cpq_pricing_rules_org ON cpq_pricing_rules (organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_cpq_pricing_rules_org_product ON cpq_pricing_rules (organization_id, product_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_cpq_pricing_rules_org_type ON cpq_pricing_rules (organization_id, rule_type)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_cpq_pricing_rules_org_status ON cpq_pricing_rules (organization_id, status)`);

    await runner.query(`CREATE TABLE IF NOT EXISTS cpq_quotes (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar(100) NOT NULL,
      quote_number varchar(40) NOT NULL,
      customer_id varchar(80) NOT NULL,
      customer_name varchar(200),
      customer_email varchar(200),
      product_configuration_id uuid,
      description text,
      status varchar(40) NOT NULL DEFAULT 'draft',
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
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      CONSTRAINT fk_cpq_quotes_product_configuration FOREIGN KEY (product_configuration_id) REFERENCES cpq_product_configurations (id)
    )`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_cpq_quotes_org ON cpq_quotes (organization_id)`);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS idx_cpq_quotes_org_number ON cpq_quotes (organization_id, quote_number)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_cpq_quotes_org_status ON cpq_quotes (organization_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_cpq_quotes_org_customer ON cpq_quotes (organization_id, customer_id)`);

    await runner.query(`CREATE TABLE IF NOT EXISTS cpq_quote_lines (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar(100) NOT NULL,
      quote_id uuid NOT NULL,
      sort_order int NOT NULL DEFAULT 0,
      product_code varchar(200) NOT NULL,
      product_name varchar(400) NOT NULL,
      quantity int NOT NULL DEFAULT 1,
      unit varchar(40) NOT NULL DEFAULT 'EA',
      base_price numeric(16,2) NOT NULL DEFAULT 0,
      unit_price numeric(16,2) NOT NULL DEFAULT 0,
      adjustment_total numeric(16,2) NOT NULL DEFAULT 0,
      line_total numeric(16,2) NOT NULL DEFAULT 0,
      selected_options jsonb,
      applied_rules jsonb,
      attributes jsonb,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      CONSTRAINT fk_cpq_quote_lines_quote FOREIGN KEY (quote_id) REFERENCES cpq_quotes (id) ON DELETE CASCADE
    )`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_cpq_quote_lines_org ON cpq_quote_lines (organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_cpq_quote_lines_org_quote ON cpq_quote_lines (organization_id, quote_id)`);

    await runner.query(`CREATE TABLE IF NOT EXISTS cpq_quote_configurations (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar(100) NOT NULL,
      line_id uuid NOT NULL,
      selected_options jsonb NOT NULL DEFAULT '{}'::jsonb,
      rule_violations jsonb,
      is_valid boolean NOT NULL DEFAULT false,
      price_breakdown jsonb,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      CONSTRAINT fk_cpq_quote_configurations_line FOREIGN KEY (line_id) REFERENCES cpq_quote_lines (id) ON DELETE CASCADE
    )`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_cpq_quote_configurations_org ON cpq_quote_configurations (organization_id)`);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS idx_cpq_quote_configurations_org_line ON cpq_quote_configurations (organization_id, line_id)`);

    await runner.query(`CREATE TABLE IF NOT EXISTS cpq_quote_approvals (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar(100) NOT NULL,
      quote_id uuid NOT NULL,
      step int NOT NULL DEFAULT 0,
      approver_role varchar(120) NOT NULL,
      approver_user_id uuid,
      status varchar(40) NOT NULL DEFAULT 'pending',
      comment text,
      decided_at timestamp without time zone,
      requested_at timestamp without time zone,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      CONSTRAINT fk_cpq_quote_approvals_quote FOREIGN KEY (quote_id) REFERENCES cpq_quotes (id) ON DELETE CASCADE
    )`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_cpq_quote_approvals_org ON cpq_quote_approvals (organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_cpq_quote_approvals_org_quote ON cpq_quote_approvals (organization_id, quote_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_cpq_quote_approvals_org_status ON cpq_quote_approvals (organization_id, status)`);

    await runner.query(`CREATE TABLE IF NOT EXISTS cpq_quote_events (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar(100) NOT NULL,
      quote_id uuid NOT NULL,
      event_type varchar(60) NOT NULL,
      summary varchar(200) NOT NULL,
      detail jsonb,
      actor_id uuid,
      created_at timestamptz NOT NULL DEFAULT now(),
      CONSTRAINT fk_cpq_quote_events_quote FOREIGN KEY (quote_id) REFERENCES cpq_quotes (id) ON DELETE CASCADE
    )`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_cpq_quote_events_org ON cpq_quote_events (organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_cpq_quote_events_org_quote ON cpq_quote_events (organization_id, quote_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_cpq_quote_events_org_type ON cpq_quote_events (organization_id, event_type)`);
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;

    await runner.query(`DROP TABLE IF EXISTS cpq_quote_events`);
    await runner.query(`DROP TABLE IF EXISTS cpq_quote_approvals`);
    await runner.query(`DROP TABLE IF EXISTS cpq_quote_configurations`);
    await runner.query(`DROP TABLE IF EXISTS cpq_quote_lines`);
    await runner.query(`DROP TABLE IF EXISTS cpq_quotes`);
    await runner.query(`DROP TABLE IF EXISTS cpq_pricing_rules`);
    await runner.query(`DROP TABLE IF EXISTS cpq_option_constraints`);
    await runner.query(`DROP TABLE IF EXISTS cpq_configuration_rules`);
    await runner.query(`DROP TABLE IF EXISTS cpq_configuration_options`);
    await runner.query(`DROP TABLE IF EXISTS cpq_product_configurations`);
  }
}
