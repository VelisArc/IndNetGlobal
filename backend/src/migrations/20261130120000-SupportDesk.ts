import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Support Desk / Helpdesk with SLA.
 *
 * Tickets carry requester, assignee, category, priority and per-priority SLA
 * due clocks; messages form the thread (internal notes are agent-only); SLA
 * policies scope to an organization or to the whole platform.
 *
 * The "at most one active policy per (organization_id, priority)" invariant is
 * enforced in `SupportService`, not by a partial unique index, so the schema
 * stays portable across the PostgreSQL and SQLite drivers used in this repo.
 */
export class SupportDesk20261130120000 implements MigrationInterface {
  name = 'SupportDesk20261130120000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;

    await runner.query(`CREATE TABLE IF NOT EXISTS support_sla_policies (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar,
      name varchar(120) NOT NULL,
      priority varchar(20) NOT NULL DEFAULT 'normal',
      first_response_minutes integer NOT NULL,
      resolution_minutes integer NOT NULL,
      is_active boolean NOT NULL DEFAULT true,
      escalation_role varchar(60),
      created_by uuid,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_support_sla_policy_minutes" CHECK (first_response_minutes > 0 AND resolution_minutes > 0)
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_support_sla_policies_scope" ON support_sla_policies (organization_id, priority, is_active)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS support_tickets (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      ticket_number varchar(40) NOT NULL,
      subject varchar(240) NOT NULL,
      description text NOT NULL DEFAULT '',
      category varchar(20) NOT NULL DEFAULT 'other',
      priority varchar(20) NOT NULL DEFAULT 'normal',
      status varchar(24) NOT NULL DEFAULT 'open',
      requester_user_id uuid NOT NULL,
      assigned_to_user_id uuid,
      sla_policy_id uuid,
      first_response_due_at timestamp,
      resolution_due_at timestamp,
      first_response_at timestamp,
      resolved_at timestamp,
      closed_at timestamp,
      csat_score integer,
      csat_comment varchar(500),
      channel varchar(20) NOT NULL DEFAULT 'workspace',
      created_by uuid,
      version integer NOT NULL DEFAULT 1,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_support_ticket_category" CHECK (category IN ('billing','orders','technical','account','quality','logistics','other')),
      CONSTRAINT "CHK_support_ticket_priority" CHECK (priority IN ('low','normal','high','urgent')),
      CONSTRAINT "CHK_support_ticket_status" CHECK (status IN ('open','pending','awaiting_customer','solved','closed')),
      CONSTRAINT "CHK_support_ticket_channel" CHECK (channel IN ('workspace','email')),
      CONSTRAINT "CHK_support_ticket_csat" CHECK (csat_score IS NULL OR (csat_score >= 1 AND csat_score <= 5))
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_support_ticket_number" ON support_tickets (organization_id, ticket_number)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_support_tickets_org_status" ON support_tickets (organization_id, status, created_at DESC)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_support_tickets_org_assignee" ON support_tickets (organization_id, assigned_to_user_id, status)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_support_tickets_first_response_due" ON support_tickets (status, first_response_due_at)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS support_messages (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      ticket_id uuid NOT NULL REFERENCES support_tickets(id) ON DELETE CASCADE,
      organization_id varchar NOT NULL,
      author_user_id uuid,
      author_type varchar(20) NOT NULL DEFAULT 'customer',
      body text NOT NULL,
      is_internal_note boolean NOT NULL DEFAULT false,
      created_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_support_message_author_type" CHECK (author_type IN ('customer','agent','system'))
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_support_messages_ticket_thread" ON support_messages (ticket_id, created_at ASC)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('DROP TABLE IF EXISTS support_messages');
    await runner.query('DROP TABLE IF EXISTS support_tickets');
    await runner.query('DROP TABLE IF EXISTS support_sla_policies');
  }
}