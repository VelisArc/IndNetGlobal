import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Warranty registration, AMC plans and field-service tickets with SLA tracking.
 */
export class WarrantyAndFieldService20261130220000 implements MigrationInterface {
  name = 'WarrantyAndFieldService20261130220000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;

    await runner.query(`CREATE TABLE IF NOT EXISTS warranty_plans (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      name varchar(160) NOT NULL,
      description text NOT NULL DEFAULT '',
      coverage_months integer NOT NULL DEFAULT 12,
      response_hours integer NOT NULL DEFAULT 24,
      resolution_hours integer NOT NULL DEFAULT 120,
      visits_per_year integer NOT NULL DEFAULT 0,
      parts_covered boolean NOT NULL DEFAULT true,
      is_active boolean NOT NULL DEFAULT true,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_warranty_plan_coverage" CHECK (coverage_months >= 1 AND coverage_months <= 120),
      CONSTRAINT "CHK_warranty_plan_response" CHECK (response_hours > 0)
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_warranty_plan_name" ON warranty_plans (organization_id, name)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS warranty_registrations (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      registration_number varchar(80) NOT NULL,
      product_name varchar(300) NOT NULL,
      serial_number varchar(120) NOT NULL DEFAULT '',
      supplier_name varchar(200) NOT NULL DEFAULT '',
      supplier_id varchar(100),
      purchase_order_id varchar(100),
      po_number varchar(100) NOT NULL DEFAULT '',
      invoice_reference varchar(120) NOT NULL DEFAULT '',
      customer_name varchar(200) NOT NULL,
      customer_contact varchar(180) NOT NULL DEFAULT '',
      quantity integer NOT NULL DEFAULT 1,
      warranty_plan_id uuid,
      amc_plan_id varchar(100),
      coverage_months integer NOT NULL DEFAULT 12,
      response_hours integer NOT NULL DEFAULT 24,
      resolution_hours integer NOT NULL DEFAULT 120,
      sold_date date NOT NULL,
      warranty_end_date date NOT NULL,
      status varchar(16) NOT NULL DEFAULT 'active',
      notes text NOT NULL DEFAULT '',
      created_by uuid,
      created_by_name varchar(200) NOT NULL DEFAULT '',
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_warranty_reg_status" CHECK (status IN ('active','expired','void'))
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_warranty_registration_number" ON warranty_registrations (organization_id, registration_number)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_warranty_reg_org_end" ON warranty_registrations (organization_id, warranty_end_date)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS warranty_service_tickets (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      ticket_number varchar(80) NOT NULL,
      registration_id uuid,
      customer_name varchar(200) NOT NULL DEFAULT '',
      customer_contact varchar(180) NOT NULL DEFAULT '',
      title varchar(300) NOT NULL,
      description text NOT NULL DEFAULT '',
      service_type varchar(24) NOT NULL DEFAULT 'warranty_claim',
      priority varchar(16) NOT NULL DEFAULT 'normal',
      status varchar(20) NOT NULL DEFAULT 'open',
      response_due_at timestamp,
      resolution_due_at timestamp,
      assigned_to uuid,
      assigned_to_name varchar(200) NOT NULL DEFAULT '',
      first_response_at timestamp,
      scheduled_at timestamp,
      resolved_at timestamp,
      closed_at timestamp,
      resolution_cost numeric(15,2) NOT NULL DEFAULT 0,
      currency varchar(10) NOT NULL DEFAULT 'INR',
      resolution_notes text NOT NULL DEFAULT '',
      operations_task_id uuid,
      created_by uuid,
      created_by_name varchar(200) NOT NULL DEFAULT '',
      version integer NOT NULL DEFAULT 1,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_warranty_ticket_status" CHECK (status IN ('open','assigned','in_progress','resolved','closed','cancelled')),
      CONSTRAINT "CHK_warranty_ticket_cost" CHECK (resolution_cost >= 0)
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_warranty_ticket_number" ON warranty_service_tickets (organization_id, ticket_number)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_warranty_tickets_org_status" ON warranty_service_tickets (organization_id, status, created_at)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('DROP TABLE IF EXISTS warranty_service_tickets');
    await runner.query('DROP TABLE IF EXISTS warranty_registrations');
    await runner.query('DROP TABLE IF EXISTS warranty_plans');
  }
}