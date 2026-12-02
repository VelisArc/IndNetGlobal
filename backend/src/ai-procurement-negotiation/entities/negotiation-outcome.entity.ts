import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  OneToOne,
  JoinColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { NegotiationSession } from './negotiation-session.entity';

export enum OutcomeStatus {
  AGREEMENT_REACHED = 'agreement_reached',
  PARTIAL_AGREEMENT = 'partial_agreement',
  NO_AGREEMENT = 'no_agreement',
  WALK_AWAY_BUYER = 'walk_away_buyer',
  WALK_AWAY_SUPPLIER = 'walk_away_supplier',
  ESCALATED = 'escalated',
  EXPIRED = 'expired',
  CANCELLED = 'cancelled',
}

export enum AgreementType {
  FULL = 'full',
  CONDITIONAL = 'conditional',
  FRAMEWORK = 'framework',
  PILOT = 'pilot',
  INTERIM = 'interim',
}

@Entity('negotiation_outcomes')
@Index(['organization_id', 'session_id'], { unique: true })
@Index(['organization_id', 'status'])
@Index(['organization_id', 'agreement_type'])
@Index(['organization_id', 'agreement_date'])
export class NegotiationOutcome {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', unique: true })
  session_id: string;

  @OneToOne(() => NegotiationSession)
  @JoinColumn({ name: 'session_id' })
  session: NegotiationSession;

  @Column({
    type: 'simple-enum',
    enum: OutcomeStatus,
  })
  status: OutcomeStatus;

  @Column({
    type: 'simple-enum',
    enum: AgreementType,
    nullable: true,
  })
  agreement_type: AgreementType;

  @Column({ type: 'simple-json', nullable: true })
  final_terms: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  agreed_concessions: any[];

  @Column({ type: 'simple-json', nullable: true })
  unresolved_issues: any[];

  @Column({ type: 'decimal', precision: 15, scale: 2, nullable: true })
  estimated_annual_value: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, nullable: true })
  estimated_savings: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  savings_percentage: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, nullable: true })
  total_cost_of_ownership: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, nullable: true })
  toc_savings: number;

  @Column({ type: 'int', nullable: true })
  total_rounds: number;

  @Column({ type: 'int', nullable: true })
  total_duration_minutes: number;

  @Column({ type: Date, nullable: true })
  agreement_date: Date;

  @Column({ type: Date, nullable: true })
  effective_date: Date;

  @Column({ type: Date, nullable: true })
  expiry_date: Date;

  @Column({ type: 'simple-json', nullable: true })
  performance_metrics: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  lessons_learned: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  compliance_check: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  post_agreement_actions: any[];

  @Column({ type: 'uuid', nullable: true })
  reviewed_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'reviewed_by' })
  reviewer: User;

  @Column({ type: Date, nullable: true })
  reviewed_at: Date;

  @Column({ type: 'text', nullable: true })
  review_notes: string;

  @Column({ type: 'uuid', nullable: true })
  approved_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'approved_by' })
  approver: User;

  @Column({ type: Date, nullable: true })
  approved_at: Date;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}