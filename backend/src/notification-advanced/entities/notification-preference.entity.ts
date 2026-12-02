import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  Unique,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

@Entity('notification_preferences')
@Unique(['organization_id', 'user_id', 'notification_category', 'channel'])
@Index(['organization_id', 'user_id'])
export class NotificationPreference {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  user_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ length: 100 })
  notification_category: string; // 'order', 'invoice', 'shipment', 'approval', 'risk', 'quality', 'system', 'marketing'

  @Column({ length: 50 })
  channel: string; // 'email', 'sms', 'push', 'in_app'

  @Column({ default: true })
  is_enabled: boolean;

  @Column({ type: 'simple-json', default: '{}' })
  quiet_hours: Record<string, any>; // { start: '22:00', end: '08:00', timezone: 'IST' }

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}