import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum AuditStatus {
  PENDING = 'pending',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  FAILED = 'failed',
}

export enum AuditSeverity {
  INFO = 'info',
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

export enum AuditType {
  STATIC_ANALYSIS = 'static_analysis',
  DYNAMIC_ANALYSIS = 'dynamic_analysis',
  FORMAL_VERIFICATION = 'formal_verification',
  PENETRATION_TEST = 'penetration_test',
  COMPLIANCE_CHECK = 'compliance_check',
  CUSTOM = 'custom',
}

@Entity({ name: 'scm_contract_audit' })
@Index(['organization_id', 'status'])
@Index(['organization_id', 'contract_id'])
@Index(['organization_id', 'audit_type'])
@Index(['organization_id', 'created_at'])
export class ContractAudit {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'organization_id' })
  organizationId: string;

  @Column({ type: 'uuid', name: 'contract_id' })
  contractId: string;

  @Column({ type: 'varchar', length: 200, name: 'contract_name', nullable: true })
  contractName: string | null;

  @Column({ type: 'varchar', length: 100, name: 'contract_address', nullable: true })
  contractAddress: string | null;

  @Column({
    type: 'enum',
    enum: AuditType,
    name: 'audit_type',
  })
  auditType: AuditType;

  @Column({
    type: 'enum',
    enum: AuditStatus,
    name: 'status',
    default: AuditStatus.PENDING,
  })
  status: AuditStatus;

  @Column({ type: 'varchar', length: 200, name: 'auditor', nullable: true })
  auditor: string | null;

  @Column({ type: 'text', name: 'summary', nullable: true })
  summary: string | null;

  @Column({ type: 'jsonb', name: 'findings', default: '[]' })
  findings: Array<{
    finding_id: string;
    title: string;
    description: string;
    severity: AuditSeverity;
    location: string;
    recommendation: string;
    status: 'open' | 'fixed' | 'acknowledged' | 'false_positive';
  }>;

  @Column({ type: 'int', name: 'critical_count', default: 0 })
  criticalCount: number;

  @Column({ type: 'int', name: 'high_count', default: 0 })
  highCount: number;

  @Column({ type: 'int', name: 'medium_count', default: 0 })
  mediumCount: number;

  @Column({ type: 'int', name: 'low_count', default: 0 })
  lowCount: number;

  @Column({ type: 'int', name: 'info_count', default: 0 })
  infoCount: number;

  @Column({ type: 'text', name: 'report_url', nullable: true })
  reportUrl: string | null;

  @Column({ type: 'jsonb', name: 'metadata', default: '{}' })
  metadata: Record<string, unknown>;

  @Column({ type: 'timestamp with time zone', name: 'started_at', nullable: true })
  startedAt: Date | null;

  @Column({ type: 'timestamp with time zone', name: 'completed_at', nullable: true })
  completedAt: Date | null;

  @Column({ type: 'uuid', name: 'created_by' })
  createdBy: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
