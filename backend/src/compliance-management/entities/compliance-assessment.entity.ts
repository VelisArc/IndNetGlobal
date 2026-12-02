import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Index('IDX_compliance_assessments_org', ['organization_id'])
@Index('IDX_compliance_assessments_status', ['status'])
@Index('IDX_compliance_assessments_requirement', ['compliance_requirement_id'])
@Entity('compliance_assessments')
export class ComplianceAssessment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  compliance_requirement_id: string;

  @Column({ length: 200 })
  requirement_code: string;

  @Column({ length: 500 })
  title: string;

  @Column({ length: 50, default: 'in_progress' })
  status: 'not_started' | 'in_progress' | 'completed' | 'passed' | 'failed' | 'deferred';

  @Column({ length: 50, default: 'low' })
  risk_level: 'low' | 'medium' | 'high' | 'critical';

  @Column({ type: 'Date', nullable: true })
  assessment_date: Date | null;

  @Column({ type: 'Date', nullable: true })
  due_date: Date | null;

  @Column({ length: 200, nullable: true })
  assessed_by_id: string | null;

  @Column({ length: 200, default: '' })
  assessed_by_name: string;

  @Column({ type: 'simple-json', default: '{}' })
  findings: Record<string, unknown>;

  @Column({ type: 'simple-json', default: '[]' })
  evidence_documents: unknown[];

  @Column({ type: 'text', default: '' })
  conclusion: string;

  @Column({ type: 'simple-json', default: '{}' })
  corrective_actions: Record<string, unknown>;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, unknown>;

  @Column({ default: 0 })
  version: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}