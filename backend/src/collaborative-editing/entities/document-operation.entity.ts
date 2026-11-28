import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { CollaborativeDocumentEntity } from './collaborative-document.entity';

export enum OperationType {
  INSERT = 'insert',
  DELETE = 'delete',
  RETAIN = 'retain',
  FORMAT = 'format',
  REPLACE = 'replace',
  MOVE = 'move',
  ANNOTATE = 'annotate',
  COMMENT = 'comment',
  SUGGESTION = 'suggestion',
  ACCEPT_SUGGESTION = 'accept_suggestion',
  REJECT_SUGGESTION = 'reject_suggestion',
}

export enum OperationStatus {
  PENDING = 'pending',
  APPLIED = 'applied',
  TRANSFORMED = 'transformed',
  REJECTED = 'rejected',
  CONFLICT = 'conflict',
}

@Entity('collaborative_document_operations')
@Index(['document_id', 'version'])
@Index(['session_id', 'created_at'])
@Index(['user_id', 'created_at'])
export class DocumentOperationEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  document_id: string;

  @ManyToOne(() => CollaborativeDocumentEntity, (d) => d.operations, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'document_id' })
  document: CollaborativeDocumentEntity;

  @Column({ type: 'uuid', nullable: true })
  session_id: string;

  @Column({ type: 'uuid' })
  user_id: string;

  @Column({
    type: 'enum',
    enum: OperationType,
  })
  type: OperationType;

  @Column({ type: 'jsonb' })
  operation: Record<string, any>; // The actual operation data

  @Column({ type: 'jsonb', nullable: true })
  base_operation: Record<string, any>; // Original operation before transformation

  @Column({ default: 0 })
  version: number; // Document version this operation applies to

  @Column({ default: 0 })
  base_version: number; // Version operation was based on

  @Column({
    type: 'enum',
    enum: OperationStatus,
    default: OperationStatus.PENDING,
  })
  status: OperationStatus;

  @Column({ type: 'jsonb', nullable: true })
  transformed_against: string[]; // IDs of operations this was transformed against

  @Column({ nullable: true })
  acknowledged_at: Date;

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    client_id?: string;
    timestamp_offset?: number;
    is_undo?: boolean;
    is_redo?: boolean;
    batch_id?: string;
  };

  @CreateDateColumn()
  created_at: Date;
}