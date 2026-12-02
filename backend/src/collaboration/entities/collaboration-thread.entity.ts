import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  OneToMany,
  Index,
} from 'typeorm';
import { CollaborationWorkspace } from './collaboration-workspace.entity';
import { User } from '../../iam/entities/user.entity';
import { CollaborationMessage } from './collaboration-message.entity';

@Entity('collaboration_threads')
@Index(['workspace_id', 'status'])
@Index(['workspace_id', 'created_at'])
@Index(['assigned_to'])
export class CollaborationThread {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  workspace_id: string;

  @ManyToOne(() => CollaborationWorkspace, (ws) => ws.threads, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'workspace_id' })
  workspace: CollaborationWorkspace;

  @Column({ length: 255 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ length: 50 })
  thread_type: string; // 'discussion', 'task', 'decision', 'approval', 'review'

  @Column({ length: 20, default: 'open' })
  status: string; // 'open', 'in_progress', 'resolved', 'closed', 'archived'

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @Column({ type: 'uuid', nullable: true })
  assigned_to: string;

  @Column({ type: Date, nullable: true })
  due_date: Date;

  @Column({ type: 'simple-json', default: '[]' })
  participants: string[]; // user IDs

  @Column({ type: 'simple-json', default: '[]' })
  watchers: string[]; // user IDs

  @Column({ type: 'simple-json', default: '[]' })
  labels: string[];

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;

  @OneToMany(() => CollaborationMessage, (msg) => msg.thread, {
    onDelete: 'CASCADE',
  })
  messages: CollaborationMessage[];
}