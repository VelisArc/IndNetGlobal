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
import { Incident } from './incident.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum ActionItemType {
  PREVENTIVE = 'preventive',
  CORRECTIVE = 'corrective',
  DETECTIVE = 'detective',
  PROCESS_IMPROVEMENT = 'process_improvement',
  DOCUMENTATION = 'documentation',
  TRAINING = 'training',
  TOOLING = 'tooling',
  MONITORING = 'monitoring',
  CUSTOM = 'custom',
}

export enum ActionItemStatus {
  OPEN = 'open',
  ASSIGNED = 'assigned',
  IN_PROGRESS = 'in_progress',
  BLOCKED = 'blocked',
  IN_REVIEW = 'in_review',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
}

@Entity('incident_action_items')
@Index(['incidentId', 'status'])
@Index(['assigneeId', 'status'])
@Index(['organizationId', 'dueDate'])
export class IncidentActionItem {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  incidentId: string;

  @ManyToOne(() => Incident, (i) => i.actionItems, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'incident_id' })
  incident: Incident;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 255 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'simple-enum', enum: ActionItemType, default: ActionItemType.CORRECTIVE })
  type: ActionItemType;

  @Column({ type: 'simple-enum', enum: ActionItemStatus, default: ActionItemStatus.OPEN })
  status: ActionItemStatus;

  @Column({ type: 'uuid', nullable: true })
  assigneeId: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'assignee_id' })
  assignee: User;

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @Column({ type: 'int', default: 0 })
  priority: number;

  @Column({ type: Date, nullable: true })
  dueDate: Date;

  @Column({ type: Date, nullable: true })
  completedAt: Date;

  @Column({ type: 'simple-json', default: '{}' })
  successCriteria: {
    criteria: string[];
    measurableTargets: Array<{ metric: string; target: number; unit: string }>;
    verificationMethod: string | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  evidence: Array<{
    type: 'link' | 'document' | 'screenshot' | 'deployment' | 'test';
    title: string;
    url: string;
    addedAt: string;
    addedBy: string;
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  dependencies: {
    blockedBy: string[];
    blocks: string[];
  };

  @Column({ type: 'simple-json', default: '{}' })
  tracking: {
    externalSystem: string | null;
    externalId: string | null;
    externalUrl: string | null;
    lastSyncedAt: string | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  notifications: {
    onAssigned: boolean;
    onDue: boolean;
    onOverdue: boolean;
    onCompleted: boolean;
    channels: string[];
  };

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, unknown>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}