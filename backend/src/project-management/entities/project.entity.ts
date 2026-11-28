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
import { ProjectTask } from './project-task.entity';
import { ProjectMilestone } from './project-milestone.entity';
import { ProjectResource } from './project-resource.entity';
import { ProjectRisk } from './project-risk.entity';

export enum ProjectType {
  INTERNAL = 'internal',
  CLIENT = 'client',
  RESEARCH = 'research',
  MAINTENANCE = 'maintenance',
  IMPLEMENTATION = 'implementation',
  MIGRATION = 'migration',
  UPGRADE = 'upgrade',
  CUSTOM = 'custom',
}

export enum ProjectStatus {
  INITIATION = 'initiation',
  PLANNING = 'planning',
  ACTIVE = 'active',
  ON_HOLD = 'on_hold',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
  ARCHIVED = 'archived',
}

export enum ProjectPriority {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

export enum ProjectMethodology {
  AGILE = 'agile',
  WATERFALL = 'waterfall',
  HYBRID = 'hybrid',
  KANBAN = 'kanban',
  SCRUM = 'scrum',
  CUSTOM = 'custom',
}

@Entity('projects')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'type'])
@Index(['organizationId', 'projectManagerId'])
@Index(['organizationId', 'name'], { unique: true })
@Index(['startDate', 'endDate'])
export class Project {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50, unique: true })
  projectNumber: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: ProjectType,
    default: ProjectType.INTERNAL,
  })
  type: ProjectType;

  @Column({
    type: 'enum',
    enum: ProjectStatus,
    default: ProjectStatus.INITIATION,
  })
  status: ProjectStatus;

  @Column({
    type: 'enum',
    enum: ProjectPriority,
    default: ProjectPriority.MEDIUM,
  })
  priority: ProjectPriority;

  @Column({
    type: 'enum',
    enum: ProjectMethodology,
    default: ProjectMethodology.AGILE,
  })
  methodology: ProjectMethodology;

  @Column({ type: 'date', nullable: true })
  startDate: Date;

  @Column({ type: 'date', nullable: true })
  endDate: Date;

  @Column({ type: 'date', nullable: true })
  actualStartDate: Date;

  @Column({ type: 'date', nullable: true })
  actualEndDate: Date;

  @Column({ type: 'jsonb', nullable: true })
  budget: {
    total: number;
    currency: string;
    spent: number;
    remaining: number;
    breakdown: Array<{
      category: string;
      planned: number;
      actual: number;
    }>;
  };

  @Column({ type: 'jsonb', nullable: true })
  timeline: {
    phases: Array<{
      id: string;
      name: string;
      startDate: Date;
      endDate: Date;
      status: 'pending' | 'active' | 'completed' | 'delayed';
      milestones: string[];
    }>;
    criticalPath: string[];
    bufferDays: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  team: {
    projectManagerId: string;
    sponsorId?: string;
    stakeholders: Array<{
      userId: string;
      role: string;
      responsibility: string;
      allocationPercentage: number;
    }>;
    members: Array<{
      userId: string;
      role: string;
      allocationPercentage: number;
      startDate: Date;
      endDate?: Date;
    }>;
  };

  @Column({ type: 'jsonb', nullable: true })
  settings: {
    workingDays: number[];
    workingHoursStart: string;
    workingHoursEnd: string;
    timezone: string;
    holidays: Date[];
    autoCalculateProgress: boolean;
    progressMethod: 'manual' | 'task_based' | 'milestone_based' | 'effort_based';
  };

  @Column({ type: 'jsonb', nullable: true })
  kpis: {
    scheduleVariance: number;
    costVariance: number;
    schedulePerformanceIndex: number;
    costPerformanceIndex: number;
    estimateAtCompletion: number;
    estimateToComplete: number;
    varianceAtCompletion: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  health: {
    overall: 'green' | 'yellow' | 'red';
    schedule: 'green' | 'yellow' | 'red';
    budget: 'green' | 'yellow' | 'red';
    scope: 'green' | 'yellow' | 'red';
    quality: 'green' | 'yellow' | 'red';
    risks: 'green' | 'yellow' | 'red';
    lastAssessedAt: Date;
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    tags?: string[];
    category?: string;
    department?: string;
    costCenter?: string;
    clientId?: string;
    contractId?: string;
    parentProjectId?: string;
    relatedProjects?: string[];
    externalReference?: string;
    customFields?: Record<string, any>;
  };

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'project_manager_id' })
  projectManager: User;

  @Column({ type: 'uuid' })
  projectManagerId: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'sponsor_id' })
  sponsor: User;

  @Column({ type: 'uuid', nullable: true })
  sponsorId: string;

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

  @OneToMany(() => ProjectTask, (task) => task.project)
  tasks: ProjectTask[];

  @OneToMany(() => ProjectMilestone, (milestone) => milestone.project)
  milestones: ProjectMilestone[];

  @OneToMany(() => ProjectResource, (resource) => resource.project)
  resources: ProjectResource[];

  @OneToMany(() => ProjectRisk, (risk) => risk.project)
  risks: ProjectRisk[];
}