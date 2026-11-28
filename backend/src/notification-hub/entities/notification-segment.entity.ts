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
import { User } from '../../iam/entities/user.entity';

export enum SegmentType {
  STATIC = 'static',
  DYNAMIC = 'dynamic',
  BEHAVIORAL = 'behavioral',
  IMPORTED = 'imported',
}

export enum SegmentStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  ARCHIVED = 'archived',
  PROCESSING = 'processing',
  ERROR = 'error',
}

@Entity('notification_segments')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'type'])
@Index(['organizationId', 'name'], { unique: true })
export class NotificationSegment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100, unique: true })
  name: string;

  @Column({ type: 'varchar', length: 255 })
  displayName: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: SegmentType,
    default: SegmentType.DYNAMIC,
  })
  type: SegmentType;

  @Column({
    type: 'enum',
    enum: SegmentStatus,
    default: SegmentStatus.DRAFT,
  })
  status: SegmentStatus;

  @Column({ type: 'jsonb', nullable: true })
  criteria: {
    // User attributes
    attributes?: Array<{
      field: string;
      operator: 'eq' | 'neq' | 'contains' | 'not_contains' | 'gt' | 'gte' | 'lt' | 'lte' | 'in' | 'nin' | 'exists' | 'not_exists';
      value: any;
    }>;
    // Behavioral criteria
    behaviors?: Array<{
      event: string;
      operator: 'eq' | 'gt' | 'gte' | 'lt' | 'lte' | 'between';
      value: number;
      timeframe: {
        value: number;
        unit: 'hours' | 'days' | 'weeks' | 'months';
      };
      properties?: Record<string, any>;
    }>;
    // Engagement criteria
    engagement?: {
      channels?: string[];
      minOpenRate?: number;
      minClickRate?: number;
      lastActiveDays?: number;
    };
    // Logic
    logic?: 'AND' | 'OR';
  };

  @Column({ type: 'jsonb', nullable: true })
  preview: {
    sampleUsers: Array<{
      id: string;
      email: string;
      name: string;
    }>;
    estimatedCount: number;
    generatedAt: Date;
  };

  @Column({ type: 'int', default: 0 })
  memberCount: number;

  @Column({ type: 'timestamp', nullable: true })
  lastRefreshedAt: Date;

  @Column({ type: 'jsonb', nullable: true })
  refreshSchedule: {
    enabled: boolean;
    frequency: 'hourly' | 'daily' | 'weekly';
    time?: string;
    timezone: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    tags?: string[];
    category?: string;
    ownerId?: string;
    isSystem?: boolean;
    parentSegmentId?: string;
    customFields?: Record<string, any>;
  };

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @Column({ type: 'uuid' })
  createdById: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'updated_by_id' })
  updatedBy: User;

  @Column({ type: 'uuid', nullable: true })
  updatedById: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}