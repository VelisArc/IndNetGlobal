import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

export type HealthStatus = 'healthy' | 'degraded' | 'unhealthy';
export type HealthComponent = 'database' | 'redis' | 'storage' | 'email' | 'payment_gateway' | 'ai' | 'webhook' | 'system';

@Entity('health_checks')
@Index(['component', 'status'])
@Index(['checked_at'])
export class HealthCheck {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 40 })
  component: HealthComponent = 'system';

  @Column({ type: 'varchar', length: 20 })
  status: HealthStatus = 'healthy';

  @Column({ type: 'float', default: 0 })
  response_time_ms!: number;

  @Column({ type: 'text', nullable: true })
  message?: string;

  @Column({ type: 'simple-json', nullable: true })
  details?: Record<string, any>;

  @Column({ type: Date })
  checked_at!: Date;

  @CreateDateColumn()
  created_at!: Date;
}
