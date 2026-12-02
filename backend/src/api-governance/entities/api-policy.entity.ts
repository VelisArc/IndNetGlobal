import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  DeleteDateColumn,
  Index,
} from 'typeorm';

@Entity('api_policies')
@Index(['organization_id'])
@Index(['status'])
@Index(['type'])
@Index(['applied_to'])
export class ApiPolicy {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: ['rate_limit', 'authentication', 'authorization', 'validation', 'logging', 'caching', 'monitoring', 'quota'],
  })
  @Index()
  type: string;

  @Column({
    type: 'enum',
    enum: ['api', 'version', 'global', 'endpoint', 'client'],
    default: 'global',
  })
  @Index()
  applied_to: string;

  @Column({ type: 'jsonb' })
  rules: Array<{
    condition?: Record<string, any>;
    action: string;
    config?: Record<string, any>;
    priority?: number;
    enabled?: boolean;
  }>;

  @Column({
    type: 'enum',
    enum: ['draft', 'active', 'disabled'],
    default: 'active',
  })
  status: string;

  @Column({ default: 0 })
  priority: number;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  created_by: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  updated_by: string;

  @Column({ nullable: true })
  last_applied_at: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @DeleteDateColumn()
  deleted_at: Date;
}