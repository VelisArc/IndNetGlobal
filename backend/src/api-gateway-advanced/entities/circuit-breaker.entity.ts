import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('circuit_breakers')
@Index('IDX_cb_name', ['name'])
@Index('IDX_cb_state', ['state'])
export class CircuitBreaker {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ type: 'int', default: 5 })
  failure_threshold: number;

  @Column({ type: 'int', default: 60 })
  timeout_seconds: number;

  @Column({ type: 'int', default: 30 })
  reset_timeout_seconds: number;

  @Column({ length: 20, default: 'closed' })
  state: 'closed' | 'open' | 'half_open';

  @Column({ type: 'int', default: 0 })
  failure_count: number;

  @Column({ type: 'int', default: 0 })
  total_requests: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  failure_rate: number;

  @Column({ nullable: true })
  last_failure_at: Date | null;

  @Column({ nullable: true })
  opened_at: Date | null;

  @Column({ nullable: true })
  last_half_open_attempt: Date | null;

  @Column({ default: true })
  enabled: boolean;

  @Column({ default: false })
  is_enabled: boolean; // Alias for backward compatibility

  @Column({ length: 50, default: 'count' })
  threshold_type: 'count' | 'percentage';

  @Column({ type: 'int', nullable: true })
  failure_percentage: number | null;

  @Column({ type: 'simple-array', default: '' })
  methods: string[];

  @Column({ type: 'simple-array', default: '' })
  paths: string[];

  @Column({ length: 100, nullable: true })
  fallback_method: string | null;

  @Column({ type: 'simple-json', default: '{}' })
  config: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}