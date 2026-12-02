import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Index('IDX_compliance_violations_org_status', ['organization_id', 'status'])
@Index('IDX_compliance_violations_severity', ['severity'])
@Index('IDX_compliance_violations_created', ['organization_id', 'created_at'])
@Entity('compliance_violations')
export class ComplianceViolation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 200 })
  code: string;

  @Column({ length: 500 })
  title: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ length: 50, default: 'minor' })
  severity: 'minor' | 'moderate' | 'major' | 'critical';

  @Column({ length: 50, default: 'open' })
  status: 'open' | 'investigating' | 'mitigation' | 'resolved' | 'closed' | 'dismissed';

  @Column({ type: 'Date', nullable: true })
  detected_date: Date | null;

  @Column({ type: 'Date', nullable: true })
  report_date: Date | null;

  @Column({ length: 200, nullable: true })
  reported_by_id: string | null;

  @Column({ length: 200, default: '' })
  reported_by_name: string;

  @Column({ type: 'simple-json', default: '{}' })
  affected_areas: Record<string, unknown>;

  @Column({ length: 200, nullable: true })
  owner_id: string | null;

  @Column({ length: 200, default: '' })
  owner_name: string;

  @Column({ type: 'text', default: '' })
  investigation_report: string;

  @Column({ type: 'text', default: '' })
  root_cause: string;

  @Column({ type: 'text', default: '' })
  corrective_action: string;

  @Column({ type: 'Date', nullable: true })
  resolution_date: Date | null;

  @Column({ type: 'simple-json', default: '[]' })
  evidence_documents: unknown[];

  @Column({ type: 'simple-json', default: '{}' })
  related_assessments: Record<string, unknown>;

  @Column({ type: 'simple-json', default: '{}' })
  related_incidents: Record<string, unknown>;

  @Column({ type: 'simple-json', default: '{}' })
  related_capas: Record<string, unknown>;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, unknown>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}