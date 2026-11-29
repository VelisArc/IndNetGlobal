import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Competitive e-Sourcing RFx Tenders & Weighted Multi-Bid Comparison.
 */
export class CompetitiveSourcingRfx20261129220000
  implements MigrationInterface
{
  name = 'CompetitiveSourcingRfx20261129220000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;

    await runner.query(`CREATE TABLE IF NOT EXISTS sourcing_rfx (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      rfx_number varchar(80) NOT NULL,
      title varchar(240) NOT NULL,
      type varchar(10) NOT NULL DEFAULT 'rfq',
      status varchar(24) NOT NULL DEFAULT 'draft',
      currency varchar(10) NOT NULL DEFAULT 'INR',
      submission_deadline date,
      delivery_location varchar(200) NOT NULL DEFAULT '',
      payment_terms varchar(120) NOT NULL DEFAULT 'Net 30',
      incoterms varchar(40) NOT NULL DEFAULT 'DAP',
      evaluation_weights text NOT NULL DEFAULT '{"price":50,"lead_time":25,"quality":15,"terms":10}',
      items text NOT NULL DEFAULT '[]',
      invited_suppliers text NOT NULL DEFAULT '[]',
      notes text NOT NULL DEFAULT '',
      awarded_bid_id uuid,
      awarded_po_id uuid,
      created_by uuid,
      published_at timestamp,
      awarded_at timestamp,
      version integer NOT NULL DEFAULT 1,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_sourcing_rfx_type" CHECK (type IN ('rfq','rfp','rfi')),
      CONSTRAINT "CHK_sourcing_rfx_status" CHECK (status IN ('draft','published','evaluating','awarded','cancelled'))
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_sourcing_rfx_number" ON sourcing_rfx (organization_id, rfx_number)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_sourcing_rfx_org_status" ON sourcing_rfx (organization_id, status, created_at DESC)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS sourcing_bids (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      rfx_id uuid NOT NULL REFERENCES sourcing_rfx(id) ON DELETE CASCADE,
      supplier_id uuid,
      supplier_name varchar(300) NOT NULL,
      status varchar(24) NOT NULL DEFAULT 'submitted',
      currency varchar(10) NOT NULL DEFAULT 'INR',
      total_amount numeric(15,2) NOT NULL,
      lead_time_days integer NOT NULL DEFAULT 14,
      validity_days integer NOT NULL DEFAULT 30,
      payment_terms varchar(120) NOT NULL DEFAULT 'Net 30',
      warranty_months integer NOT NULL DEFAULT 12,
      quality_score numeric(5,2) NOT NULL DEFAULT 80,
      price_score numeric(5,2) NOT NULL DEFAULT 0,
      delivery_score numeric(5,2) NOT NULL DEFAULT 0,
      weighted_score numeric(5,2) NOT NULL DEFAULT 0,
      line_items text NOT NULL DEFAULT '[]',
      notes text NOT NULL DEFAULT '',
      submitted_by uuid,
      submitted_at timestamp NOT NULL DEFAULT now(),
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_sourcing_bid_total" CHECK (total_amount > 0),
      CONSTRAINT "CHK_sourcing_bid_lead" CHECK (lead_time_days >= 0),
      CONSTRAINT "CHK_sourcing_bid_status" CHECK (status IN ('submitted','shortlisted','awarded','rejected'))
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_sourcing_bid_rfx" ON sourcing_bids (organization_id, rfx_id, weighted_score DESC)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('DROP TABLE IF EXISTS sourcing_bids');
    await runner.query('DROP TABLE IF EXISTS sourcing_rfx');
  }
}
