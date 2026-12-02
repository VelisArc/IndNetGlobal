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
import { RiskRadarRisk } from './risk.entity';
import { RiskSeverityBand } from './risk-enums';

export enum AssessmentTrigger {
  SCHEDULED = 'scheduled',
  INDICATOR_CHANGE = 'indicator_change',
  MANUAL = 'manual',
  EVENT = 'event',
  THRESHOLD_BREACH = 'threshold_breach',
}

export enum AssessmentScope {
  SINGLE_RISK = 'single_risk',
  CATEGORY = 'category',
  ENTITY = 'entity',
  PORTFOLIO = 'portfolio',
}

export interface IndicatorContribution {
  code: string;
  label: string;
  score: number;
  weight: number;
  contribution: number;
}

export interface AssessmentSnapshot {
  composite: number;
  band: RiskSeverityBand;
  contributions: IndicatorContribution[];
  topDriver: string;
  indicatorsBreaching: string[];
  expectedLoss?: number;
}

export interface AssessmentDelta {
  scoreChange: number;
  bandChange: 'improved' | 'stable' | 'worsened';
  notes?: string;
}

/**
 * Immutable assessment snapshot produced whenever a risk is re-scored.
 * Assessments are append-only: history is the learning set used to
 * calibrate future thresholds and early-warning rules.
 */
@Entity('risk_radar_assessments')
@Index(['risk_id', 'assessed_at'])
@Index(['organization_id', 'assessed_at'])
@Index(['organization_id', 'trigger'])
export class RiskRadarAssessment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => RiskRadarRisk, (risk) => risk.assessments, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'risk_id' })
  risk: RiskRadarRisk;

  @Column({ name: 'risk_id', type: 'uuid' })
  risk_id: string;

  @Column({
    type: 'enum',
    enum: AssessmentTrigger,
    default: AssessmentTrigger.MANUAL,
  })
  trigger: AssessmentTrigger;

  @Column({
    type: 'enum',
    enum: AssessmentScope,
    default: AssessmentScope.SINGLE_RISK,
  })
  scope: AssessmentScope;

  @Column({ type: 'jsonb' })
  snapshot: AssessmentSnapshot;

  @Column({ type: 'jsonb', nullable: true })
  delta: AssessmentDelta;

  @Column({ name: 'assessed_by', type: 'uuid', nullable: true })
  assessed_by: string;

  @Column({ name: 'assessed_at', type: 'timestamptz', default: () => 'CURRENT_TIMESTAMP' })
  assessed_at: Date;

  @Column({ type: 'text', nullable: true })
  note: string;

  @Column({ name: 'is_early_warning', type: 'boolean', default: false })
  is_early_warning: boolean;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;
}