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
import { Project } from './project.entity';

export enum ResourceType {
  HUMAN = 'human',
  EQUIPMENT = 'equipment',
  MATERIAL = 'material',
  FACILITY = 'facility',
  SOFTWARE = 'software',
  BUDGET = 'budget',
  EXTERNAL = 'external',
}

export enum ResourceStatus {
  PLANNED = 'planned',
  ALLOCATED = 'allocated',
  ACTIVE = 'active',
  RELEASED = 'released',
  UNAVAILABLE = 'unavailable',
}

export enum AllocationType {
  FULL_TIME = 'full_time',
  PART_TIME = 'part_time',
  HOURLY = 'hourly',
  FIXED = 'fixed',
  PERCENTAGE = 'percentage',
}

@Entity('project_resources')
@Index(['organizationId', 'status'])
@Index(['projectId', 'status'])
@Index(['userId', 'status'])
@Index(['type', 'status'])
@Index(['startDate', 'endDate'])
export class ProjectResource {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: ResourceType,
    default: ResourceType.HUMAN,
  })
  type: ResourceType;

  @Column({
    type: 'enum',
    enum: ResourceStatus,
    default: ResourceStatus.PLANNED,
  })
  status: ResourceStatus;

  @Column({
    type: 'enum',
    enum: AllocationType,
    default: AllocationType.PERCENTAGE,
  })
  allocationType: AllocationType;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 100 })
  allocationPercentage: number;

  @Column({ type: 'int', nullable: true })
  allocatedHours: number;

  @Column({ type: 'int', nullable: true })
  usedHours: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  costPerUnit: number;

  @Column({ type: 'varchar', length: 3, nullable: true })
  costCurrency: string;

  @Column({ type: 'decimal', precision: 12, scale: 2, nullable: true })
  totalCost: number;

  @Column({ type: 'date', nullable: true })
  startDate: Date;

  @Column({ type: 'date', nullable: true })
  endDate: Date;

  @Column({ type: 'jsonb', nullable: true })
  schedule: Array<{
    date: Date;
    hours: number;
    percentage: number;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  skills: string[];

  @Column({ type: 'jsonb', nullable: true })
  roles: string[];

  @Column({ type: 'jsonb', nullable: true })
  availability: {
    timezone: string;
    workingDays: number[];
    workingHoursStart: string;
    workingHoursEnd: string;
    exceptions: Array<{
      date: Date;
      type: 'unavailable' | 'reduced' | 'extra';
      hours?: number;
      reason?: string;
    }>;
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    tags?: string[];
    category?: string;
    vendorId?: string;
    contractId?: string;
    externalReference?: string;
    customFields?: Record<string, any>;
  };

  @ManyToOne(() => Project, (project) => project.resources, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'project_id' })
  project: Project;

  @Column({ type: 'uuid' })
  projectId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ type: 'uuid', nullable: true })
  userId: string;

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