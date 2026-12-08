import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const POLICY_OPERATOR = [
  'eq',
  'ne',
  'gt',
  'gte',
  'lt',
  'lte',
  'in',
  'not_in',
  'contains',
  'not_contains',
  'starts_with',
  'regex',
  'exists',
  'not_exists',
  'between',
] as const;
export type PolicyOperator = (typeof POLICY_OPERATOR)[number];

export const POLICY_EFFECT = ['allow', 'deny', 'warn'] as const;
export type PolicyEffect = (typeof POLICY_EFFECT)[number];

/**
 * A single rule within a policy. `field` is a dotted path into the evaluation
 * context ("amount", "supplier.country", "line.item.qty"), which is resolved at
 * evaluation time by the service. Rules are immutable once published: editing a
 * published rule produces a new version row.
 */
@Entity('policy_rules')
@Index('IDX_policy_rule_org', ['organization_id', 'policy_id', 'priority'])
export class PolicyRule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column()
  policy_id: string;

  @Column({ length: 200 })
  name: string;

  /** Dotted path resolved against the evaluation context. */
  @Column({ length: 200 })
  field: string;

  @Column({ length: 16, default: 'eq' })
  operator: PolicyOperator;

  /** Comparison value or, for `in`/`not_in`, the array to match against. */
  @Column({ type: 'simple-json', default: 'null' })
  value: unknown;

  /** What the rule does when the condition holds. */
  @Column({ length: 10, default: 'deny' })
  effect: PolicyEffect;

  @Column({ type: 'int', default: 100 })
  priority: number;

  @Column({ default: true })
  enabled: boolean;

  @Column({ length: 500, nullable: true })
  explanation: string;

  @Column({ length: 24, default: '1.0.0' })
  version: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}