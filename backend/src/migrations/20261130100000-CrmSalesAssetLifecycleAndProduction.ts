import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Sales CRM (leads / opportunities / activities), Asset serial lifecycle
 * tracking and Manufacturing production orders.
 *
 * The CRM, asset and production entity models shipped earlier were never
 * registered with the Nest application, so their tables never existed on any
 * database. This migration creates them additively with the same guard,
 * uniqueness and lifecycle conventions as the rest of the schema so the
 * services can enforce their invariants on real data.
 */
export class CrmSalesAssetLifecycleAndProduction20261130100000
  implements MigrationInterface
{
  name = 'CrmSalesAssetLifecycleAndProduction20261130100000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;

    // -------------------------------------------------------------- CRM leads
    await runner.query(`CREATE TABLE IF NOT EXISTS crm_leads (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      lead_number varchar(80) NOT NULL,
      company_name varchar(300) NOT NULL,
      contact_name varchar(200) NOT NULL,
      contact_email varchar(200) NOT NULL DEFAULT '',
      contact_phone varchar(40) NOT NULL DEFAULT '',
      contact_designation varchar(200) NOT NULL DEFAULT '',
      source varchar(40) NOT NULL DEFAULT 'direct',
      status varchar(30) NOT NULL DEFAULT 'new',
      industry varchar(200) NOT NULL DEFAULT '',
      region varchar(200) NOT NULL DEFAULT '',
      country varchar(80) NOT NULL DEFAULT '',
      estimated_value numeric(15,2) NOT NULL DEFAULT 0,
      probability_pct integer NOT NULL DEFAULT 20,
      score integer NOT NULL DEFAULT 25,
      owner_id uuid,
      owner_name varchar(200) NOT NULL DEFAULT '',
      linked_inquiry_id uuid,
      linked_organization_id uuid,
      converted_opportunity_id uuid,
      next_follow_up_at timestamp,
      last_contacted_at timestamp,
      lost_reason varchar(300) NOT NULL DEFAULT '',
      tags text NOT NULL DEFAULT '[]',
      notes text NOT NULL DEFAULT '',
      version integer NOT NULL DEFAULT 1,
      created_by uuid,
      creator_name varchar(200) NOT NULL DEFAULT '',
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_crm_lead_status" CHECK (status IN ('new','contacted','qualified','proposal','negotiation','won','lost','disqualified')),
      CONSTRAINT "CHK_crm_lead_source" CHECK (source IN ('direct','marketplace','referral','campaign','trade_show','website','import','other')),
      CONSTRAINT "CHK_crm_lead_value" CHECK (estimated_value >= 0),
      CONSTRAINT "CHK_crm_lead_probability" CHECK (probability_pct >= 0 AND probability_pct <= 100),
      CONSTRAINT "CHK_crm_lead_score" CHECK (score >= 0 AND score <= 100)
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_crm_lead_number" ON crm_leads (organization_id, lead_number)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_crm_leads_org_status" ON crm_leads (organization_id, status, created_at DESC)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_crm_leads_org_owner" ON crm_leads (organization_id, owner_id, status)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_crm_leads_org_followup" ON crm_leads (organization_id, next_follow_up_at)`,
    );

    // ----------------------------------------------------- CRM opportunities
    await runner.query(`CREATE TABLE IF NOT EXISTS crm_opportunities (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      opportunity_number varchar(80) NOT NULL,
      title varchar(300) NOT NULL,
      lead_id uuid,
      customer_name varchar(300) NOT NULL DEFAULT '',
      stage varchar(30) NOT NULL DEFAULT 'qualification',
      amount numeric(15,2) NOT NULL DEFAULT 0,
      cost_estimate numeric(15,2) NOT NULL DEFAULT 0,
      currency varchar(10) NOT NULL DEFAULT 'INR',
      probability_pct integer NOT NULL DEFAULT 10,
      expected_close_date date,
      owner_id uuid,
      owner_name varchar(200) NOT NULL DEFAULT '',
      quote_id uuid,
      competitor varchar(120) NOT NULL DEFAULT '',
      loss_reason varchar(300) NOT NULL DEFAULT '',
      closed_at timestamp,
      notes text NOT NULL DEFAULT '',
      version integer NOT NULL DEFAULT 1,
      created_by uuid,
      creator_name varchar(200) NOT NULL DEFAULT '',
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_crm_opp_stage" CHECK (stage IN ('qualification','needs_analysis','proposal','negotiation','won','lost')),
      CONSTRAINT "CHK_crm_opp_amount" CHECK (amount >= 0),
      CONSTRAINT "CHK_crm_opp_probability" CHECK (probability_pct >= 0 AND probability_pct <= 100)
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_crm_opportunity_number" ON crm_opportunities (organization_id, opportunity_number)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_crm_opps_org_stage" ON crm_opportunities (organization_id, stage, created_at DESC)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_crm_opps_org_owner" ON crm_opportunities (organization_id, owner_id, stage)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_crm_opps_org_close" ON crm_opportunities (organization_id, expected_close_date)`,
    );

    // -------------------------------------------------------- CRM activities
    await runner.query(`CREATE TABLE IF NOT EXISTS crm_activities (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      lead_id uuid,
      opportunity_id uuid,
      subject varchar(250) NOT NULL,
      activity_type varchar(20) NOT NULL DEFAULT 'note',
      outcome varchar(20) NOT NULL DEFAULT 'neutral',
      body text NOT NULL DEFAULT '',
      duration_minutes integer NOT NULL DEFAULT 0,
      actor_id uuid,
      actor_name varchar(200) NOT NULL DEFAULT '',
      occurred_at timestamp NOT NULL DEFAULT now(),
      follow_up_at timestamp,
      created_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_crm_activity_type" CHECK (activity_type IN ('call','email','meeting','note','task','visit','demo')),
      CONSTRAINT "CHK_crm_activity_outcome" CHECK (outcome IN ('neutral','positive','negative','no_response','follow_up')),
      CONSTRAINT "CHK_crm_activity_duration" CHECK (duration_minutes >= 0)
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_crm_activities_org_lead" ON crm_activities (organization_id, lead_id, occurred_at DESC)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_crm_activities_org_opp" ON crm_activities (organization_id, opportunity_id, occurred_at DESC)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_crm_activities_org_actor" ON crm_activities (organization_id, actor_id, occurred_at DESC)`,
    );

    // -------------------------------------------------------- Asset serials
    await runner.query(`CREATE TABLE IF NOT EXISTS asset_serials (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      serial_number varchar(120) NOT NULL,
      sku varchar(120) NOT NULL DEFAULT '',
      item_name varchar(300) NOT NULL,
      product_id uuid,
      warehouse_id uuid,
      warehouse_name varchar(200) NOT NULL DEFAULT '',
      production_order_id uuid,
      production_order_number varchar(80) NOT NULL DEFAULT '',
      source varchar(20) NOT NULL DEFAULT 'manual',
      status varchar(20) NOT NULL DEFAULT 'in_stock',
      inventory_item_id uuid,
      current_holder varchar(300) NOT NULL DEFAULT '',
      customer_name varchar(200) NOT NULL DEFAULT '',
      customer_reference varchar(120) NOT NULL DEFAULT '',
      manufactured_date date,
      warranty_expiry date,
      scrapped_at date,
      scrap_reason varchar(300) NOT NULL DEFAULT '',
      notes text NOT NULL DEFAULT '',
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_asset_serial_status" CHECK (status IN ('in_stock','allocated','in_service','scrapped'))
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_asset_serial_number" ON asset_serials (organization_id, serial_number)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_asset_serials_org_status" ON asset_serials (organization_id, status, created_at DESC)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_asset_serials_sku" ON asset_serials (organization_id, sku)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS asset_serial_events (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      serial_id uuid NOT NULL REFERENCES asset_serials(id) ON DELETE CASCADE,
      kind varchar(40) NOT NULL,
      message varchar(500) NOT NULL,
      from_status varchar(40) NOT NULL DEFAULT '',
      to_status varchar(40) NOT NULL DEFAULT '',
      actor_id uuid,
      actor_name varchar(200) NOT NULL DEFAULT '',
      metadata text,
      created_at timestamp NOT NULL DEFAULT now()
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_asset_serial_events" ON asset_serial_events (serial_id, created_at DESC)`,
    );

    // ---------------------------------------------------- Production orders
    await runner.query(`CREATE TABLE IF NOT EXISTS production_orders (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      mo_number varchar(80) NOT NULL,
      title varchar(300) NOT NULL,
      sku varchar(120) NOT NULL DEFAULT '',
      item_name varchar(300) NOT NULL,
      product_id uuid,
      blueprint_id uuid,
      warehouse_id uuid NOT NULL,
      quantity numeric(14,4) NOT NULL DEFAULT 0,
      produced_quantity numeric(14,4) NOT NULL DEFAULT 0,
      scrapped_quantity numeric(14,4) NOT NULL DEFAULT 0,
      status varchar(30) NOT NULL DEFAULT 'draft',
      priority varchar(20) NOT NULL DEFAULT 'normal',
      planned_start_date date,
      planned_end_date date,
      due_date date,
      released_by uuid,
      released_by_name varchar(200) NOT NULL DEFAULT '',
      released_at timestamp,
      started_at timestamp,
      completed_at timestamp,
      cancelled_at timestamp,
      cancel_reason varchar(500) NOT NULL DEFAULT '',
      notes text NOT NULL DEFAULT '',
      track_serials boolean NOT NULL DEFAULT false,
      serial_prefix varchar(80),
      version integer NOT NULL DEFAULT 1,
      created_by uuid,
      created_by_name varchar(200) NOT NULL DEFAULT '',
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_production_order_status" CHECK (status IN ('draft','planned','released','in_progress','completed','cancelled')),
      CONSTRAINT "CHK_production_order_priority" CHECK (priority IN ('low','normal','high','urgent')),
      CONSTRAINT "CHK_production_order_quantity" CHECK (quantity > 0),
      CONSTRAINT "CHK_production_order_produced" CHECK (produced_quantity >= 0),
      CONSTRAINT "CHK_production_order_scrapped" CHECK (scrapped_quantity >= 0)
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_production_orders_number" ON production_orders (organization_id, mo_number)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_production_orders_org_status" ON production_orders (organization_id, status, planned_start_date)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS production_order_components (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      production_order_id uuid NOT NULL REFERENCES production_orders(id) ON DELETE CASCADE,
      sku varchar(100) NOT NULL DEFAULT '',
      component_name varchar(300) NOT NULL,
      unit varchar(50) NOT NULL DEFAULT '',
      per_unit_quantity numeric(14,4) NOT NULL DEFAULT 0,
      required_quantity numeric(14,4) NOT NULL DEFAULT 0,
      reserved_quantity numeric(14,4) NOT NULL DEFAULT 0,
      issued_quantity numeric(14,4) NOT NULL DEFAULT 0,
      estimated_unit_cost numeric(12,2) NOT NULL DEFAULT 0,
      source varchar(20) NOT NULL DEFAULT 'manual',
      bom_item_id uuid,
      inventory_item_id uuid,
      status varchar(30) NOT NULL DEFAULT 'pending',
      sort_order integer NOT NULL DEFAULT 0,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_production_component_status" CHECK (status IN ('pending','reserved','issued','returned')),
      CONSTRAINT "CHK_production_component_required" CHECK (required_quantity > 0),
      CONSTRAINT "CHK_production_component_reserved" CHECK (reserved_quantity >= 0),
      CONSTRAINT "CHK_production_component_issued" CHECK (issued_quantity >= 0)
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_production_component_mo" ON production_order_components (production_order_id, sku)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS production_order_operations (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      production_order_id uuid NOT NULL REFERENCES production_orders(id) ON DELETE CASCADE,
      sequence integer NOT NULL DEFAULT 10,
      work_center varchar(120) NOT NULL DEFAULT '',
      name varchar(200) NOT NULL,
      assignee_id uuid,
      assignee_name varchar(200) NOT NULL DEFAULT '',
      status varchar(20) NOT NULL DEFAULT 'pending',
      completed_quantity numeric(14,4) NOT NULL DEFAULT 0,
      scrap_quantity numeric(14,4) NOT NULL DEFAULT 0,
      planned_hours numeric(12,2) NOT NULL DEFAULT 0,
      actual_hours numeric(12,2) NOT NULL DEFAULT 0,
      started_at timestamp,
      completed_at timestamp,
      notes text NOT NULL DEFAULT '',
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_production_operation_status" CHECK (status IN ('pending','in_progress','done','skipped')),
      CONSTRAINT "CHK_production_operation_scrap" CHECK (scrap_quantity >= 0)
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_production_operation_mo" ON production_order_operations (production_order_id, sequence)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS production_order_events (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      production_order_id uuid NOT NULL REFERENCES production_orders(id) ON DELETE CASCADE,
      kind varchar(40) NOT NULL,
      message varchar(500) NOT NULL,
      actor_id uuid,
      actor_name varchar(200) NOT NULL DEFAULT '',
      client_request_id varchar(80),
      metadata text,
      created_at timestamp NOT NULL DEFAULT now()
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_production_event_mo" ON production_order_events (production_order_id, created_at DESC)`,
    );
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_production_event_request" ON production_order_events (organization_id, production_order_id, kind, client_request_id)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('DROP TABLE IF EXISTS production_order_events');
    await runner.query('DROP TABLE IF EXISTS production_order_operations');
    await runner.query('DROP TABLE IF EXISTS production_order_components');
    await runner.query('DROP TABLE IF EXISTS production_orders');
    await runner.query('DROP TABLE IF EXISTS asset_serial_events');
    await runner.query('DROP TABLE IF EXISTS asset_serials');
    await runner.query('DROP TABLE IF EXISTS crm_activities');
    await runner.query('DROP TABLE IF EXISTS crm_opportunities');
    await runner.query('DROP TABLE IF EXISTS crm_leads');
  }
}