import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Price Intelligence: segment price books, approval-guarded campaigns,
 * immutable price history and automated price guard rules.
 */
export class PriceIntelligenceAndCampaigns20261129242000
  implements MigrationInterface
{
  name = 'PriceIntelligenceAndCampaigns20261129242000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;

    await runner.query(`CREATE TABLE IF NOT EXISTS price_books (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      name varchar(200) NOT NULL,
      scope varchar(20) NOT NULL DEFAULT 'segment',
      scope_tag varchar(120) NOT NULL DEFAULT '*',
      currency varchar(10) NOT NULL DEFAULT 'INR',
      status varchar(20) NOT NULL DEFAULT 'draft',
      effective_from date,
      effective_to date,
      priority integer NOT NULL DEFAULT 100,
      margin_floor_percent numeric(5,2) NOT NULL DEFAULT 0,
      items text NOT NULL DEFAULT '[]',
      notes text NOT NULL DEFAULT '',
      created_by uuid,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_price_book_scope" CHECK (scope IN ('org','segment','channel','customer')),
      CONSTRAINT "CHK_price_book_status" CHECK (status IN ('draft','active','expired','archived')),
      CONSTRAINT "CHK_price_book_priority" CHECK (priority >= 1)
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_price_books_org_status" ON price_books (organization_id, status, priority DESC)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS price_campaigns (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      name varchar(200) NOT NULL,
      kind varchar(24) NOT NULL DEFAULT 'percent_discount',
      target varchar(24) NOT NULL DEFAULT 'all',
      product_ids text NOT NULL DEFAULT '[]',
      category_ids text NOT NULL DEFAULT '[]',
      discount_percent numeric(5,2) NOT NULL DEFAULT 0,
      flat_amount numeric(15,2) NOT NULL DEFAULT 0,
      fixed_price numeric(15,2) NOT NULL DEFAULT 0,
      min_margin_percent numeric(5,2) NOT NULL DEFAULT 0,
      start_date date,
      end_date date,
      status varchar(24) NOT NULL DEFAULT 'draft',
      impact text,
      applied_count integer NOT NULL DEFAULT 0,
      approved_by uuid,
      approved_at timestamp,
      approval_note varchar(500) NOT NULL DEFAULT '',
      created_by uuid,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_price_campaign_kind" CHECK (kind IN ('percent_discount','flat_discount','fixed_price')),
      CONSTRAINT "CHK_price_campaign_target" CHECK (target IN ('all','products','category','slow_moving')),
      CONSTRAINT "CHK_price_campaign_status" CHECK (status IN ('draft','pending_approval','active','rejected','completed','cancelled')),
      CONSTRAINT "CHK_price_campaign_discount" CHECK (discount_percent >= 0 AND discount_percent <= 90)
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_price_campaigns_org_status" ON price_campaigns (organization_id, status, start_date)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS price_history (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      product_id uuid NOT NULL,
      product_name varchar(300) NOT NULL DEFAULT '',
      source varchar(20) NOT NULL DEFAULT 'manual',
      field varchar(20) NOT NULL DEFAULT 'unit_price',
      old_value numeric(15,2) NOT NULL DEFAULT 0,
      new_value numeric(15,2) NOT NULL DEFAULT 0,
      delta_percent numeric(8,2) NOT NULL DEFAULT 0,
      reason varchar(300) NOT NULL DEFAULT '',
      campaign_id uuid,
      changed_by uuid,
      created_at timestamp NOT NULL DEFAULT now()
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_price_history_product" ON price_history (organization_id, product_id, created_at DESC)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS price_rules (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      kind varchar(24) NOT NULL,
      name varchar(200) NOT NULL,
      enabled boolean NOT NULL DEFAULT true,
      params text NOT NULL DEFAULT '{}',
      created_by uuid,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_price_rule_kind" CHECK (kind IN ('margin_floor','change_cap','stale_alert'))
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_price_rules_org" ON price_rules (organization_id, enabled)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`DROP TABLE IF EXISTS price_rules`);
    await runner.query(`DROP TABLE IF EXISTS price_history`);
    await runner.query(`DROP TABLE IF EXISTS price_campaigns`);
    await runner.query(`DROP TABLE IF EXISTS price_books`);
  }
}