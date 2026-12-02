import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';

@Entity('notification_broadcasts')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'scheduled_at'])
export class NotificationBroadcast {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ length: 255 })
  title: string;

  @Column({ type: 'text' })
  message: string;

  @Column({ type: 'simple-json', default: '[]' })
  channels: string[]; // ['email', 'sms', 'push', 'in_app']

  @Column({ type: 'simple-json', default: '[]' })
  target_users: string[]; // user IDs, empty means all

  @Column({ type: 'simple-json', default: '[]' })
  target_roles: string[]; // role filters

  @Column({ type: 'simple-json', default: '{}' })
  target_filters: Record<string, any>; // department, location, etc;

  @Column({ length: 20, default: 'draft' })
  status: string; // 'draft', 'scheduled', 'sending', 'sent', 'failed'

  @Column({ type: Date, nullable: true })
  scheduled_at: Date;

  @Column({ type: Date, nullable: true })
  sent_at: Date;

  @Column({ type: 'int', default: 0 })
  recipient_count: number;

  @Column({ type: 'int', default: 0 })
  delivered_count: number;

  @Column({ type: 'int', default: 0 })
  failed_count: number;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}
