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
import { ProcessModelEntity } from './process-model.entity';

export interface VariantPath {
  activities: Array<{
    activityId: string;
    activityName: string;
    sequence: number;
  }>;
}

export interface VariantMetrics {
  frequency: number;
  percentage: number;
  avgDuration: number;
  medianDuration: number;
  minDuration: number;
  maxDuration: number;
  stdDevDuration: number;
  avgCost?: number;
  automationRate: number;
  complianceRate: number;
  reworkRate: number;
  customerSatisfaction?: number;
  slaBreachRate: number;
}

export interface VariantCharacteristics {
  isHappyPath: boolean;
  hasRework: boolean;
  hasEscalation: boolean;
  hasAutomation: boolean;
  hasManualIntervention: boolean;
  uniqueActivities: string[];
  decisionPoints: number;
  parallelBranches: number;
  loops: number;
}

@Entity('process_variants')
@Index(['processModelId', 'isHappyPath'])
@Index(['processModelId', 'isHappyPath'])
export class ProcessVariantEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'process_model_id' })
  processModelId: string;

  @Column()
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'jsonb' })
  path: VariantPath;

  @Column({ type: 'jsonb' })
  metrics: VariantMetrics;

  @Column({ type: 'jsonb', nullable: true })
  characteristics: VariantCharacteristics;

  @Column({ name: 'is_happy_path', default: false })
  isHappyPath: boolean;

  @Column({ name: 'is_compliant', default: true })
  isCompliant: boolean;

  @Column({ name: 'deviation_patterns', type: 'jsonb', nullable: true })
  deviationPatterns: Array<{
    pattern: string;
    frequency: number;
    description: string;
    rootCause?: string;
  }>;

  @Column({ name: 'automation_opportunities', type: 'jsonb', nullable: true })
  automationOpportunities: Array<{
    activityId: string;
    activityName: string;
    frequency: number;
    avgDuration: number;
    automationPotential: number;
    estimatedAnnualSavings: number;
    complexity: 'low' | 'medium' | 'high';
    recommendedTechnology: 'rpa' | 'ai' | 'workflow' | 'integration' | 'custom';
  }>;

  @Column({ name: 'improvement_suggestions', type: 'jsonb', nullable: true })
  improvementSuggestions: Array<{
    type: 'eliminate' | 'automate' | 'parallelize' | 'standardize' | 'simplify';
    description: string;
    impact: 'high' | 'medium' | 'low';
    effort: 'high' | 'medium' | 'low';
    affectedActivities: string[];
  }>;

  @Column({ name: 'created_by' })
  createdBy: string;

  @Column({ name: 'updated_by', nullable: true })
  updatedBy: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @ManyToOne(() => ProcessModelEntity, (model) => model.variants)
  @JoinColumn({ name: 'process_model_id' })
  processModel: ProcessModelEntity;
}
