import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export type AiUsageOperation = 'chat' | 'embedding' | 'classification' | 'rag_query' | 'tool_execution';

@Entity('ai_usage')
@Index(['organization_id', 'operation', 'created_at'])
@Index(['organization_id', 'user_id'])
export class AiUsage {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id!: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization?: Organization;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  user_id?: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'user_id' })
  user?: User;

  @Column({ type: 'varchar', length: 40 })
  operation: AiUsageOperation = 'chat';

  @Column({ type: 'varchar', length: 100, nullable: true })
  model?: string;

  @Column({ type: 'int', default: 0 })
  prompt_tokens!: number;

  @Column({ type: 'int', default: 0 })
  completion_tokens!: number;

  @Column({ type: 'int', default: 0 })
  total_tokens!: number;

  @Column({ type: 'float', default: 0 })
  estimated_cost_usd!: number;

  @Column({ type: 'int', default: 0 })
  latency_ms!: number;

  @Column({ type: 'boolean', default: false })
  cached!: boolean;

  @Column({ type: 'simple-json', nullable: true })
  metadata?: Record<string, any>;

  @CreateDateColumn()
  created_at!: Date;
}
