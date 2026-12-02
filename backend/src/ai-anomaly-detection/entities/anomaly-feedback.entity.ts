import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';

export enum FeedbackType {
  FALSE_POSITIVE = 'false_positive',
  FALSE_NEGATIVE = 'false_negative',
  TRUE_POSITIVE = 'true_positive',
  TRUE_NEGATIVE = 'true_negative',
}

@Entity('anomaly_feedback')
@Index(['organization_id', 'anomaly_id'])
@Index(['organization_id', 'feedback_type'])
export class AnomalyFeedback {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  anomaly_id: string;

  @Column({ type: 'simple-enum', enum: FeedbackType })
  feedback_type: FeedbackType;

  @Column({ type: 'text', nullable: true })
  comment: string;

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @CreateDateColumn({ type: Date })
  created_at: Date;
}
