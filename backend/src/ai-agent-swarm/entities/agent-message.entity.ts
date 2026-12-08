import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

@Entity('ai_agent_messages')
@Index(['tenantId', 'createdAt'])
@Index(['fromAgentId', 'createdAt'])
@Index(['toAgentId', 'createdAt'])
@Index(['swarmId', 'createdAt'])
export class AgentMessage {
  @PrimaryColumn('uuid')
  messageId: string;

  @Column({ length: 100 })
  tenantId: string;

  @Column({ length: 100, nullable: true })
  swarmId: string;

  @Column({ length: 100, nullable: true })
  fromAgentId: string;

  @Column({ length: 100, nullable: true })
  toAgentId: string;

  @Column({ length: 50 })
  type: string;

  @Column('jsonb')
  payload: any;

  @Column({ length: 50, nullable: true })
  correlationId: string;

  @Column({ length: 50, nullable: true })
  replyTo: string;

  @Column({ default: 1 })
  priority: number;

  @Column({ default: false })
  isBroadcast: boolean;

  @CreateDateColumn()
  createdAt: Date;
}