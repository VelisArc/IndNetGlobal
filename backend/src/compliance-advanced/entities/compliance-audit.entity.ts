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

@Entity('compliance_audits')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'audit_type'])
@Index(['organization_id', 'scheduled_date'])
export class ComplianceAudit {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 100 })
  audit_name: string;

  @Column({ length: 50 })
  audit_type: string; // 'internal', 'external', 'regulatory', 'iso', 'gst', 'customs'

  @Column({ length: 50 })
  standard: string; // 'ISO 9001', 'ISO 14001', 'ISO 45001', 'GST', 'Customs', 'Industry specific'

  @Column({ type: Date })
  scheduled_date: Date;

  @Column({ type: Date, nullable: true })
  completed_date: Date;

  @Column({ length: 20, default: 'scheduled' })
  status: string; // 'scheduled', 'in_progress', 'completed', 'cancelled'

  @Column({ type: 'simple-json', default: '{}' })
  scope: Record<string, any>;

  @Column({ type: 'simple-json', default: '[]' })
  findings: any[];

  @Column({ type: 'int', default: 0 })
  total_findings: number;

  @Column({ type: 'int', default: 0 })
  critical_findings: number;

  @Column({ type: 'int', default: 0 })
  major_findings: number;

  @Column({ type: 'int', default: 0 })
  minor_findings: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  compliance_score: number;

  @Column({ type: 'uuid', nullable: true })
  auditor_id: string;

  @Column({ length: 255, nullable: true })
  auditor_name: string;

  @Column({ type: 'simple-json', default: '[]' })
  recommendations: any[];

  @Column({ type: 'simple-json', default: '[]' })
  attachments: any[];

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}