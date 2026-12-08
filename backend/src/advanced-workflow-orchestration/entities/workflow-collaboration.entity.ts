import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
  OneToMany,
} from 'typeorm';
import { WorkflowDefinition } from '../../workflow-engine/entities/workflow-definition.entity';

export enum CollaborationRole {
  OWNER = 'owner',
  EDITOR = 'editor',
  REVIEWER = 'reviewer',
  VIEWER = 'viewer',
  APPROVER = 'approver',
}

export enum CollaborationPermission {
  READ = 'read',
  WRITE = 'write',
  EXECUTE = 'execute',
  DELETE = 'delete',
  MANAGE_PERMISSIONS = 'manage_permissions',
  APPROVE = 'approve',
  RELEASE = 'release',
}

export enum CommentType {
  GENERAL = 'general',
  NODE_SPECIFIC = 'node_specific',
  EDGE_SPECIFIC = 'edge_specific',
  REVIEW = 'review',
  SUGGESTION = 'suggestion',
  QUESTION = 'question',
  APPROVAL = 'approval',
  REJECTION = 'rejection',
}

export enum CommentStatus {
  OPEN = 'open',
  RESOLVED = 'resolved',
  DISMISSED = 'dismissed',
}

@Entity('workflow_collaborations')
@Index(['workflowDefinitionId', 'userId'], { unique: true })
@Index(['workflowDefinitionId', 'role'])
export class WorkflowCollaboration {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  workflowDefinitionId: string;

  @ManyToOne(() => WorkflowDefinition, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'workflow_definition_id' })
  workflowDefinition: WorkflowDefinition;

  @Column({ type: 'uuid' })
  userId: string;

  @Column({
    type: 'enum',
    enum: CollaborationRole,
    default: CollaborationRole.VIEWER,
  })
  role: CollaborationRole;

  @Column({ type: 'jsonb', default: [] })
  permissions: CollaborationPermission[];

  @Column({ type: 'boolean', default: false })
  isActive: boolean;

  @Column({ type: 'timestamp', nullable: true })
  invitedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  acceptedAt: Date;

  @Column({ type: 'uuid', nullable: true })
  invitedBy: string;

  @Column({ type: 'jsonb', nullable: true })
  notificationPreferences: {
    onComment: boolean;
    onChange: boolean;
    onApprovalRequest: boolean;
    onExecution: boolean;
    onError: boolean;
    digestFrequency?: 'immediate' | 'hourly' | 'daily' | 'weekly';
  };

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @OneToMany(() => WorkflowComment, (comment) => comment.collaboration)
  comments: WorkflowComment[];
}

@Entity('workflow_comments')
@Index(['workflowDefinitionId', 'status'])
@Index(['authorId', 'createdAt'])
@Index(['parentCommentId'])
export class WorkflowComment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  workflowDefinitionId: string;

  @ManyToOne(() => WorkflowDefinition, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'workflow_definition_id' })
  workflowDefinition: WorkflowDefinition;

  @Column({ type: 'uuid', nullable: true })
  collaborationId: string;

  @ManyToOne(() => WorkflowCollaboration, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'collaboration_id' })
  collaboration: WorkflowCollaboration;

  @Column({ type: 'uuid' })
  authorId: string;

  @Column({
    type: 'enum',
    enum: CommentType,
    default: CommentType.GENERAL,
  })
  type: CommentType;

  @Column({ type: 'uuid', nullable: true })
  nodeId: string;

  @Column({ type: 'uuid', nullable: true })
  edgeId: string;

  @Column({ type: 'uuid', nullable: true })
  parentCommentId: string;

  @ManyToOne(() => WorkflowComment, { nullable: true })
  @JoinColumn({ name: 'parent_comment_id' })
  parentComment: WorkflowComment;

  @OneToMany(() => WorkflowComment, (c) => c.parentComment)
  replies: WorkflowComment[];

  @Column({ type: 'text' })
  content: string;

  @Column({ type: 'jsonb', nullable: true })
  mentions: string[];

  @Column({ type: 'jsonb', nullable: true })
  attachments: Array<{
    id: string;
    name: string;
    url: string;
    mimeType: string;
    size: number;
  }>;

  @Column({
    type: 'enum',
    enum: CommentStatus,
    default: CommentStatus.OPEN,
  })
  status: CommentStatus;

  @Column({ type: 'uuid', nullable: true })
  resolvedBy: string;

  @Column({ type: 'timestamp', nullable: true })
  resolvedAt: Date;

  @Column({ type: 'text', nullable: true })
  resolutionNote: string;

  @Column({ type: 'jsonb', nullable: true })
  annotations: Array<{
    nodeId: string;
    position: { x: number; y: number };
    color: string;
    label: string;
  }>;

  @Column({ type: 'int', default: 0 })
  reactionCount: number;

  @Column({ type: 'jsonb', nullable: true })
  reactions: Record<string, string[]>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

@Entity('workflow_reviews')
@Index(['workflowDefinitionId', 'status'])
@Index(['reviewerId', 'status'])
@Index(['createdAt'])
export class WorkflowReview {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  workflowDefinitionId: string;

  @ManyToOne(() => WorkflowDefinition, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'workflow_definition_id' })
  workflowDefinition: WorkflowDefinition;

  @Column({ type: 'uuid' })
  reviewerId: string;

  @Column({ type: 'uuid', nullable: true })
  requestedBy: string;

  @Column({ type: 'varchar', length: 50 })
  status: 'pending' | 'in_progress' | 'approved' | 'rejected' | 'changes_requested' | 'cancelled';

  @Column({ type: 'text', nullable: true })
  summary: string;

  @Column({ type: 'jsonb', nullable: true })
  checklist: Array<{
    id: string;
    item: string;
    status: 'pending' | 'passed' | 'failed' | 'na';
    notes?: string;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  findings: Array<{
    id: string;
    severity: 'info' | 'warning' | 'error' | 'critical';
    category: 'logic' | 'performance' | 'security' | 'compliance' | 'best_practice' | 'other';
    nodeId?: string;
    description: string;
    suggestion?: string;
    status: 'open' | 'acknowledged' | 'fixed' | 'wont_fix';
  }>;

  @Column({ type: 'int', default: 0 })
  totalFindings: number;

  @Column({ type: 'int', default: 0 })
  criticalFindings: number;

  @Column({ type: 'int', default: 0 })
  errorFindings: number;

  @Column({ type: 'int', default: 0 })
  warningFindings: number;

  @Column({ type: 'int', default: 0 })
  infoFindings: number;

  @Column({ type: 'timestamp', nullable: true })
  startedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  completedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  dueAt: Date;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}