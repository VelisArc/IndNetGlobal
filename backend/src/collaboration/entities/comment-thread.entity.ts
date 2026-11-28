import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { CollaborationSession } from './collaboration-session.entity';

export enum ThreadStatus {
  OPEN = 'open',
  RESOLVED = 'resolved',
  CLOSED = 'closed',
  ARCHIVED = 'archived',
}

export enum ThreadPriority {
  LOW = 'low',
  NORMAL = 'normal',
  HIGH = 'high',
  CRITICAL = 'critical',
}

@Entity('comment_threads')
@Index(['sessionId', 'status'])
@Index(['documentPosition'])
@Index(['assigneeId'])
export class CommentThread {
  @PrimaryColumn('uuid')
  id: string;

  @Column('uuid')
  sessionId: string;

  @ManyToOne(() => CollaborationSession, session => session.commentThreads)
  @JoinColumn({ name: 'sessionId' })
  session: CollaborationSession;

  @Column({ type: 'enum', enum: ThreadStatus, default: ThreadStatus.OPEN })
  status: ThreadStatus;

  @Column({ type: 'enum', enum: ThreadPriority, default: ThreadPriority.NORMAL })
  priority: ThreadPriority;

  @Column('varchar', { length: 200 })
  title: string;

  @Column('int', { nullable: true })
  documentPosition: number;

  @Column('int', { nullable: true })
  documentLength: number;

  @Column('int', { nullable: true })
  startLine: number;

  @Column('int', { nullable: true })
  endLine: number;

  @Column('jsonb', { nullable: true })
  selection: CommentSelection;

  @Column('uuid', { nullable: true })
  assigneeId: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  assigneeName: string;

  @Column('jsonb', { nullable: true })
  labels: string[];

  @Column('jsonb', { nullable: true })
  metadata: Record<string, any>;

  @Column('int', { default: 0 })
  commentCount: number;

  @Column('int', { default: 0 })
  unresolvedCount: number;

  @Column('timestamp', { nullable: true })
  lastActivityAt: Date;

  @Column('uuid', { nullable: true })
  lastActivityBy: string;

  @Column('timestamp', { nullable: true })
  resolvedAt: Date;

  @Column('uuid', { nullable: true })
  resolvedBy: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

export interface CommentSelection {
  start: number;
  end: number;
  startLine?: number;
  startColumn?: number;
  endLine?: number;
  endColumn?: number;
  text: string;
}
