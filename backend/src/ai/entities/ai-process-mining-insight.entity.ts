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
import { AiProcessMiningPattern } from './ai-process-mining-pattern.entity';

export type InsightType = 'bottleneck' | 'inefficiency' | 'risk' | 'opportunity' | 'compliance' | 'quality' | 'cost' | 'delay';

export type InsightSeverity = 'low' | 'medium' | 'high' | 'critical';

@Entity('ai_process_mining_insights')
@Index(['organization_id', 'insight_type'])
@Index(['organization_id', 'severity'])
@Index(['organization_id', 'resolved'])
@Index(['pattern_id'])
export class AiProcessMiningInsight {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id!: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization?: Organization;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  pattern_id?: string;

  @ManyToOne(() => AiProcessMiningPattern)
  @JoinColumn({ name: 'pattern_id' })
  pattern?: AiProcessMiningPattern;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  insight_type!: string;

  @Column({ type: 'varchar', length: 20 })
  @Index()
  severity!: string;

  @Column({ type: 'varchar', length: 300 })
  title!: string;

  @Column({ type: 'text' })
  description!: string;

  @Column({ type: 'simple-json', nullable: true })
  affected_activities?: string[];

  @Column({ type: 'int', nullable: true })
  affected_cases?: number;

  @Column({ type: 'int' })
  impact_score!: number;

  @Column({ type: 'text', nullable: true })
  recommendation?: string;

  @Column({ type: 'text', nullable: true })
  resolution_notes?: string;

  @Column({ type: 'decimal', precision: 5, scale: 4 })
  confidence_score!: number;

  @Column({ type: 'timestamp' })
  @Index()
  calculated_at!: Date;

  @Column({ type: 'timestamp', nullable: true })
  resolved_at?: Date;

  @Column({ type: 'boolean', default: false })
  @Index()
  resolved!: boolean;

  @Column({ name: 'resolved_by_id', type: 'uuid', nullable: true })
  resolvedById?: string | null;

  @Column({ type: 'boolean', default: false })
  is_priority!: boolean;

  @Column({ type: 'simple-json', nullable: true })
  evidence?: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  context?: Record<string, any>;

  @CreateDateColumn()
  created_at!: Date;

  @UpdateDateColumn()
  updated_at!: Date;
}
