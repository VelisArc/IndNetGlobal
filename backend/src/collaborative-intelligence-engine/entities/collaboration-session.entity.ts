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

export enum CollaborationSessionType {
  BRAINSTORMING = 'brainstorming',
  STRATEGY_PLANNING = 'strategy_planning',
  PROBLEM_SOLVING = 'problem_solving',
  DECISION_MAKING = 'decision_making',
  IDEATION = 'ideation',
  RETROSPECTIVE = 'retrospective',
}

export enum CollaborationSessionStatus {
  SCHEDULED = 'scheduled',
  ACTIVE = 'active',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
}

export enum ContributionType {
  IDEA = 'idea',
  COMMENT = 'comment',
  VOTE = 'vote',
  REACTION = 'reaction',
  SUMMARY = 'summary',
}

@Entity('collaboration_sessions')
@Index(['organization_id', 'status'])
@Index(['session_type'])
@Index(['created_at'])
export class CollaborationSession {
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

  @Column({ type: 'enum', enum: CollaborationSessionType })
  session_type: CollaborationSessionType;

  @Column({ type: 'enum', enum: CollaborationSessionStatus, default: CollaborationSessionStatus.SCHEDULED })
  status: CollaborationSessionStatus;

  @Column({ type: 'jsonb', default: [] })
  participants: string[];

  @Column({ type: 'jsonb', default: [] })
  moderators: string[];

  @Column({ type: 'jsonb', default: [] })
  observers: string[];

  @Column({ type: 'jsonb', default: {} })
  agenda: any;

  @Column({ type: 'jsonb', default: {} })
  collaboration_rules: any;

  @Column({ type: 'jsonb', default: {} })
  ai_assistance_config: any;

  @Column({ type: 'integer', default: 0 })
  total_contributions: number;

  @Column({ type: 'integer', default: 0 })
  total_ideas: number;

  @Column({ type: 'integer', default: 0 })
  total_decisions: number;

  @Column({ type: 'jsonb', nullable: true })
  outcome_summary: any;

  @Column({ type: 'text', nullable: true })
  outcome_status: string;

  @Column({ type: 'timestamp with time zone', nullable: true })
  started_at: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  completed_at: Date;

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

@Entity('collaboration_contributions')
@Index(['organization_id', 'session_id'])
@Index(['contribution_type'])
@Index(['created_at'])
export class CollaborationContribution {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid' })
  session_id: string;

  @Column({ type: 'uuid', nullable: true })
  user_id: string;

  @Column({ type: 'enum', enum: ContributionType })
  contribution_type: ContributionType;

  @Column({ type: 'text' })
  content: string;

  @Column({ type: 'jsonb', default: {} })
  metadata: any;

  @Column({ type: 'jsonb', default: [] })
  tags: string[];

  @Column({ type: 'jsonb', default: {} })
  ai_enhancement: any;

  @Column({ type: 'integer', default: 0 })
  upvotes: number;

  @Column({ type: 'integer', default: 0 })
  downvotes: number;

  @Column({ type: 'integer', default: 0 })
  score: number;

  @Column({ type: 'boolean', default: false })
  is_accepted: boolean;

  @Column({ type: 'boolean', default: false })
  is_flagged: boolean;

  @Column({ type: 'timestamp with time zone', nullable: true })
  accepted_at: Date;

  @Column({ type: 'uuid', nullable: true })
  accepted_by_id: string;

  @CreateDateColumn()
  created_at: Date;
}
