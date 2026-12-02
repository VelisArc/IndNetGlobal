import { MigrationInterface, QueryRunner } from 'typeorm';

export class BlockchainProvenance20261209010000 implements MigrationInterface {
  name = 'BlockchainProvenance20261209010000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;

    await runner.query(`
      CREATE TABLE IF NOT EXISTS blockchain_networks (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        name varchar(200) NOT NULL,
        type varchar(40) NOT NULL,
        chain_id varchar(60) NOT NULL,
        rpc_url varchar(200) NOT NULL,
        ws_url varchar(200),
        status varchar(20) DEFAULT 'configured',
        config jsonb DEFAULT '{}'::jsonb,
        contract_address text DEFAULT '',
        abi text DEFAULT '',
        explorer_url text DEFAULT '',
        last_block_number int,
        last_synced_at timestamp without time zone,
        connected_at timestamp without time zone,
        version int DEFAULT 1,
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(`
      CREATE INDEX IF NOT EXISTS IDX_blockchain_networks_org_status
        ON blockchain_networks (organization_id, status, created_at);
    `);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS product_traceability (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        product_id varchar(200) NOT NULL,
        serial_number varchar(200),
        batch_number varchar(200),
        sku varchar(200),
        events jsonb DEFAULT '[]'::jsonb,
        current_location jsonb DEFAULT '{}'::jsonb,
        current_status varchar(40),
        ownership_chain jsonb DEFAULT '[]'::jsonb,
        event_count int DEFAULT 0,
        last_event_at timestamp without time zone,
        last_transaction_hash varchar(128),
        last_block_number int,
        version int DEFAULT 1,
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS UQ_product_traceability_product
        ON product_traceability (organization_id, product_id);
    `);
    await runner.query(`
      CREATE INDEX IF NOT EXISTS IDX_product_traceability_org_product
        ON product_traceability (organization_id, product_id);
    `);
    await runner.query(`
      CREATE INDEX IF NOT EXISTS IDX_product_traceability_org_updated
        ON product_traceability (organization_id, updated_at);
    `);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS smart_contracts (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        name varchar(200) NOT NULL,
        description text DEFAULT '',
        type varchar(40) NOT NULL,
        status varchar(24) DEFAULT 'draft',
        abi jsonb DEFAULT '[]'::jsonb,
        bytecode text DEFAULT '',
        deployment jsonb DEFAULT '{}'::jsonb,
        constructor_args jsonb DEFAULT '{}'::jsonb,
        source_code_url text DEFAULT '',
        compiler_version varchar(100),
        invocation_count int DEFAULT 0,
        last_invoked_at timestamp without time zone,
        revoked_at timestamp without time zone,
        version int DEFAULT 1,
        created_by uuid,
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS UQ_smart_contracts_org_name
        ON smart_contracts (organization_id, name);
    `);
    await runner.query(`
      CREATE INDEX IF NOT EXISTS IDX_smart_contracts_org_status
        ON smart_contracts (organization_id, status, created_at);
    `);
    await runner.query(`
      CREATE INDEX IF NOT EXISTS IDX_smart_contracts_org_type
        ON smart_contracts (organization_id, type, status);
    `);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS provenance_certificates (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        certificate_id varchar(100) NOT NULL,
        title varchar(200) NOT NULL,
        description text DEFAULT '',
        type varchar(40) NOT NULL,
        status varchar(24) DEFAULT 'issued',
        product_id varchar(200),
        serial_number varchar(200),
        batch_number varchar(200),
        holder jsonb DEFAULT '{}'::jsonb,
        issuer jsonb DEFAULT '{}'::jsonb,
        credentials jsonb DEFAULT '[]'::jsonb,
        blockchain_tx_hash text DEFAULT '',
        blockchain_network varchar(100),
        contract_address varchar(200),
        issue_date date,
        expiry_date date,
        metadata jsonb DEFAULT '{}'::jsonb,
        verification_count int DEFAULT 0,
        last_verified_at timestamp without time zone,
        revoked_at timestamp without time zone,
        revocation_reason text,
        version int DEFAULT 1,
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS UQ_provenance_certificates_cert_id
        ON provenance_certificates (organization_id, certificate_id);
    `);
    await runner.query(`
      CREATE INDEX IF NOT EXISTS IDX_provenance_certificates_org_status
        ON provenance_certificates (organization_id, status, created_at);
    `);
    await runner.query(`
      CREATE INDEX IF NOT EXISTS IDX_provenance_certificates_org_type
        ON provenance_certificates (organization_id, type, status);
    `);
    await runner.query(`
      CREATE INDEX IF NOT EXISTS IDX_provenance_certificates_product
        ON provenance_certificates (product_id);
    `);
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`DROP TABLE IF EXISTS provenance_certificates`);
    await runner.query(`DROP TABLE IF EXISTS smart_contracts`);
    await runner.query(`DROP TABLE IF EXISTS product_traceability`);
    await runner.query(`DROP TABLE IF EXISTS blockchain_networks`);
  }
}
