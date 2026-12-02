import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export type ConsentStatus = 'pending' | 'granted' | 'withdrawn' | 'expired';

@Entity('gdpr_consents')
@Index('IDX_gdpr_consent_org_user', ['organization_id', 'user_id'])
@Index('IDX_gdpr_consent_org_type', ['organization_id', 'consent_type'])
@Index('IDX_gdpr_consent_org_status', ['organization_id', 'status'])
export class GdprConsent {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ length: 36 }) organization_id: string;
  @Column({ length: 36 }) user_id: string;
  @Column({ length: 80 }) consent_type: string;
  @Column({ type: 'varchar', length: 20, default: 'pending' }) status: ConsentStatus;
  @Column('text') purpose: string;
  @Column({ nullable: true }) legal_basis: string | null;
  @Column({ type: 'simple-json', default: '{}' }) metadata: Record<string, any>;
  @Column({ nullable: true }) granted_at: Date | null;
  @Column({ nullable: true }) withdrawn_at: Date | null;
  @Column({ nullable: true }) expires_at: Date | null;
  @Column({ length: 100, nullable: true }) ip_address: string | null;
  @Column({ nullable: true }) user_agent: string | null;
  @CreateDateColumn() created_at: Date;
  @UpdateDateColumn() updated_at: Date;
}

export type DsrStatus = 'pending' | 'in_progress' | 'completed' | 'rejected';

@Entity('data_subject_requests')
@Index('IDX_dsr_org_status', ['organization_id', 'status'])
@Index('IDX_dsr_org_type', ['organization_id', 'request_type'])
@Index('IDX_dsr_org_created', ['organization_id', 'created_at'])
export class DataSubjectRequest {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ length: 36 }) organization_id: string;
  @Column({ length: 36 }) user_id: string;
  @Column({ length: 40 }) request_type: string;
  @Column({ type: 'varchar', length: 20, default: 'pending' }) status: DsrStatus;
  @Column({ nullable: true }) description: string | null;
  @Column({ type: 'simple-json', default: '{}' }) data_collected: Record<string, any>;
  @Column({ type: 'simple-json', default: '[]' }) systems_checked: string[];
  @Column({ nullable: true }) due_at: Date | null;
  @Column({ nullable: true }) completed_at: Date | null;
  @Column({ nullable: true }) rejection_reason: string | null;
  @Column({ length: 36, nullable: true }) handled_by: string | null;
  @CreateDateColumn() created_at: Date;
  @UpdateDateColumn() updated_at: Date;
}

export type RetentionStatus = 'active' | 'paused' | 'archived';

@Entity('data_retention_policies')
@Index('IDX_retention_org_status', ['organization_id', 'status'])
@Index('IDX_retention_org_category', ['organization_id', 'data_category'])
export class DataRetentionPolicy {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ length: 36 }) organization_id: string;
  @Column({ length: 100 }) name: string;
  @Column({ length: 80 }) data_category: string;
  @Column({ type: 'int' }) retention_days: number;
  @Column({ type: 'varchar', length: 40, default: 'active' }) status: RetentionStatus;
  @Column({ nullable: true }) description: string | null;
  @Column({ default: false }) auto_delete: boolean;
  @Column({ length: 36, nullable: true }) created_by: string | null;
  @CreateDateColumn() created_at: Date;
  @UpdateDateColumn() updated_at: Date;
}

@Entity('compliance_audit_logs')
@Index('IDX_compliance_audit_org_type', ['organization_id', 'event_type'])
@Index('IDX_compliance_audit_org_created', ['organization_id', 'created_at'])
export class ComplianceAuditLog {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ length: 36 }) organization_id: string;
  @Column({ length: 36, nullable: true }) user_id: string | null;
  @Column({ length: 80 }) event_type: string;
  @Column('text') description: string;
  @Column({ type: 'simple-json', default: '{}' }) metadata: Record<string, any>;
  @Column({ length: 100, nullable: true }) ip_address: string | null;
  @CreateDateColumn() created_at: Date;
}
