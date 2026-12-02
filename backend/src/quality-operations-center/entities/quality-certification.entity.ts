import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Index('IDX_quality_certifications_org', ['organization_id'])
@Index('IDX_quality_certifications_supplier', ['supplier_id'])
@Index('IDX_quality_certifications_expiry', ['expiry_date'])
@Entity('quality_certifications')
export class QualityCertification {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid', { nullable: true })
  supplier_id: string | null;

  @Column({ length: 300, default: '' })
  supplier_name: string | null;

  @Column({ length: 100 })
  certification_name: string;

  @Column({ length: 50 })
  certification_type: 'iso' | 'ansi' | 'asme' | 'custom' | 'other';

  @Column({ length: 100, unique: true })
  certificate_number: string;

  @Column({ type: 'Date', nullable: true })
  issue_date: Date | null;

  @Column({ type: 'Date', nullable: true })
  expiry_date: Date | null;

  @Column({ type: 'Date', nullable: true })
  renewal_due_date: Date | null;

  @Column({ length: 50, default: 'valid' })
  status: 'valid' | 'expired' | 'revoked' | 'suspended' | 'pending';

  @Column({ length: 200, default: '' })
  issuing_authority: string;

  @Column({ type: 'simple-json', default: '{}' })
  scope: Record<string, unknown>;

  @Column({ type: 'simple-json', default: '[]' })
  scope_codes: unknown[];

  @Column({ type: 'simple-json', default: '{}' })
  audit_results: Record<string, unknown>;

  @Column({ type: 'simple-json', default: '[]' })
  documents: unknown[];

  @Column({ default: 0 })
  years_valid: number;

  @Column({ type: 'simple-json', default: '{}' })
  alerts: Record<string, unknown>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}