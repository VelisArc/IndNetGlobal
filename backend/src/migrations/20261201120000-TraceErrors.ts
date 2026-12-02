import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Distributed Tracing & Error Tracking: traces, error events, performance metrics.
 */
export class TraceErrors20261201120000 implements MigrationInterface {
  name = 'TraceErrors20261201120000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;

    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`CREATE TABLE IF NOT EXISTS distributed_traces (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      trace_id varchar(64) NOT NULL,
      span_id varchar(64) NOT NULL,
      parent_span_id varchar(64),
      service_name varchar(100) NOT NULL,
      operation_name varchar(200) NOT NULL,
      status varchar(20) NOT NULL DEFAULT 'ok',
      duration_ms integer NOT NULL DEFAULT 0,
      tags jsonb NOT NULL DEFAULT '{}'::jsonb,
      logs jsonb NOT NULL DEFAULT '[]'::jsonb,
      started_at timestamp NOT NULL,
      created_at timestamp NOT NULL DEFAULT now()
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_trace_id" ON distributed_traces (trace_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_trace_service" ON distributed_traces (service_name)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_trace_created" ON distributed_traces (created_at)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS error_events (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      error_signature varchar(255) NOT NULL,
      severity varchar(20) NOT NULL,
      message text NOT NULL,
      stack_trace text,
      service_name varchar(100),
      occurrence_count integer NOT NULL DEFAULT 1,
      first_seen_at timestamp,
      last_seen_at timestamp,
      is_resolved boolean NOT NULL DEFAULT false,
      resolved_by uuid,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now()
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_error_signature" ON error_events (error_signature)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_error_severity" ON error_events (severity)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_error_created" ON error_events (created_at)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS performance_metrics (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      metric_name varchar(100) NOT NULL,
      endpoint varchar(100) NOT NULL,
      method varchar(20) NOT NULL,
      status_code integer NOT NULL DEFAULT 0,
      duration_ms integer NOT NULL DEFAULT 0,
      tags jsonb NOT NULL DEFAULT '{}'::jsonb,
      created_at timestamp NOT NULL DEFAULT now()
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_perf_metric_name" ON performance_metrics (metric_name)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_perf_created" ON performance_metrics (created_at)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('DROP TABLE IF EXISTS performance_metrics');
    await runner.query('DROP TABLE IF EXISTS error_events');
    await runner.query('DROP TABLE IF EXISTS distributed_traces');
  }
}
