import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { AnalyticsPlatform } from './analytics-platform.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { AnalyticsWidget } from './analytics-widget.entity';

export enum DashboardType {
  OPERATIONAL = 'operational',
  STRATEGIC = 'strategic',
  ANALYTICAL = 'analytical',
  EXECUTIVE = 'executive',
  TACTICAL = 'tactical',
  CUSTOM = 'custom',
}

export enum DashboardStatus {
  DRAFT = 'draft',
  PUBLISHED = 'published',
  ARCHIVED = 'archived',
}

@Entity('analytics_dashboards')
@Index(['platformId', 'status'])
@Index(['organizationId', 'type'])
@Index(['createdById'])
export class AnalyticsDashboard {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  platformId: string;

  @ManyToOne(() => AnalyticsPlatform, (p) => p.dashboards, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'platform_id' })
  platform: AnalyticsPlatform;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'simple-enum',
    enum: DashboardType,
    default: DashboardType.OPERATIONAL,
  })
  type: DashboardType;

  @Column({
    type: 'simple-enum',
    enum: DashboardStatus,
    default: DashboardStatus.DRAFT,
  })
  status: DashboardStatus;

  @Column({ type: 'simple-json', default: '{}' })
  layout: {
    grid: { columns: number; rows: number; gap: number };
    widgets: Array<{
      id: string;
      widgetId: string;
      x: number;
      y: number;
      w: number;
      h: number;
      minW?: number;
      minH?: number;
      static?: boolean;
    }>;
    breakpoints: Record<string, { columns: number; gap: number }>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  configuration: {
    theme: 'light' | 'dark' | 'auto';
    colorPalette: string[];
    fontFamily: string;
    refreshInterval: number;
    autoRefresh: boolean;
    timezone: string;
    locale: string;
    filters: Array<{
      id: string;
      name: string;
      type: string;
      defaultValue: unknown;
      options: Array<{ label: string; value: unknown }>;
      affectsWidgets: string[];
    }>;
    parameters: Array<{ name: string; type: string; defaultValue: unknown; required: boolean }>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  sharing: {
    isPublic: boolean;
    accessLevel: 'view' | 'edit' | 'admin';
    sharedWithUsers: Array<{ userId: string; permission: 'view' | 'edit' | 'admin' }>;
    sharedWithTeams: Array<{ teamId: string; permission: 'view' | 'edit' | 'admin' }>;
    sharedWithRoles: Array<{ role: string; permission: 'view' | 'edit' | 'admin' }>;
    embedToken: string | null;
    embedExpiry: string | null;
    allowExport: boolean;
    allowDownload: boolean;
  };

  @Column({ type: 'simple-json', default: '{}' })
  versioning: {
    currentVersion: string;
    versions: Array<{
      version: string;
      changelog: string;
      createdAt: string;
      createdBy: string;
      isActive: boolean;
      snapshot: Record<string, unknown>;
    }>;
    autoSave: boolean;
    maxVersions: number;
  };

  @Column({ type: 'simple-json', default: '{}' })
  usage: {
    viewCount: number;
    uniqueViewers: number;
    averageSessionDuration: number;
    lastViewedAt: string | null;
    topViewers: Array<{ userId: string; count: number }>;
    exportCount: number;
  };

  @Column({ type: 'simple-json', default: '{}' })
  performance: {
    loadTimeMs: number;
    queryCount: number;
    cacheHitRate: number;
    errorRate: number;
    lastOptimizedAt: string | null;
  };

  @OneToMany(() => AnalyticsWidget, (widget) => widget.dashboard)
  widgets: AnalyticsWidget[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
  @Column({ type: 'simple-json', default: '[]' })
  globalFilters: Array<Record<string, any>>;

  @Column({ type: 'simple-json', default: '[]' })
  parameters: Array<{
    key: string;
    label: string;
    type: string;
    defaultValue: any;
    required: boolean;
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  theme: {
    palette: string;
    accent: string;
    background: string;
    density: 'compact' | 'comfortable' | 'spacious';
    cornerRadius: number;
    fontFamily: string | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  accessControl: {
    isPublic: boolean;
    sharedWith: string[];
    allowedRoles: string[];
    embedEnabled: boolean;
    passwordProtected: boolean;
  };

  @Column({ name: 'updated_by_id', type: 'uuid', nullable: true })
  updatedById: string | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'updated_by_id' })
  updatedBy: User | null;
}
