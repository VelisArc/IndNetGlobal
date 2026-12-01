import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { OrganizationEntity } from '../../iam/entities/organization.entity';
import { ProcessInstance } from './process-instance.entity';

export enum EventLifecycle {
  START = 'start',
  COMPLETE = 'complete',
  ASSIGN = 'assign',
  SUSPEND = 'suspend',
  RESUME = 'resume',
  FAIL = 'fail',
  RETRY = 'retry',
  DELEGATE = 'delegate',
  ESCALATE = 'escalate',
  CANCEL = 'cancel',
}

@Entity('process_events')
@Index(['organizationId', 'instanceId'])
@Index(['organizationId', 'activity'])
@Index(['organizationId', 'timestamp'])
@Index(['organizationId', 'resource'])
@Index(['organizationId', 'lifecycle'])
export class ProcessEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => OrganizationEntity)
  @JoinColumn({ name: 'organization_id' })
  organization: OrganizationEntity;

  @Column({ type: 'uuid' })
  instanceId: string;

  @ManyToOne(() => ProcessInstance)
  @JoinColumn({ name: 'instance_id' })
  instance: ProcessInstance;

  @Column({ type: 'varchar', length: 255 })
  caseId: string;

  @Column({ type: 'varchar', length: 255 })
  activity: string;

  @Column({ type: Date })
  timestamp: Date;

  @Column({ type: 'varchar', length: 20 })
  lifecycle: EventLifecycle;

  @Column({ type: 'varchar', length: 255, nullable: true })
  resource: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  role: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  department: string;

  @Column({ type: 'float', nullable: true })
  cost: number;

  @Column({ type: 'int', nullable: true })
  durationMs: number;

  @Column({ type: 'simple-json', nullable: true })
  attributes: Record<string, any>;

  @Column({ type: 'int', nullable: true })
  sequenceNumber: number;

  @Column({ type: 'uuid', nullable: true })
  previousEventId: string;

  @Column({ type: 'simple-json', nullable: true })
  customFields: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}