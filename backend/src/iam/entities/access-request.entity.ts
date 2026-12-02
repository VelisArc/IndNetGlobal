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
import { Organization } from './organization.entity';

export enum AccessRequestStatus {
  PENDING = 'pending',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  EXPIRED = 'expired',
  CANCELLED = 'cancelled',
}

@Entity('access_requests')
export class AccessRequest {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column()
  requested_by: string;

  @Column({ nullable: true })
  requested_by_name: string;

  @Index()
  @Column()
  organization_id: string;

  @Column({ length: 100 })
  subject_type: string;

  @Column()
  subject_id: string;

  @Column({ length: 100 })
  role_assigned: string;

  @Column({ type: 'text', nullable: true })
  justification: string;

  @Column({ length: 50 })
  status: string;

  @Column({ nullable: true })
  approved_by: string;

  @Column({ nullable: true })
  approved_by_name: string;

  @Column({ nullable: true })
  approved_at: Date;

  @Column({ nullable: true })
  expires_at: Date;

  @Column({ length: 50, default: 'jit' })
  grant_type: string;

  @Column({ nullable: true })
  session_id: string;

  @Column({ default: 0 })
  attempt_count: number;

  @Column({ default: false })
  requires_just_in_time: boolean;

  @Column({ nullable: true })
  rejection_reason: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;
}