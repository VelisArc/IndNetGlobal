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

export enum SnapshotType {
  FULL = 'full',
  INCREMENTAL = 'incremental',
  CHECKPOINT = 'checkpoint',
  BACKUP = 'backup',
  EXPORT = 'export',
}

@Entity('document_snapshots')
@Index(['sessionId', 'version'])
@Index(['sessionId', 'timestamp'])
@Index(['type'])
export class DocumentSnapshot {
  @PrimaryColumn('uuid')
  id: string;

  @Column('uuid')
  sessionId: string;

  @ManyToOne(() => CollaborationSession, session => session.snapshots)
  @JoinColumn({ name: 'sessionId' })
  session: CollaborationSession;

  @Column({ type: 'enum', enum: SnapshotType, default: SnapshotType.INCREMENTAL })
  type: SnapshotType;

  @Column('int')
  version: number;

  @Column('jsonb', { nullable: true })
  content: any;

  @Column('jsonb', { nullable: true })
  delta: any;

  @Column('int', { default: 0 })
  operationCount: number;

  @Column({ type: 'varchar', length: 64, nullable: true })
  contentHash: string;

  @Column('int', { default: 0 })
  sizeBytes: number;

  @Column('jsonb', { nullable: true })
  metadata: Record<string, any>;

  @Column('jsonb', { nullable: true })
  participantStates: ParticipantState[];

  @CreateDateColumn()
  timestamp: Date;
}

export interface ParticipantState {
  participantId: string;
  cursor?: any;
  selection?: any;
  viewport?: any;
}
