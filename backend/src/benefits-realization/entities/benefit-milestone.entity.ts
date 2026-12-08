import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const BENEFIT_MILESTONE_STATUS = [
  'pending',
  'in_progress',
  'completed',
  'slipped',
  'cancelled',
] as const;
export type BenefitMilestoneStatus = (typeof BENEFIT_MILESTONE_STATUS)[number];

/**
 * A gating milestone on the path to realising a benefit. Slipped milestones are
 * the leading indicator the service uses to flag an initiative as at risk.
 */
@Entity('benefit_milestones')
@Index('IDX_benefit_milestone_org', ['organization_id', 'initiative_id', 'target_date'])
export class BenefitMilestone {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column()
  initiative_id: string;

  @Column({ length: 200 })
  name: string;

  @Column({ length: 200, nullable: true })
  deliverable: string;

  @Column({ type: Date, nullable: true })
  target_date: Date;

  @Column({ length: 20, default: 'pending' })
  status: BenefitMilestoneStatus;

  @Column({ length: 120, nullable: true })
  owner_user_id: string;

  @Column({ type: 'simple-json', default: '[]' })
  dependencies: string[];

  @Column({ type: Date, nullable: true })
  completed_at: Date;

  @Column({ type: 'text', nullable: true })
  notes: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}