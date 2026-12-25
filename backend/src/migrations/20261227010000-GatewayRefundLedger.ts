import { MigrationInterface, QueryRunner } from 'typeorm';

export class GatewayRefundLedger20261227010000 implements MigrationInterface {
  name = 'GatewayRefundLedger20261227010000';
  async up(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE TABLE IF NOT EXISTS payment_gateway_refunds (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(), organization_id varchar(100) NOT NULL,
      gateway_order_id uuid NOT NULL REFERENCES payment_gateway_orders(id) ON DELETE RESTRICT,
      request_id varchar(36) NOT NULL,
      amount numeric(15,2) NOT NULL CHECK (amount > 0), currency varchar(10) NOT NULL,
      provider varchar(50) NOT NULL, status varchar(30) NOT NULL, reason text NOT NULL,
      provider_refund_id varchar(200), created_by varchar(100), reconciled_by varchar(100),
      reconciliation_evidence text, reconciled_at timestamp,
      created_at timestamp NOT NULL DEFAULT now(), updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_gateway_refund_status" CHECK (status IN ('processing','pending','processed','failed','review_required'))
    )`);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_gateway_refund_request" ON payment_gateway_refunds (gateway_order_id, request_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_gateway_refund_org_order" ON payment_gateway_refunds (organization_id, gateway_order_id)`);
    await runner.query(`ALTER TABLE payment_transactions ADD COLUMN IF NOT EXISTS refund_request_id uuid, ADD COLUMN IF NOT EXISTS gateway_refund_id uuid`);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_payment_refund_request" ON payment_transactions (reference_transaction_id, refund_request_id)`);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_payment_gateway_refund" ON payment_transactions (gateway_refund_id)`);
  }
  async down(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    // Retain financial evidence on rollback. Remove only through an explicit data-retention procedure.
  }
}
