import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

export type ModuleStatus = 'healthy' | 'degraded' | 'down' | 'unknown';

@Entity('module_health')
@Index(['organization_id', 'module'])
@Index(['status'])
export class ModuleHealth {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 100 })
  module: string;

  @Column({ type: 'enum', enum: ['healthy', 'degraded', 'down', 'unknown'], default: 'unknown' })
  status: ModuleStatus;

  @Column({ type: 'int', nullable: true })
  response_time_ms: number | null;

  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  error_rate: number | null;

  @Column({ nullable: true })
  last_check: Date | null;

  @Column({ type: 'jsonb', nullable: true, default: '{}' })
  details: Record<string, any> | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
