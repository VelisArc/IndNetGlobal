import { MigrationInterface, QueryRunner } from 'typeorm';

/** Allows reusable fine-tuning datasets to exist before a job is created. */
export class AiDatasetIndependent20270108030000 implements MigrationInterface {
  name = 'AiDatasetIndependent20270108030000';

  async up(queryRunner: QueryRunner): Promise<void> {
    if (queryRunner.connection.options.type !== 'postgres') return;
    await queryRunner.query(`ALTER TABLE IF EXISTS ai_agent_finetuning_datasets ALTER COLUMN job_id DROP NOT NULL`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    if (queryRunner.connection.options.type !== 'postgres') return;
    if (!await queryRunner.hasTable('ai_agent_finetuning_datasets')) return;
    const [{ count }] = await queryRunner.query(`SELECT COUNT(*)::int AS count FROM ai_agent_finetuning_datasets WHERE job_id IS NULL`);
    if (Number(count) === 0) await queryRunner.query(`ALTER TABLE IF EXISTS ai_agent_finetuning_datasets ALTER COLUMN job_id SET NOT NULL`);
  }
}
