import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const APPROVAL_MATRIX_TYPES = ['sequential', 'parallel', 'any_one'] as const;
export type ApprovalMatrixType = (typeof APPROVAL_MATRIX_TYPES)[number];

export const APPROVAL_MATRIX_STATUSES = ['draft', 'active', 'suspended', 'archived'] as const;
export type ApprovalMatrixStatus = (typeof APPROVAL_MATRIX_STATUSES)[number];

@Entity('approval_matrices')
@Index(['organization_id'])
@Index(['organization_id', 'status'])
@Index(['organization_id', 'currency'])
export class ApprovalMatrix {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organization_id!: string;

  @Column({ length: 200 })
  name!: string;

  @Column({ type: 'text', nullable: true })
  description?: string | null;

  @Column({ length: 3, default: 'USD' })
  currency!: string;

  @Column({ name: 'min_amount', type: 'decimal', precision: 14, scale: 2, default: 0 })
  min_amount!: number;

  @Column({ name: 'max_amount', type: 'decimal', precision: 14, scale: 2, nullable: true })
  max_amount?: number | null;

  @Column({ name: 'approver_role', length: 60, nullable: true })
  approver_role?: string | null;

  @Column({ name: 'approver_user_id', length: 100, nullable: true })
  approver_user_id?: string | null;

  @Column({ name: 'sequence_order', type: 'int', default: 1 })
  sequence_order!: number;

  @Column({ name: 'approval_type', type: 'varchar', length: 16, default: 'sequential' })
  approval_type!: ApprovalMatrixType;

  @Column({ name: 'escalation_hours', type: 'int', default: 48 })
  escalation_hours!: number;

  @Column({ type: 'varchar', length: 16, default: 'draft' })
  status!: ApprovalMatrixStatus;

  @Column({ name: 'created_by', length: 100, nullable: true })
  created_by?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  created_at!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at!: Date;
}
