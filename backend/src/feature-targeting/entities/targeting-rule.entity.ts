import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export type RuleOperator = 'eq' | 'in' | 'contains' | 'gt' | 'lt' | 'gte' | 'lte';

/** A targeting rule that gates a feature flag on user/context attributes. */
@Entity('targeting_rules')
@Index(['organizationId'])
@Index(['organizationId', 'flagId'])
@Index(['organizationId', 'enabled'])
export class TargetingRule {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'flag_id', type: 'uuid' })
  flagId!: string;

  @Column({ length: 160 })
  name!: string;

  @Column({ type: 'text' })
  conditions!: string; // JSON array of { attribute, operator, value }

  @Column({ type: 'int', default: 0 })
  priority!: number;

  @Column({ type: 'boolean', default: true })
  enabled!: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
