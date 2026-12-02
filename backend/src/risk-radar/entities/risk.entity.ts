import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { RiskRadarIndicator } from './risk-indicator.entity';
import { RiskRadarAssessment } from './risk-assessment.entity';
import {
  RiskCategory,
  RiskSeverityBand,
  RiskStatus,
  RiskTier,
  RiskTrendDirection,
} from './risk-enums';

export * from './risk-enums';

export interface RiskTolerance {
  /** Composite score (0-100) that is considered acceptable. */
  acceptable: number;
  /** Score above which an owner must be engaged. */
  escalation: number;
  /** Score above which automatic early-warning is raised. */
  critical: number;
}

export interface MitigationPlan {
  strategy: 'avoid' | 'transfer' | 'mitigate' | 'accept';
  description: string;
  owner?: string;
  dueDate?: Date;
  cost?: number;
  residualScore?: number;
  linkedActions?: string[];
}

/**
 * A tracked risk on the unified radar. The entity stores only derived,
 * auditable aggregates — raw readings live on the indicator child.
 */
@Entity('risk_radar_risks')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'severity'])
@Index(['organization_id', 'category'])
@Index(['organization_id', 'tier'])
@Index(['organization_id', 'owner_user_id'])
@Index(['organization_id', 'entity_type', 'entity_id'])
@Index(['status', 'severity', 'composite_score'])
export class RiskRadarRisk {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organization_id: string;

  @Column({ length: 255 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: RiskCategory,
  })
  category: RiskCategory;

  @Column({
    type: 'enum',
    enum: RiskTier,
    default: RiskTier.TIER_2,
  })
  tier: RiskTier;

  /** 0-100 composite score combining all indicator readings. */
  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  composite_score: number;

  /** Probability-weighted expected loss in the reporting currency. */
  @Column({ name: 'expected_loss', type: 'decimal', precision: 18, scale: 2, nullable: true })
  expected_loss: number;

  /** Repeat-impact loss if the risk fully materialises. */
  @Column({ name: 'impact_estimate', type: 'decimal', precision: 18, scale: 2, nullable: true })
  impact_estimate: number;

  @Column({
    type: 'enum',
    enum: RiskSeverityBand,
    default: RiskSeverityBand.LOW,
  })
  severity: RiskSeverityBand;

  @Column({
    type: 'enum',
    enum: RiskTrendDirection,
    default: RiskTrendDirection.STABLE,
  })
  trend: RiskTrendDirection;

  @Column({
    type: 'enum',
    enum: RiskStatus,
    default: RiskStatus.MONITORING,
  })
  status: RiskStatus;

  // Polymorphic subject of the risk (supplier, contract, product, lane, country...)
  @Column({ name: 'entity_type', length: 100, nullable: true })
  entity_type: string;

  @Column({ name: 'entity_id', type: 'uuid', nullable: true })
  entity_id: string;

  @Column({ name: 'entity_label', length: 255, nullable: true })
  entity_label: string;

  // Lineage — which module surfaced the risk.
  @Column({ name: 'source_module', length: 100, nullable: true })
  source_module: string;

  @Column({ name: 'source_entity_id', type: 'uuid', nullable: true })
  source_entity_id: string;

  @Column({ name: 'owner_user_id', type: 'uuid', nullable: true })
  owner_user_id: string;

  @Column({ name: 'detected_at', type: 'timestamptz', default: () => 'CURRENT_TIMESTAMP' })
  detected_at: Date;

  @Column({ name: 'last_reassessed_at', type: 'timestamptz', nullable: true })
  last_reassessed_at: Date;

  @Column({ name: 'next_review_at', type: 'timestamptz', nullable: true })
  next_review_at: Date;

  @Column({ name: 'escalated_at', type: 'timestamptz', nullable: true })
  escalated_at: Date;

  @Column({ name: 'resolved_at', type: 'timestamptz', nullable: true })
  resolved_at: Date;

  @Column({ type: 'jsonb', nullable: true })
  tolerance: RiskTolerance;

  @Column({ type: 'jsonb', nullable: true })
  mitigation: MitigationPlan;

  /** Append-only log of deliberate manual actions on the risk. */
  @Column({ type: 'jsonb', nullable: true })
  history: Array<{
    at: Date;
    action: string;
    actor: string;
    note?: string;
    before?: Record<string, unknown>;
    after?: Record<string, unknown>;
  }>;

  @OneToMany(() => RiskRadarIndicator, (indicator) => indicator.risk)
  indicators: RiskRadarIndicator[];

  @OneToMany(() => RiskRadarAssessment, (assessment) => assessment.risk)
  assessments: RiskRadarAssessment[];

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;
}