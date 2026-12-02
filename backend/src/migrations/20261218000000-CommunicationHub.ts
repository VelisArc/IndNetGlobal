import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Communication Hub: omnichannel channels, resolved contacts, channel
 * identities, conversations, the append-only message log, routing rules and
 * approved reply snippets.
 */
export class CommunicationHub20261218000000 implements MigrationInterface {
  name = 'CommunicationHub20261218000000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;

    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`CREATE TABLE IF NOT EXISTS comm_channels (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      channel_code varchar(40) NOT NULL,
      name varchar(160) NOT NULL,
      channel_type varchar(20) NOT NULL DEFAULT 'email',
      address varchar(300) NOT NULL DEFAULT '',
      status varchar(20) NOT NULL DEFAULT 'active',
      first_response_minutes integer NOT NULL DEFAULT 60,
      window_start_hour integer NOT NULL DEFAULT 9,
      window_end_hour integer NOT NULL DEFAULT 17,
      window_days_mask integer NOT NULL DEFAULT 31,
      auto_assign boolean NOT NULL DEFAULT true,
      notes text NOT NULL DEFAULT '',
      created_by uuid,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_comm_channel_type" CHECK ("channel_type" IN ('email','whatsapp','sms','web_chat','voice','portal','social')),
      CONSTRAINT "CHK_comm_channel_status" CHECK ("status" IN ('active','paused','archived')),
      CONSTRAINT "CHK_comm_channel_sla" CHECK (first_response_minutes > 0),
      CONSTRAINT "CHK_comm_channel_window" CHECK (window_end_hour > window_start_hour)
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_comm_channel_code" ON comm_channels (organization_id, channel_code)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_comm_channel_org_status" ON comm_channels (organization_id, status, created_at)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS comm_contacts (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      display_name varchar(200) NOT NULL,
      primary_email varchar(200) NOT NULL DEFAULT '',
      primary_phone varchar(40) NOT NULL DEFAULT '',
      company_name varchar(120) NOT NULL DEFAULT '',
      country_code varchar(60) NOT NULL DEFAULT '',
      identity_count integer NOT NULL DEFAULT 0,
      conversation_count integer NOT NULL DEFAULT 0,
      engagement_score numeric(5,2) NOT NULL DEFAULT 50,
      do_not_disturb boolean NOT NULL DEFAULT false,
      open_conversations integer NOT NULL DEFAULT 0,
      sla_breaches integer NOT NULL DEFAULT 0,
      status varchar(20) NOT NULL DEFAULT 'active',
      merged_into_id uuid,
      notes text NOT NULL DEFAULT '',
      created_by uuid,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_comm_contact_status" CHECK ("status" IN ('active','blocked','merged'))
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_comm_contact_email" ON comm_contacts (organization_id, primary_email)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_comm_contact_org_status" ON comm_contacts (organization_id, status, created_at)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS comm_identities (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      contact_id uuid NOT NULL,
      channel_type varchar(20) NOT NULL,
      handle varchar(320) NOT NULL,
      handle_key varchar(320) NOT NULL,
      verified boolean NOT NULL DEFAULT false,
      created_by uuid,
      created_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_comm_identity_channel" CHECK ("channel_type" IN ('email','whatsapp','sms','web_chat','voice','portal','social'))
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_comm_identity_handle" ON comm_identities (organization_id, channel_type, handle_key)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_comm_identity_contact" ON comm_identities (organization_id, contact_id)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS comm_conversations (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      conversation_number varchar(40) NOT NULL,
      channel_id uuid NOT NULL,
      channel_name varchar(160) NOT NULL DEFAULT '',
      contact_id uuid NOT NULL,
      contact_name varchar(200) NOT NULL DEFAULT '',
      subject varchar(400) NOT NULL DEFAULT '',
      state varchar(20) NOT NULL DEFAULT 'open',
      priority varchar(16) NOT NULL DEFAULT 'normal',
      assigned_to uuid,
      assigned_to_name varchar(200) NOT NULL DEFAULT '',
      tags text NOT NULL DEFAULT '',
      message_count integer NOT NULL DEFAULT 0,
      first_responded_at timestamp without time zone,
      sla_due_at timestamp without time zone,
      sla_breached boolean NOT NULL DEFAULT false,
      last_message_at timestamp without time zone,
      reopened_count integer NOT NULL DEFAULT 0,
      resolution_note text NOT NULL DEFAULT '',
      created_by uuid,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_comm_conversation_state" CHECK ("state" IN ('open','pending','escalated','resolved','closed')),
      CONSTRAINT "CHK_comm_conversation_priority" CHECK ("priority" IN ('low','normal','high','urgent')),
      CONSTRAINT "CHK_comm_conversation_reopened" CHECK (reopened_count >= 0)
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_comm_conversation_number" ON comm_conversations (organization_id, conversation_number)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_comm_conv_org_state" ON comm_conversations (organization_id, state, created_at)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_comm_conv_contact" ON comm_conversations (organization_id, contact_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_comm_conv_assignee" ON comm_conversations (organization_id, assigned_to, state)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS comm_messages (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      conversation_id uuid NOT NULL,
      conversation_number varchar(40) NOT NULL DEFAULT '',
      direction varchar(16) NOT NULL,
      status varchar(16) NOT NULL DEFAULT 'queued',
      author varchar(200) NOT NULL DEFAULT '',
      author_user_id uuid,
      body text NOT NULL,
      attachment_path varchar(500) NOT NULL DEFAULT '',
      attachment_count integer NOT NULL DEFAULT 0,
      provider_message_id varchar(40) NOT NULL DEFAULT '',
      failure_reason text NOT NULL DEFAULT '',
      is_internal_note boolean NOT NULL DEFAULT false,
      created_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_comm_message_direction" CHECK ("direction" IN ('inbound','outbound')),
      CONSTRAINT "CHK_comm_message_status" CHECK ("status" IN ('queued','sent','delivered','read','failed')),
      CONSTRAINT "CHK_comm_message_body" CHECK (char_length(body) > 0)
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_comm_message_conversation" ON comm_messages (organization_id, conversation_id, created_at)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS comm_routing_rules (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      name varchar(120) NOT NULL,
      description text NOT NULL DEFAULT '',
      priority integer NOT NULL DEFAULT 100,
      is_active boolean NOT NULL DEFAULT true,
      match_channel varchar(20) NOT NULL DEFAULT 'any',
      match_keyword varchar(200) NOT NULL DEFAULT '',
      match_min_priority varchar(16) NOT NULL DEFAULT 'low',
      target_type varchar(20) NOT NULL,
      target_value varchar(160) NOT NULL DEFAULT '',
      matched_count integer NOT NULL DEFAULT 0,
      created_by uuid,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_comm_rule_channel" CHECK ("match_channel" = 'any' OR "match_channel" IN ('email','whatsapp','sms','web_chat','voice','portal','social')),
      CONSTRAINT "CHK_comm_rule_target" CHECK ("target_type" IN ('member','role','queue')),
      CONSTRAINT "CHK_comm_rule_priority" CHECK (priority >= 0)
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_comm_rule_name" ON comm_routing_rules (organization_id, name)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_comm_rule_org_active" ON comm_routing_rules (organization_id, is_active, priority)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS comm_snippets (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      shortcut varchar(60) NOT NULL,
      title varchar(200) NOT NULL,
      body text NOT NULL,
      channel_scope varchar(200) NOT NULL DEFAULT '',
      status varchar(20) NOT NULL DEFAULT 'draft',
      usage_count integer NOT NULL DEFAULT 0,
      created_by uuid,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_comm_snippet_status" CHECK ("status" IN ('draft','active','archived')),
      CONSTRAINT "CHK_comm_snippet_body" CHECK (char_length(body) > 0)
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_comm_snippet_code" ON comm_snippets (organization_id, shortcut)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_comm_snippet_org_status" ON comm_snippets (organization_id, status, usage_count)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`DROP TABLE IF EXISTS comm_snippets`);
    await runner.query(`DROP TABLE IF EXISTS comm_routing_rules`);
    await runner.query(`DROP TABLE IF EXISTS comm_messages`);
    await runner.query(`DROP TABLE IF EXISTS comm_conversations`);
    await runner.query(`DROP TABLE IF EXISTS comm_identities`);
    await runner.query(`DROP TABLE IF EXISTS comm_contacts`);
    await runner.query(`DROP TABLE IF EXISTS comm_channels`);
  }
}