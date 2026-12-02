import { MigrationInterface, QueryRunner } from 'typeorm';

export class AiContentGeneration20261209020000 implements MigrationInterface {
  name = 'AiContentGeneration20261209020000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;

    await runner.query(`
      CREATE TABLE IF NOT EXISTS ai_content_templates (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        name varchar(200) NOT NULL,
        description text DEFAULT '',
        content_type varchar(40) NOT NULL,
        status varchar(24) DEFAULT 'draft',
        variables jsonb DEFAULT '[]'::jsonb,
        sections jsonb DEFAULT '[]'::jsonb,
        ai_prompt_template jsonb DEFAULT '{}'::jsonb,
        tone varchar(24) DEFAULT 'professional',
        language varchar(20),
        generation_count int DEFAULT 0,
        last_generated_at timestamp without time zone,
        last_generation_result jsonb DEFAULT '{}'::jsonb,
        created_by uuid,
        version int DEFAULT 1,
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS UQ_ai_content_templates_org_name
        ON ai_content_templates (organization_id, name);
    `);
    await runner.query(`
      CREATE INDEX IF NOT EXISTS IDX_ai_content_templates_org_type
        ON ai_content_templates (organization_id, content_type, status);
    `);
    await runner.query(`
      CREATE INDEX IF NOT EXISTS IDX_ai_content_templates_org_updated
        ON ai_content_templates (organization_id, updated_at);
    `);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS ai_content_generations (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        template_id uuid NOT NULL,
        template_name varchar(200) NOT NULL,
        content_type varchar(40) NOT NULL,
        status varchar(24) DEFAULT 'queued',
        input jsonb DEFAULT '{}'::jsonb,
        output jsonb DEFAULT '{}'::jsonb,
        reviews jsonb DEFAULT '[]'::jsonb,
        error jsonb DEFAULT '{}'::jsonb,
        approved_by uuid,
        approved_at timestamp without time zone,
        rejection_reason text DEFAULT '',
        version int DEFAULT 1,
        created_by uuid,
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(`
      CREATE INDEX IF NOT EXISTS IDX_ai_content_generations_org_template
        ON ai_content_generations (organization_id, template_id, created_at);
    `);
    await runner.query(`
      CREATE INDEX IF NOT EXISTS IDX_ai_content_generations_org_status
        ON ai_content_generations (organization_id, status, created_at);
    `);

    await runner.query(`
      ALTER TABLE ai_content_generations
        ADD CONSTRAINT FK_ai_content_generations_template
        FOREIGN KEY (template_id) REFERENCES ai_content_templates(id) ON DELETE CASCADE;
    `);
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`ALTER TABLE ai_content_generations DROP CONSTRAINT IF EXISTS FK_ai_content_generations_template`);
    await runner.query(`DROP TABLE IF EXISTS ai_content_generations`);
    await runner.query(`DROP TABLE IF EXISTS ai_content_templates`);
  }
}
