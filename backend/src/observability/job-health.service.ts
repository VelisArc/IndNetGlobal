import { Injectable, Logger, Optional } from '@nestjs/common';
import { DataSource } from 'typeorm';

const JOBS = {
  retention: 3_600_000,
  recurring_invoices: 3_600_000,
  operations_reminders: 60_000,
  operations_schedules: 60_000,
  report_schedules: 60_000,
  po_automation: 30_000,
  geo_search_alerts: 300_000,
  saved_search_alerts: 300_000,
  notification_deliveries: 30_000,
} as const;
type JobName = keyof typeof JOBS;
const RUN_BUDGET_MS: Record<JobName, number> = {
  retention: 15 * 60_000,
  recurring_invoices: 15 * 60_000,
  operations_reminders: 5 * 60_000,
  operations_schedules: 5 * 60_000,
  report_schedules: 10 * 60_000,
  po_automation: 10 * 60_000,
  geo_search_alerts: 10 * 60_000,
  saved_search_alerts: 10 * 60_000,
  notification_deliveries: 15 * 60_000,
};
type JobState = {
  running: boolean;
  last_started_at: number | null;
  last_finished_at: number | null;
  last_success_at: number | null;
  last_failure_at: number | null;
  consecutive_failures: number;
  duration_ms: number | null;
};

@Injectable()
export class JobHealthService {
  private readonly logger = new Logger(JobHealthService.name);
  private readonly startedAt = Date.now();
  private readonly jobs = new Map<JobName, JobState>();

  constructor(@Optional() private readonly db?: DataSource) {
    for (const name of Object.keys(JOBS) as JobName[]) {
      this.jobs.set(name, {
        running: false, last_started_at: null, last_finished_at: null,
        last_success_at: null, last_failure_at: null, consecutive_failures: 0,
        duration_ms: null,
      });
    }
  }

  begin(name: JobName): (failed?: boolean) => Promise<void> {
    const job = this.jobs.get(name)!;
    const started = Date.now();
    job.running = true;
    job.last_started_at = started;
    let finished = false;
    return async (failed = false) => {
      if (finished) return;
      finished = true;
      const now = Date.now();
      job.running = false;
      job.last_finished_at = now;
      job.duration_ms = now - started;
      if (failed) {
        job.last_failure_at = now;
        job.consecutive_failures++;
      } else {
        job.last_success_at = now;
        job.consecutive_failures = 0;
      }
      if (this.db) {
        const values = [name, started, now, failed ? null : now, failed ? now : null, failed ? 1 : 0, now - started];
        const placeholders = values.map((_, i) => this.db!.options.type === 'postgres' ? `$${i + 1}` : '?').join(', ');
        try {
          await this.db.query(`INSERT INTO scheduled_job_health
            (name, last_started_at, last_finished_at, last_success_at, last_failure_at, consecutive_failures, duration_ms)
            VALUES (${placeholders}) ON CONFLICT (name) DO UPDATE SET
            last_started_at = excluded.last_started_at, last_finished_at = excluded.last_finished_at,
            last_success_at = COALESCE(excluded.last_success_at, scheduled_job_health.last_success_at),
            last_failure_at = COALESCE(excluded.last_failure_at, scheduled_job_health.last_failure_at),
            consecutive_failures = CASE WHEN excluded.consecutive_failures > 0
              THEN scheduled_job_health.consecutive_failures + 1 ELSE 0 END,
            duration_ms = excluded.duration_ms
            WHERE excluded.last_finished_at >= scheduled_job_health.last_finished_at`, values);
        } catch {
          // Monitoring must not interrupt the business job.
          this.logger.warn(`Could not persist scheduled job health for ${name}`);
        }
      }
    };
  }

  async sharedSnapshot() {
    if (!this.db) return this.snapshot();
    try {
      const rows: Array<Record<string, string | number | null>> = await this.db.query(
        'SELECT name, last_started_at, last_finished_at, last_success_at, last_failure_at, consecutive_failures, duration_ms FROM scheduled_job_health',
      );
      const shared = new Map<JobName, JobState>();
      const numberOrNull = (value: string | number | null) => value === null ? null : Number(value);
      for (const row of rows) {
        if (!(String(row.name) in JOBS)) continue;
        const name = String(row.name) as JobName;
        shared.set(name, {
          running: this.jobs.get(name)!.running,
          last_started_at: numberOrNull(row.last_started_at), last_finished_at: numberOrNull(row.last_finished_at),
          last_success_at: numberOrNull(row.last_success_at), last_failure_at: numberOrNull(row.last_failure_at),
          consecutive_failures: Number(row.consecutive_failures), duration_ms: numberOrNull(row.duration_ms),
        });
      }
      return this.snapshot(shared).map(job => ({ ...job, persistence_scope: 'shared' as const }));
    } catch {
      this.logger.warn('Could not read shared scheduled job health');
      return this.snapshot().map(job => ({ ...job, persistence_scope: 'process' as const }));
    }
  }

  snapshot(shared?: Map<JobName, JobState>) {
    const now = Date.now();
    const iso = (time: number | null) => time === null ? null : new Date(time).toISOString();
    return [...this.jobs.entries()].map(([name, local]) => {
      const job = shared?.get(name) ?? local;
      const disabled = (name === 'operations_reminders' && process.env.OPERATIONS_REMINDERS_ENABLED === 'false') ||
        (name === 'operations_schedules' && process.env.OPERATIONS_SCHEDULES_ENABLED === 'false') ||
        (name === 'report_schedules' && process.env.REPORT_SCHEDULES_ENABLED === 'false') ||
        (name === 'notification_deliveries' && process.env.NOTIFICATION_DELIVERIES_ENABLED === 'false') ||
        (name === 'geo_search_alerts' && process.env.GEO_SEARCH_ALERTS_ENABLED === 'false') ||
        (name === 'saved_search_alerts' && process.env.SAVED_SEARCH_ALERTS_ENABLED === 'false');
      const stale = now - (job.last_finished_at ?? this.startedAt) > JOBS[name] * 2 + 120_000;
      // Active executions are local; shared rows describe completed runs.
      const runningFor = local.running && local.last_started_at !== null ? now - local.last_started_at : null;
      const stalled = runningFor !== null && runningFor > RUN_BUDGET_MS[name];
      const status = disabled ? 'disabled' : stalled ? 'stalled' : job.running ? 'running' :
        job.consecutive_failures ? 'failed' : stale ? 'stale' :
        job.last_finished_at ? 'healthy' : 'pending';
      return {
        name, status, interval_ms: JOBS[name], duration_ms: job.duration_ms,
        running_for_ms: runningFor, run_budget_ms: RUN_BUDGET_MS[name],
        consecutive_failures: job.consecutive_failures,
        last_started_at: iso(job.last_started_at), last_finished_at: iso(job.last_finished_at),
        last_success_at: iso(job.last_success_at), last_failure_at: iso(job.last_failure_at),
      };
    });
  }
}
