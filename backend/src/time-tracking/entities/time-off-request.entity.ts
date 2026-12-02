import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export const TimeOffType = {
  VACATION: 'vacation',
  SICK: 'sick',
  PERSONAL: 'personal',
  BEREAVEMENT: 'bereavement',
  JURY_DUTY: 'jury_duty',
  OTHER: 'other',
} as const;
export type TimeOffType = (typeof TimeOffType)[keyof typeof TimeOffType];

export const TimeOffStatus = {
  PENDING: 'pending',
  APPROVED: 'approved',
  REJECTED: 'rejected',
  CANCELLED: 'cancelled',
} as const;
export type TimeOffStatus = (typeof TimeOffStatus)[keyof typeof TimeOffStatus];

@Entity('time_off_requests')
export class TimeOffRequest {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  @Index()
  organizationId!: string;

  @Column({ name: 'user_id', type: 'uuid' })
  @Index()
  userId!: string;

  @Column({ name: 'request_number', unique: true, length: 32 })
  requestNumber!: string;

  @Column({ type: 'enum', enum: ['vacation', 'sick', 'personal', 'bereavement', 'jury_duty', 'other'] })
  type!: TimeOffType;

  @Column({ name: 'start_date', type: Date })
  startDate!: Date;

  @Column({ name: 'end_date', type: Date })
  endDate!: Date;

  @Column({ name: 'total_days', type: 'numeric', precision: 5, scale: 2, default: 0 })
  totalDays!: number;

  @Column('text')
  reason!: string;

  @Column({ type: 'enum', enum: ['pending', 'approved', 'rejected', 'cancelled'], default: 'pending' })
  status!: TimeOffStatus;

  @Column({ name: 'reviewed_by', type: 'uuid', nullable: true })
  reviewedById?: string;

  @Column({ name: 'reviewed_at', type: 'timestamptz', nullable: true })
  reviewedAt?: Date;

  @Column({ name: 'reviewer_comments', type: 'text', nullable: true })
  reviewerComments?: string;

  @Column({ name: 'created_by', type: 'uuid', nullable: true })
  createdById?: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization!: Organization;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'user_id' })
  user!: User;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'reviewed_by' })
  reviewedBy?: User;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  createdBy?: User;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
