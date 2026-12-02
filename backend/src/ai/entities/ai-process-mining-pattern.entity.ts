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

export type ProcessPatternType = 'bottleneck' | 'loop' | 'parallel' | 'branch' | 'sequential' | 'cycle' | 'wait_state' | 'rework';

@Entity('ai_process_mining_patterns')
@Index(['organization_id', 'pattern_type'])
@Index(['organization_id', 'frequency'])
@Index(['pattern_name'])
export class AiProcessMiningPattern {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id!: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization?: Organization;

  @Column({ type: 'varchar', length: 200 })
  @Index()
  pattern_name!: string;

  @Column({ type: 'varchar', length: 30 })
  @Index()
  pattern_type!: string;

  @Column({ type: 'int' })
  frequency!: number;

  @Column({ type: 'decimal', precision: 5, scale: 4 })
  support!: number;

  @Column({ type: 'decimal', precision: 5, scale: 4 })
  confidence!: number;

  @Column({ type: 'int' })
  affected_case_count!: number;

  @Column({ type: 'text', nullable: true })
  description?: string;

  @Column({ type: 'text', nullable: true })
  detection_rule?: string;

  @Column({ type: 'simple-json', nullable: true })
  affected_activities?: string[];

  @Column({ type: 'simple-json', nullable: true })
  visualization_data?: Record<string, any>;

  @Column({ type: 'varchar', length: 50, default: 'active' })
  status!: string;

  @Column({ type: 'timestamp', nullable: true })
  last_detected?: Date;

  @CreateDateColumn()
  created_at!: Date;

  @UpdateDateColumn()
  updated_at!: Date;
}