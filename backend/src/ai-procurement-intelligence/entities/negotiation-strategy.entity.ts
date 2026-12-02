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
import { SupplierProfile } from '../../public-profile/entities/supplier-profile.entity';
import { SpendCategory } from './spend-category.entity';
import { User } from '../../iam/entities/user.entity';

export enum NegotiationPhase {
  PREPARATION = 'preparation',
  OPENING = 'opening',
  EXPLORATION = 'exploration',
  BARGAINING = 'bargaining',
  CLOSING = 'closing',
  IMPLEMENTATION = 'implementation',
  POST_NEGOTIATION = 'post_negotiation',
}

export enum NegotiationStatus {
  PLANNED = 'planned',
  IN_PROGRESS = 'in_progress',
  PAUSED = 'paused',
  COMPLETED = 'completed',
  FAILED = 'failed',
  ON_HOLD = 'on_hold',
}

export enum NegotiationApproach {
  COLLABORATIVE = 'collaborative',
  COMPETITIVE = 'competitive',
  COMPROMISE = 'compromise',
  ACCOMMODATING = 'accommodating',
  AVOIDING = 'avoiding',
  PRINCIPLED = 'principled',
}

@Entity('ai_negotiation_strategies')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'supplier_id'])
@Index(['organization_id', 'category_id'])
@Index(['organization_id', 'phase'])
export class NegotiationStrategy {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'supplier_id', type: 'uuid' })
  supplier_id: string;

  @ManyToOne(() => SupplierProfile)
  @JoinColumn({ name: 'supplier_id' })
  supplier: SupplierProfile;

  @Column({ name: 'category_id', type: 'uuid', nullable: true })
  category_id: string;

  @ManyToOne(() => SpendCategory)
  @JoinColumn({ name: 'category_id' })
  category: SpendCategory;

  @Column({ name: 'name', type: 'varchar', length: 255 })
  name: string;

  @Column({ name: 'description', type: 'text' })
  description: string;

  @Column({ name: 'status', type: 'simple-enum', enum: NegotiationStatus, default: NegotiationStatus.PLANNED })
  status: NegotiationStatus;

  @Column({ name: 'phase', type: 'simple-enum', enum: NegotiationPhase, default: NegotiationPhase.PREPARATION })
  phase: NegotiationPhase;

  @Column({ name: 'approach', type: 'simple-enum', enum: NegotiationApproach })
  approach: NegotiationApproach;

  @Column({ name: 'objectives', type: 'simple-json', default: '[]' })
  objectives: any[];

  @Column({ name: 'target_outcomes', type: 'simple-json', default: '{}' })
  target_outcomes: Record<string, any>;

  @Column({ name: 'walkaway_position', type: 'simple-json', default: '{}' })
  walkaway_position: Record<string, any>;

  @Column({ name: 'batna', type: 'simple-json', default: '{}' })
  batna: Record<string, any>;

  @Column({ name: 'watna', type: 'simple-json', default: '{}' })
  watna: Record<string, any>;

  @Column({ name: 'zopa', type: 'simple-json', default: '{}' })
  zopa: Record<string, any>;

  @Column({ name: 'key_issues', type: 'simple-json', default: '[]' })
  key_issues: any[];

  @Column({ name: 'tradeables', type: 'simple-json', default: '[]' })
  tradeables: any[];

  @Column({ name: 'concessions', type: 'simple-json', default: '[]' })
  concessions: any[];

  @Column({ name: 'negotiation_team', type: 'simple-json', default: '[]' })
  negotiation_team: any[];

  @Column({ name: 'supplier_team', type: 'simple-json', default: '[]' })
  supplier_team: any[];

  @Column({ name: 'supplier_interests', type: 'simple-json', default: '[]' })
  supplier_interests: any[];

  @Column({ name: 'supplier_constraints', type: 'simple-json', default: '[]' })
  supplier_constraints: any[];

  @Column({ name: 'supplier_priorities', type: 'simple-json', default: '[]' })
  supplier_priorities: any[];

  @Column({ name: 'power_analysis', type: 'simple-json', default: '{}' })
  power_analysis: Record<string, any>;

  @Column({ name: 'tactics', type: 'simple-json', default: '[]' })
  tactics: any[];

  @Column({ name: 'counter_tactics', type: 'simple-json', default: '[]' })
  counter_tactics: any[];

  @Column({ name: 'question_strategy', type: 'simple-json', default: '[]' })
  question_strategy: any[];

  @Column({ name: 'opening_position', type: 'simple-json', default: '{}' })
  opening_position: Record<string, any>;

  @Column({ name: 'target_position', type: 'simple-json', default: '{}' })
  target_position: Record<string, any>;

  @Column({ name: 'current_position', type: 'simple-json', default: '{}' })
  current_position: Record<string, any>;

  @Column({ name: 'session_log', type: 'simple-json', default: '[]' })
  session_log: any[];

  @Column({ name: 'agreements_reached', type: 'simple-json', default: '[]' })
  agreements_reached: any[];

  @Column({ name: 'open_items', type: 'simple-json', default: '[]' })
  open_items: any[];

  @Column({ name: 'next_steps', type: 'simple-json', default: '[]' })
  next_steps: any[];

  @Column({ name: 'scheduled_sessions', type: 'simple-json', default: '[]' })
  scheduled_sessions: any[];

  @Column({ name: 'estimated_value', type: 'decimal', precision: 18, scale: 2, default: 0 })
  estimated_value: number;

  @Column({ name: 'realized_value', type: 'decimal', precision: 18, scale: 2, default: 0 })
  realized_value: number;

  @Column({ name: 'lead_negotiator', type: 'uuid', nullable: true })
  lead_negotiator: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'lead_negotiator' })
  negotiator: User;

  @Column({ name: 'started_at', type: Date, nullable: true })
  started_at: Date;

  @Column({ name: 'completed_at', type: Date, nullable: true })
  completed_at: Date;

  @Column({ name: 'metadata', type: 'simple-json', default: '{}' })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;

  @Column({ name: 'created_by', type: 'uuid' })
  created_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;
}