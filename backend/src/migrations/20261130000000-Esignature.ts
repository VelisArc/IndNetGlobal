import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * E-Signature / Digital Contract Execution module.
 *
 * Tables:
 *   signature_requests      - one document to be signed (lifecycle draft→signed)
 *   signatures              - individual captured signatures with provenance
 *   signed_documents        - sealed final document + integrity hash
 *   signing_certificates    - digital certificates for qualified signatures
 *   signature_audit_log     - append-only audit trail
 */
export class Esignature20261130000000 implements MigrationInterface {
  name = 'Esignature20261130000000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;

    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS signature_requests (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        created_by VARCHAR(100) NOT NULL,
        title VARCHAR(300) NOT NULL,
        description TEXT,
        document_url TEXT NOT NULL,
        document_hash VARCHAR(64),
        status VARCHAR(20) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','sent','viewed','signed','declined','expired','cancelled','failed')),
        signing_order INT NOT NULL DEFAULT 1,
        signers JSONB DEFAULT '[]',
        fields JSONB DEFAULT '[]',
        expires_at TIMESTAMPTZ,
        reminder_enabled BOOLEAN NOT NULL DEFAULT true,
        reminder_interval_hours INT NOT NULL DEFAULT 24,
        completed_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_sigreq_org_status ON signature_requests(organization_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_sigreq_org_created ON signature_requests(organization_id, created_at)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_sigreq_created_by ON signature_requests(created_by)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS signatures (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        signature_request_id UUID NOT NULL,
        signer_email VARCHAR(300) NOT NULL,
        signer_name VARCHAR(300) NOT NULL,
        signer_role VARCHAR(100),
        type VARCHAR(30) NOT NULL
          CHECK (type IN ('click-to-sign','drawn','typed','uploaded','biometric','certificate')),
        verification_level VARCHAR(20) NOT NULL DEFAULT 'none'
          CHECK (verification_level IN ('none','email','sms','id','certificate')),
        signature_data TEXT NOT NULL,
        signed_at TIMESTAMPTZ NOT NULL,
        ip_address VARCHAR(45),
        user_agent TEXT,
        certificate_id UUID,
        verification_evidence JSONB,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT fk_signatures_request
          FOREIGN KEY (signature_request_id) REFERENCES signature_requests(id) ON DELETE CASCADE
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_sig_request ON signatures(signature_request_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_signer_email ON signatures(signer_email)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_sig_created_at ON signatures(created_at)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS signed_documents (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        signature_request_id UUID NOT NULL,
        document_url TEXT NOT NULL,
        document_hash VARCHAR(64) NOT NULL,
        seal_algorithm VARCHAR(100),
        signatures JSONB NOT NULL DEFAULT '[]',
        sealed_at TIMESTAMPTZ NOT NULL,
        sealed_by VARCHAR(100) NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT fk_signed_doc_request
          FOREIGN KEY (signature_request_id) REFERENCES signature_requests(id) ON DELETE CASCADE
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_signed_doc_request ON signed_documents(signature_request_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_signed_doc_hash ON signed_documents(document_hash)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS signing_certificates (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        owner_id VARCHAR(100) NOT NULL,
        subject_name VARCHAR(300) NOT NULL,
        issuer_name VARCHAR(300) NOT NULL,
        serial_number VARCHAR(200) NOT NULL,
        thumbprint VARCHAR(100) NOT NULL,
        not_before TIMESTAMPTZ NOT NULL,
        expires_at TIMESTAMPTZ NOT NULL,
        is_qualified BOOLEAN NOT NULL DEFAULT false,
        certificate_pem TEXT NOT NULL,
        private_key_encrypted TEXT NOT NULL,
        revoked BOOLEAN NOT NULL DEFAULT false,
        revoked_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_cert_org ON signing_certificates(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_cert_owner ON signing_certificates(owner_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_cert_expires ON signing_certificates(expires_at)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS signature_audit_log (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        signature_request_id UUID NOT NULL,
        actor_id VARCHAR(100) NOT NULL,
        action VARCHAR(100) NOT NULL,
        metadata JSONB,
        ip_address VARCHAR(45),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT fk_audit_request
          FOREIGN KEY (signature_request_id) REFERENCES signature_requests(id) ON DELETE CASCADE
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_audit_request ON signature_audit_log(signature_request_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_audit_actor ON signature_audit_log(actor_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_audit_created ON signature_audit_log(created_at)`);
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(`DROP TABLE IF EXISTS signature_audit_log`);
    await runner.query(`DROP TABLE IF EXISTS signing_certificates`);
    await runner.query(`DROP TABLE IF EXISTS signed_documents`);
    await runner.query(`DROP TABLE IF EXISTS signatures`);
    await runner.query(`DROP TABLE IF EXISTS signature_requests`);
  }
}
