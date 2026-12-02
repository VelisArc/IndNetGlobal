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

export enum SupplierNegotiationStyle {
  COMPETITIVE = 'competitive',
  COLLABORATIVE = 'collaborative',
  AVOIDANT = 'avoidant',
  ACCOMMODATING = 'accommodating',
  PRINCIPLED = 'principled',
  UNKNOWN = 'unknown',
}

export enum SupplierResponsiveness {
  VERY_FAST = 'very_fast',
  FAST = 'fast',
  MODERATE = 'moderate',
  SLOW = 'slow',
  VERY_SLOW = 'very_slow',
  UNRESPONSIVE = 'unresponsive',
}

@Entity('supplier_negotiation_profiles')
@Index(['organization_id', 'supplier_id'], { unique: true })
@Index(['organization_id', 'negotiation_style'])
@Index(['organization_id', 'updated_at'])
export class SupplierNegotiationProfile {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', unique: true })
  supplier_id: string;

  @Column({ type: 'varchar', length: 200, nullable: true })
  supplier_name: string;

  @Column({
    type: 'simple-enum',
    enum: SupplierNegotiationStyle,
    default: SupplierNegotiationStyle.UNKNOWN,
  })
  negotiation_style: SupplierNegotiationStyle;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 50 })
  style_confidence: number;

  @Column({
    type: 'simple-enum',
    enum: SupplierResponsiveness,
    default: SupplierResponsiveness.MODERATE,
  })
  responsiveness: SupplierResponsiveness;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  average_response_time_hours: number;

  @Column({ type: 'simple-json', nullable: true })
  communication_preferences: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  behavioral_patterns: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  historical_performance: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  financial_profile: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  contractual_preferences: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  risk_factors: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  competitive_intelligence: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  ai_insights: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  negotiation_outcomes_summary: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @Column({ type: 'uuid', nullable: true })
  updated_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'updated_by' })
  updater: User;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}