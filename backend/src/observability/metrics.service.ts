import { Injectable } from '@nestjs/common';

interface RouteStats {
  count: number;
  durationMsSum: number;
  errorCount: number;
  statusCounts: Map<string, number>;
}

interface RequestSample {
  at: number;
  durationMs: number;
  status: number;
  route: string;
  method: string;
}

/**
 * Lightweight in-process metrics. Deliberately dependency-free: the free-tier
 * deployment should not need a Prometheus client library to expose request
 * rates, latency and process health.
 */
@Injectable()
export class MetricsService {
  private readonly startedAt = Date.now();
  private readonly routes = new Map<string, RouteStats>();
  private readonly recentRequests: RequestSample[] = [];

  record(method: string, route: string, status: number, durationMs: number) {
    const now = Date.now();
    const key = `${method} ${route}`;
    let stats = this.routes.get(key);
    if (!stats) {
      stats = {
        count: 0,
        durationMsSum: 0,
        errorCount: 0,
        statusCounts: new Map(),
      };
      this.routes.set(key, stats);
    }
    stats.count++;
    stats.durationMsSum += durationMs;
    if (status >= 500) stats.errorCount++;
    const statusKey = String(status);
    stats.statusCounts.set(
      statusKey,
      (stats.statusCounts.get(statusKey) || 0) + 1,
    );
    this.recentRequests.push({ at: now, durationMs, status, route, method });
    if (this.recentRequests.length > 10_000)
      this.recentRequests.splice(0, this.recentRequests.length - 10_000);
  }

  snapshot() {
    const now = Date.now();
    const since5m = now - 5 * 60_000;
    const since1m = now - 60_000;
    const recent5m = this.recentRequests.filter(
      (sample) => sample.at >= since5m,
    );
    const recent1m = recent5m.filter((sample) => sample.at >= since1m);
    const errors5m = recent5m.filter((sample) => sample.status >= 500).length;
    const routeCounts = new Map<
      string,
      { count: number; errors: number; durationMs: number }
    >();
    for (const sample of recent5m) {
      const key = `${sample.method} ${sample.route}`;
      const row = routeCounts.get(key) || {
        count: 0,
        errors: 0,
        durationMs: 0,
      };
      row.count++;
      row.errors += sample.status >= 500 ? 1 : 0;
      row.durationMs += sample.durationMs;
      routeCounts.set(key, row);
    }
    const routes = [...routeCounts.entries()]
      .map(([route, value]) => ({
        route,
        requests_5m: value.count,
        errors_5m: value.errors,
        avg_latency_ms: Number((value.durationMs / value.count).toFixed(1)),
      }))
      .sort((a, b) => b.requests_5m - a.requests_5m)
      .slice(0, 20);
    const totalRequests = [...this.routes.values()].reduce(
      (sum, stats) => sum + stats.count,
      0,
    );
    const totalErrors = [...this.routes.values()].reduce(
      (sum, stats) => sum + stats.errorCount,
      0,
    );
    const allLatency = [...this.routes.values()].reduce(
      (sum, stats) => sum + stats.durationMsSum,
      0,
    );
    const allLatencyCount = totalRequests;
    const memory = process.memoryUsage();
    const os = require('os') as typeof import('os');
    return {
      captured_at: new Date(now).toISOString(),
      process: {
        uptime_seconds: Math.round(process.uptime()),
        memory_rss_bytes: memory.rss,
        heap_used_bytes: memory.heapUsed,
        heap_total_bytes: memory.heapTotal,
        cpu_count: os.cpus().length,
        load_average_1m: os.loadavg()[0],
      },
      traffic: {
        requests_total_since_restart: totalRequests,
        errors_5xx_since_restart: totalErrors,
        error_rate_since_restart_percent: totalRequests
          ? Number(((totalErrors / totalRequests) * 100).toFixed(2))
          : 0,
        avg_latency_since_restart_ms: allLatencyCount
          ? Number((allLatency / allLatencyCount).toFixed(1))
          : 0,
        requests_last_1m: recent1m.length,
        requests_last_5m: recent5m.length,
        requests_per_minute_last_5m: Number((recent5m.length / 5).toFixed(2)),
        errors_last_5m: errors5m,
        error_rate_last_5m_percent: recent5m.length
          ? Number(((errors5m / recent5m.length) * 100).toFixed(2))
          : 0,
        avg_latency_last_5m_ms: recent5m.length
          ? Number(
              (
                recent5m.reduce((sum, sample) => sum + sample.durationMs, 0) /
                recent5m.length
              ).toFixed(1),
            )
          : 0,
        metrics_window_note:
          'Traffic window is per process and resets on restart; recent sample is capped at 10,000 requests.',
      },
      top_routes_last_5m: routes,
    };
  }

  /** Aggregate response counts by status code since process start. */
  statusTotals(): Record<string, number> {
    const totals: Record<string, number> = {};
    for (const stats of this.routes.values()) {
      for (const [status, count] of stats.statusCounts) {
        totals[status] = (totals[status] || 0) + count;
      }
    }
    return totals;
  }

  render(): string {
    const lines: string[] = [];
    lines.push(
      '# HELP indnet_http_requests_total Total HTTP requests handled.',
    );
    lines.push('# TYPE indnet_http_requests_total counter');
    for (const [key, stats] of this.routes) {
      const [method, ...routeParts] = key.split(' ');
      const route = routeParts.join(' ');
      for (const [status, count] of stats.statusCounts) {
        lines.push(
          `indnet_http_requests_total{method="${escapeLabel(method)}",route="${escapeLabel(route)}",status="${status}"} ${count}`,
        );
      }
    }

    lines.push(
      '# HELP indnet_http_request_duration_ms_sum Cumulative request duration in milliseconds.',
    );
    lines.push('# TYPE indnet_http_request_duration_ms_sum counter');
    lines.push(
      '# HELP indnet_http_request_duration_ms_count Number of measured requests.',
    );
    lines.push('# TYPE indnet_http_request_duration_ms_count counter');
    for (const [key, stats] of this.routes) {
      const [method, ...routeParts] = key.split(' ');
      const route = routeParts.join(' ');
      const labels = `method="${escapeLabel(method)}",route="${escapeLabel(route)}"`;
      lines.push(
        `indnet_http_request_duration_ms_sum{${labels}} ${stats.durationMsSum.toFixed(1)}`,
      );
      lines.push(
        `indnet_http_request_duration_ms_count{${labels}} ${stats.count}`,
      );
    }

    lines.push('# HELP indnet_http_errors_total Requests that returned 5xx.');
    lines.push('# TYPE indnet_http_errors_total counter');
    let errors = 0;
    for (const stats of this.routes.values()) errors += stats.errorCount;
    lines.push(`indnet_http_errors_total ${errors}`);

    const memory = process.memoryUsage();
    lines.push(
      '# HELP indnet_process_uptime_seconds Process uptime in seconds.',
    );
    lines.push('# TYPE indnet_process_uptime_seconds gauge');
    lines.push(
      `indnet_process_uptime_seconds ${((Date.now() - this.startedAt) / 1000).toFixed(0)}`,
    );
    lines.push('# HELP indnet_process_memory_rss_bytes Resident set size.');
    lines.push('# TYPE indnet_process_memory_rss_bytes gauge');
    lines.push(`indnet_process_memory_rss_bytes ${memory.rss}`);
    lines.push('# HELP indnet_process_heap_used_bytes V8 heap used.');
    lines.push('# TYPE indnet_process_heap_used_bytes gauge');
    lines.push(`indnet_process_heap_used_bytes ${memory.heapUsed}`);

    return lines.join('\n') + '\n';
  }
}

function escapeLabel(value: string): string {
  return String(value)
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\n/g, '\\n');
}
