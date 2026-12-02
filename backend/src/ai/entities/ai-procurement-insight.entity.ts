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

export type ProcurementInsightType =
  | 'cost_savings'
  | 'risk'
  | 'category_optimization'
  | 'supplier_diversity'
  | 'market_trend'
  | 'compliance'
  | 'inventory_optimization'
  | 'contract_compliance';

export type ProcurementInsightSeverity = 'low' | 'medium' | 'high' | 'critical';

@Entity('ai_procurement_insights')
@Index(['organization_id', 'insight_type'])
@Index(['organization_id', 'severity'])
@Index(['organization_id', 'resolved'])
@Index(['calculated_at'])
export class AiProcurementInsight {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id!: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization?: Organization;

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
  metrics?: Record<string, any>;

  @Column({ type: 'simple-array', nullable: true })
  recommendations?: string[];

  @Column({ type: 'simple-json', nullable: true })
  evidence?: Record<string, any>;

  @Column({ type: 'decimal', precision: 5, scale: 4 })
  confidence_score!: number;

  @Column({ type: 'timestamp' })
  @Index()
  calculated_at!: Date;

  @Column({ type: 'boolean', default: false })
  @Index()
  resolved!: boolean;

  @Column({ type: 'timestamp', nullable: true })
  resolved_at?: Date;

  @Column({ type: 'text', nullable: true })
  resolution_notes?: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  category_id?: string;

  @Column({ type: 'varchar', length: 50 })
  source_type!: string;

  @CreateDateColumn()
  created_at!: Date;

  @UpdateDateColumn()
  updated_at!: Date;
}