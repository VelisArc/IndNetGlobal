import { MigrationInterface, QueryRunner } from 'typeorm';

export class NotificationDeliveryJobs20261227000000 implements MigrationInterface {
  name = 'NotificationDeliveryJobs20261227000000';

  async up(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE TABLE IF NOT EXISTS notification_delivery_jobs (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(), event_id uuid NOT NULL,
      recipient_user_id varchar NOT NULL, recipient_org_id varchar NOT NULL, recipient_fingerprint varchar(64) NOT NULL,
      channel varchar(20) NOT NULL DEFAULT 'email', status varchar(20) NOT NULL DEFAULT 'pending',
      notification_type varchar(100) NOT NULL, subject varchar(300) NOT NULL, body text NOT NULL,
      attempts integer NOT NULL DEFAULT 0, available_at timestamp NOT NULL,
      lease_token uuid NULL, lease_until timestamp NULL, completed_at timestamp NULL,
      last_error varchar(100) NULL, created_at timestamp NOT NULL DEFAULT now(), updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_notification_delivery_status" CHECK (status IN ('pending','processing','sent','skipped','failed')),
      CONSTRAINT "CHK_notification_delivery_attempts" CHECK (attempts >= 0),
      CONSTRAINT "CHK_notification_delivery_channel" CHECK (channel = 'email')
    )`);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_notification_delivery_event_recipient_channel"
      ON notification_delivery_jobs (event_id, recipient_user_id, channel)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_notification_delivery_due"
      ON notification_delivery_jobs (status, available_at)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_notification_delivery_lease"
      ON notification_delivery_jobs (status, lease_until)`);
  }

  async down(runner: QueryRunner) {
    if (runner.connection.options.type === 'postgres')
      await runner.query('DROP TABLE IF EXISTS notification_delivery_jobs');
  }
}
