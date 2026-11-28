import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { Project } from './project.entity';

export enum BudgetCategory {
  LABOR = 'labor',
  MATERIALS = 'materials',
  EQUIPMENT = 'equipment',
  TRAVEL = 'travel',
  TRAINING = 'training',
  SOFTWARE = 'software',
  HARDWARE = 'hardware',
  SERVICES = 'services',
  CONTINGENCY = 'contingency',
  OVERHEAD = 'overhead',
  OTHER = 'other',
}

export enum BudgetStatus {
  PLANNED = 'planned',
  APPROVED = 'approved',
  BASELINED = 'baselined',
  ACTIVE = 'active',
  CLOSED = 'closed',
}

@Entity('project_budgets')
@Index(['organization_id', 'project_id'])
@Index(['organization_id', 'category'])
@Index(['organization_id', 'status'])
export class ProjectBudget {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: BudgetCategory,
    default: BudgetCategory.LABOR,
  })
  category: BudgetCategory;

  @Column({
    type: 'enum',
    enum: BudgetStatus,
    default: BudgetStatus.PLANNED,
  })
  status: BudgetStatus;

  @Column({ type: 'uuid' })
  @Index()
  project_id: string;

  @ManyToOne(() => Project, (project) => project.budget)
  @JoinColumn({ name: 'project_id' })
  project: Project;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  planned_amount: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  approved_amount: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  committed_amount: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  actual_amount: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  remaining_amount: number;

  @Column({ type: 'varchar', length: 3, default: 'USD' })
  currency: string;

  @Column({ type: 'date', nullable: true })
  period_start: Date;

  @Column({ type: 'date', nullable: true })
  period_end: Date;

  @Column({ type: 'uuid', nullable: true })
  approved_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'approved_by_id' })
  approved_by: User;

  @Column({ type: 'timestamp', nullable: true })
  approved_at: Date;

  @Column({ type: 'text', nullable: true })
  notes: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  // Computed properties
  get variance(): number {
    return this.actual_amount - this.planned_amount;
  }

  get variance_percentage(): number {
    if (this.planned_amount === 0) return 0;
    return (this.variance / this.planned_amount) * 100;
  }

  get utilization_percentage(): number {
    if (this.approved_amount === 0) return 0;
    return (this.actual_amount / this.approved_amount) * 100;
  }
}