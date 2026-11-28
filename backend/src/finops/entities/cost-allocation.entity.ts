import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum CostCategory {
  COMPUTE = 'compute',
  STORAGE = 'storage',
  NETWORK = 'network',
  DATABASE = 'database',
  AI_ML = 'ai_ml',
  LICENSING = 'licensing',
  PERSONNEL = 'personnel',
  INFRASTRUCTURE = 'infrastructure',
  THIRD_PARTY = 'third_party',
  OTHER = 'other',
}

export enum AllocationMethod {
  DIRECT = 'direct',
  PROPORTIONAL = 'proportional',
  ACTIVITY_BASED = 'activity_based',
  EVEN_SPLIT = 'even_split',
  CUSTOM = 'custom',
}

@Entity('finops_cost_allocations')
@Index(['organizationId', 'periodStart', 'periodEnd'])
@Index(['organizationId', 'category'])
export class CostAllocation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: CostCategory,
  })
  category: CostCategory;

  @Column({ type: 'decimal', precision: 15, scale: 2 })
  amount: number;

  @Column({ length: 3, default: 'USD' })
  currency: string;

  @Column()
  periodStart: Date;

  @Column()
  periodEnd: Date;

  @Column({
    type: 'enum',
    enum: AllocationMethod,
    default: AllocationMethod.DIRECT,
  })
  allocationMethod: AllocationMethod;

  @Column({ type: 'jsonb', default: {} })
  allocationRules: Record<string, any>;

  @Column({ type: 'jsonb', default: {} })
  tags: Record<string, any>;

  @Column({ type: 'jsonb', default: {} })
  metadata: Record<string, any>;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column()
  organizationId: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by' })
  createdBy: User;

  @Column()
  createdById: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'updated_by' })
  updatedBy: User;

  @Column({ nullable: true })
  updatedById: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}