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

@Entity('audit_findings')
@Index(['organizationId', 'severity'])
@Index(['auditId'])
@Index(['findingId'])
export class AuditFinding {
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

  @Column()
  @Index()
  findingId: string;

  @Column()
  title: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ type: 'enum', enum: Severity })
  @Index()
  severity: Severity;

  @Column({ type: 'text', nullable: true })
  category: string;

  @Column({ type: 'text', nullable: true })
  subcategory: string;

  @Column({ type: 'text', nullable: true })
  location: string;

  @Column({ type: 'jsonb', nullable: true })
  evidence: Record<string, any>;

  @Column({ type: 'text', nullable: true })
  recommendation: string;

  @Column({ type: 'text', nullable: true })
  references: string;

  @Column({ type: 'boolean', default: false })
  isExploitable: boolean;

  @Column({ type: 'boolean', default: false })
  falsePositive: boolean;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
