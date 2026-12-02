import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Template-Driven Document Generation.
 *
 * Tables:
 *   document_templates  - governed templates with {{placeholder}} merge fields
 *   generated_documents - documents rendered from a template version
 */
export class DocumentGeneration20261231140000 implements MigrationInterface {
  name = 'DocumentGeneration20261231140000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS document_templates (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        code VARCHAR(40) NOT NULL,
        name VARCHAR(200) NOT NULL,
        type VARCHAR(30) NOT NULL DEFAULT 'custom',
        content TEXT NOT NULL,
        status VARCHAR(20) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','active','archived')),
        version INT NOT NULL DEFAULT 1 CHECK (version > 0),
        description TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_document_templates_code UNIQUE (organization_id, code)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_doc_templates_org ON document_templates(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_doc_templates_status ON document_templates(organization_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_doc_templates_type ON document_templates(organization_id, type)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS generated_documents (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        template_id UUID NOT NULL REFERENCES document_templates(id) ON DELETE RESTRICT,
        template_version INT NOT NULL DEFAULT 1,
        number VARCHAR(60) NOT NULL,
        title VARCHAR(200) NOT NULL,
        status VARCHAR(20) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','final','void')),
        payload JSONB NOT NULL DEFAULT '{}'::jsonb,
        rendered_content TEXT NOT NULL DEFAULT '',
        created_by VARCHAR(100),
        voided_at TIMESTAMPTZ,
        void_reason TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_generated_documents_number UNIQUE (organization_id, number)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_gen_docs_org ON generated_documents(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_gen_docs_template ON generated_documents(organization_id, template_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_gen_docs_status ON generated_documents(organization_id, status)`);
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`DROP TABLE IF EXISTS generated_documents`);
    await runner.query(`DROP TABLE IF EXISTS document_templates`);
  }
}
