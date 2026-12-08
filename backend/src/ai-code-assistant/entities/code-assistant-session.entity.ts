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

export enum CodeAssistantTask {
  CODE_GENERATION = 'code_generation',
  CODE_REVIEW = 'code_review',
  REFACTORING = 'refactoring',
  BUG_FIX = 'bug_fix',
  DOCUMENTATION = 'documentation',
  TEST_GENERATION = 'test_generation',
  SECURITY_ANALYSIS = 'security_analysis',
  CODE_EXPLANATION = 'code_explanation',
}

export enum CodeAssistantStatus {
  PENDING = 'pending',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
}

export enum CodeAssistantLanguage {
  TYPESCRIPT = 'typescript',
  JAVASCRIPT = 'javascript',
  PYTHON = 'python',
  JAVA = 'java',
  GO = 'go',
  RUST = 'rust',
  CSHARP = 'csharp',
  PHP = 'php',
  RUBY = 'ruby',
  SQL = 'sql',
  OTHER = 'other',
}

@Entity('ai_code_assistant_sessions')
@Index(['organization_id', 'status'])
@Index(['task_type'])
@Index(['created_at'])
export class AiCodeAssistantSession {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid', nullable: true })
  user_id: string;

  @Column({ type: 'varchar' })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: CodeAssistantTask })
  task_type: CodeAssistantTask;

  @Column({ type: 'enum', enum: CodeAssistantLanguage })
  language: CodeAssistantLanguage;

  @Column({
    type: 'enum',
    enum: CodeAssistantStatus,
    default: CodeAssistantStatus.PENDING,
  })
  status: CodeAssistantStatus;

  @Column({ type: 'text', nullable: true })
  prompt: string;

  @Column({ type: 'text', nullable: true })
  context_code: string;

  @Column({ type: 'text', nullable: true })
  generated_code: string;

  @Column({ type: 'text', nullable: true })
  explanation: string;

  @Column({ type: 'jsonb', default: [] })
  suggestions: any[];

  @Column({ type: 'jsonb', default: {} })
  metadata: any;

  @Column({ type: 'integer', default: 0 })
  token_count: number;

  @Column({ type: 'integer', default: 0 })
  cost_cents: number;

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
  @JoinColumn({ name: 'user_id' })
  user: User;
}

@Entity('ai_code_assistant_snippets')
@Index(['organization_id', 'session_id'])
@Index(['language'])
export class AiCodeAssistantSnippet {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid' })
  session_id: string;

  @Column({ type: 'enum', enum: CodeAssistantLanguage })
  language: CodeAssistantLanguage;

  @Column({ type: 'text' })
  code: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'jsonb', default: [] })
  tags: string[];

  @Column({ type: 'integer', default: 0 })
  usage_count: number;

  @Column({ type: 'boolean', default: false })
  is_favorite: boolean;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
