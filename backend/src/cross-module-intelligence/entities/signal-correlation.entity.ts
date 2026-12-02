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
import { CrossModuleSignal } from './cross-module-signal.entity';

export enum CorrelationType {
  TEMPORAL = 'temporal',           // Time-based correlation
  CAUSAL = 'causal',               // Cause-effect relationship
  SPATIAL = 'spatial',             // Location-based correlation
  ENTITY_BASED = 'entity_based',   // Same entity referenced
  PATTERN_BASED = 'pattern_based', // Pattern matching
  STATISTICAL = 'statistical',     // Statistical correlation
  SEMANTIC = 'semantic',           // Semantic similarity
  WORKFLOW = 'workflow',           // Workflow step correlation
  SUPPLY_CHAIN = 'supply_chain',   // Supply chain link
  FINANCIAL = 'financial',         // Financial impact correlation
  RISK_PROPAGATION = 'risk_propagation', // Risk cascade
  DEPENDENCY = 'dependency',       // System/service dependency
  USER_ACTION = 'user_action',     // User-initiated correlation
  AI_INFERRED = 'ai_inferred',     // AI-detected correlation
}

export enum CorrelationStrength {
  WEAK = 'weak',           // 0.0 - 0.3
  MODERATE = 'moderate',   // 0.3 - 0.6
  STRONG = 'strong',       // 0.6 - 0.8
  VERY_STRONG = 'very_strong', // 0.8 - 1.0
}

export enum CorrelationDirection {
  UNIDIRECTIONAL = 'unidirectional', // A -> B
  BIDIRECTIONAL = 'bidirectional',   // A <-> B
  MULTIDIRECTIONAL = 'multidirectional', // A <-> B <-> C
}

export enum CorrelationStatus {
  PROPOSED = 'proposed',
  VALIDATED = 'validated',
  REJECTED = 'rejected',
  EXPIRED = 'expired',
  SUPERSEDED = 'superseded',
}

@Entity('signal_correlations')
@Index(['organizationId', 'correlationType', 'createdAt'])
@Index(['organizationId', 'status', 'createdAt'])
@Index(['sourceSignalId'])
@Index(['targetSignalId'])
@Index(['correlationId'])
export class SignalCorrelation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  @Index()
  sourceSignalId: string;

  @ManyToOne(() => CrossModuleSignal)
  @JoinColumn({ name: 'source_signal_id' })
  sourceSignal: CrossModuleSignal;

  @Column({ type: 'uuid' })
  @Index()
  targetSignalId: string;

  @ManyToOne(() => CrossModuleSignal)
  @JoinColumn({ name: 'target_signal_id' })
  targetSignal: CrossModuleSignal;

  @Column({ type: 'uuid', unique: true })
  @Index()
  correlationId: string;

  @Column({ type: 'enum', enum: CorrelationType })
  correlationType: CorrelationType;

  @Column({ type: 'enum', enum: CorrelationStrength })
  strength: CorrelationStrength;

  @Column({ type: 'enum', enum: CorrelationDirection })
  direction: CorrelationDirection;

  @Column({ type: 'enum', enum: CorrelationStatus, default: CorrelationStatus.PROPOSED })
  status: CorrelationStatus;

  @Column({ type: 'float' })
  confidenceScore: number;

  @Column({ type: 'float', nullable: true })
  statisticalSignificance: number;

  @Column({ type: 'int', nullable: true })
  timeLagMinutes: number;

  @Column({ type: 'jsonb', nullable: true })
  evidence: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  supportingData: Record<string, any>;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'text', nullable: true })
  businessImpact: string;

  @Column({ type: 'jsonb', nullable: true })
  recommendedActions: string[];

  @Column({ type: 'uuid', nullable: true })
  detectedByUserId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'detected_by_user_id' })
  detectedByUser: User;

  @Column({ type: 'uuid', nullable: true })
  validatedByUserId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'validated_by_user_id' })
  validatedByUser: User;

  @Column({ type: 'timestamp with time zone', nullable: true })
  validatedAt: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  expiresAt: Date;

  @Column({ type: 'boolean', default: false })
  isAutomated: boolean;

  @Column({ type: 'varchar', length: 100, nullable: true })
  detectionRuleId: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}