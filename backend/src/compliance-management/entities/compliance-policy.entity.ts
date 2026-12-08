import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Index('IDX_compliance_policies_org', ['organization_id'])
@Index('IDX_compliance_policies_category', ['category'])
@Index('IDX_compliance_policies_version', ['organization_id', 'version'])
@Entity('compliance_policies')
export class CompliancePolicy {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 200 })
  code: string;

  @Column({ length: 500 })
  title: string;

  @Column({ type: 'text' })
  content: string;

  @Column({ length: 50 })
  category: string;

  @Column({ length: 50, default: 'draft' })
  status: 'draft' | 'pending_review' | 'approved' | 'published' | 'deprecated';

  @Column({ type: 'date', nullable: true })
  effective_date: Date | null;

  @Column({ type: 'date', nullable: true })
  review_due_date: Date | null;

  @Column({ type: 'date', nullable: true })
  next_review_date: Date | null;

  @Column({ length: 200, nullable: true })
  owner_id: string | null;

  @Column({ length: 200, default: '' })
  owner_name: string;

  @Column({ length: 100, default: '1' })
  version: string;

  @Column({ type: 'simple-json', default: '{}' })
  approval_workflow: Record<string, unknown>;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, unknown>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}