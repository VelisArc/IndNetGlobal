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

export enum RuleType {
  PRICE_LIMIT = 'price_limit',
  DISCOUNT_LIMIT = 'discount_limit',
  PAYMENT_TERMS = 'payment_terms',
  DELIVERY_TERMS = 'delivery_terms',
  VOLUME_COMMITMENT = 'volume_commitment',
  CONTRACT_DURATION = 'contract_duration',
  QUALITY_REQUIREMENT = 'quality_requirement',
  COMPLIANCE = 'compliance',
  SUSTAINABILITY = 'sustainability',
  APPROVAL_REQUIRED = 'approval_required',
  ESCALATION_TRIGGER = 'escalation_trigger',
  WALK_AWAY = 'walk_away',
  CONCESSION_LIMIT = 'concession_limit',
  CUSTOM = 'custom',
}

export enum RuleScope {
  ORGANIZATION = 'organization',
  CATEGORY = 'category',
  SUPPLIER = 'supplier',
  SUPPLIER_GROUP = 'supplier_group',
  CONTRACT = 'contract',
  SESSION = 'session',
  GLOBAL = 'global',
}

export enum RuleSeverity {
  INFO = 'info',
  WARNING = 'warning',
  BLOCK = 'block',
  ESCALATE = 'escalate',
}

export enum RuleTrigger {
  ALWAYS = 'always',
  ON_OFFER = 'on_offer',
  ON_COUNTER_OFFER = 'on_counter_offer',
  ON_CONCESSION = 'on_concession',
  ON_ROUND_COMPLETE = 'on_round_complete',
  ON_DEADLOCK = 'on_deadlock',
  ON_ESCALATION = 'on_escalation',
  ON_WALK_AWAY = 'on_walk_away',
  ON_TIMEOUT = 'on_timeout',
  CUSTOM = 'custom',
}

@Entity('negotiation_rules')
@Index(['organization_id', 'scope', 'scope_value'])
@Index(['organization_id', 'type'])
@Index(['organization_id', 'is_active'])
@Index(['organization_id', 'priority'])
export class NegotiationRule {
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
    enum: RuleType,
  })
  type: RuleType;

  @Column({
    type: 'simple-enum',
    enum: RuleScope,
    default: RuleScope.ORGANIZATION,
  })
  scope: RuleScope;

  @Column({ type: 'uuid', nullable: true })
  scope_value: string;

  @Column({ type: 'int', default: 100 })
  priority: number;

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @Column({
    type: 'simple-enum',
    enum: RuleSeverity,
    default: RuleSeverity.WARNING,
  })
  severity: RuleSeverity;

  @Column({
    type: 'simple-enum',
    enum: RuleTrigger,
    default: RuleTrigger.ALWAYS,
  })
  trigger: RuleTrigger;

  @Column({ type: 'simple-json', nullable: true })
  condition: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  action: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  context: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  exceptions: any[];

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @Column({ type: 'uuid', nullable: true })
  updated_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'updated_by' })
  updater: User;

  @Column({ type: 'int', default: 0 })
  trigger_count: number;

  @Column({ type: 'int', default: 0 })
  block_count: number;

  @Column({ type: 'int', default: 0 })
  escalation_count: number;

  @Column({ type: Date, nullable: true })
  last_triggered_at: Date;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}