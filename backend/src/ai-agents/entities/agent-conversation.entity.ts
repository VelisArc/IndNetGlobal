import { Column, CreateDateColumn, Entity, PrimaryColumn, UpdateDateColumn, Index } from 'typeorm';

@Entity('agent_conversations')
@Index(['updatedAt'])
export class AgentConversationEntity {
  @PrimaryColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 20, default: 'direct' })
  type: 'direct' | 'group' | 'channel' | 'thread';

  @Column('jsonb')
  participantIds: string[];

  @Column({ type: 'varchar', length: 255, nullable: true })
  subject: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'timestamp', nullable: true })
  lastMessageAt: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
