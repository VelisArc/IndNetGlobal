import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  OneToMany,
  Index,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { AuditFinding } from './audit-finding.entity';

export enum AuditType {
  INTERNAL = 'internal',
  EXTERNAL = 'external',
  SUPPLIER = 'supplier',
  CUSTOMER = 'customer',
  REGULATORY = 'regulatory',
  CERTIFICATION = 'certification',
  SURVEILLANCE = 'surveillance',
  RECERTIFICATION = 'recertification',
  PROCESS = 'process',
  PRODUCT = 'product',
  SYSTEM = 'system',
}

export enum AuditStatus {
  PLANNED = 'planned',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
  POSTPONED = 'postponed',
}

export enum AuditResult {
  PASS = 'pass',
  FAIL = 'fail',
  CONDITIONAL = 'conditional',
  PENDING = 'pending',
}

@Entity('audits')
@Index(['organization_id', 'audit_number'], { unique: true })
@Index(['organization_id', 'type'])
@Index(['organization_id', 'status'])
@Index(['organization_id', 'lead_auditor_id'])
@Index(['organization_id', 'start_date'])
@Index(['organization_id', 'end_date'])
export class Audit {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  audit_number: string;

  @Column({ type: 'varchar', length: 255 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: AuditType,
  })
  type: AuditType;

  @Column({
    type: 'enum',
    enum: AuditStatus,
    default: AuditStatus.PLANNED,
  })
  status: AuditStatus;

  @Column({
    type: 'enum',
    enum: AuditResult,
    default: AuditResult.PENDING,
  })
  result: AuditResult;

  @Column({ type: 'date' })
  @Index()
  start_date: Date;

  @Column({ type: 'date' })
  end_date: Date;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  lead_auditor_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'lead_auditor_id' })
  lead_auditor: User;

  @Column({ type: 'jsonb', nullable: true })
  auditors: Array<{
    user_id: string;
    name: string;
    role: string;
    email: string;
  }>;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  supplier_id: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  supplier_name: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  customer_id: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  customer_name: string;

  @Column({ type: 'jsonb', nullable: true })
  scope: {
    departments: string[];
    processes: string[];
    standards: string[];
    locations: string[];
  };

  @Column({ type: 'jsonb', nullable: true })
  criteria: string[];

  @Column({ type: 'text', nullable: true })
  agenda: string;

  @Column({ type: 'jsonb', nullable: true })
  findings_summary: {
    critical: number;
    major: number;
    minor: number;
    observation: number;
    total: number;
  };

  @Column({ type: 'text', nullable: true })
  executive_summary: string;

  @Column({ type: 'text', nullable: true })
  recommendations: string;

  @Column({ type: 'uuid', nullable: true })
  approved_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'approved_by_id' })
  approved_by: User;

  @Column({ type: 'timestamp', nullable: true })
  approved_at: Date;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => AuditFinding, (finding) => finding.audit)
  findings: AuditFinding[];

  // Computed properties
  get duration_days(): number {
    const diffTime = new Date(this.end_date).getTime() - new Date(this.start_date).getTime();
    return Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;
  }

  get is_completed(): boolean {
    return this.status === AuditStatus.COMPLETED;
  }
}