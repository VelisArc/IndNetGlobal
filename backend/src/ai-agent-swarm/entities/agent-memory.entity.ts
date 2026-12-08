import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

@Entity('ai_agent_memories')
@Index(['tenantId', 'agentId', 'type'])
@Index(['agentId', 'importance'])
@Index(['expiresAt'])
export class AgentMemory {
  @PrimaryColumn('uuid')
  memoryId: string;

  @Column({ length: 100 })
  tenantId: string;

  @Column({ length: 100 })
  agentId: string;

  @Column({ length: 50 })
  type: string;

  @Column('jsonb')
  content: any;

  @Column({ length: 500, nullable: true })
  summary: string;

  @Column('jsonb', { nullable: true })
  metadata: any;

  @Column('decimal', { precision: 3, scale: 2, default: 1 })
  importance: number;

  @Column({ nullable: true })
  expiresAt: Date;

  @Column({ default: 0 })
  accessCount: number;

  @Column({ nullable: true })
  lastAccessedAt: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}