import { MigrationInterface, QueryRunner } from 'typeorm';

export class SimulationTables20261127010000 implements MigrationInterface {
  name = 'SimulationTables20261127010000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS simulations (
        id UUID PRIMARY KEY,
        organization_id UUID NOT NULL,
        config JSONB NOT NULL,
        status VARCHAR(32) NOT NULL,
        replications_completed INTEGER NOT NULL DEFAULT 0,
        outputs JSONB NOT NULL DEFAULT '[]',
        statistics JSONB NOT NULL DEFAULT '{}',
        convergence JSONB NOT NULL DEFAULT '{}',
        execution_time_seconds NUMERIC NOT NULL DEFAULT 0,
        started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        completed_at TIMESTAMPTZ,
        error_message TEXT
      );
      CREATE INDEX IF NOT EXISTS idx_simulations_org_started ON simulations (organization_id, started_at DESC);
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS what_if_scenarios (
        id VARCHAR(100) PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        description TEXT,
        base_simulation_id UUID NOT NULL REFERENCES simulations(id) ON DELETE CASCADE,
        parameter_changes JSONB NOT NULL DEFAULT '[]',
        results JSONB,
        created_by UUID NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_what_if_base_created ON what_if_scenarios (base_simulation_id, created_at DESC);
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS stress_test_results (
        id VARCHAR(100) PRIMARY KEY,
        organization_id UUID NOT NULL,
        base_simulation_id UUID NOT NULL REFERENCES simulations(id) ON DELETE CASCADE,
        scenario JSONB NOT NULL,
        result JSONB NOT NULL,
        created_by UUID NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_stress_tests_org_created ON stress_test_results (organization_id, created_at DESC);
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS digital_twins (
        id VARCHAR(100) PRIMARY KEY,
        organization_id UUID NOT NULL,
        name VARCHAR(255) NOT NULL,
        description TEXT,
        physical_system JSONB NOT NULL DEFAULT '{}',
        synchronization JSONB NOT NULL DEFAULT '{}',
        models JSONB NOT NULL DEFAULT '[]',
        alerts JSONB NOT NULL DEFAULT '[]',
        dashboards JSONB NOT NULL DEFAULT '[]',
        created_by UUID NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_digital_twins_org_created ON digital_twins (organization_id, created_at DESC);
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS scenario_planning_results (
        id VARCHAR(100) PRIMARY KEY,
        organization_id UUID NOT NULL,
        request JSONB NOT NULL,
        scenario_results JSONB NOT NULL DEFAULT '[]',
        robust_decisions JSONB NOT NULL DEFAULT '[]',
        regret_analysis JSONB NOT NULL DEFAULT '{}',
        recommendations JSONB NOT NULL DEFAULT '[]',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_scenario_planning_org_created ON scenario_planning_results (organization_id, created_at DESC);
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE IF EXISTS scenario_planning_results;');
    await queryRunner.query('DROP TABLE IF EXISTS digital_twins;');
    await queryRunner.query('DROP TABLE IF EXISTS stress_test_results;');
    await queryRunner.query('DROP TABLE IF EXISTS what_if_scenarios;');
    await queryRunner.query('DROP TABLE IF EXISTS simulations;');
  }
}
