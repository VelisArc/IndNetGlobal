import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';
import type { FlagVariant } from '../targeting-math.util';

export type EvaluationReason = 'targeting' | 'rollout' | 'default';

/** Append-only record of every feature flag evaluation for audit and metrics. */
@Entity('flag_evaluations')
@Index(['organizationId'])
@Index(['organizationId', 'flagId'])
@Index(['organizationId', 'userId'])
@Index(['organizationId', 'evaluatedAt'])
export class FlagEvaluation {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'flag_id', type: 'uuid' })
  flagId!: string;

  @Column({ name: 'user_id', length: 100, nullable: true })
  userId?: string | null;

  @Column({ name: 'variant', type: 'varchar', length: 10 })
  variant!: FlagVariant;

  @Column({ type: 'varchar', length: 20 })
  reason!: EvaluationReason;

  @Column({ name: 'evaluated_at', type: Date })
  evaluatedAt!: Date;
}
