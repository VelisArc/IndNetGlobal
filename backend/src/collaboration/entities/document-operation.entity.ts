import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { CollaborationSession } from './collaboration-session.entity';
import { CollaborationParticipant } from './collaboration-participant.entity';

export enum OperationType {
  INSERT = 'insert',
  DELETE = 'delete',
  RETAIN = 'retain',
  FORMAT = 'format',
  REPLACE = 'replace',
  MOVE = 'move',
  COPY = 'copy',
  CUT = 'cut',
  PASTE = 'paste',
  ANNOTATE = 'annotate',
  COMMENT = 'comment',
  CUSTOM = 'custom',
}

export enum OperationStatus {
  PENDING = 'pending',
  APPLIED = 'applied',
  REJECTED = 'rejected',
  TRANSFORMED = 'transformed',
  CONFLICT = 'conflict',
}

@Entity('document_operations')
@Index(['sessionId', 'version'])
@Index(['sessionId', 'timestamp'])
@Index(['participantId'])
@Index(['status'])
export class DocumentOperation {
  @PrimaryColumn('uuid')
  id: string;

  @Column('uuid')
  sessionId: string;

  @ManyToOne(() => CollaborationSession, session => session.operations)
  @JoinColumn({ name: 'sessionId' })
  session: CollaborationSession;

  @Column('uuid')
  participantId: string;

  @ManyToOne(() => CollaborationParticipant, participant => participant.session)
  @JoinColumn({ name: 'participantId' })
  participant: CollaborationParticipant;

  @Column({ type: 'enum', enum: OperationType })
  type: OperationType;

  @Column('int')
  position: number;

  @Column('int', { nullable: true })
  length: number;

  @Column('text', { nullable: true })
  text: string;

  @Column('jsonb', { nullable: true })
  attributes: Record<string, any>;

  @Column('jsonb', { nullable: true })
  format: FormatAttributes;

  @Column('int')
  version: number;

  @Column('int', { nullable: true })
  baseVersion: number;

  @Column({ type: 'enum', enum: OperationStatus, default: OperationStatus.PENDING })
  status: OperationStatus;

  @Column('jsonb', { nullable: true })
  transformedOps: TransformedOperation[];

  @Column('jsonb', { nullable: true })
  conflicts: ConflictInfo[];

  @Column('jsonb', { nullable: true })
  metadata: Record<string, any>;

  @Column('jsonb', { nullable: true })
  inverseOperation: InverseOperation;

  @CreateDateColumn()
  timestamp: Date;
}

export interface FormatAttributes {
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strikethrough?: boolean;
  code?: boolean;
  link?: string;
  color?: string;
  backgroundColor?: string;
  fontSize?: number;
  fontFamily?: string;
  fontWeight?: string;
  fontStyle?: string;
  textDecoration?: string;
  textAlign?: 'left' | 'center' | 'right' | 'justify';
  direction?: 'ltr' | 'rtl';
  language?: string;
  heading?: number;
  listType?: 'bullet' | 'numbered' | 'task';
  listLevel?: number;
  indent?: number;
  custom?: Record<string, any>;
}

export interface TransformedOperation {
  originalId: string;
  transformedId: string;
  transformedBy: string;
  transformedAt: Date;
  changes: TransformChange[];
}

export interface TransformChange {
  field: string;
  oldValue: any;
  newValue: any;
  reason: string;
}

export interface ConflictInfo {
  conflictingOperationId: string;
  conflictType: 'concurrent_edit' | 'delete_vs_edit' | 'move_vs_edit' | 'format_vs_edit' | 'version_mismatch';
  resolution: 'auto' | 'manual' | 'server_wins' | 'client_wins' | 'merge';
  resolvedAt?: Date;
  resolvedBy?: string;
  details: Record<string, any>;
}

export interface InverseOperation {
  type: OperationType;
  position: number;
  length?: number;
  text?: string;
  attributes?: Record<string, any>;
}