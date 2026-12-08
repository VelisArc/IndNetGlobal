import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  OneToMany,
} from 'typeorm';

@Entity('ai_agent_resource_pools')
@Index(['organization_id'])
@Index(['region'])
export class ResourcePool {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 100 })
  @Index()
  name: string;

  @Column({ nullable: true })
  @Index()
  organization_id: string;

  @Column({ length: 50 })
  @Index()
  region: string;

  @Column({ type: 'simple-json' })
  config: {
    min_workers: number;
    max_workers: number;
    worker_types: string[];
    idle_timeout_ms: number;
    scale_up_threshold: number;
    scale_down_threshold: number;
    auto_scaling_enabled: boolean;
    max_concurrent_per_worker: number;
  };

  @Column({ type: 'simple-json' })
  capacity: {
    total_workers: number;
    available_workers: number;
    busy_workers: number;
    total_cpu_cores: number;
    available_cpu_cores: number;
    total_memory_gb: number;
    available_memory_gb: number;
    total_storage_gb: number;
    available_storage_gb: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  quotas: {
    max_concurrent_executions: number;
    max_cpu_percent: number;
    max_memory_percent: number;
    daily_execution_limit: number;
    daily_cost_limit_usd: number;
  };

  @Column({ default: 0 })
  current_concurrent_executions: number;

  @Column({ default: 0 })
  daily_executions: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  daily_cost_usd: number;

  @Column({ length: 50, default: 'managed' })
  pool_type: 'managed' | 'dedicated' | 'shared';

  @Column({ nullable: true })
  vpc_id: string;

  @Column({ type: 'simple-json', nullable: true })
  subnet_ids: string[];

  @Column({ type: 'simple-json', nullable: true })
  security_group_ids: string[];

  @Column({ default: true })
  is_active: boolean;

  @Column({ nullable: true })
  description: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}