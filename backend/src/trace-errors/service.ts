import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  DistributedTrace,
  ErrorEvent,
  PerformanceMetric,
} from './entities';

@Injectable()
export class TraceErrorsService {
  constructor(
    @InjectRepository(DistributedTrace)
    private readonly traceRepo: Repository<DistributedTrace>,
    @InjectRepository(ErrorEvent)
    private readonly errorRepo: Repository<ErrorEvent>,
    @InjectRepository(PerformanceMetric)
    private readonly metricRepo: Repository<PerformanceMetric>,
  ) {}

  async recordTrace(data: any): Promise<DistributedTrace> {
    const trace = this.traceRepo.create({
      trace_id: data.trace_id,
      span_id: data.span_id,
      parent_span_id: data.parent_span_id ?? null,
      service_name: data.service_name,
      operation_name: data.operation_name,
      status: data.status ?? 'ok',
      duration_ms: data.duration_ms ?? 0,
      tags: data.tags ?? {},
      logs: data.logs ?? [],
      started_at: data.started_at ?? new Date(),
    });
    return this.traceRepo.save(trace);
  }

  async listTraces(limit = 100): Promise<DistributedTrace[]> {
    return this.traceRepo.find({ order: { created_at: 'DESC' }, take: limit });
  }

  async recordError(data: any): Promise<ErrorEvent> {
    const existing = await this.errorRepo.findOne({
      where: { error_signature: data.error_signature },
    });
    if (existing) {
      existing.occurrence_count = (existing.occurrence_count || 0) + 1;
      existing.last_seen_at = new Date();
      existing.message = data.message;
      existing.stack_trace = data.stack_trace ?? existing.stack_trace;
      existing.service_name = data.service_name ?? existing.service_name;
      return this.errorRepo.save(existing);
    }
    const error = this.errorRepo.create({
      error_signature: data.error_signature,
      severity: data.severity,
      message: data.message,
      stack_trace: data.stack_trace ?? null,
      service_name: data.service_name ?? null,
      occurrence_count: 1,
      first_seen_at: new Date(),
      last_seen_at: new Date(),
    });
    return this.errorRepo.save(error);
  }

  async listErrors(limit = 100): Promise<ErrorEvent[]> {
    return this.errorRepo.find({ order: { last_seen_at: 'DESC' }, take: limit });
  }

  async resolveError(id: string, resolvedBy?: string | null): Promise<void> {
    const error = await this.errorRepo.findOne({ where: { id } });
    if (!error) return;
    error.is_resolved = true;
    error.resolved_by = resolvedBy ?? null;
    await this.errorRepo.save(error);
  }

  async recordMetric(data: any): Promise<PerformanceMetric> {
    const metric = this.metricRepo.create({
      metric_name: data.metric_name,
      endpoint: data.endpoint,
      method: data.method,
      status_code: data.status_code ?? 0,
      duration_ms: data.duration_ms ?? 0,
      tags: data.tags ?? {},
    });
    return this.metricRepo.save(metric);
  }

  async listMetrics(limit = 100): Promise<PerformanceMetric[]> {
    return this.metricRepo.find({ order: { created_at: 'DESC' }, take: limit });
  }
}
