import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { AiAgent } from './ai-agent.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum AiAgentMemoryType {
  CONVERSATION = 'conversation',
  FACT = 'fact',
  PREFERENCE = 'preference',
  CONTEXT = 'context',
  SKILL = 'skill',
  PATTERN = 'pattern',
  FEEDBACK = 'feedback',
  CORRECTION = 'correction',
  GOAL = 'goal',
  CONSTRAINT = 'constraint',
  SEMANTIC = 'semantic',
}

export enum AiAgentMemoryScope {
  SESSION = 'session',
  USER = 'user',
  ORGANIZATION = 'organization',
  GLOBAL = 'global',
  AGENT = 'agent',
}

@Entity('ai_agent_memories')
@Index('IDX_ai_agent_memories_agent_id_type', ['agentId', 'type'])
@Index('IDX_ai_agent_memories_organization_id_scope', ['organizationId', 'scope'])
@Index('IDX_ai_agent_memories_user_id_scope', ['userId', 'scope'])
@Index('UQ_ai_agent_memories_key_scope', ['key', 'scope'], { unique: true })
export class AiAgentMemory {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'agent_id', type: 'uuid' })
  agentId: string;

  @ManyToOne(() => AiAgent, (agent) => agent.memories, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'agent_id' })
  agent: AiAgent;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'user_id', type: 'uuid', nullable: true })
  userId: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ name: 'key', length: 512 })
  key: string;

  @Column({ name: 'value', type: 'text' })
  value: string;

  @Column({
    type: 'simple-enum',
    enum: AiAgentMemoryType,
    default: AiAgentMemoryType.CONVERSATION,
  })
  type: AiAgentMemoryType;

  @Column({
    type: 'simple-enum',
    enum: AiAgentMemoryScope,
    default: AiAgentMemoryScope.SESSION,
  })
  scope: AiAgentMemoryScope;

  // Flat memory columns used by the orchestration service (the structured
  // `value`/`metadata` columns above remain the canonical representation).
  @Column({ type: 'simple-json', nullable: true, name: 'content' })
  content: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true, name: 'embedding' })
  embedding: number[];

  @Column({ type: 'int', default: 1, name: 'importance' })
  importance: number;

  @Column({ type: 'int', default: 0, name: 'access_count' })
  accessCount: number;

  @Column({ type: Date, nullable: true, name: 'last_accessed_at' })
  lastAccessedAt: Date;

  @Column({ type: Date, nullable: true, name: 'expires_at' })
  expiresAt: Date;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: {
    source: 'user' | 'agent' | 'system' | 'tool' | 'import';
    confidence: number;
    relevance: number;
    tags: string[];
    relatedKeys: string[];
    embedding: number[] | null;
    language: string;
    category: string;
    subcategory: string;
    reason?: string;
  };

  @Column({ type: 'simple-json', default: '{}' })
  access: {
    readRoles: string[];
    writeRoles: string[];
    readUsers: string[];
    writeUsers: string[];
    isPublic: boolean;
    isSensitive: boolean;
    encryptionRequired: boolean;
  };

  @Column({ type: 'simple-json', default: '{}' })
  lifecycle: {
    createdBy: string;
    lastUpdatedBy: string;
    updateCount: number;
    accessCount: number;
    lastAccessedAt: string | null;
    expiresAt: string | null;
    ttlDays: number | null;
    isArchived: boolean;
    archivedAt: string | null;
    archivedBy: string | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  versioning: {
    currentVersion: number;
    versions: Array<{
      version: number;
      value: string;
      updatedAt: string;
      updatedBy: string;
      reason: string;
    }>;
  };

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}