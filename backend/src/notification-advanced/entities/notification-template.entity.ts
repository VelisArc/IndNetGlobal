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

@Entity('notification_templates')
@Unique(['organization_id', 'template_name', 'channel'])
@Index(['organization_id', 'channel'])
@Index(['organization_id', 'is_active'])
export class NotificationTemplate {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 100 })
  template_name: string;

  @Column({ length: 50 })
  channel: string; // 'email', 'sms', 'push', 'in_app', 'slack', 'teams', 'webhook'

  @Column({ length: 255 })
  subject: string;

  @Column({ type: 'text' })
  body: string;

  @Column({ type: 'simple-json', default: '{}' })
  variables: Record<string, any>; // available template variables

  @Column({ type: 'simple-json', default: '{}' })
  default_values: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  localization: Record<string, any>; // language-specific versions

  @Column({ default: true })
  is_active: boolean;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}