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

export type RiskEventType =
  | 'financial'
  | 'operational'
  | 'compliance'
  | 'market'
  | 'geopolitical'
  | 'cyber'
  | 'quality'
  | 'delivery'
  | 'capacity'
  | 'sustainability';

export type RiskSeverity = 'low' | 'medium' | 'high' | 'critical';
export type RiskStatus = 'open' | 'mitigated' | 'resolved' | 'escalated';

@Entity('ai_risks')
@Index(['organization_id', 'event_type'])
@Index(['organization_id', 'severity'])
@Index(['organization_id', 'status'])
@Index(['organization_id', 'detected_at'])
@Index(['supplier_id'])
export class AiRisk {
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
  supplier_id?: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  event_type!: string;

  @Column({ type: 'varchar', length: 20 })
  @Index()
  severity!: string;

  @Column({ type: 'varchar', length: 500 })
  title!: string;

  @Column({ type: 'text' })
  description!: string;

  @Column({ type: 'timestamp' })
  @Index()
  detected_at!: Date;

  @Column({ type: 'timestamp', nullable: true })
  resolved_at?: Date;

  @Column({ type: 'varchar', length: 20 })
  @Index()
  status!: string;

  @Column({ type: 'int' })
  impact_score!: number;

  @Column({ type: 'simple-json', nullable: true })
  evidence?: Record<string, any>;

  @Column({ type: 'simple-array', nullable: true })
  mitigation_actions?: string[];

  @Column({ type: 'text', nullable: true })
  resolution_notes?: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  reported_by?: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  assigned_to?: string;

  @Column({ type: 'simple-json', nullable: true })
  affected_licenses?: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  market_data?: Record<string, any>;

  @Column({ type: 'decimal', precision: 15, scale: 4, nullable: true })
  estimated_exposure_usd?: number;

  @Column({ type: 'boolean', default: false })
  @Index()
  is_automated?: boolean;

  @Column({ type: 'varchar', length: 100, nullable: true })
  source_system?: string;

  @CreateDateColumn()
  created_at!: Date;

  @UpdateDateColumn()
  updated_at!: Date;
}