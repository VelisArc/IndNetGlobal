import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { ContractEntity } from './contract.entity';

export enum WorkflowType {
  CREATION = 'creation',
  NEGOTIATION = 'negotiation',
  APPROVAL = 'approval',
  EXECUTION = 'execution',
  AMENDMENT = 'amendment',
  RENEWAL = 'renewal',
  TERMINATION = 'termination',
  DISPUTE = 'dispute',
  COMPLIANCE_REVIEW = 'compliance_review',
  AUDIT = 'audit',
}

export enum WorkflowStatus {
  NOT_STARTED = 'not_started',
  IN_PROGRESS = 'in_progress',
  PENDING = 'pending',
  COMPLETED = 'completed',
  REJECTED = 'rejected',
  CANCELLED = 'cancelled',
  ESCALATED = 'escalated',
}

export enum TaskType {
  REVIEW = 'review',
  APPROVE = 'approve',
  NEGOTIATE = 'negotiate',
  DRAFT = 'draft',
  SIGN = 'sign',
  UPLOAD = 'upload',
  NOTIFY = 'notify',
  WAIT = 'wait',
  CUSTOM = 'custom',
}

export interface WorkflowStep {
  id: string;
  name: string;
  description: string;
  type: TaskType;
  assignee: {
    type: 'user' | 'role' | 'group' | 'external';
    id: string;
    name: string;
  };
  dueDate?: string;
  estimatedDurationHours: number;
  dependencies: string[];
  conditions?: Array<{
    field: string;
    operator: string;
    value: any;
  }>;
  formFields?: Array<{
    id: string;
    label: string;
    type: string;
    required: boolean;
    options?: string[];
  }>;
  automations?: Array<{
    trigger: string;
    action: string;
    config: Record<string, any>;
  }>;
}

export interface WorkflowInstance {
  workflowId: string;
  workflowName: string;
  status: WorkflowStatus;
  currentStep: string;
  startedAt: string;
  completedAt?: string;
  assignedTo: string;
  progress: number;
  steps: Array<{
    stepId: string;
    status: WorkflowStatus;
    startedAt?: string;
    completedAt?: string;
    assignee: string;
    outputs: Record<string, any>;
    comments: string;
  }>;
  variables: Record<string, any>;
}

@Entity('contract_workflows')
@Index(['contractId', 'type'])
@Index(['contractId', 'status'])
export class ContractWorkflowEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'contract_id' })
  contractId: string;

  @Column({ name: 'workflow_type', type: 'enum', enum: WorkflowType })
  type: WorkflowType;

  @Column()
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: WorkflowStatus, default: WorkflowStatus.NOT_STARTED })
  status: WorkflowStatus;

  @Column({ type: 'jsonb' })
  steps: WorkflowStep[];

  @Column({ type: 'jsonb', nullable: true })
  instance: WorkflowInstance;

  @Column({ name: 'priority', default: 'normal' })
  priority: 'low' | 'normal' | 'high' | 'urgent';

  @Column({ name: 'due_date', type: 'timestamptz', nullable: true })
  dueDate: Date;

  @Column({ name: 'started_at', type: 'timestamptz', nullable: true })
  startedAt: Date;

  @Column({ name: 'completed_at', type: 'timestamptz', nullable: true })
  completedAt: Date;

  @Column({ name: 'created_by' })
  createdBy: string;

  @Column({ name: 'updated_by', nullable: true })
  updatedBy: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @ManyToOne(() => ContractEntity, (contract) => contract.workflows)
  @JoinColumn({ name: 'contract_id' })
  contract: ContractEntity;
}
