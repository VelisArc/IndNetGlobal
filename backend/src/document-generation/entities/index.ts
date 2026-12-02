import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export type TemplateStatus = 'draft' | 'active' | 'archived';
export type DocumentStatus = 'draft' | 'final' | 'void';

/** A governed document template with {{placeholder}} merge fields. */
@Entity('document_templates')
@Index(['organizationId'])
@Index(['organizationId', 'code'], { unique: true })
@Index(['organizationId', 'status'])
export class DocumentTemplate {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ length: 40 })
  code!: string;

  @Column({ length: 200 })
  name!: string;

  @Column({ type: 'varchar', length: 30, default: 'custom' })
  type!: string;

  @Column({ type: 'text' })
  content!: string;

  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status!: TemplateStatus;

  @Column({ type: 'int', default: 1 })
  version!: number;

  @Column({ type: 'text', nullable: true })
  description?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** A generated document bound to a template version and a merged payload. */
@Entity('generated_documents')
@Index(['organizationId'])
@Index(['organizationId', 'templateId'])
@Index(['organizationId', 'status'])
@Index(['organizationId', 'number'], { unique: true })
export class GeneratedDocument {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'template_id', type: 'uuid' })
  templateId!: string;

  @Column({ name: 'template_version', type: 'int', default: 1 })
  templateVersion!: number;

  @Column({ length: 60 })
  number!: string;

  @Column({ length: 200 })
  title!: string;

  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status!: DocumentStatus;

  @Column({ type: 'jsonb' })
  payload!: Record<string, unknown>;

  @Column({ name: 'rendered_content', type: 'text' })
  renderedContent!: string;

  @Column({ name: 'created_by', length: 100, nullable: true })
  createdBy?: string | null;

  @Column({ name: 'voided_at', type: 'timestamp', nullable: true })
  voidedAt?: Date | null;

  @Column({ name: 'void_reason', type: 'text', nullable: true })
  voidReason?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}