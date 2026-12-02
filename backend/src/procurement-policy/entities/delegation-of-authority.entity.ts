import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const DELEGATION_STATUSES = ['draft', 'active', 'expired', 'revoked'] as const;
export type DelegationStatus = (typeof DELEGATION_STATUSES)[number];

@Entity('delegations_of_authority')
@Index(['organization_id'])
@Index(['organization_id', 'delegator_id'])
@Index(['organization_id', 'delegate_id'])
@Index(['organization_id', 'status'])
export class DelegationOfAuthority {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organization_id!: string;

  @Column({ name: 'delegator_id', length: 100 })
  delegator_id!: string;

  @Column({ name: 'delegate_id', length: 100 })
  delegate_id!: string;

  @Column({ name: 'max_amount', type: 'decimal', precision: 14, scale: 2, default: 0 })
  max_amount!: number;

  @Column({ length: 3, default: 'USD' })
  currency!: string;

  @Column({ type: 'varchar', length: 40, default: 'global' })
  scope!: string;

  @Column({ name: 'scope_ref', length: 120, nullable: true })
  scope_ref?: string | null;

  @Column({ name: 'start_date', type: Date })
  start_date!: string;

  @Column({ name: 'end_date', type: Date })
  end_date!: string;

  @Column({ type: 'varchar', length: 16, default: 'draft' })
  status!: DelegationStatus;

  @Column({ type: 'text', nullable: true })
  reason?: string | null;

  @Column({ name: 'created_by', length: 100, nullable: true })
  created_by?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  created_at!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at!: Date;
}
