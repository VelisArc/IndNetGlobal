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

export enum MilestoneType {
  PHASE_GATE = 'phase_gate',
  DELIVERABLE = 'deliverable',
  REVIEW = 'review',
  APPROVAL = 'approval',
  RELEASE = 'release',
  GO_LIVE = 'go_live',
  PAYMENT = 'payment',
  CONTRACTUAL = 'contractual',
  CUSTOM = 'custom',
}

export enum MilestoneStatus {
  PENDING = 'pending',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  DELAYED = 'delayed',
  AT_RISK = 'at_risk',
  CANCELLED = 'cancelled',
}

@Entity('project_milestones')
@Index(['organizationId', 'status'])
@Index(['projectId', 'status'])
@Index(['dueDate', 'status'])
export class ProjectMilestone {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  milestoneNumber: string;

  @Column({ type: 'enum', enum: MilestoneType })
  type: MilestoneType;

  @Column({ type: 'enum', enum: MilestoneStatus, default: MilestoneStatus.PENDING })
  status: MilestoneStatus;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'date' })
  dueDate: Date;

  @Column({ type: 'date', nullable: true })
  actualDate: Date;

  @Column({ type: 'jsonb', nullable: true })
  criteria: Array<{
    id: string;
    description: string;
    required: boolean;
    met: boolean;
    evidence?: string;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  deliverables: Array<{
    id: string;
    name: string;
    description: string;
    type: 'document' | 'software' | 'report' | 'meeting' | 'approval' | 'other';
    status: 'pending' | 'in_progress' | 'completed' | 'rejected';
    url?: string;
    responsibleId?: string;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  approvals: Array<{
    id: string;
    name: string;
    approverId: string;
    status: 'pending' | 'approved' | 'rejected';
    approvedAt?: Date;
    comments?: string;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  dependencies: Array<{
    milestoneId: string;
    type: 'predecessor' | 'successor' | 'related';
    lagDays?: number;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  riskAssessment: {
    probability: 'low' | 'medium' | 'high';
    impact: 'low' | 'medium' | 'high';
    mitigation?: string;
    contingency?: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    tags?: string[];
    category?: string;
    externalReference?: string;
    customFields?: Record<string, any>;
  };

  @ManyToOne(() => Project, (project) => project.milestones, { onDelete: 'CASCADE' })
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
  @JoinColumn({ name: 'owner_id' })
  owner: User;

  @Column({ type: 'uuid' })
  ownerId: string;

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