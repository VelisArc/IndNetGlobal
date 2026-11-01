import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Persistent Razorpay webhook ledger. A unique event id makes duplicate
 * deliveries idempotent even when the subscription's last-payment snapshot is
 * not enough to recognise a replay.
 */
export class RazorpayWebhookEvents20261101180000 implements MigrationInterface {
  name = 'RazorpayWebhookEvents20261101180000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    if (queryRunner.connection.options.type !== 'postgres') return;

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS razorpay_webhook_events (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        event_id varchar(200) NOT NULL,
        event_type varchar(80),
        order_id varchar(200),
        payment_id varchar(200),
        status varchar(20) NOT NULL DEFAULT 'processing',
        error text,
        received_at timestamp NOT NULL DEFAULT now(),
        processed_at timestamp
      )
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "IDX_razorpay_webhook_event_id"
        ON razorpay_webhook_events (event_id)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    if (queryRunner.connection.options.type !== 'postgres') return;
    await queryRunner.query(`DROP TABLE IF EXISTS razorpay_webhook_events`);
  }
}
