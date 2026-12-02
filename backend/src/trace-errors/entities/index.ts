import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('distributed_traces')
@Index('UQ_trace_id', ['trace_id'], { unique: true })
@Index('IDX_trace_service', ['service_name'])
@Index('IDX_trace_created', ['created_at'])
export class DistributedTrace {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ length: 64 }) trace_id: string;
  @Column({ length: 64 }) span_id: string;
  @Column({ length: 64, nullable: true }) parent_span_id: string | null;
  @Column({ length: 100 }) service_name: string;
  @Column({ length: 200 }) operation_name: string;
  @Column({ length: 20, default: 'ok' }) status: string;
  @Column({ type: 'int', default: 0 }) duration_ms: number;
  @Column({ type: 'simple-json', default: '{}' }) tags: Record<string, any>;
  @Column({ type: 'simple-json', default: '[]' }) logs: Array<{
    timestamp: string;
    fields: Record<string, any>;
  }>;
  @Column() started_at: Date;
  @CreateDateColumn() created_at: Date;
}

@Entity('error_events')
@Index('UQ_error_signature', ['error_signature'], { unique: true })
@Index('IDX_error_severity', ['severity'])
@Index('IDX_error_created', ['created_at'])
export class ErrorEvent {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ length: 255 }) error_signature: string;
  @Column({ length: 20 }) severity: string;
  @Column('text') message: string;
  @Column({ nullable: true }) stack_trace: string | null;
  @Column({ length: 100, nullable: true }) service_name: string | null;
  @Column({ type: 'int', default: 1 }) occurrence_count: number;
  @Column({ nullable: true }) first_seen_at: Date | null;
  @Column({ nullable: true }) last_seen_at: Date | null;
  @Column({ default: false }) is_resolved: boolean;
  @Column({ length: 36, nullable: true }) resolved_by: string | null;
  @CreateDateColumn() created_at: Date;
  @UpdateDateColumn() updated_at: Date;
}

@Entity('performance_metrics')
@Index('IDX_perf_metric_name', ['metric_name'])
@Index('IDX_perf_created', ['created_at'])
export class PerformanceMetric {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ length: 100 }) metric_name: string;
  @Column({ length: 100 }) endpoint: string;
  @Column({ length: 20 }) method: string;
  @Column({ type: 'int', default: 0 }) status_code: number;
  @Column({ type: 'int', default: 0 }) duration_ms: number;
  @Column({ type: 'simple-json', default: '{}' }) tags: Record<string, any>;
  @CreateDateColumn() created_at: Date;
}
