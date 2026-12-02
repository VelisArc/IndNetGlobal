import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum LeadScoreStatus {
  NEW = 'new',
  QUALIFIED = 'qualified',
  CONVERTED = 'converted',
  LOST = 'lost',
  NURTURING = 'nurturing',
}

export enum LeadSource {
  INQUIRY = 'inquiry',
  WEBSITE = 'website',
  REFERRAL = 'referral',
  COLD_OUTREACH = 'cold_outreach',
  EVENT = 'event',
  PARTNER = 'partner',
  OTHER = 'other',
}

@Entity('lead_scores')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'score'])
@Index(['organization_id', 'contact_id'])
export class LeadScore {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  contact_id: string;

  @Column({ type: 'varchar', length: 200 })
  lead_name: string;

  @Column({ type: 'varchar', length: 200, nullable: true })
  company_name: string;

  @Column({ type: 'varchar', length: 200, nullable: true })
  email: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  phone: string;

  @Column({ type: 'simple-enum', enum: LeadSource })
  source: LeadSource;

  @Column({ type: 'simple-enum', enum: LeadScoreStatus, default: LeadScoreStatus.NEW })
  status: LeadScoreStatus;

  @Column({ type: 'int', default: 0 })
  score: number;

  @Column({ type: 'varchar', length: 20, nullable: true })
  grade: string;

  @Column('simple-json', { nullable: true })
  scoring_factors: Record<string, any>;

  @Column({ type: 'text', nullable: true })
  notes: string;

  @Column({ type: Date, nullable: true })
  next_follow_up_at: Date;

  @Column({ type: 'uuid', nullable: true })
  assigned_to: string;

  @Column({ type: 'boolean', default: false })
  is_hot_lead: boolean;

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}
