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
import { User } from '../../iam/entities/user.entity';

export enum DocumentType {
  TEXT = 'text',
  CODE = 'code',
  SPREADSHEET = 'spreadsheet',
  PRESENTATION = 'presentation',
  DIAGRAM = 'diagram',
  NOTEBOOK = 'notebook',
}

export enum DocumentStatus {
  ACTIVE = 'active',
  ARCHIVED = 'archived',
  DELETED = 'deleted',
}

export enum OperationType {
  INSERT = 'insert',
  DELETE = 'delete',
  RETAIN = 'retain',
}

export enum CollaborationStatus {
  CONNECTED = 'connected',
  DISCONNECTED = 'disconnected',
  SYNCING = 'syncing',
  CONFLICT = 'conflict',
}

@Entity('ot_documents')
@Index(['organization_id', 'status'])
@Index(['document_type'])
@Index(['created_at'])
export class OtDocument {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @Column({ type: 'varchar' })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: DocumentType })
  document_type: DocumentType;

  @Column({ type: 'enum', enum: DocumentStatus, default: DocumentStatus.ACTIVE })
  status: DocumentStatus;

  @Column({ type: 'text', default: '' })
  content: string;

  @Column({ type: 'integer', default: 0 })
  version: number;

  @Column({ type: 'jsonb', default: [] })
  operation_history: any[];

  @Column({ type: 'jsonb', default: {} })
  metadata: any;

  @Column({ type: 'jsonb', default: [] })
  collaborators: string[];

  @Column({ type: 'jsonb', default: [] })
  permissions: any[];

  @Column({ type: 'text', nullable: true })
  parent_document_id: string;

  @Column({ type: 'jsonb', default: {} })
  formatting: any;

  @Column({ type: 'integer', default: 0 })
  total_operations: number;

  @Column({ type: 'integer', default: 0 })
  total_collaborators: number;

  @Column({ type: 'timestamp with time zone', nullable: true })
  last_operation_at: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;
}

@Entity('ot_operations')
@Index(['organization_id', 'document_id'])
@Index(['document_version'])
@Index(['created_at'])
export class OtOperation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid' })
  document_id: string;

  @Column({ type: 'uuid', nullable: true })
  user_id: string;

  @Column({ type: 'integer' })
  document_version: number;

  @Column({ type: 'jsonb', default: [] })
  operations: any[];

  @Column({ type: 'jsonb', default: {} })
  base_revision: any;

  @Column({ type: 'jsonb', default: {} })
  target_revision: any;

  @Column({ type: 'boolean', default: false })
  is_committed: boolean;

  @Column({ type: 'text', nullable: true })
  conflict_resolution: string;

  @CreateDateColumn()
  created_at: Date;
}
