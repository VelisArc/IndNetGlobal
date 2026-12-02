import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Incident } from './incident.entity';
import { User } from '../../iam/entities/user.entity';

export enum TimelineEventType {
  CREATED = 'created',
  ACKNOWLEDGED = 'acknowledged',
  SEVERITY_CHANGED = 'severity_changed',
  STATUS_CHANGED = 'status_changed',
  RESPONDER_JOINED = 'responder_joined',
  RESPONDER_LEFT = 'responder_left',
  ASSIGNED = 'assigned',
  ESCALATED = 'escalated',
  INVESTIGATION_STARTED = 'investigation_started',
  ROOT_CAUSE_IDENTIFIED = 'root_cause_identified',
  MITIGATION_STARTED = 'mitigation_started',
  MITIGATION_COMPLETED = 'mitigation_completed',
  VERIFICATION_STARTED = 'verification_started',
  RESOLVED = 'resolved',
  REOPENED = 'reopened',
  POST_MORTEM_STARTED = 'post_mortem_started',
  POST_MORTEM_PUBLISHED = 'post_mortem_published',
  COMMUNICATION_SENT = 'communication_sent',
  NOTE_ADDED = 'note_added',
  EVIDENCE_ADDED = 'evidence_added',
  CUSTOM = 'custom',
}

@Entity('incident_timeline_events')
@Index(['incidentId', 'createdAt'])
@Index(['incidentId', 'eventType'])
export class IncidentTimelineEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  incidentId: string;

  @ManyToOne(() => Incident, (i) => i.timelineEvents, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'incident_id' })
  incident: Incident;

  @Column({ type: 'simple-enum', enum: TimelineEventType, default: TimelineEventType.CREATED })
  eventType: TimelineEventType;

  @Column({ length: 255 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'uuid', nullable: true })
  actorId: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'actor_id' })
  actor: User;

  @Column({ length: 255, nullable: true })
  actorName: string;

  @Column({ type: 'simple-json', default: '{}' })
  details: {
    previousValue: unknown;
    newValue: unknown;
    changedFields: string[];
    attachments: Array<{ name: string; url: string; type: string }>;
    links: Array<{ title: string; url: string }>;
    custom: Record<string, unknown>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, unknown>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}