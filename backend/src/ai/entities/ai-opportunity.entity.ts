import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

export enum OpportunityType {
  COST_REDUCTION = 'cost_reduction',
  SOURCE_DIVERSIFICATION = 'source_diversification',
  PROCESS_IMPROVEMENT = 'process_improvement',
  TECHNOLOGY_UPGRADE = 'technology_upgrade',
  SUSTAINABILITY = 'sustainability',
  COMPLIANCE = 'compliance',
  RISK_MITIGATION = 'risk_mitigation',
  QUALITY_IMPROVEMENT = 'quality_improvement',
  INNOVATION = 'innovation',
  CUSTOM = 'custom',
}

@Entity('ai_opportunities')
@Index(['organization_id', 'type'])
@Index(['created_at'])
export class AiOpportunity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @Column({ type: 'uuid', nullable: true })
  document_id: string | null;

  @Column({ type: 'uuid', nullable: true })
  supplier_id: string | null;

  @Column({ type: 'uuid', nullable: true })
  rfq_id: string | null;

  @Column({ type: 'enum', enum: OpportunityType })
  type: OpportunityType;

  @Column({ type: 'varchar', length: 20 })
  priority: 'low' | 'medium' | 'high' | 'critical';

  @Column({ type: 'text' })
  description: string;

  @Column({ type: 'real', nullable: true })
  estimated_savings: number | null;

  @Column({ type: 'real', nullable: true })
  estimated_impact: number | null;

  @Column({ type: 'integer', nullable: true })
  timeframe_days: number | null;

  @Column({ type: 'jsonb', nullable: true })
  requirements: Array<{
    type: string;
    description: string;
    estimated_cost?: number;
    required_resources?: string[];
  }>;

  @Column({ type: 'uuid', nullable: true })
  owner_id: string | null;

  @Column({ type: 'varchar', length: 50, nullable: true })
  status: 'identified' | 'validated' | 'approved' | 'in_progress' | 'completed' | 'rejected' | null;

  @Column({ type: 'text', nullable: true })
  next_steps: string | null;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;
}