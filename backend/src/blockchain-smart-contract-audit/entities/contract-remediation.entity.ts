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
import { SmartContractAudit } from './smart-contract-audit.entity';

export enum Severity {
  CRITICAL = 'critical',
  HIGH = 'high',
  MEDIUM = 'medium',
  LOW = 'low',
  INFO = 'info',
}

export enum RemediationStatus {
  PENDING = 'pending',
  IN_PROGRESS = 'in_progress',
  RESOLVED = 'resolved',
  REOPENED = 'reopened',
  FALSE_POSITIVE = 'false_positive',
}

@Entity('contract_remediations')
@Index(['organizationId', 'status'])
@Index(['auditId'])
@Index(['remediationId'])
export class ContractRemediation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @Column({ type: 'uuid' })
  @Index()
  auditId: string;

  @ManyToOne(() => SmartContractAudit)
  @JoinColumn({ name: 'auditId' })
  audit: SmartContractAudit;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  vulnerabilityId: string;

  @Column()
  @Index()
  remediationId: string;

  @Column()
  title: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ type: 'text' })
  originalCode: string;

  @Column({ type: 'text' })
  remediatedCode: string;

  @Column({ type: 'text', nullable: true })
  diff: string;

  @Column({
    type: 'enum',
    enum: RemediationStatus,
    default: RemediationStatus.PENDING,
  })
  @Index()
  status: RemediationStatus;

  @Column({ type: 'enum', enum: Severity, nullable: true })
  severity: Severity;

  @Column({ type: 'text', nullable: true })
  assignedToId: string;

  @Column({ type: 'text', nullable: true })
  assignedToName: string;

  @Column({ type: 'text', nullable: true })
  priority: string;

  @Column({ type: 'text', nullable: true })
  dueDate: string;

  @Column({ type: 'text', nullable: true })
  estimatedEffort: string;

  @Column({ type: 'jsonb', nullable: true })
  verificationSteps: Record<string, any>;

  @Column({ type: 'text', nullable: true })
  verificationResult: string;

  @Column({ type: 'jsonb', nullable: true })
  testCases: Record<string, any>;

  @Column({ nullable: true })
  completedAt: Date;

  @Column({ nullable: true })
  completedById: string;

  @Column({ nullable: true })
  verifiedById: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
