import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { ContractVulnerability } from './contract-vulnerability.entity';
import { AuditFinding } from './audit-finding.entity';
import { ContractRemediation } from './contract-remediation.entity';

export enum ContractType {
  SOLIDITY = 'solidity',
  VYPER = 'vyper',
  RUST = 'rust',
  MOVE = 'move',
  CAIRO = 'cairo',
}

export enum AuditStatus {
  PENDING = 'pending',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
}

export enum RiskLevel {
  CRITICAL = 'critical',
  HIGH = 'high',
  MEDIUM = 'medium',
  LOW = 'low',
  INFO = 'info',
}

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

@Entity('smart_contract_audits')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'contractType'])
@Index(['organizationId', 'createdAt'])
export class SmartContractAudit {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  createdById: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'createdById' })
  createdBy: User;

  @Column()
  @Index()
  auditId: string;

  @Column()
  name: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ type: 'text' })
  contractAddress: string;

  @Column({ type: 'enum', enum: ContractType })
  contractType: ContractType;

  @Column({ type: 'text', nullable: true })
  contractName: string;

  @Column({ type: 'text', nullable: true })
  compilerVersion: string;

  @Column({ type: 'text', nullable: true })
  optimizationEnabled: string;

  @Column({ type: 'text', nullable: true })
  license: string;

  @Column({ type: 'jsonb', nullable: true })
  sourceCode: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  abi: Record<string, any>;

  @Column({ type: 'text', nullable: true })
  bytecode: string;

  @Column({ type: 'text', nullable: true })
  deployedBytecode: string;

  @Column({ type: 'enum', enum: AuditStatus, default: AuditStatus.PENDING })
  @Index()
  status: AuditStatus;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  securityScore: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  riskScore: number;

  @Column({ type: 'int', default: 0 })
  totalFindings: number;

  @Column({ type: 'int', default: 0 })
  criticalFindings: number;

  @Column({ type: 'int', default: 0 })
  highFindings: number;

  @Column({ type: 'int', default: 0 })
  mediumFindings: number;

  @Column({ type: 'int', default: 0 })
  lowFindings: number;

  @Column({ type: 'int', default: 0 })
  infoFindings: number;

  @Column({ type: 'jsonb', nullable: true })
  auditMetadata: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  toolResults: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  summary: Record<string, any>;

  @Column({ nullable: true })
  startedAt: Date;

  @Column({ nullable: true })
  completedAt: Date;

  @Column({ nullable: true })
  durationSeconds: number;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ nullable: true })
  updatedById: string;

  @OneToMany(() => ContractVulnerability, (v) => v.audit)
  vulnerabilities: ContractVulnerability[];

  @OneToMany(() => AuditFinding, (f) => f.audit)
  findings: AuditFinding[];

  @OneToMany(() => ContractRemediation, (r) => r.audit)
  remediations: ContractRemediation[];
}
