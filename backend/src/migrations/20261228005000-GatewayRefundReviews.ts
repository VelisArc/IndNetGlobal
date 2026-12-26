import { MigrationInterface, QueryRunner } from 'typeorm';

export class GatewayRefundReviews20261228005000 implements MigrationInterface {
  name = 'GatewayRefundReviews20261228005000';
  async up(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE TABLE IF NOT EXISTS gateway_refund_reviews (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      event_fingerprint varchar(64) NOT NULL, provider varchar(30) NOT NULL,
      provider_order_id varchar(100) NOT NULL, provider_payment_id varchar(100) NOT NULL,
      provider_refund_id varchar(100) NOT NULL, local_refund_id varchar(36),
      amount_minor varchar(20) NOT NULL, currency varchar(3) NOT NULL,
      outcome varchar(20) NOT NULL, reason varchar(20) NOT NULL,
      status varchar(20) NOT NULL DEFAULT 'open', reviewed_by varchar(100),
      review_evidence text, reviewed_at timestamp, created_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_gateway_refund_review_status" CHECK (status IN ('open','reviewed'))
    )`);
    await runner.query('CREATE UNIQUE INDEX IF NOT EXISTS "UQ_gateway_refund_review_event" ON gateway_refund_reviews (event_fingerprint)');
    await runner.query('CREATE INDEX IF NOT EXISTS "IDX_gateway_refund_review_status" ON gateway_refund_reviews (status, created_at)');
  }
  async down(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    const [{ count }] = await runner.query('SELECT COUNT(*) AS count FROM gateway_refund_reviews');
    if (Number(count)) throw new Error('Preserve refund review evidence before rollback');
    await runner.query('DROP TABLE gateway_refund_reviews');
  }
}
