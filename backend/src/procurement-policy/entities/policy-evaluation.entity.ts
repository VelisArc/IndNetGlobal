import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

export const POLICY_EVALUATION_RESULTS = ['allowed', 'blocked', 'approval_required', 'escalated', 'warned'] as const;
export type PolicyEvaluationResult = (typeof POLICY_EVALUATION_RESULTS)[number];

@Entity('policy_evaluations')
@Index(['organization_id'])
@Index(['organization_id', 'entity_type', 'entity_id'])
@Index(['organization_id', 'result'])
export class PolicyEvaluation {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organization_id!: string;

  @Column({ name: 'entity_type', length: 60 })
  entity_type!: string;

  @Column({ name: 'entity_id', length: 120 })
  entity_id!: string;

  @Column({ name: 'entity_ref', length: 120, nullable: true })
  entity_ref?: string | null;

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  amount!: number;

  @Column({ length: 3, default: 'USD' })
  currency!: string;

  @Column({ type: 'varchar', length: 24, default: 'allowed' })
  result!: PolicyEvaluationResult;

  @Column({ type: 'text', nullable: true })
  violations?: string | null;

  @Column({ name: 'required_approvals', type: 'text', nullable: true })
  required_approvals?: string | null;

  @Column({ name: 'evaluated_by', length: 100, nullable: true })
  evaluated_by?: string | null;

  @Column({ name: 'evaluated_at', type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
  evaluated_at!: Date;

  @CreateDateColumn({ name: 'created_at' })
  created_at!: Date;
}
