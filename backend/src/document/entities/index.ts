import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

@Entity('documents')
@Index(['organization_id'])
export class Document {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 300 })
  name: string;

  @Column({ length: 500 })
  url: string;

  @Column({ length: 100 })
  type: string;

  @Column({ nullable: true, type: 'text' })
  description: string;

  @Column({ default: 'draft', length: 50 })
  status: string;

  @Column({ nullable: true })
  version: number;

  @Column({ nullable: true })
  parent_id: string;

  @Column({ default: true })
  is_active: boolean;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  file_size_mb: number;

  @Column({ nullable: true })
  expires_at: Date;

  @Column({ type: 'simple-json', nullable: true })
  retention_policy: { expires_at: Date; auto_delete: boolean };

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('document_versions')
@Index(['document_id'])
@Index('UQ_document_version_request', ['document_id', 'client_request_id'], { unique: true })
export class DocumentVersion {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  document_id: string;

  @Column()
  version: number;

  @Column()
  url: string;

  @Column({ type: 'text', nullable: true })
  changelog: string;

  @Column({ type: 'text', nullable: true })
  notes: string;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  file_size_mb: number;

  @Column()
  created_by: string;

  @Column('uuid', { nullable: true })
  client_request_id: string | null;

  @Column('varchar', { length: 64, nullable: true })
  file_sha256: string | null;

  @CreateDateColumn()
  created_at: Date;
}

@Entity('document_access')
@Index(['document_id'])
export class DocumentAccess {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  document_id: string;

  @Column()
  user_id: string;

  @Column({ length: 50 })
  permission: string; // view, edit, download, admin

  @Column({ default: true })
  is_active: boolean;

  @CreateDateColumn()
  created_at: Date;
}

@Entity('compliance_checklists')
@Index(['organization_id'])
export class ComplianceChecklist {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 300 })
  name: string;

  @Column({ type: 'simple-json' })
  items: any[];

  @Column({ default: 'in_progress', length: 50 })
  status: string;

  @Column({ nullable: true })
  assigned_to: string;

  @Column({ nullable: true })
  due_date: Date;

  @Column({ nullable: true })
  completed_at: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('compliance_reviews')
@Index(['checklist_id'])
export class ComplianceReview {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  checklist_id: string;

  @Column()
  reviewed_by: string;

  @Column({ type: 'simple-json' })
  review_data: any[];

  @Column({ type: 'text', nullable: true })
  notes: string;

  @Column({ length: 50 })
  result: string; // passed, failed, partial

  @Column({ nullable: true })
  next_review_date: Date;

  @CreateDateColumn()
  created_at: Date;
}

@Entity('document_ocr')
@Index(['document_id'])
export class DocumentOcr {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  document_id: string;

  @Column({ type: 'text' })
  text: string;

  @Column('decimal', { precision: 5, scale: 4 })
  confidence: number;

  @Column()
  page_count: number;

  @CreateDateColumn()
  extracted_at: Date;
}

@Entity('document_watermarks')
@Index(['document_id'], { unique: true })
export class DocumentWatermark {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  document_id: string;

  @Column({ length: 200 })
  text: string;

  @Column('decimal', { precision: 3, scale: 2, default: 0.5 })
  opacity: number;

  @Column({ length: 50, default: 'bottom-right' })
  position: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('document_signature_requests')
@Index(['token'], { unique: true })
@Index(['document_id'])
export class DocumentSignatureRequest {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  document_id: string;

  @Column()
  signer_email: string;

  @Column()
  signer_name: string;

  @Column()
  token: string;

  @Column({ length: 50, default: 'pending' })
  status: string; // pending, signed, expired, cancelled

  @Column({ nullable: true })
  expires_at: Date;

  @Column({ nullable: true })
  signing_url: string;

  @Column({ nullable: true })
  signature_hash: string;

  @Column({ nullable: true })
  ip_address: string;

  @Column({ nullable: true })
  user_agent: string;

  @Column({ nullable: true })
  signed_at: Date;

  @CreateDateColumn()
  created_at: Date;
}
