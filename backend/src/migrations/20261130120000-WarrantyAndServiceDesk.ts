import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Warranty / AMC registrations and the after-sales service desk: covered
 * claims, SLA tracking and billed repairs.
 */
export class WarrantyAndServiceDesk20261130120000 implements MigrationInterface {
  name = 'WarrantyAndServiceDesk20261130120000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;

    await runner.query(`CREATE TABLE IF NOT EXISTS warranty_registrations (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      registration_number varchar(80) NOT NULL,
      warranty_type varchar(20) NOT NULL DEFAULT 'standard',
      status varchar(20) NOT NULL DEFAULT 'active',
      serial_id uuid,
      serial_number varchar(120) NOT NULL DEFAULT '',
      sku varchar(120) NOT NULL DEFAULT '',
      item_name varchar(300) NOT NULL,
      product_id uuid,
      marketplace_order_id uuid,
      order_reference varchar(80) NOT NULL DEFAULT '',
      customer_name varchar(300) NOT NULL,
      customer_email varchar(255) NOT NULL DEFAULT '',
      customer_phone varchar(40) NOT NULL DEFAULT '',
      start_date date NOT NULL,
      end_date date NOT NULL,
      sla_hours integer NOT NULL DEFAULT 48,
      visits_included integer NOT NULL DEFAULT 0,
      visits_used integer NOT NULL DEFAULT 0,
      contract_value numeric(15,2) NOT NULL DEFAULT 0,
      currency varchar(10) NOT NULL DEFAULT 'INR',
      coverage text,
      coverage_notes text NOT NULL DEFAULT '',
      terms text NOT NULL DEFAULT '',
      voided_at timestamp,
      void_reason varchar(300) NOT NULL DEFAULT '',
      created_by uuid,
      created_by_name varchar(200) NOT NULL DEFAULT '',
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_warranty_type" CHECK (warranty_type IN ('standard','extended','amc','amc_premium')),
      CONSTRAINT "CHK_warranty_status" CHECK (status IN ('active','expired','void')),
      CONSTRAINT "CHK_warranty_window" CHECK (end_date >= start_date)
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_warranty_number" ON warranty_registrations (organization_id, registration_number)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_warranty_org_status" ON warranty_registrations (organization_id, status, end_date)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS service_tickets (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      ticket_number varchar(80) NOT NULL,
      warranty_id uuid REFERENCES warranty_registrations(id) ON DELETE SET NULL,
      serial_id uuid,
      serial_number varchar(120) NOT NULL DEFAULT '',
      sku varchar(120) NOT NULL DEFAULT '',
      item_name varchar(300) NOT NULL DEFAULT '',
      issue_type varchar(20) NOT NULL DEFAULT 'repair',
      status varchar(20) NOT NULL DEFAULT 'open',
      priority varchar(20) NOT NULL DEFAULT 'normal',
      title varchar(300) NOT NULL,
      description text NOT NULL DEFAULT '',
      customer_name varchar(300) NOT NULL DEFAULT '',
      customer_contact varchar(255) NOT NULL DEFAULT '',
      service_location varchar(500) NOT NULL DEFAULT '',
      assignee_id uuid,
      assignee_name varchar(200) NOT NULL DEFAULT '',
      sla_due_at timestamp,
      resolution text NOT NULL DEFAULT '',
      resolution_cost numeric(15,2) NOT NULL DEFAULT 0,
      currency varchar(10) NOT NULL DEFAULT 'INR',
      covered_by_warranty boolean NOT NULL DEFAULT false,
      resolved_at timestamp,
      closed_at timestamp,
      resolved_by uuid,
      resolved_by_name varchar(200) NOT NULL DEFAULT '',
      created_by uuid,
      created_by_name varchar(200) NOT NULL DEFAULT '',
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_service_ticket_issue" CHECK (issue_type IN ('warranty_claim','amc_service','repair','installation','preventive')),
      CONSTRAINT "CHK_service_ticket_status" CHECK (status IN ('open','assigned','in_progress','on_hold','resolved','closed','cancelled')),
      CONSTRAINT "CHK_service_ticket_priority" CHECK (priority IN ('low','normal','high','urgent')),
      CONSTRAINT "CHK_service_ticket_cost" CHECK (resolution_cost >= 0)
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_service_ticket_number" ON service_tickets (organization_id, ticket_number)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_service_ticket_org_status" ON service_tickets (organization_id, status, sla_due_at)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS service_ticket_events (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      ticket_id uuid NOT NULL REFERENCES service_tickets(id) ON DELETE CASCADE,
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
      `CREATE INDEX IF NOT EXISTS "IDX_service_ticket_events" ON service_ticket_events (ticket_id, created_at DESC)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('DROP TABLE IF EXISTS service_ticket_events');
    await runner.query('DROP TABLE IF EXISTS service_tickets');
    await runner.query('DROP TABLE IF EXISTS warranty_registrations');
  }
}