import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Outbound messaging over WhatsApp Business and SMS: encrypted channel
 * credentials, reusable templates and a delivery ledger that records skipped
 * sends with their reason instead of silently dropping them.
 */
export class OutboundMessaging20261130140000 implements MigrationInterface {
  name = 'OutboundMessaging20261130140000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;

    await runner.query(`CREATE TABLE IF NOT EXISTS message_channel_configs (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      channel varchar(20) NOT NULL,
      provider varchar(20) NOT NULL,
      sender_id varchar(300) NOT NULL DEFAULT '',
      credentials_encrypted text NOT NULL DEFAULT '',
      is_active boolean NOT NULL DEFAULT false,
      daily_cap integer NOT NULL DEFAULT 2000,
      notes text NOT NULL DEFAULT '',
      last_test_at timestamp,
      last_test_result varchar(200) NOT NULL DEFAULT '',
      updated_by uuid,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_message_channel_channel" CHECK (channel IN ('whatsapp','sms')),
      CONSTRAINT "CHK_message_channel_provider" CHECK (provider IN ('meta_cloud','twilio','gupshup','msg91'))
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_message_channel" ON message_channel_configs (organization_id, channel)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS message_templates (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      name varchar(120) NOT NULL,
      channel varchar(20) NOT NULL,
      category varchar(20) NOT NULL DEFAULT 'transactional',
      subject varchar(200) NOT NULL DEFAULT '',
      body text NOT NULL,
      variables text NOT NULL DEFAULT '[]',
      is_active boolean NOT NULL DEFAULT true,
      created_by uuid,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_message_template_channel" CHECK (channel IN ('whatsapp','sms')),
      CONSTRAINT "CHK_message_template_category" CHECK (category IN ('transactional','marketing'))
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_message_template" ON message_templates (organization_id, channel, name)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS message_sends (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      channel varchar(20) NOT NULL,
      provider varchar(20) NOT NULL DEFAULT '',
      recipient varchar(40) NOT NULL,
      recipient_name varchar(200) NOT NULL DEFAULT '',
      template_name varchar(120) NOT NULL DEFAULT '',
      body text NOT NULL,
      variables text,
      status varchar(20) NOT NULL DEFAULT 'queued',
      provider_message_id varchar(300) NOT NULL DEFAULT '',
      attempts integer NOT NULL DEFAULT 0,
      error varchar(500) NOT NULL DEFAULT '',
      cost_units integer NOT NULL DEFAULT 0,
      sent_at timestamp,
      delivered_at timestamp,
      created_by uuid,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_message_send_channel" CHECK (channel IN ('whatsapp','sms')),
      CONSTRAINT "CHK_message_send_status" CHECK (status IN ('queued','sent','delivered','failed','skipped'))
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_message_send_org_status" ON message_sends (organization_id, status, created_at DESC)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_message_send_cap" ON message_sends (organization_id, channel, created_at DESC)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('DROP TABLE IF EXISTS message_sends');
    await runner.query('DROP TABLE IF EXISTS message_templates');
    await runner.query('DROP TABLE IF EXISTS message_channel_configs');
  }
}