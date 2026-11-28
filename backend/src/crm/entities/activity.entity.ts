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
import { Lead } from './lead.entity';
import { Opportunity } from './opportunity.entity';
import { Contact } from './contact.entity';
import { Account } from './account.entity';

export enum ActivityType {
  CALL = 'call',
  EMAIL = 'email',
  MEETING = 'meeting',
  TASK = 'task',
  NOTE = 'note',
  EVENT = 'event',
  SMS = 'sms',
  SOCIAL = 'social',
  DEMO = 'demo',
  PROPOSAL = 'proposal',
  FOLLOW_UP = 'follow_up',
  OTHER = 'other',
}

export enum ActivityStatus {
  PLANNED = 'planned',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
  DEFERRED = 'deferred',
}

export enum ActivityPriority {
  LOW = 'low',
  NORMAL = 'normal',
  HIGH = 'high',
  URGENT = 'urgent',
}

export enum ActivityDirection {
  INBOUND = 'inbound',
  OUTBOUND = 'outbound',
}

@Entity('activities')
@Index(['organization_id', 'type'])
@Index(['organization_id', 'status'])
@Index(['organization_id', 'assigned_to_id'])
@Index(['organization_id', 'due_date'])
@Index(['organization_id', 'lead_id'])
@Index(['organization_id', 'opportunity_id'])
@Index(['organization_id', 'contact_id'])
@Index(['organization_id', 'account_id'])
export class Activity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  @Index()
  activity_number: string;

  @Column({ type: 'varchar', length: 255 })
  subject: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: ActivityType,
    default: ActivityType.TASK,
  })
  type: ActivityType;

  @Column({
    type: 'enum',
    enum: ActivityStatus,
    default: ActivityStatus.PLANNED,
  })
  status: ActivityStatus;

  @Column({
    type: 'enum',
    enum: ActivityPriority,
    default: ActivityPriority.NORMAL,
  })
  priority: ActivityPriority;

  @Column({
    type: 'enum',
    enum: ActivityDirection,
    nullable: true,
  })
  direction: ActivityDirection;

  @Column({ type: 'timestamp', nullable: true })
  @Index()
  due_date: Date;

  @Column({ type: 'timestamp', nullable: true })
  start_date: Date;

  @Column({ type: 'timestamp', nullable: true })
  end_date: Date;

  @Column({ type: 'int', nullable: true })
  duration_minutes: number;

  @Column({ type: 'varchar', length: 255, nullable: true })
  location: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  meeting_url: string;

  @Column({ type: 'jsonb', nullable: true })
  attendees: Array<{
    user_id: string;
    name: string;
    email: string;
    status: 'pending' | 'accepted' | 'declined' | 'tentative';
  }>;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  lead_id: string;

  @ManyToOne(() => Lead, (lead) => lead.activities, { nullable: true })
  @JoinColumn({ name: 'lead_id' })
  lead: Lead;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  opportunity_id: string;

  @ManyToOne(() => Opportunity, (opp) => opp.activities, { nullable: true })
  @JoinColumn({ name: 'opportunity_id' })
  opportunity: Opportunity;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  contact_id: string;

  @ManyToOne(() => Contact, (contact) => contact.activities, { nullable: true })
  @JoinColumn({ name: 'contact_id' })
  contact: Contact;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  account_id: string;

  @ManyToOne(() => Account, (account) => account.activities, { nullable: true })
  @JoinColumn({ name: 'account_id' })
  account: Account;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  assigned_to_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'assigned_to_id' })
  assigned_to: User;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @Column({ type: 'uuid', nullable: true })
  completed_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'completed_by_id' })
  completed_by: User;

  @Column({ type: 'timestamp', nullable: true })
  completed_at: Date;

  @Column({ type: 'text', nullable: true })
  outcome: string;

  @Column({ type: 'text', nullable: true })
  notes: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  // Computed properties
  get is_overdue(): boolean {
    if (!this.due_date || this.status === ActivityStatus.COMPLETED || this.status === ActivityStatus.CANCELLED) {
      return false;
    }
    return new Date(this.due_date) < new Date();
  }

  get is_completed(): boolean {
    return this.status === ActivityStatus.COMPLETED;
  }
}