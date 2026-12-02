import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * EDI Engine: trading partners, inbound/outbound interchanges, transactions,
 * segments, elements, field mappings and acknowledgments (997/999). Additive
 * only; SQLite builds its schema from the entities.
 */
export class EdiEngine20261231000000 implements MigrationInterface {
  name = 'EdiEngine20261231000000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS edi_partners (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        partner_code varchar(80) NOT NULL,
        name varchar(200) NOT NULL,
        contact_name varchar(200),
        contact_email varchar(200),
        protocol varchar(16) NOT NULL DEFAULT 'x12' CHECK (protocol IN ('x12','edifact')),
        sender_id varchar(60) NOT NULL,
        receiver_id varchar(60) NOT NULL,
        qualifier_sender varchar(10) NOT NULL DEFAULT 'ZZ',
        qualifier_receiver varchar(10) NOT NULL DEFAULT 'ZZ',
        communication_method varchar(30) NOT NULL DEFAULT 'as2',
        as2_endpoint varchar(500),
        as2_from varchar(120),
        as2_to varchar(120),
        certificate_ref varchar(200),
        sftp_config jsonb,
        is_production boolean NOT NULL DEFAULT false,
        status varchar(16) NOT NULL DEFAULT 'pending' CHECK (status IN ('active','inactive','pending','suspended')),
        created_by uuid NOT NULL,
        notes text,
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS UQ_edi_partner_code ON edi_partners (organization_id, partner_code)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_edi_partner_org_status ON edi_partners (organization_id, status)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_edi_partner_org_protocol ON edi_partners (organization_id, protocol)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS edi_interchanges (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        partner_id uuid NOT NULL REFERENCES edi_partners(id) ON DELETE CASCADE,
        direction varchar(10) NOT NULL CHECK (direction IN ('inbound','outbound')),
        protocol varchar(16) NOT NULL,
        control_number varchar(40) NOT NULL,
        sender_id varchar(60) NOT NULL,
        receiver_id varchar(60) NOT NULL,
        sender_qualifier varchar(10) NOT NULL,
        receiver_qualifier varchar(10) NOT NULL,
        raw_payload text,
        functional_groups jsonb,
        status varchar(16) NOT NULL DEFAULT 'received' CHECK (status IN ('received','processing','processed','failed','acknowledged')),
        received_at timestamp without time zone,
        processed_at timestamp without time zone,
        error_message text,
        ack_sent boolean NOT NULL DEFAULT false,
        created_by uuid NOT NULL,
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS UQ_edi_interchange_control ON edi_interchanges (organization_id, control_number)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_edi_interchange_org_direction ON edi_interchanges (organization_id, direction)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_edi_interchange_org_status ON edi_interchanges (organization_id, status)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_edi_interchange_org_created ON edi_interchanges (organization_id, created_at)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_edi_interchange_partner ON edi_interchanges (organization_id, partner_id)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS edi_transactions (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        interchange_id uuid NOT NULL REFERENCES edi_interchanges(id) ON DELETE CASCADE,
        transaction_type varchar(10) NOT NULL,
        transaction_control_number varchar(40) NOT NULL,
        raw_segment_data text,
        parsed_data jsonb,
        status varchar(16) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','mapped','internal_created','failed')),
        internal_document_id uuid,
        internal_document_type varchar(40),
        error_message text,
        mapped_at timestamp without time zone,
        created_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS UQ_edi_transaction_control ON edi_transactions (organization_id, interchange_id, transaction_control_number)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_edi_transaction_org_status ON edi_transactions (organization_id, status)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_edi_transaction_org_type ON edi_transactions (organization_id, transaction_type)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_edi_transaction_interchange ON edi_transactions (organization_id, interchange_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_edi_transaction_org_created ON edi_transactions (organization_id, created_at)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS edi_segments (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        transaction_id uuid NOT NULL REFERENCES edi_transactions(id) ON DELETE CASCADE,
        segment_id varchar(10) NOT NULL,
        segment_order integer NOT NULL DEFAULT 0,
        elements jsonb,
        raw_data text,
        created_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_edi_segment_transaction ON edi_segments (organization_id, transaction_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_edi_segment_order ON edi_segments (organization_id, transaction_id, segment_order)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS edi_elements (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        segment_id uuid NOT NULL REFERENCES edi_segments(id) ON DELETE CASCADE,
        element_position integer NOT NULL DEFAULT 0,
        element_id varchar(20),
        value text,
        data_type varchar(20),
        is_composite boolean NOT NULL DEFAULT false,
        composite_values jsonb,
        created_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_edi_element_segment ON edi_elements (organization_id, segment_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_edi_element_position ON edi_elements (organization_id, segment_id, element_position)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS edi_mappings (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        mapping_name varchar(200) NOT NULL,
        direction varchar(10) NOT NULL CHECK (direction IN ('inbound','outbound')),
        transaction_type varchar(10) NOT NULL,
        source_protocol varchar(20) NOT NULL,
        source_schema jsonb,
        target_schema jsonb,
        field_mappings jsonb NOT NULL DEFAULT '[]',
        description text,
        status varchar(16) NOT NULL DEFAULT 'draft' CHECK (status IN ('active','inactive','draft')),
        created_by uuid NOT NULL,
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS UQ_edi_mapping_name ON edi_mappings (organization_id, mapping_name)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_edi_mapping_org_status ON edi_mappings (organization_id, status)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_edi_mapping_org_type ON edi_mappings (organization_id, transaction_type)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_edi_mapping_org_direction ON edi_mappings (organization_id, direction)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS edi_acknowledgments (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        interchange_id uuid NOT NULL REFERENCES edi_interchanges(id) ON DELETE CASCADE,
        ack_type varchar(10) NOT NULL,
        ack_control_number varchar(40) NOT NULL,
        status varchar(16) NOT NULL DEFAULT 'pending' CHECK (status IN ('accepted','rejected','partial','pending')),
        transaction_accepted_count integer NOT NULL DEFAULT 0,
        transaction_rejected_count integer NOT NULL DEFAULT 0,
        error_notes jsonb,
        raw_ack_payload text,
        sent_at timestamp without time zone,
        created_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_edi_ack_interchange ON edi_acknowledgments (organization_id, interchange_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_edi_ack_org_status ON edi_acknowledgments (organization_id, status)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_edi_ack_org_type ON edi_acknowledgments (organization_id, ack_type)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    for (const table of [
      'edi_acknowledgments',
      'edi_mappings',
      'edi_elements',
      'edi_segments',
      'edi_transactions',
      'edi_interchanges',
      'edi_partners',
    ]) {
      await runner.query(`DROP TABLE IF EXISTS ${table}`);
    }
  }
}
