import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { ProcessInstanceEntity } from './process-instance.entity';

export enum EventType {
  ACTIVITY_START = 'activity_start',
  ACTIVITY_END = 'activity_end',
  ACTIVITY_COMPLETE = 'activity_complete',
  DECISION = 'decision',
  WAIT = 'wait',
  ESCALATION = 'escalation',
  REWORK = 'rework',
  AUTOMATION_TRIGGER = 'automation_trigger',
  MANUAL_INTERVENTION = 'manual_intervention',
  SYSTEM_EVENT = 'system_event',
  ERROR = 'error',
}

export interface EventPayload {
  activityId?: string;
  activityName?: string;
  resource?: string;
  role?: string;
  department?: string;
  system?: string;
  duration?: number;
  waitingTime?: number;
  decisionOutcome?: string;
  decisionRule?: string;
  errorCode?: string;
  errorMessage?: string;
  previousActivityId?: string;
  nextActivityId?: string;
  customData?: Record<string, any>;
}

@Entity('process_events')
@Index(['processInstanceId', 'timestamp'])
@Index(['processInstanceId', 'activityId'])
@Index(['activityId', 'timestamp'])
@Index(['eventType'])
export class ProcessEventEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'process_model_id' })
  processModelId: string;

  @Column({ name: 'process_instance_id' })
  processInstanceId: string;

  @Column({ name: 'case_id' })
  caseId: string;

  @Column({ name: 'event_type', type: 'enum', enum: EventType })
  eventType: EventType;

  @Column({ name: 'activity_id', nullable: true })
  activityId: string;

  @Column({ name: 'activity_name', nullable: true })
  activityName: string;

  @Column({ type: 'jsonb', nullable: true })
  payload: EventPayload;

  @Column({ type: 'timestamptz' })
  timestamp: Date;

  @Column({ name: 'sequence_number' })
  sequenceNumber: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @ManyToOne(() => ProcessInstanceEntity, (instance) => instance.events)
  @JoinColumn({ name: 'process_instance_id' })
  processInstance: ProcessInstanceEntity;
}
