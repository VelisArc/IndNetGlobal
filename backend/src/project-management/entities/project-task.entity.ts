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
import { Project } from './project.entity';
import { ProjectTimeEntry } from './project-time-entry.entity';

export enum TaskType {
  TASK = 'task',
  SUBTASK = 'subtask',
  MILESTONE = 'milestone',
  BUG = 'bug',
  FEATURE = 'feature',
  EPIC = 'epic',
  STORY = 'story',
  SPIKE = 'spike',
  MEETING = 'meeting',
  REVIEW = 'review',
  TESTING = 'testing',
  DOCUMENTATION = 'documentation',
  DEPLOYMENT = 'deployment',
  CUSTOM = 'custom',
}

export enum TaskStatus {
  BACKLOG = 'backlog',
  TODO = 'todo',
  IN_PROGRESS = 'in_progress',
  IN_REVIEW = 'in_review',
  TESTING = 'testing',
  DONE = 'done',
  BLOCKED = 'blocked',
  CANCELLED = 'cancelled',
  ON_HOLD = 'on_hold',
}

export enum TaskPriority {
  LOWEST = 'lowest',
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  HIGHEST = 'highest',
  CRITICAL = 'critical',
}

@Entity('project_tasks')
@Index(['organizationId', 'status'])
@Index(['projectId', 'status'])
@Index(['assigneeId', 'status'])
@Index(['parentTaskId'])
@Index(['sprintId'])
@Index(['startDate', 'dueDate'])
export class ProjectTask {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  taskNumber: string;

  @Column({ type: 'enum', enum: TaskType, default: TaskType.TASK })
  type: TaskType;

  @Column({ type: 'enum', enum: TaskStatus, default: TaskStatus.BACKLOG })
  status: TaskStatus;

  @Column({ type: 'enum', enum: TaskPriority, default: TaskPriority.MEDIUM })
  priority: TaskPriority;

  @Column({ type: 'varchar', length: 255 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'jsonb', nullable: true })
  acceptanceCriteria: Array<{
    id: string;
    description: string;
    met: boolean;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  definitionOfDone: string[];

  @Column({ type: 'uuid', nullable: true })
  parentTaskId: string;

  @ManyToOne(() => ProjectTask, (task) => task.subtasks, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'parent_task_id' })
  parentTask: ProjectTask;

  @OneToMany(() => ProjectTask, (task) => task.parentTask)
  subtasks: ProjectTask[];

  @OneToMany(() => ProjectTimeEntry, (entry) => entry.task)
  time_entries: ProjectTimeEntry[];

  @Column({ type: 'uuid', nullable: true })
  sprintId: string;

  @Column({ type: 'int', nullable: true })
  storyPoints: number;

  @Column({ type: 'int', nullable: true })
  estimatedHours: number;

  @Column({ type: 'int', nullable: true })
  loggedHours: number;

  @Column({ type: 'int', nullable: true })
  remainingHours: number;

  @Column({ type: 'date', nullable: true })
  startDate: Date;

  @Column({ type: 'date', nullable: true })
  dueDate: Date;

  @Column({ type: 'date', nullable: true })
  actualStartDate: Date;

  @Column({ type: 'date', nullable: true })
  actualEndDate: Date;

  @Column({ type: 'jsonb', nullable: true })
  dependencies: Array<{
    taskId: string;
    type: 'blocks' | 'is_blocked_by' | 'relates_to' | 'duplicates' | 'clones';
    lagDays?: number;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  labels: string[];

  @Column({ type: 'jsonb', nullable: true })
  components: string[];

  @Column({ type: 'jsonb', nullable: true })
  fixVersions: string[];

  @Column({ type: 'jsonb', nullable: true })
  affectsVersions: string[];

  @Column({ type: 'jsonb', nullable: true })
  timeTracking: {
    originalEstimate: number;
    remainingEstimate: number;
    timeSpent: number;
    worklogs: Array<{
      userId: string;
      startedAt: Date;
      durationMinutes: number;
      description: string;
    }>;
  };

  @Column({ type: 'jsonb', nullable: true })
  progress: {
    percentage: number;
    method: 'manual' | 'subtask_based' | 'time_based' | 'acceptance_criteria_based';
    lastUpdatedAt: Date;
    updatedById: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  customFields: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    tags?: string[];
    externalReference?: string;
    sourceSystem?: string;
    customFields?: Record<string, any>;
    comments?: Array<{ userId: string; userName?: string; comment: string; createdAt: Date }>;
  };

  @ManyToOne(() => Project, (project) => project.tasks, { onDelete: 'CASCADE' })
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
  @JoinColumn({ name: 'assignee_id' })
  assignee: User;

  @Column({ type: 'uuid', nullable: true })
  assigneeId: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'reporter_id' })
  reporter: User;

  @Column({ type: 'uuid' })
  reporterId: string;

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
