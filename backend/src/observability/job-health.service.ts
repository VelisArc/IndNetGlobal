import { Injectable } from '@nestjs/common';

const JOBS = {
  retention: 86_400_000,
  recurring_invoices: 3_600_000,
  operations_reminders: 60_000,
  operations_schedules: 60_000,
  geo_search_alerts: 300_000,
  saved_search_alerts: 300_000,
  notification_deliveries: 30_000,
} as const;
type JobName = keyof typeof JOBS;

@Injectable()
export class JobHealthService {
  private readonly startedAt = Date.now();
  private readonly jobs = new Map<JobName, {
    running: boolean;
    last_started_at: number | null;
    last_finished_at: number | null;
    last_success_at: number | null;
    last_failure_at: number | null;
    consecutive_failures: number;
    duration_ms: number | null;
  }>();

  constructor() {
    for (const name of Object.keys(JOBS) as JobName[]) {
      this.jobs.set(name, {
        running: false, last_started_at: null, last_finished_at: null,
        last_success_at: null, last_failure_at: null, consecutive_failures: 0,
        duration_ms: null,
      });
    }
  }

  begin(name: JobName): (failed?: boolean) => void {
    const job = this.jobs.get(name)!;
    const started = Date.now();
    job.running = true;
    job.last_started_at = started;
    return (failed = false) => {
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
    };
  }

  snapshot() {
    const now = Date.now();
    const iso = (time: number | null) => time === null ? null : new Date(time).toISOString();
    return [...this.jobs.entries()].map(([name, job]) => {
      const disabled = (name === 'operations_reminders' && process.env.OPERATIONS_REMINDERS_ENABLED === 'false') ||
        (name === 'operations_schedules' && process.env.OPERATIONS_SCHEDULES_ENABLED === 'false') ||
        (name === 'notification_deliveries' && process.env.NOTIFICATION_DELIVERIES_ENABLED === 'false') ||
        (name === 'geo_search_alerts' && process.env.GEO_SEARCH_ALERTS_ENABLED === 'false') ||
        (name === 'saved_search_alerts' && process.env.SAVED_SEARCH_ALERTS_ENABLED === 'false');
      const stale = now - (job.last_finished_at ?? this.startedAt) > JOBS[name] * 2 + 120_000;
      const status = disabled ? 'disabled' : job.running ? 'running' :
        job.consecutive_failures ? 'failed' : stale ? 'stale' :
        job.last_finished_at ? 'healthy' : 'pending';
      return {
        name, status, interval_ms: JOBS[name], duration_ms: job.duration_ms,
        consecutive_failures: job.consecutive_failures,
        last_started_at: iso(job.last_started_at), last_finished_at: iso(job.last_finished_at),
        last_success_at: iso(job.last_success_at), last_failure_at: iso(job.last_failure_at),
      };
    });
  }
}
