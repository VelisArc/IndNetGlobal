import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Push Notifications: device registration, campaigns, delivery tracking.
 */
export class PushNotifications20261201030000 implements MigrationInterface {
  name = 'PushNotifications20261201030000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;

    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`CREATE TABLE IF NOT EXISTS push_devices (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      user_id uuid,
      provider varchar(20) NOT NULL,
      device_token varchar(255) NOT NULL,
      device_model varchar(100),
      os varchar(100),
      os_version varchar(50),
      app_version varchar(100),
      metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
      is_active boolean NOT NULL DEFAULT true,
      last_seen_at timestamp,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now()
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_push_device_token" ON push_devices (provider, device_token)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_push_device_org_user" ON push_devices (organization_id, user_id)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS push_campaigns (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      name varchar(200) NOT NULL,
      title text NOT NULL,
      body text NOT NULL,
      data jsonb NOT NULL DEFAULT '{}'::jsonb,
      target_user_ids jsonb NOT NULL DEFAULT '[]'::jsonb,
      target_roles jsonb NOT NULL DEFAULT '[]'::jsonb,
      status varchar(20) NOT NULL DEFAULT 'draft',
      scheduled_at timestamp,
      total_recipients integer NOT NULL DEFAULT 0,
      sent_count integer NOT NULL DEFAULT 0,
      delivered_count integer NOT NULL DEFAULT 0,
      failed_count integer NOT NULL DEFAULT 0,
      created_by uuid,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now()
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_push_campaign_org_status" ON push_campaigns (organization_id, status)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_push_campaign_org_created" ON push_campaigns (organization_id, created_at)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS push_notifications (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      user_id uuid,
      campaign_id uuid,
      provider varchar(20) NOT NULL,
      device_token varchar(255) NOT NULL,
      title text NOT NULL,
      body text NOT NULL,
      data jsonb NOT NULL DEFAULT '{}'::jsonb,
      status varchar(20) NOT NULL DEFAULT 'pending',
      provider_message_id text,
      error_message text,
      sent_at timestamp,
      delivered_at timestamp,
      retry_count integer NOT NULL DEFAULT 0,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now()
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_push_notif_org_status" ON push_notifications (organization_id, status)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_push_notif_org_created" ON push_notifications (organization_id, created_at)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_push_notif_campaign" ON push_notifications (campaign_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_push_notif_user" ON push_notifications (user_id, created_at)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('DROP TABLE IF EXISTS push_notifications');
    await runner.query('DROP TABLE IF EXISTS push_campaigns');
    await runner.query('DROP TABLE IF EXISTS push_devices');
  }
}
