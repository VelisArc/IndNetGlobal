import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum ComplianceFramework {
  GDPR = 'gdpr',
  CCPA = 'ccpa',
  HIPAA = 'hipaa',
  SOC2 = 'soc2',
  ISO27001 = 'iso27001',
  PCI_DSS = 'pci_dss',
  NIST = 'nist',
  SOX = 'sox',
  FedRAMP = 'fedramp',
}

export enum CompliancePolicyStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  DRAFT = 'draft',
}

export enum ComplianceControlStatus {
  COMPLIANT = 'compliant',
  NON_COMPLIANT = 'non_compliant',
  PARTIAL = 'partial',
  NOT_ASSESSED = 'not_assessed',
}

@Entity('compliance_policies')
@Index(['organization_id', 'status'])
@Index(['framework'])
@Index(['created_at'])
export class CompliancePolicy {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @Column({ type: 'varchar' })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: ComplianceFramework })
  framework: ComplianceFramework;

  @Column({ type: 'enum', enum: CompliancePolicyStatus, default: CompliancePolicyStatus.DRAFT })
  status: CompliancePolicyStatus;

  @Column({ type: 'jsonb', default: [] })
  controls: any[];

  @Column({ type: 'jsonb', default: {} })
  evidence_requirements: any;

  @Column({ type: 'jsonb', default: {} })
  remediation_steps: any;

  @Column({ type: 'jsonb', default: {} })
  automation_config: any;

  @Column({ type: 'text', nullable: true })
  owner_team: string;

  @Column({ type: 'text', nullable: true })
  reviewer_team: string;

  @Column({ type: 'integer', default: 0 })
  control_count: number;

  @Column({ type: 'integer', default: 0 })
  compliant_count: number;

  @Column({ type: 'integer', default: 0 })
  non_compliant_count: number;

  @Column({ type: 'integer', default: 0 })
  partial_count: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  compliance_score: number;

  @Column({ type: 'timestamp with time zone', nullable: true })
  last_assessed_at: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;
}

@Entity('compliance_control_assessments')
@Index(['organization_id', 'policy_id'])
@Index(['control_status'])
@Index(['assessed_at'])
export class ComplianceControlAssessment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid' })
  policy_id: string;

  @Column({ type: 'varchar' })
  control_id: string;

  @Column({ type: 'varchar' })
  control_name: string;

  @Column({ type: 'enum', enum: ComplianceControlStatus })
  control_status: ComplianceControlStatus;

  @Column({ type: 'text', nullable: true })
  evidence: string;

  @Column({ type: 'jsonb', default: {} })
  evidence_files: any[];

  @Column({ type: 'text', nullable: true })
  finding: string;

  @Column({ type: 'text', nullable: true })
  remediation: string;

  @Column({ type: 'jsonb', default: {} })
  automated_checks: any;

  @Column({ type: 'uuid', nullable: true })
  assessed_by_id: string;

  @Column({ type: 'timestamp with time zone', nullable: true })
  assessed_at: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  next_assessment_due: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
