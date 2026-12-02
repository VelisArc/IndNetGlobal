import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { CategoryInitiative } from './category-initiative.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum MilestoneStatus {
  NOT_STARTED = 'not_started',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  OVERDUE = 'overdue',
  CANCELLED = 'cancelled',
}

export enum MilestoneType {
  KICKOFF = 'kickoff',
  PLANNING_COMPLETE = 'planning_complete',
  REQUIREMENTS_FINALIZED = 'requirements_finalized',
  RFP_ISSUED = 'rfp_issued',
  BIDS_RECEIVED = 'bids_received',
  EVALUATION_COMPLETE = 'evaluation_complete',
  NEGOTIATION_COMPLETE = 'negotiation_complete',
  CONTRACT_SIGNED = 'contract_signed',
  IMPLEMENTATION_START = 'implementation_start',
  GO_LIVE = 'go_live',
  BENEFITS_REALIZED = 'benefits_realized',
  CLOSURE = 'closure',
  CUSTOM = 'custom',
}

@Entity('category_initiative_milestones')
@Index(['initiativeId', 'status'])
@Index(['organizationId', 'plannedDate'])
export class CategoryInitiativeMilestone {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column({ type: 'uuid' })
  initiativeId: string;

  @ManyToOne(() => CategoryInitiative, (initiative) => initiative.milestones)
  @JoinColumn({ name: 'initiativeId' })
  initiative: CategoryInitiative;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'varchar', length: 50, default: MilestoneType.CUSTOM })
  type: MilestoneType;

  @Column({ type: 'varchar', length: 50, default: MilestoneStatus.NOT_STARTED })
  status: MilestoneStatus;

  @Column({ type: Date, nullable: true })
  plannedDate: Date;

  @Column({ type: Date, nullable: true })
  actualDate: Date;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  progressPercentage: number;

  @Column({ type: 'simple-json', nullable: true })
  gateCriteria: Array<{
    id: string;
    name: string;
    description: string;
    type: string;
    status: string;
    evidence: string[];
    approvedBy: string;
    approvedAt: string;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  deliverables: Array<{
    id: string;
    name: string;
    description: string;
    status: string;
    location: string;
    ownerId: string;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  dependencies: string[];

  @Column({ type: 'simple-json', nullable: true })
  risks: Array<{
    id: string;
    description: string;
    severity: string;
    mitigation: string;
  }>;

  @Column({ type: 'uuid', nullable: true })
  ownerId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'ownerId' })
  owner: User;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'createdById' })
  createdBy: User;
}
