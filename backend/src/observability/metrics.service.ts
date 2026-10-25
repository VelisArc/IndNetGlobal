import { Injectable } from '@nestjs/common';

interface RouteStats {
  count: number;
  durationMsSum: number;
  errorCount: number;
  statusCounts: Map<string, number>;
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

  record(method: string, route: string, status: number, durationMs: number) {
    const key = `${method} ${route}`;
    let stats = this.routes.get(key);
    if (!stats) {
      stats = { count: 0, durationMsSum: 0, errorCount: 0, statusCounts: new Map() };
      this.routes.set(key, stats);
    }
    stats.count++;
    stats.durationMsSum += durationMs;
    if (status >= 500) stats.errorCount++;
    const statusKey = String(status);
    stats.statusCounts.set(statusKey, (stats.statusCounts.get(statusKey) || 0) + 1);
  }

  render(): string {
    const lines: string[] = [];
    lines.push('# HELP indnet_http_requests_total Total HTTP requests handled.');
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

    lines.push('# HELP indnet_http_request_duration_ms_sum Cumulative request duration in milliseconds.');
    lines.push('# TYPE indnet_http_request_duration_ms_sum counter');
    lines.push('# HELP indnet_http_request_duration_ms_count Number of measured requests.');
    lines.push('# TYPE indnet_http_request_duration_ms_count counter');
    for (const [key, stats] of this.routes) {
      const [method, ...routeParts] = key.split(' ');
      const route = routeParts.join(' ');
      const labels = `method="${escapeLabel(method)}",route="${escapeLabel(route)}"`;
      lines.push(`indnet_http_request_duration_ms_sum{${labels}} ${stats.durationMsSum.toFixed(1)}`);
      lines.push(`indnet_http_request_duration_ms_count{${labels}} ${stats.count}`);
    }

    lines.push('# HELP indnet_http_errors_total Requests that returned 5xx.');
    lines.push('# TYPE indnet_http_errors_total counter');
    let errors = 0;
    for (const stats of this.routes.values()) errors += stats.errorCount;
    lines.push(`indnet_http_errors_total ${errors}`);

    const memory = process.memoryUsage();
    lines.push('# HELP indnet_process_uptime_seconds Process uptime in seconds.');
    lines.push('# TYPE indnet_process_uptime_seconds gauge');
    lines.push(`indnet_process_uptime_seconds ${((Date.now() - this.startedAt) / 1000).toFixed(0)}`);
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
  return String(value).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n');
}
