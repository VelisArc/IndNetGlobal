import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  ManyToOne,
  JoinColumn,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { WorkflowExecution } from './workflow-execution.entity';

/**
 * Approval lifecycle.
 *
 *   pending ──approve──> approved
 *      │  ├──reject───> rejected
 *      │  └──delegate──> delegated
 *
 * Only a `pending` approval can be decided; decided approvals are immutable.
 */
export const WORKFLOW_APPROVAL_STATUSES = [
  'pending',
  'approved',
  'rejected',
  'delegated',
] as const;
export type WorkflowApprovalStatus = (typeof WORKFLOW_APPROVAL_STATUSES)[number];

@Entity('workflow_approvals')
@Check(
  'CHK_workflow_approvals_status',
  "status IN ('pending','approved','rejected','delegated')",
)
@Index('IDX_workflow_approval_org_status', ['organization_id', 'status'])
@Index('IDX_workflow_approval_exec', ['execution_id', 'step_index'])
export class WorkflowApproval {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ type: 'uuid' })
  execution_id: string;

  @Column({ default: 0 })
  step_index: number;

  @Column({ length: 100, nullable: true })
  step_name: string | null;

  @Column({ length: 80, default: 'viewer' })
  approver_role: string;

  @Column({ type: 'uuid', nullable: true })
  approver_user_id: string | null;

  /** User the approval was handed over to when it was delegated. */
  @Column({ type: 'uuid', nullable: true })
  delegated_to_user_id: string | null;

  @Column({ type: 'varchar', length: 20, default: 'pending' })
  status: WorkflowApprovalStatus;

  @Column({ type: 'text', nullable: true })
  comments: string | null;

  @Column({ nullable: true })
  decided_at: Date | null;

  @Column({ type: 'uuid', nullable: true })
  decided_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @ManyToOne(() => WorkflowExecution, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'execution_id' })
  execution: WorkflowExecution;
}
