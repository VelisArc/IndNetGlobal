import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

@Entity('ai_agent_skills')
@Index(['tenantId', 'isActive'])
@Index(['category', 'isActive'])
export class AgentSkill {
  @PrimaryColumn('uuid')
  skillId: string;

  @Column({ length: 100 })
  tenantId: string;

  @Column({ length: 200 })
  name: string;

  @Column('text', { nullable: true })
  description: string;

  @Column({ length: 50 })
  category: string;

  @Column('jsonb')
  implementation: any;

  @Column('jsonb', { nullable: true })
  parameters: any;

  @Column('jsonb', { nullable: true })
  requirements: any;

  @Column('jsonb', { nullable: true })
  examples: any[];

  @Column({ default: true })
  isActive: boolean;

  @Column({ default: false })
  isBuiltIn: boolean;

  @Column({ default: 0 })
  usageCount: number;

  @Column('decimal', { precision: 5, scale: 2, default: 0 })
  successRate: number;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}