import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * EDI & B2B Electronic Document Exchange.
 *
 * Tables:
 *   edi_trading_partners   - trading partner profiles (GLN/DUNS, protocol, credentials)
 *   edi_interchanges       - inbound/outbound interchange envelopes (ISA/UNB)
 *   edi_transaction_sets   - parsed transactions (ST/UNH) mapped to document types
 *   edi_segments           - individual EDI segments within a transaction
 *   edi_messages           - transport queue (AS2/SFTP/HTTPS) with retry
 *   edi_acknowledgments    - 997/999/855/CONTRL/MDN functional acknowledgments
 *   edi_mappings           - EDI segment <-> domain entity field mappings
 *   edi_translation_jobs   - async EDI <-> domain translation jobs
 *   edi_mailboxes          - per-organization AS2/SFTP mailbox endpoints
 */
export class EdiElectronicDataInterchange20261230060000 implements MigrationInterface {
  name = 'EdiElectronicDataInterchange20261230060000';

  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS edi_trading_partners (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        partner_id VARCHAR(80) NOT NULL UNIQUE,
        partner_name VARCHAR(200) NOT NULL,
        gln VARCHAR(20),
        duns VARCHAR(20),
        vat_number VARCHAR(20),
        role VARCHAR(20) NOT NULL DEFAULT 'BOTH' CHECK (role IN ('BUYER','SELLER','BOTH','LOGISTICS','BANK')),
        standard VARCHAR(20) NOT NULL DEFAULT 'X12' CHECK (standard IN ('X12','EDIFACT','TRADACOMS')),
        protocol VARCHAR(20) NOT NULL DEFAULT 'AS2' CHECK (protocol IN ('AS2','SFTP','FTP','HTTPS','FILE','EMAIL')),
        host VARCHAR(200),
        port INTEGER,
        username VARCHAR(200),
        encrypted_password VARCHAR(500),
        as2_from VARCHAR(200),
        as2_to VARCHAR(200),
        as2_certificate TEXT,
        as2_private_key TEXT,
        as2_mdn_requested BOOLEAN NOT NULL DEFAULT FALSE,
        as2_mdn_signed BOOLEAN NOT NULL DEFAULT TRUE,
        mailbox JSONB,
        status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','INACTIVE','PENDING','SUSPENDED')),
        notes TEXT,
        message_count INTEGER NOT NULL DEFAULT 0 CHECK (message_count >= 0),
        error_count INTEGER NOT NULL DEFAULT 0 CHECK (error_count >= 0),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_edi_partner_org ON edi_trading_partners(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_edi_partner_status ON edi_trading_partners(organization_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_edi_partner_standard ON edi_trading_partners(organization_id, standard)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS edi_interchanges (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        partner_id UUID,
        interchange_id VARCHAR(50) NOT NULL,
        direction VARCHAR(20) NOT NULL DEFAULT 'INBOUND' CHECK (direction IN ('INBOUND','OUTBOUND')),
        standard VARCHAR(20) NOT NULL CHECK (standard IN ('X12','EDIFACT','TRADACOMS')),
        sender_id VARCHAR(80),
        receiver_id VARCHAR(80),
        version VARCHAR(20),
        status VARCHAR(20) NOT NULL DEFAULT 'RECEIVED' CHECK (status IN ('RECEIVED','PARSED','VALIDATED','TRANSLATED','ACKNOWLEDGED','ERRORED','SENT','DELIVERED','FAILED')),
        raw_payload TEXT,
        parsed_header JSONB,
        transaction_count INTEGER NOT NULL DEFAULT 0 CHECK (transaction_count >= 0),
        validation_errors JSONB,
        acknowledgment_id VARCHAR(200),
        error_message TEXT,
        retry_count INTEGER NOT NULL DEFAULT 0 CHECK (retry_count >= 0),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_edi_interchange_org ON edi_interchanges(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_edi_interchange_direction ON edi_interchanges(organization_id, direction)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_edi_interchange_status ON edi_interchanges(organization_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_edi_interchange_partner ON edi_interchanges(partner_id, created_at)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_edi_interchange_std ON edi_interchanges(organization_id, standard)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS edi_transaction_sets (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        interchange_id UUID NOT NULL,
        transaction_id VARCHAR(50) NOT NULL,
        transaction_type VARCHAR(20) NOT NULL DEFAULT 'OTHER',
        reference_number VARCHAR(100),
        status VARCHAR(20) NOT NULL DEFAULT 'RECEIVED' CHECK (status IN ('RECEIVED','PARSED','VALIDATED','TRANSLATED','ACKNOWLEDGED','ERRORED','MAPPED','REJECTED')),
        segments JSONB,
        parsed_data JSONB,
        validation_errors JSONB,
        mapped_entity_type VARCHAR(100),
        mapped_entity_id VARCHAR(100),
        error_message TEXT,
        acknowledgment_required BOOLEAN NOT NULL DEFAULT FALSE,
        acknowledgment_id VARCHAR(100),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_edi_tx_interchange ON edi_transaction_sets(interchange_id, transaction_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_edi_tx_org_type ON edi_transaction_sets(organization_id, transaction_type)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_edi_tx_org_status ON edi_transaction_sets(organization_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_edi_tx_ref ON edi_transaction_sets(organization_id, reference_number)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS edi_segments (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        transaction_set_id UUID NOT NULL,
        position INTEGER NOT NULL,
        segment_code VARCHAR(10) NOT NULL,
        elements JSONB NOT NULL DEFAULT '[]'::jsonb,
        element_descriptions JSONB,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_edi_segment_tx ON edi_segments(transaction_set_id, position)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_edi_segment_code ON edi_segments(transaction_set_id, segment_code)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS edi_messages (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        partner_id VARCHAR(100),
        message_control_id VARCHAR(80) NOT NULL,
        direction VARCHAR(20) NOT NULL DEFAULT 'INBOUND' CHECK (direction IN ('INBOUND','OUTBOUND')),
        status VARCHAR(20) NOT NULL DEFAULT 'QUEUED' CHECK (status IN ('QUEUED','TRANSMITTING','SENT','DELIVERED','FAILED','ACKNOWLEDGED','REJECTED')),
        protocol VARCHAR(40),
        payload TEXT,
        encrypted_payload TEXT,
        transport_metadata JSONB,
        attempt_count INTEGER NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
        max_attempts INTEGER NOT NULL DEFAULT 0 CHECK (max_attempts >= 0),
        error_message TEXT,
        acknowledgment_message_id VARCHAR(100),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_edi_message_org_direction ON edi_messages(organization_id, direction)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_edi_message_org_status ON edi_messages(organization_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_edi_message_partner ON edi_messages(organization_id, partner_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_edi_message_control ON edi_messages(message_control_id)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS edi_acknowledgments (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        partner_id VARCHAR(100),
        ack_type VARCHAR(10) NOT NULL CHECK (ack_type IN ('997','999','855','CONTRL','MDN')),
        ack_control_number VARCHAR(50) NOT NULL,
        original_interchange_id VARCHAR(100),
        original_transaction_id VARCHAR(100),
        status VARCHAR(20) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','SENT','DELIVERED','FAILED','REJECTED')),
        result VARCHAR(5) CHECK (result IN ('A','E','R','P')),
        note TEXT,
        transaction_results JSONB,
        payload TEXT,
        error_message TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_edi_ack_org_type ON edi_acknowledgments(organization_id, ack_type)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_edi_ack_org_status ON edi_acknowledgments(organization_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_edi_ack_control ON edi_acknowledgments(ack_control_number)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_edi_ack_orig_interchange ON edi_acknowledgments(original_interchange_id)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS edi_mappings (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        mapping_name VARCHAR(200) NOT NULL,
        transaction_type VARCHAR(20) NOT NULL,
        direction VARCHAR(20) NOT NULL DEFAULT 'INBOUND' CHECK (direction IN ('INBOUND','OUTBOUND')),
        status VARCHAR(20) NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('ACTIVE','INACTIVE','DRAFT')),
        description TEXT,
        segment_mappings JSONB NOT NULL DEFAULT '[]'::jsonb,
        field_mappings JSONB NOT NULL DEFAULT '{}'::jsonb,
        lookup_tables JSONB,
        usage_count INTEGER NOT NULL DEFAULT 0 CHECK (usage_count >= 0),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_edi_mapping_org_type ON edi_mappings(organization_id, transaction_type)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_edi_mapping_org_direction ON edi_mappings(organization_id, direction)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_edi_mapping_org_status ON edi_mappings(organization_id, status)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS edi_translation_jobs (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        transaction_set_id UUID,
        direction VARCHAR(20) NOT NULL DEFAULT 'EDI_TO_DOMAIN' CHECK (direction IN ('EDI_TO_DOMAIN','DOMAIN_TO_EDI')),
        source_entity_type VARCHAR(200) NOT NULL,
        source_entity_id VARCHAR(100),
        target_entity_type VARCHAR(200),
        target_entity_id VARCHAR(100),
        status VARCHAR(20) NOT NULL DEFAULT 'QUEUED' CHECK (status IN ('QUEUED','PROCESSING','COMPLETED','FAILED','REJECTED')),
        input_data JSONB,
        output_data JSONB,
        mapping_applied JSONB,
        error_message TEXT,
        attempt_count INTEGER NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_edi_translation_org_direction ON edi_translation_jobs(organization_id, direction)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_edi_translation_org_status ON edi_translation_jobs(organization_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_edi_translation_tx ON edi_translation_jobs(transaction_set_id)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS edi_mailboxes (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        mailbox_name VARCHAR(100) NOT NULL UNIQUE,
        protocol VARCHAR(20) NOT NULL CHECK (protocol IN ('AS2','SFTP','FTP','HTTPS')),
        endpoint_url VARCHAR(200),
        port INTEGER,
        username VARCHAR(200),
        encrypted_password VARCHAR(500),
        public_certificate TEXT,
        private_key TEXT,
        require_acknowledgment BOOLEAN NOT NULL DEFAULT TRUE,
        max_retries INTEGER NOT NULL DEFAULT 3 CHECK (max_retries >= 0),
        retry_interval_seconds INTEGER NOT NULL DEFAULT 300 CHECK (retry_interval_seconds >= 0),
        status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','INACTIVE','ERROR')),
        last_error TEXT,
        last_checked_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_edi_mailbox_org_protocol ON edi_mailboxes(organization_id, protocol)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_edi_mailbox_org_status ON edi_mailboxes(organization_id, status)`);
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(`DROP TABLE IF EXISTS edi_mailboxes`);
    await runner.query(`DROP TABLE IF EXISTS edi_translation_jobs`);
    await runner.query(`DROP TABLE IF EXISTS edi_mappings`);
    await runner.query(`DROP TABLE IF EXISTS edi_acknowledgments`);
    await runner.query(`DROP TABLE IF EXISTS edi_messages`);
    await runner.query(`DROP TABLE IF EXISTS edi_segments`);
    await runner.query(`DROP TABLE IF EXISTS edi_transaction_sets`);
    await runner.query(`DROP TABLE IF EXISTS edi_interchanges`);
    await runner.query(`DROP TABLE IF EXISTS edi_trading_partners`);
  }
}
