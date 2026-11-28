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
import { Contract } from './contract.entity';

export enum MilestoneType {
  DELIVERY = 'delivery',
  PAYMENT = 'payment',
  ACCEPTANCE = 'acceptance',
  REVIEW = 'review',
  APPROVAL = 'approval',
  GO_LIVE = 'go_live',
  TRAINING = 'training',
  DOCUMENTATION = 'documentation',
  TESTING = 'testing',
  SIGN_OFF = 'sign_off',
  OTHER = 'other',
}

export enum MilestoneStatus {
  PENDING = 'pending',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  OVERDUE = 'overdue',
  CANCELLED = 'cancelled',
  ON_HOLD = 'on_hold',
}

@Entity('contract_milestones')
@Index(['organization_id', 'milestone_number'], { unique: true })
@Index(['organization_id', 'status'])
@Index(['organization_id', 'due_date'])
@Index(['contract_id'])
export class ContractMilestone {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  milestone_number: string;

  @Column({ type: 'varchar', length: 255 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: MilestoneType,
  })
  type: MilestoneType;

  @Column({
    type: 'enum',
    enum: MilestoneStatus,
    default: MilestoneStatus.PENDING,
  })
  status: MilestoneStatus;

  @Column({ type: 'uuid' })
  @Index()
  contract_id: string;

  @ManyToOne(() => Contract, (contract) => contract.milestones)
  @JoinColumn({ name: 'contract_id' })
  contract: Contract;

  @Column({ type: 'date' })
  @Index()
  due_date: Date;

  @Column({ type: 'date', nullable: true })
  completed_date: Date;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  amount: number;

  @Column({ type: 'varchar', length: 3, default: 'USD' })
  currency: string;

  @Column({ type: 'boolean', default: false })
  is_billable: boolean;

  @Column({ type: 'boolean', default: false })
  invoice_generated: boolean;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  invoice_id: string;

  @Column({ type: 'text', nullable: true })
  acceptance_criteria: string;

  @Column({ type: 'text', nullable: true })
  deliverables: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  responsible_party_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'responsible_party_id' })
  responsible_party: User;

  @Column({ type: 'uuid', nullable: true })
  approved_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'approved_by_id' })
  approved_by: User;

  @Column({ type: 'timestamp', nullable: true })
  approved_at: Date;

  @Column({ type: 'text', nullable: true })
  completion_notes: string;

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
  get is_overdue(): boolean {
    if (this.status === MilestoneStatus.COMPLETED || this.status === MilestoneStatus.CANCELLED) {
      return false;
    }
    return new Date(this.due_date) < new Date();
  }

  get days_overdue(): number {
    if (!this.is_overdue) return 0;
    const diffTime = new Date().getTime() - new Date(this.due_date).getTime();
    return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  }
}