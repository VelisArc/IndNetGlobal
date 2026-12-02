import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

export type PlanStatus = 'active' | 'archived';
export type TaskCategory = 'documentation' | 'provisioning' | 'training' | 'introduction' | 'compliance' | 'equipment';

@Entity('onb_plans')
@Index(['organizationId'])
@Index(['organizationId', 'status'])
export class OnboardingPlan {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id' })
  organizationId!: string;

  @Column({ name: 'plan_code', length: 40 })
  planCode!: string;

  @Column({ name: 'name', length: 200 })
  name!: string;

  @Column({ name: 'role', length: 200, nullable: true })
  role?: string | null;

  @Column({ name: 'department', length: 120, nullable: true })
  department?: string | null;

  @Column({ type: 'text', nullable: true })
  description?: string | null;

  @Column({ name: 'default_duration_days', default: 30 })
  defaultDurationDays!: number;

  @Column({ type: 'varchar', name: 'status', length: 30, default: 'active' })
  status!: PlanStatus;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
