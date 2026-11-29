import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Marketplace escrow / buyer protection: platform-held funds with a protection
 * window, release and refund lifecycle, and an append-only evidence ledger.
 */
export class MarketplaceEscrow20261130130000 implements MigrationInterface {
  name = 'MarketplaceEscrow20261130130000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;

    await runner.query(`CREATE TABLE IF NOT EXISTS escrow_holds (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      hold_number varchar(80) NOT NULL,
      marketplace_order_id uuid NOT NULL,
      order_number varchar(40) NOT NULL,
      buyer_org_id varchar NOT NULL,
      buyer_name varchar(200) NOT NULL DEFAULT '',
      seller_org_id varchar NOT NULL,
      seller_name varchar(200) NOT NULL DEFAULT '',
      product_name varchar(300) NOT NULL DEFAULT '',
      amount numeric(15,2) NOT NULL,
      currency varchar(10) NOT NULL DEFAULT 'INR',
      status varchar(20) NOT NULL DEFAULT 'pending',
      protection_days integer NOT NULL DEFAULT 7,
      funded_at timestamp,
      funding_reference varchar(120) NOT NULL DEFAULT '',
      release_due_at timestamp,
      released_at timestamp,
      release_reference varchar(120) NOT NULL DEFAULT '',
      refunded_at timestamp,
      refund_reason varchar(500) NOT NULL DEFAULT '',
      cancel_reason varchar(500) NOT NULL DEFAULT '',
      dispute_id uuid,
      created_by uuid,
      created_by_name varchar(200) NOT NULL DEFAULT '',
      version integer NOT NULL DEFAULT 1,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_escrow_status" CHECK (status IN ('pending','funded','released','refunded','cancelled')),
      CONSTRAINT "CHK_escrow_amount" CHECK (amount > 0),
      CONSTRAINT "CHK_escrow_protection" CHECK (protection_days >= 1)
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_escrow_order" ON escrow_holds (marketplace_order_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_escrow_org_status" ON escrow_holds (organization_id, status, funded_at)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS escrow_events (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      hold_id uuid NOT NULL REFERENCES escrow_holds(id) ON DELETE CASCADE,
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
      `CREATE INDEX IF NOT EXISTS "IDX_escrow_events" ON escrow_events (hold_id, created_at DESC)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('DROP TABLE IF EXISTS escrow_events');
    await runner.query('DROP TABLE IF EXISTS escrow_holds');
  }
}