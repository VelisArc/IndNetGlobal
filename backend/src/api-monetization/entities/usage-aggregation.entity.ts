import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

/**
 * Pre-aggregated usage per subscription per time period for fast billing and
 * quota enforcement.
 */
@Entity('api_usage_aggregations')
@Index(['subscription_id', 'period_start'])
@Index(['organization_id', 'period_start'])
export class UsageAggregationRecord {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'subscription_id', type: 'uuid' })
  subscription_id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organization_id: string;

  @Column({ length: 200 })
  endpoint: string;

  @Column({ name: 'period_start', type: 'timestamptz' })
  period_start: Date;

  @Column({ name: 'period_end', type: 'timestamptz' })
  period_end: Date;

  @Column({ name: 'call_count', type: 'int', default: 0 })
  call_count: number;

  @Column({ name: 'total_duration_ms', type: 'int', default: 0 })
  total_duration_ms: number;

  @Column({ name: 'errors', type: 'int', default: 0 })
  errors: number;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;
}
