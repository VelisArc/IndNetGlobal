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
import { DashboardWidget } from './dashboard-widget.entity';

export enum DashboardType {
  OPERATIONAL = 'operational',
  STRATEGIC = 'strategic',
  ANALYTICAL = 'analytical',
  EXECUTIVE = 'executive',
  DEPARTMENTAL = 'departmental',
  PERSONAL = 'personal',
  PUBLIC = 'public',
}

export enum DashboardStatus {
  DRAFT = 'draft',
  PUBLISHED = 'published',
  ARCHIVED = 'archived',
}

export enum RefreshInterval {
  MANUAL = 'manual',
  HOURLY = 'hourly',
  DAILY = 'daily',
  WEEKLY = 'weekly',
  MONTHLY = 'monthly',
}

@Entity('bi_dashboards')
@Index(['organizationId', 'ownerId'])
@Index(['organizationId', 'type'])
@Index(['organizationId', 'status'])
@Index(['organizationId', 'isDefault'])
export class Dashboard {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: DashboardType,
    default: DashboardType.OPERATIONAL,
  })
  type: DashboardType;

  @Column({
    type: 'enum',
    enum: DashboardStatus,
    default: DashboardStatus.DRAFT,
  })
  status: DashboardStatus;

  @Column({ name: 'is_default', type: 'boolean', default: false })
  isDefault: boolean;

  @Column({ name: 'is_public', type: 'boolean', default: false })
  isPublic: boolean;

  @Column({ type: 'jsonb', nullable: true })
  layout: {
    columns: number;
    row_height: number;
    widgets: Array<{
      id: string;
      x: number;
      y: number;
      width: number;
      height: number;
      widget_id: string;
      config: Record<string, any>;
    }>;
  };

  @Column({ type: 'jsonb', nullable: true })
  filters: any;

  @Column({ type: 'jsonb', nullable: true })
  parameters: Record<string, any>;

  @Column({ name: 'refresh_schedule', type: 'jsonb', nullable: true })
  refreshSchedule: {
    enabled: boolean;
    frequency: 'manual' | 'hourly' | 'daily' | 'weekly' | 'monthly';
    time?: string;
    timezone?: string;
  };

  @Column({ name: 'owner_id', type: 'uuid', nullable: true })
  @Index()
  ownerId: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'owner_id' })
  owner: User;

  @Column({ name: 'created_by_id', type: 'uuid', nullable: true })
  createdById: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @Column({ type: 'jsonb', nullable: true })
  sharing: {
    users: Array<{ user_id: string; permission: 'view' | 'edit' }>;
    roles: Array<{ role: string; permission: 'view' | 'edit' }>;
    teams: Array<{ team_id: string; permission: 'view' | 'edit' }>;
    public_link?: { enabled: boolean; token: string; expires_at?: Date };
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ name: 'organization_id', type: 'uuid' })
  @Index()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @OneToMany(() => DashboardWidget, (widget) => widget.dashboard)
  widgets: DashboardWidget[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
