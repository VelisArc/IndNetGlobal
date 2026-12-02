import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  OneToMany,
} from 'typeorm';

export enum WorkerStatus {
  ONLINE = 'online',
  IDLE = 'idle',
  OFFLINE = 'offline',
  BUSY = 'busy',
  MAINTENANCE = 'maintenance',
  ERROR = 'error',
  SHUTTING_DOWN = 'shutting_down',
}

@Entity('ai_agent_worker_nodes')
@Index(['status', 'region'])
@Index(['organization_id'])
export class WorkerNode {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 100 })
  @Index()
  name: string;

  @Column({ length: 100 })
  @Index()
  region: string;

  @Column({ length: 20 })
  @Index()
  status: WorkerStatus;

  @Column({ length: 50 })
  worker_type: string;

  @Column({ nullable: true })
  organization_id: string;

  @Column({ type: 'simple-json' })
  capabilities: {
    cpu_cores: number;
    memory_gb: number;
    gpu?: {
      type: string;
      memory_gb: number;
    };
    storage_gb: number;
    max_concurrent_executions: number;
    supported_languages: string[];
    runtime_versions: Record<string, string>;
  };

  @Column({ type: 'simple-json' })
  resource_utilization: {
    cpu_percent: number;
    memory_percent: number;
    storage_percent: number;
    gpu_utilization?: number;
    active_executions: number;
    pending_tasks: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  network_info: {
    ip_address?: string;
    public_ip?: string;
    port?: number;
    protocol?: string;
  };

  @Column({ nullable: true })
  last_heartbeat: Date;

  @Column({ nullable: true })
  last_error: string;

  @Column({ nullable: true })
  current_task?: string;

  @Column({ type: 'simple-json', default: '{}' })
  labels: Record<string, string>;

  @Column({ type: 'simple-json', default: '{}' })
  annotations: Record<string, string>;

  @Column({ default: 0 })
  total_executions: number;

  @Column({ default: 0 })
  successful_executions: number;

  @Column({ default: 0 })
  failed_executions: number;

  @Column({ default: 0 })
  total_execution_time_ms: number;

  @Column({ default: 0 })
  total_cost_usd: number;

  @Column({ nullable: true })
  deployed_at: Date;

  @Column({ nullable: true })
  decommissioned_at: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}