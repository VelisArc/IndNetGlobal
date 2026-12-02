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

export enum StrategyType {
  COMPETITIVE = 'competitive',
  COLLABORATIVE = 'collaborative',
  PRINCIPLED = 'principled',
  DATA_DRIVEN = 'data_driven',
  RELATIONSHIP = 'relationship',
  TIME_BASED = 'time_based',
  ANCHORING = 'anchoring',
  GOOD_COP_BAD_COP = 'good_cop_bad_cop',
  NIBBLE = 'nibble',
  BOGIE = 'bogie',
  CUSTOM = 'custom',
}

export enum ConcessionStrategy {
  GRADUAL = 'gradual',
  ANCHORED = 'anchored',
  RECIPROCAL = 'reciprocal',
  PRINCIPLED = 'principled',
  CONDITIONAL = 'conditional',
  BUNDLED = 'bundled',
  SPLIT_THE_DIFFERENCE = 'split_the_difference',
  CUSTOM = 'custom',
}

export enum ResponseStrategy {
  IMMEDIATE = 'immediate',
  CALCULATED = 'calculated',
  STRATEGIC_DELAY = 'strategic_delay',
  MIRROR = 'mirror',
  REFLECT_AND_QUESTION = 'reflect_and_question',
  CUSTOM = 'custom',
}

@Entity('negotiation_strategies')
@Index(['organization_id', 'type'])
@Index(['organization_id', 'is_active'])
@Index(['organization_id', 'is_default'])
export class NegotiationStrategy {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'varchar', length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'simple-enum',
    enum: StrategyType,
    default: StrategyType.PRINCIPLED,
  })
  type: StrategyType;

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @Column({ type: 'boolean', default: false })
  is_default: boolean;

  @Column({ type: 'simple-json', nullable: true })
  configuration: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  tactics: any[];

  @Column({ type: 'simple-json', nullable: true })
  guardrails: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  ai_prompts: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  applicable_contexts: any[];

  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  success_rate: number;

  @Column({ type: 'int', default: 0 })
  usage_count: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, nullable: true })
  average_savings: number;

  @Column({ type: 'int', nullable: true })
  average_rounds: number;

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @Column({ type: 'uuid', nullable: true })
  parent_strategy_id: string;

  @ManyToOne(() => NegotiationStrategy)
  @JoinColumn({ name: 'parent_strategy_id' })
  parent_strategy: NegotiationStrategy;

  @Column({ type: 'int', default: 1 })
  version: number;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}