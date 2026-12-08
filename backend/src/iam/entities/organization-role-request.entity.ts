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

@Entity('organization_role_requests')
export class OrganizationRoleRequest {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column()
  organization_id: string;

  @Index()
  @Column()
  requester_id: string;

  @Column({ length: 100 })
  requester_name: string;

  @Column({ length: 100 })
  target_user_id: string;

  @Column({ length: 100 })
  target_user_name: string;

  @Column({ length: 50 })
  current_role: string;

  @Column({ length: 50 })
  requested_role: string;

  @Column({ length: 1000, nullable: true })
  justification: string;

  @Column({ length: 50, default: 'pending' })
  status: string;

  @Index()
  @Column({ nullable: true })
  approver_id: string;

  @Column({ nullable: true, length: 50 })
  approver_role: string;

  @Column({ nullable: true })
  approved_by: string;

  @Column({ nullable: true })
  approved_at: Date;

  @Column({ type: 'simple-json', nullable: true, default: '[]' })
  approval_chain: Array<{
    approver_id: string;
    approver_role: string;
    status: 'pending' | 'approved' | 'rejected';
    sequence: number;
  }>;

  @Column({ type: 'simple-json', nullable: true, default: '{}' })
  meta: Record<string, any>;

  @Column({ type: 'boolean', default: true })
  requires_2fa_confirmation: boolean;

  @Column({ nullable: true, length: 500 })
  rejection_reason: string;

  @Column({ nullable: true })
  expires_at: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;
}