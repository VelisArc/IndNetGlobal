import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * AI Document Processing: document AI jobs, extraction, templates.
 */
export class AIDocumentProcessing20261201060000 implements MigrationInterface {
  name = 'AIDocumentProcessing20261201060000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;

    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`CREATE TABLE IF NOT EXISTS document_ai_jobs (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      original_filename varchar(200) NOT NULL,
      storage_path varchar(200) NOT NULL,
      mime_type varchar(100) NOT NULL,
      document_type varchar(40) NOT NULL,
      status varchar(20) NOT NULL DEFAULT 'pending',
      extraction_status varchar(20) NOT NULL DEFAULT 'pending',
      extracted_fields jsonb NOT NULL DEFAULT '{}'::jsonb,
      line_items jsonb NOT NULL DEFAULT '[]'::jsonb,
      confidence_scores jsonb NOT NULL DEFAULT '{}'::jsonb,
      error_message text,
      retry_count integer NOT NULL DEFAULT 0,
      reviewed_by uuid,
      reviewed_at timestamp,
      created_by uuid,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now()
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_doc_ai_job_org_status" ON document_ai_jobs (organization_id, status)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_doc_ai_job_org_type" ON document_ai_jobs (organization_id, document_type)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_doc_ai_job_org_created" ON document_ai_jobs (organization_id, created_at)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS document_ai_templates (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      document_type varchar(40) NOT NULL,
      name varchar(200) NOT NULL,
      field_definitions jsonb NOT NULL DEFAULT '[]'::jsonb,
      validation_rules jsonb NOT NULL DEFAULT '{}'::jsonb,
      is_default boolean NOT NULL DEFAULT false,
      is_active boolean NOT NULL DEFAULT true,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now()
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_doc_ai_template_org_type" ON document_ai_templates (organization_id, document_type)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_doc_ai_template_default" ON document_ai_templates (is_default)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('DROP TABLE IF EXISTS document_ai_templates');
    await runner.query('DROP TABLE IF EXISTS document_ai_jobs');
  }
}
