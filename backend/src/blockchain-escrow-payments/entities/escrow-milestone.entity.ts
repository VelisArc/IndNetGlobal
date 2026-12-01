import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export type MilestoneStatus = 'pending' | 'approved' | 'rejected' | 'released';

export type MilestoneTrigger = 'manual' | 'delivery_verified' | 'inspection_passed' | 'time_elapsed';

/**
 * A milestone within an escrow agreement. Funds for a milestone are released
 * when its trigger condition is satisfied (e.g. IoT-verified delivery).
 */
@Entity('escrow_milestones')
@Index(['organization_id', 'agreement_id'])
@Index(['organization_id', 'status'])
@Index(['created_at'])
export class EscrowMilestone {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 100 })
  agreement_id: string;

  @Column({ length: 200 })
  milestone_name: string;

  @Column('decimal', { precision: 15, scale: 2 })
  amount: number;

  @Column({ length: 10, default: 'INR' })
  currency: string;

  @Column({ length: 20, default: 'pending' })
  status: MilestoneStatus;

  @Column({ length: 40, default: 'manual' })
  trigger: MilestoneTrigger;

  @Column({ type: Date, nullable: true })
  due_date: Date;

  @Column({ type: Date, nullable: true })
  verified_at: Date;

  @Column({ length: 100, nullable: true })
  verified_by: string;

  @Column({ type: 'simple-json', nullable: true })
  verification_evidence: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
