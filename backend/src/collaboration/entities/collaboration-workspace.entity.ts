import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  OneToMany,
  JoinColumn,
  Index,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { CollaborationThread } from './collaboration-thread.entity';

@Entity('collaboration_workspaces')
@Index(['organization_id', 'is_active'])
@Index(['organization_id', 'workspace_type'])
export class CollaborationWorkspace {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ length: 50 })
  workspace_type: string; // 'project', 'team', 'department', 'supplier', 'customer', 'cross_functional'

  @Column({ type: 'uuid', nullable: true })
  owner_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'owner_id' })
  owner: User;

  @Column({ type: 'simple-json', default: '[]' })
  members: string[]; // user IDs

  @Column({ type: 'simple-json', default: '{}' })
  settings: Record<string, any>;

  @Column({ type: 'simple-json', default: '[]' })
  tags: string[];

  @Column({ default: true })
  is_active: boolean;

  @Column({ default: false })
  is_public: boolean;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;

  @OneToMany(() => CollaborationThread, (thread) => thread.workspace)
  threads: CollaborationThread[];
}