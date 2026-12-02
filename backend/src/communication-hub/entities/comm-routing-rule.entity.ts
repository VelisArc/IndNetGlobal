import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

import { COMM_CHANNEL_TYPES } from './comm-channel.entity';

export const COMM_ROUTING_TARGETS = [
  'member',
  'role',
  'queue',
] as const;
export type CommRoutingTarget = (typeof COMM_ROUTING_TARGETS)[number];

/**
 * Ordered routing policy. The first active rule whose matcher accepts a
 * conversation wins, so `priority` decides evaluation order deterministically.
 */
@Entity('comm_routing_rules')
@Check(
  'CHK_comm_rule_channel',
  `match_channel = 'any' OR match_channel IN (${COMM_CHANNEL_TYPES.map((t) => `'${t}'`).join(',')})`,
)
@Check(
  'CHK_comm_rule_target',
  "target_type IN ('member','role','queue')",
)
@Check('CHK_comm_rule_priority', 'priority >= 0')
@Index('UQ_comm_rule_name', ['organization_id', 'name'], { unique: true })
@Index('IDX_comm_rule_org_active', ['organization_id', 'is_active', 'priority'])
export class CommRoutingRule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 120 })
  name: string;

  @Column({ type: 'text', default: '' })
  description: string;

  @Column({ type: 'integer', default: 100 })
  priority: number;

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  /** Match on channel type; `any` matches every lane. */
  @Column({ length: 20, default: 'any' })
  match_channel: string;

  /** Case-insensitive keyword found in subject or first message. */
  @Column({ length: 200, default: '' })
  match_keyword: string;

  /** Minimum priority that this rule accepts; `low` means all priorities. */
  @Column({ length: 16, default: 'low' })
  match_min_priority: string;

  @Column({ type: 'varchar', length: 20 })
  target_type: CommRoutingTarget;

  /** member id, role name or queue identifier. */
  @Column({ length: 160, default: '' })
  target_value: string;

  @Column({ type: 'integer', default: 0 })
  matched_count: number;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}