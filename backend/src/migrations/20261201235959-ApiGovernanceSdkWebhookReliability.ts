import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * New Expansion Cycle 2026 — API Governance, SDK Generation & Webhook Reliability.
 *
 * Additive only. SQLite is driven by entity metadata + synchronize(), so the
 * migration is a no-op there.
 */
export class ApiGovernanceSdkWebhookReliability20261201235959
  implements MigrationInterface
{
  name = 'ApiGovernanceSdkWebhookReliability20261201235959';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    // ---------------- API Governance: versions ----------------
    await runner.query(`
      CREATE TABLE IF NOT EXISTS api_versions (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        version VARCHAR(20) NOT NULL,
        status VARCHAR(20) NOT NULL DEFAULT 'active',
        description TEXT NOT NULL DEFAULT '',
        deprecated_at TIMESTAMP WITH TIME ZONE,
        sunset_date TIMESTAMP WITH TIME ZONE,
        deprecated_in VARCHAR(100),
        endpoints JSONB NOT NULL DEFAULT '[]'::jsonb,
        migration_guide TEXT NOT NULL DEFAULT '',
        created_by UUID,
        created_at TIMESTAMP NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMP NOT NULL DEFAULT NOW()
      )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS UQ_api_versions_version ON api_versions(version)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_api_versions_status ON api_versions(status)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_api_versions_sunset ON api_versions(sunset_date)`,
    );

    // ---------------- API Governance: quotas ----------------
    await runner.query(`
      CREATE TABLE IF NOT EXISTS api_quotas (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        api_key_id UUID,
        endpoint_pattern VARCHAR(200) NOT NULL,
        limit INTEGER NOT NULL,
        window_seconds INTEGER NOT NULL,
        current_usage INTEGER NOT NULL DEFAULT 0,
        reset_at TIMESTAMP WITH TIME ZONE,
        scope JSONB NOT NULL DEFAULT '{}'::jsonb,
        enforcement VARCHAR(40) NOT NULL DEFAULT 'hard',
        created_at TIMESTAMP NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMP NOT NULL DEFAULT NOW()
      )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS UQ_api_quotas_org_key_pattern ON api_quotas(organization_id, api_key_id, endpoint_pattern)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_api_quotas_org ON api_quotas(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_api_quotas_reset ON api_quotas(reset_at)`,
    );

    // ---------------- API Governance: usage logs ----------------
    await runner.query(`
      CREATE TABLE IF NOT EXISTS api_usage_logs (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        api_key_id UUID,
        endpoint VARCHAR(200) NOT NULL,
        method VARCHAR(10) NOT NULL,
        status_code INTEGER NOT NULL,
        response_time_ms INTEGER NOT NULL,
        outcome VARCHAR(20) NOT NULL,
        metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
        created_at TIMESTAMP NOT NULL DEFAULT NOW()
      )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_api_usage_org_time ON api_usage_logs(organization_id, created_at)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_api_usage_key ON api_usage_logs(api_key_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_api_usage_endpoint ON api_usage_logs(endpoint, created_at)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_api_usage_outcome ON api_usage_logs(outcome)`,
    );

    // ---------------- API Governance: SLAs ----------------
    await runner.query(`
      CREATE TABLE IF NOT EXISTS api_slas (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        endpoint_pattern VARCHAR(200) NOT NULL,
        target_uptime_pct NUMERIC(5,2) NOT NULL DEFAULT 99.90,
        target_response_ms INTEGER NOT NULL DEFAULT 200,
        evaluation_window_seconds INTEGER NOT NULL DEFAULT 300,
        measured_uptime_pct NUMERIC(5,2) NOT NULL DEFAULT 0.00,
        measured_avg_response_ms INTEGER NOT NULL DEFAULT 0,
        breach BOOLEAN NOT NULL DEFAULT FALSE,
        breach_window JSONB NOT NULL DEFAULT '{}'::jsonb,
        evaluated_at TIMESTAMP WITH TIME ZONE,
        created_at TIMESTAMP NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMP NOT NULL DEFAULT NOW()
      )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS UQ_api_slas_org_pattern ON api_slas(organization_id, endpoint_pattern)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_api_slas_org ON api_slas(organization_id)`,
    );

    // ---------------- SDK Generation: jobs ----------------
    await runner.query(`
      CREATE TABLE IF NOT EXISTS sdk_generation_jobs (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        created_by UUID,
        status VARCHAR(20) NOT NULL DEFAULT 'queued',
        format VARCHAR(30) NOT NULL DEFAULT 'typescript',
        spec_url VARCHAR(500) NOT NULL,
        download_url VARCHAR(500),
        files JSONB NOT NULL DEFAULT '{}'::jsonb,
        error TEXT NOT NULL DEFAULT '',
        completed_at TIMESTAMP WITH TIME ZONE,
        created_at TIMESTAMP NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMP NOT NULL DEFAULT NOW()
      )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_sdk_jobs_org ON sdk_generation_jobs(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_sdk_jobs_status ON sdk_generation_jobs(status)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_sdk_jobs_created ON sdk_generation_jobs(created_at)`,
    );

    // ---------------- Webhook Reliability: retries ----------------
    await runner.query(`
      CREATE TABLE IF NOT EXISTS webhook_retries (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        endpoint_url VARCHAR(500) NOT NULL,
        event_type VARCHAR(100) NOT NULL,
        payload JSONB NOT NULL DEFAULT '{}'::jsonb,
        attempt INTEGER NOT NULL DEFAULT 0,
        max_attempts INTEGER NOT NULL DEFAULT 0,
        status VARCHAR(20) NOT NULL DEFAULT 'pending',
        next_retry_at TIMESTAMP WITH TIME ZONE NOT NULL,
        last_error TEXT NOT NULL DEFAULT '',
        response_status_code INTEGER NOT NULL DEFAULT 0,
        response_body TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMP NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMP NOT NULL DEFAULT NOW()
      )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_webhook_retries_next ON webhook_retries(next_retry_at)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_webhook_retries_status ON webhook_retries(status)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_webhook_retries_endpoint ON webhook_retries(endpoint_url)`,
    );

    // ---------------- Webhook Reliability: dead letters ----------------
    await runner.query(`
      CREATE TABLE IF NOT EXISTS webhook_dead_letters (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        endpoint_url VARCHAR(500) NOT NULL,
        event_type VARCHAR(100) NOT NULL,
        payload JSONB NOT NULL DEFAULT '{}'::jsonb,
        attempts INTEGER NOT NULL DEFAULT 0,
        last_error TEXT NOT NULL DEFAULT '',
        last_response_status INTEGER NOT NULL DEFAULT 0,
        status VARCHAR(20) NOT NULL DEFAULT 'pending_review',
        replayed_at TIMESTAMP WITH TIME ZONE,
        replayed_by UUID,
        created_at TIMESTAMP NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMP NOT NULL DEFAULT NOW()
      )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_webhook_dlq_org ON webhook_dead_letters(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_webhook_dlq_status ON webhook_dead_letters(status)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_webhook_dlq_endpoint ON webhook_dead_letters(endpoint_url)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_webhook_dlq_created ON webhook_dead_letters(created_at)`,
    );

    // ---------------- Webhook Reliability: circuits ----------------
    await runner.query(`
      CREATE TABLE IF NOT EXISTS webhook_circuits (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        endpoint_url VARCHAR(500) NOT NULL,
        state VARCHAR(20) NOT NULL DEFAULT 'closed',
        failures INTEGER NOT NULL DEFAULT 0,
        successes INTEGER NOT NULL DEFAULT 0,
        failure_threshold INTEGER NOT NULL DEFAULT 5,
        success_threshold INTEGER NOT NULL DEFAULT 3,
        timeout_seconds INTEGER NOT NULL DEFAULT 60,
        opened_at TIMESTAMP WITH TIME ZONE,
        half_open_at TIMESTAMP WITH TIME ZONE,
        last_failure_at TIMESTAMP WITH TIME ZONE,
        last_error TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMP NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMP NOT NULL DEFAULT NOW()
      )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS UQ_webhook_circuits_endpoint ON webhook_circuits(endpoint_url)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_webhook_circuits_state ON webhook_circuits(state)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`DROP TABLE IF EXISTS webhook_circuits`);
    await runner.query(`DROP TABLE IF EXISTS webhook_dead_letters`);
    await runner.query(`DROP TABLE IF EXISTS webhook_retries`);
    await runner.query(`DROP TABLE IF EXISTS sdk_generation_jobs`);
    await runner.query(`DROP TABLE IF EXISTS api_slas`);
    await runner.query(`DROP TABLE IF EXISTS api_usage_logs`);
    await runner.query(`DROP TABLE IF EXISTS api_quotas`);
    await runner.query(`DROP TABLE IF EXISTS api_versions`);
  }
}
