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
import { AiAgent, AiAgentType } from './ai-agent.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

@Entity('ai_agent_templates')
@Index('idx_ai_agent_templates_org_public', ['organizationId', 'isPublic'])
@Index('idx_ai_agent_templates_category', ['category'])
export class AiAgentTemplate {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'organization_id' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true, name: 'created_by_id' })
  createdById: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @Column({ length: 255, name: 'name' })
  name: string;

  @Column({ type: 'text', nullable: true, name: 'description' })
  description: string;

  // Marketplace category (e.g. 'support', 'research', 'coding'). Kept as a
  // free-form string so tenants can introduce their own categories without a
  // schema migration.
  @Column({ length: 100, name: 'category' })
  category: string;

  @Column({
    type: 'simple-enum',
    enum: AiAgentType,
    default: AiAgentType.CHAT,
    name: 'agent_type',
  })
  agentType: AiAgentType;

  @Column({ type: 'simple-json', default: '{}', name: 'configuration' })
  configuration: Record<string, any>;

  // Free-form tool definitions the template seeds an agent with.
  @Column({ type: 'simple-json', nullable: true, name: 'default_tools' })
  defaultTools: any;

  @Column({ type: 'simple-json', default: '{}', name: 'default_memory_config' })
  defaultMemoryConfig: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}', name: 'default_guardrails' })
  defaultGuardrails: Record<string, any>;

  @Column({ type: 'boolean', default: false, name: 'is_public' })
  isPublic: boolean;

  @Column({ type: 'int', default: 0, name: 'usage_count' })
  usageCount: number;

  @Column({ type: 'decimal', precision: 3, scale: 2, default: 0, name: 'rating' })
  rating: number;

  @Column({ type: 'int', default: 0, name: 'review_count' })
  reviewCount: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}