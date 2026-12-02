import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * EDI Integration.
 *
 * Tables:
 *   edi_trading_partners      - partner master with AS2/SFTP/VAN connection details
 *   edi_documents             - raw and parsed EDI interchanges/documents
 *   edi_mappings              - EDI segment/element -> internal entity mapping rules
 *   edi_transmissions         - transmission attempts, delivery status and retries
 *   edi_acknowledgments       - functional acknowledgments (997/999/CONTRL/MDN)
 *   edi_processed_messages    - per-step processing unit-of-work records
 */
export class EdiIntegration20261219000000 implements MigrationInterface {
  name = 'EdiIntegration20261219000000';

  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS edi_trading_partners (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        partner_code VARCHAR(60) NOT NULL,
        partner_name VARCHAR(200) NOT NULL,
        contact_email VARCHAR(120),
        contact_phone VARCHAR(120),
        status VARCHAR(20) NOT NULL DEFAULT 'pending'
          CHECK (status IN ('active','inactive','suspended','pending')),
        direction VARCHAR(10) NOT NULL DEFAULT 'both'
          CHECK (direction IN ('inbound','outbound','both')),
        protocol VARCHAR(20) NOT NULL DEFAULT 'AS2'
          CHECK (protocol IN ('AS2','SFTP','FTP','HTTP','HTTPS','VAN')),
        standard VARCHAR(20) NOT NULL DEFAULT 'X12'
          CHECK (standard IN ('X12','EDIFACT','TRADACOMS')),
        receiver_qualifier VARCHAR(60),
        receiver_id VARCHAR(60),
        sender_qualifier VARCHAR(60),
        sender_id VARCHAR(60),
        version VARCHAR(60) NOT NULL DEFAULT '00501',
        as2_url TEXT DEFAULT '',
        as2_from VARCHAR(200),
        as2_to VARCHAR(200),
        as2_certificate_id VARCHAR(200),
        require_mdn BOOLEAN NOT NULL DEFAULT TRUE,
        mdn_synchronous BOOLEAN NOT NULL DEFAULT FALSE,
        sftp_host VARCHAR(100),
        sftp_port INTEGER CHECK (sftp_port >= 1 AND sftp_port <= 65535),
        sftp_username VARCHAR(100),
        sftp_password_encrypted TEXT,
        notes TEXT DEFAULT '',
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_edi_partner_code UNIQUE (organization_id, partner_code)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_edi_partner_org_status ON edi_trading_partners(organization_id, status)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS edi_documents (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        partner_id UUID NOT NULL,
        document_type VARCHAR(20) NOT NULL,
        direction VARCHAR(16) NOT NULL DEFAULT 'inbound'
          CHECK (direction IN ('inbound','outbound')),
        status VARCHAR(20) NOT NULL DEFAULT 'received'
          CHECK (status IN ('received','parsed','acknowledged','mapped','failed','rejected','sent','transmitted')),
        control_number VARCHAR(60),
        version VARCHAR(20) NOT NULL DEFAULT '00501',
        functional_group_id VARCHAR(60),
        functional_group_version VARCHAR(10),
        raw_payload TEXT NOT NULL,
        parsed_header JSONB NOT NULL DEFAULT '{}',
        parsed_lines JSONB NOT NULL DEFAULT '[]',
        validation_errors JSONB NOT NULL DEFAULT '{}',
        mapped_payload JSONB NOT NULL DEFAULT '{}',
        validation_score NUMERIC(5,2) NOT NULL DEFAULT 0,
        mapped_entity_type VARCHAR(60),
        mapped_entity_id UUID,
        acknowledgment_number VARCHAR(60),
        acknowledgment_required BOOLEAN NOT NULL DEFAULT FALSE,
        received_at TIMESTAMPTZ,
        transmitted_at TIMESTAMPTZ,
        notes TEXT DEFAULT '',
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_edi_doc_control UNIQUE (organization_id, control_number, standard)
          WHERE control_number IS NOT NULL
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_edi_doc_org_status ON edi_documents(organization_id, status, created_at)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_edi_doc_org_direction ON edi_documents(organization_id, direction)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_edi_doc_partner ON edi_documents(organization_id, partner_id)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS edi_mappings (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        mapping_name VARCHAR(120) NOT NULL,
        description TEXT DEFAULT '',
        standard VARCHAR(20) NOT NULL DEFAULT 'X12',
        direction VARCHAR(16) NOT NULL DEFAULT 'inbound'
          CHECK (direction IN ('inbound','outbound')),
        source_document_type VARCHAR(40) NOT NULL DEFAULT '',
        target_entity VARCHAR(40) NOT NULL DEFAULT 'generic',
        field_mapping TEXT DEFAULT '{}',
        transformation_rules TEXT DEFAULT '{}',
        status VARCHAR(16) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','active','deprecated')),
        is_default BOOLEAN NOT NULL DEFAULT FALSE,
        apply_count INTEGER NOT NULL DEFAULT 0,
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_edi_map_org_target ON edi_mappings(organization_id, target_entity)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_edi_map_org_direction ON edi_mappings(organization_id, direction)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS edi_transmissions (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        partner_id UUID NOT NULL,
        document_id UUID NOT NULL,
        direction VARCHAR(16) NOT NULL DEFAULT 'outbound'
          CHECK (direction IN ('inbound','outbound')),
        status VARCHAR(16) NOT NULL DEFAULT 'queued'
          CHECK (status IN ('queued','sending','sent','delivered','failed','retrying')),
        channel VARCHAR(20) NOT NULL DEFAULT 'AS2'
          CHECK (channel IN ('AS2','SFTP','FTP','HTTP','HTTPS','VAN','EMAIL')),
        attempt_number INTEGER NOT NULL DEFAULT 0,
        max_retries INTEGER NOT NULL DEFAULT 0,
        timeout_seconds INTEGER NOT NULL DEFAULT 300,
        endpoint_url TEXT DEFAULT '',
        request_metadata JSONB NOT NULL DEFAULT '{}',
        response_metadata JSONB NOT NULL DEFAULT '{}',
        message_id TEXT,
        receipt_notification TEXT,
        error_code TEXT,
        error_message TEXT,
        sent_at TIMESTAMPTZ,
        delivered_at TIMESTAMPTZ,
        next_retry_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_edi_trans_org_status ON edi_transmissions(organization_id, status, created_at)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_edi_trans_partner ON edi_transmissions(organization_id, partner_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_edi_trans_document ON edi_transmissions(organization_id, document_id)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS edi_acknowledgments (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        document_id UUID NOT NULL,
        partner_id UUID,
        type VARCHAR(10) NOT NULL DEFAULT '997'
          CHECK (type IN ('997','999','CONTRL','MDN','TA1')),
        acknowledgment_number VARCHAR(60),
        status VARCHAR(16) NOT NULL DEFAULT 'pending'
          CHECK (status IN ('accepted','rejected','partial','pending')),
        accepted_transaction_count TEXT DEFAULT '0',
        rejected_transaction_count TEXT DEFAULT '0',
        accepted_segment_count TEXT DEFAULT '0',
        rejected_segment_count TEXT DEFAULT '0',
        error_segments JSONB NOT NULL DEFAULT '[]',
        raw_ack_payload TEXT DEFAULT '',
        generated_at TIMESTAMPTZ,
        transmitted_at TIMESTAMPTZ,
        notes TEXT DEFAULT '',
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_edi_ack_document UNIQUE (organization_id, document_id)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_edi_ack_org_status ON edi_acknowledgments(organization_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_edi_ack_document ON edi_acknowledgments(organization_id, document_id)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS edi_processed_messages (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        document_id UUID NOT NULL,
        action VARCHAR(20) NOT NULL DEFAULT 'parse'
          CHECK (action IN ('parse','map','acknowledge','transmit','archive')),
        status VARCHAR(16) NOT NULL DEFAULT 'queued'
          CHECK (status IN ('queued','processing','completed','failed')),
        attempt_number INTEGER NOT NULL DEFAULT 0,
        worker_name VARCHAR(100) DEFAULT 'edi-worker',
        input_payload JSONB NOT NULL DEFAULT '{}',
        output_payload JSONB NOT NULL DEFAULT '{}',
        error_code TEXT,
        error_message TEXT,
        started_at TIMESTAMPTZ,
        completed_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_edi_msg_org_status ON edi_processed_messages(organization_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_edi_msg_document ON edi_processed_messages(organization_id, document_id)`);
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(`DROP TABLE IF EXISTS edi_processed_messages`);
    await runner.query(`DROP TABLE IF EXISTS edi_acknowledgments`);
    await runner.query(`DROP TABLE IF EXISTS edi_transmissions`);
    await runner.query(`DROP TABLE IF EXISTS edi_mappings`);
    await runner.query(`DROP TABLE IF EXISTS edi_documents`);
    await runner.query(`DROP TABLE IF EXISTS edi_trading_partners`);
  }
}
