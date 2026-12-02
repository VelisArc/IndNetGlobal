import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum DunningLevel {
  L1 = 'l1_reminder',
  L2 = 'l2_follow_up',
  L3 = 'l3_final_notice',
  L4 = 'l4_legal_action',
}

export enum DunningStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
}

@Entity('dunning_rules')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'dunning_level'])
export class DunningRule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'simple-enum', enum: DunningLevel })
  dunning_level: DunningLevel;

  @Column({ type: 'varchar', length: 100 })
  level_name: string;

  @Column({ type: 'int' })
  days_overdue_from: number;

  @Column({ type: 'int' })
  days_overdue_to: number;

  @Column({ type: 'int' })
  reminder_interval_days: number;

  @Column({ type: 'int', default: 3 })
  max_reminders: number;

  @Column({ type: 'varchar', length: 200 })
  email_subject_template: string;

  @Column({ type: 'text' })
  email_body_template: string;

  @Column({ type: 'boolean', default: true })
  send_email: boolean;

  @Column({ type: 'boolean', default: false })
  send_sms: boolean;

  @Column({ type: 'boolean', default: false })
  escalate_to_collection: boolean;

  @Column({ type: 'simple-enum', enum: DunningStatus, default: DunningStatus.ACTIVE })
  status: DunningStatus;

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}
