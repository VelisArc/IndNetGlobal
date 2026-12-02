import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { AiMessage } from './ai-message.entity';

export type AiConversationStatus = 'active' | 'archived' | 'flagged';

@Entity('ai_conversations')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'created_at'])
export class AiConversation {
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

  @Column({ type: 'varchar', length: 300 })
  title!: string;

  @Column({ type: 'varchar', length: 30, default: 'active' })
  status: AiConversationStatus = 'active';

  @Column({ type: 'boolean', default: false })
  use_rag!: boolean;

  @Column({ type: 'int', default: 0 })
  message_count!: number;

  @Column({ type: 'simple-json', nullable: true })
  metadata?: Record<string, any>;

  @CreateDateColumn()
  created_at!: Date;

  @UpdateDateColumn()
  updated_at!: Date;

  @OneToMany(() => AiMessage, (msg) => msg.conversation, { cascade: false, eager: false })
  messages?: AiMessage[];
}
