import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddQuantumOptimizationJobEntity1701500000000 implements MigrationInterface {
  name = 'AddQuantumOptimizationJobEntity1701500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "quantum_optimization_jobs" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "organization_id" uuid NOT NULL,
        "optimization_type" varchar NOT NULL,
        "status" varchar NOT NULL DEFAULT 'pending',
        "problem_definition" jsonb,
        "constraints" jsonb,
        "parameters" jsonb,
        "objective_weights" jsonb,
        "max_iterations" integer,
        "timeout_seconds" double precision,
        "solution" jsonb,
        "objective_value" double precision,
        "metrics" jsonb,
        "convergence_history" jsonb,
        "sensitivity_analysis" jsonb,
        "error_message" text,
        "execution_time_ms" integer,
        "start_time" timestamp,
        "end_time" timestamp,
        "retry_count" integer DEFAULT 0,
        "results_persisted" boolean DEFAULT false,
        "created_at" timestamp DEFAULT now(),
        "updated_at" timestamp DEFAULT now()
      )
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_quantum_optimization_jobs_org_id" ON "quantum_optimization_jobs" ("organization_id")
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_quantum_optimization_jobs_status" ON "quantum_optimization_jobs" ("status")
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_quantum_optimization_jobs_type" ON "quantum_optimization_jobs" ("optimization_type", "created_at")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP INDEX "IDX_quantum_optimization_jobs_type"');
    await queryRunner.query('DROP INDEX "IDX_quantum_optimization_jobs_status"');
    await queryRunner.query('DROP INDEX "IDX_quantum_optimization_jobs_org_id"');
    await queryRunner.query('DROP TABLE "quantum_optimization_jobs"');
  }
}