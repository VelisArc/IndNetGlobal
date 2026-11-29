import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Milestone escrow & supplier settlement.
 *
 * Two additive tables: a per-purchase-order schedule of milestones and an
 * append-only ledger of movements against them. No cross-module foreign keys —
 * `escrow_milestones.purchase_order_id` points at the procurement table as a
 * plain indexed column, and `escrow_movements.payment_transaction_id` points at
 * the payment table the same way, so those domains keep sole write ownership.
 */
export class EscrowMilestones20261130130000 implements MigrationInterface {
  name = 'EscrowMilestones20261130130000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;

    await runner.query(`CREATE TABLE IF NOT EXISTS escrow_milestones (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      purchase_order_id uuid NOT NULL,
      po_number varchar(120) NOT NULL,
      supplier_name varchar(300) NOT NULL DEFAULT '',
      sequence integer NOT NULL DEFAULT 1,
      name varchar(200) NOT NULL,
      description varchar(500) NOT NULL DEFAULT '',
      release_rule varchar(20) NOT NULL DEFAULT 'percent',
      amount numeric(15,2) NOT NULL,
      currency varchar(10) NOT NULL DEFAULT 'INR',
      due_date date,
      status varchar(20) NOT NULL DEFAULT 'pending',
      evidence_reference varchar(200),
      funded_at timestamp,
      released_at timestamp,
      released_by uuid,
      release_note varchar(500),
      created_by uuid,
      version integer NOT NULL DEFAULT 1,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_escrow_milestone_amount" CHECK (amount > 0),
      CONSTRAINT "CHK_escrow_milestone_rule" CHECK (release_rule IN ('percent','on_receipt','on_invoice','manual')),
      CONSTRAINT "CHK_escrow_milestone_status" CHECK (status IN ('pending','funded','held','released','refunded','cancelled'))
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_escrow_milestone_po_sequence" ON escrow_milestones (purchase_order_id, sequence)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_escrow_milestone_po" ON escrow_milestones (purchase_order_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_escrow_milestone_org_status" ON escrow_milestones (organization_id, status, due_date)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS escrow_movements (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      milestone_id uuid NOT NULL REFERENCES escrow_milestones(id) ON DELETE CASCADE,
      movement_type varchar(20) NOT NULL DEFAULT 'fund',
      amount numeric(15,2) NOT NULL DEFAULT 0,
      currency varchar(10) NOT NULL DEFAULT 'INR',
      payment_method varchar(60) NOT NULL DEFAULT 'escrow',
      reference varchar(200),
      note varchar(300),
      recorded_by uuid,
      payment_transaction_id uuid,
      created_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_escrow_movement_type" CHECK (movement_type IN ('fund','release','refund','hold','unhold')),
      CONSTRAINT "CHK_escrow_movement_amount" CHECK (amount >= 0)
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_escrow_movement_milestone" ON escrow_movements (milestone_id, created_at ASC)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_escrow_movement_org_created" ON escrow_movements (organization_id, created_at DESC)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('DROP TABLE IF EXISTS escrow_movements');
    await runner.query('DROP TABLE IF EXISTS escrow_milestones');
  }
}