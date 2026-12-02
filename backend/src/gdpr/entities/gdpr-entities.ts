import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export type DataSubjectRequestType = 'access' | 'rectification' | 'erasure' | 'portability' | 'objection' | 'restriction';
export type DataSubjectRequestStatus = 'pending' | 'in_progress' | 'completed' | 'rejected' | 'expired';
export type ConsentStatus = 'given' | 'withdrawn' | 'expired';

@Entity('gdpr_data_subject_requests')
@Index(['organization_id'])
@Index(['organization_id', 'status'])
@Index(['organization_id', 'type'])
export class DataSubjectRequest {
  @PrimaryGeneratedColumn('uuid') id: string;

  @Column({ length: 36 }) organization_id: string;

  @Column({ length: 36 }) user_id: string;

  @Column({ type: 'varchar', length: 40 }) type: DataSubjectRequestType;

  @Column({ type: 'varchar', length: 20, default: 'pending' }) status: DataSubjectRequestStatus;

  @Column({ type: 'text' }) description: string;

  @Column({ type: 'simple-json', default: '{}' }) data_categories: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' }) result_data: Record<string, any>;

  @Column({ length: 500, nullable: true }) rejection_reason: string | null;

  @Column({ nullable: true }) requested_at: Date | null;

  @Column({ nullable: true }) completed_at: Date | null;

  @Column({ nullable: true }) processed_by: string | null;

  @CreateDateColumn() created_at: Date;
  @UpdateDateColumn() updated_at: Date;
}

@Entity('gdpr_consent_records')
@Index(['organization_id', 'user_id'])
@Index(['organization_id', 'purpose'])
export class ConsentRecord {
  @PrimaryGeneratedColumn('uuid') id: string;

  @Column({ length: 36 }) organization_id: string;

  @Column({ length: 36 }) user_id: string;

  @Column({ length: 200 }) purpose: string;

  @Column({ type: 'varchar', length: 20, default: 'given' }) status: ConsentStatus;

  @Column({ type: 'simple-json', default: '{}' }) legal_basis: Record<string, any>;

  @Column({ type: 'text', nullable: true }) privacy_policy_version: string | null;

  @Column({ type: 'text', nullable: true }) terms_version: string | null;

  @Column({ type: 'simple-json', default: '{}' }) processing_activities: Record<string, any>;

  @Column({ nullable: true }) given_at: Date | null;

  @Column({ nullable: true }) withdrawn_at: Date | null;

  @Column({ nullable: true }) expires_at: Date | null;

  @CreateDateColumn() created_at: Date;
  @UpdateDateColumn() updated_at: Date;
}

@Entity('gdpr_data_exports')
@Index(['organization_id'])
@Index(['organization_id', 'status'])
export class DataExportRecord {
  @PrimaryGeneratedColumn('uuid') id: string;

  @Column({ length: 36 }) organization_id: string;

  @Column({ length: 36 }) user_id: string;

  @Column({ length: 100 }) export_id: string;

  @Column({ type: 'varchar', length: 20, default: 'pending' }) status: 'pending' | 'generating' | 'ready' | 'failed' | 'downloaded' | 'expired';

  @Column({ length: 500, nullable: true }) file_path: string | null;

  @Column({ type: 'bigint', default: 0 }) file_size_bytes: number;

  @Column({ nullable: true }) expires_at: Date | null;

  @Column({ nullable: true }) downloaded_at: Date | null;

  @CreateDateColumn() created_at: Date;
}
