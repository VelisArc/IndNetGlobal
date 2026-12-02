import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export type SlaPriority = 'low' | 'medium' | 'high' | 'critical';
export type SlaMetric = 'first_response' | 'resolution';

@Entity('sla_policies')
@Index(['organization_id', 'priority'])
@Index(['organization_id', 'is_active'])
export class SlaPolicy {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id!: string;

  @Column({ type: 'varchar', length: 200 })
  name!: string;

  @Column({ type: 'text', nullable: true })
  description?: string;

  @Column({ type: 'varchar', length: 20 })
  priority: SlaPriority = 'medium';

  @Column({ type: 'varchar', length: 40 })
  metric: SlaMetric = 'first_response';

  @Column({ type: 'int' })
  target_minutes!: number;

  @Column({ type: 'boolean', default: true })
  is_active!: boolean;

  @Column({ type: 'boolean', default: false })
  is_default!: boolean;

  @Column({ type: 'simple-json', nullable: true })
  applies_to?: Record<string, any>;

  @CreateDateColumn()
  created_at!: Date;

  @UpdateDateColumn()
  updated_at!: Date;
}
