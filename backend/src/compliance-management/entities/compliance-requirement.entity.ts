import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Index('IDX_compliance_requirements_org', ['organization_id'])
@Index('IDX_compliance_requirements_status', ['status'])
@Index('IDX_compliance_requirements_regulation', ['regulation_type'])
@Entity('compliance_requirements')
export class ComplianceRequirement {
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

  @Column({ length: 50 })
  regulation_type: string;

  @Column({ length: 100, nullable: true })
  regulation_reference: string | null;

  @Column({ length: 50, default: 'draft' })
  status: 'draft' | 'published' | 'deprecated' | 'archived';

  @Column({ type: 'simple-json', default: '{}' })
  compliance_criteria: Record<string, unknown>;

  @Column({ type: 'simple-json', default: '[]' })
  affected_processes: string[];

  @Column({ type: 'simple-json', default: '{}' })
  evidence_requirements: Record<string, unknown>;

  @Column({ type: 'Date', nullable: true })
  effective_date: Date | null;

  @Column({ type: 'Date', nullable: true })
  review_due_date: Date | null;

  @Column({ type: 'Date', nullable: true })
  next_review_date: Date | null;

  @Column({ length: 200, nullable: true })
  owner_id: string | null;

  @Column({ length: 200, default: '' })
  owner_name: string;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, unknown>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}