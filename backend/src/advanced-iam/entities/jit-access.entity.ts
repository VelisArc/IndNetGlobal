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

@Entity('advanced_iam_jit_access_requests')
export class JustInTimeAccessRequest {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 100 })
  @Index()
  organization_id: string;

  @Column({ length: 100 })
  @Index()
  requester_id: string;

  @Column({ length: 100 })
  target_user_id: string;

  @Column({ length: 255 })
  resource_type: string;

  @Column({ length: 100, nullable: true })
  role_assigned: string | null;

  @Column({ nullable: true })
  resource_id: string;

  @Column({ type: 'simple-json' })
  requested_permissions: string[];

  @Column({ type: 'enum', enum: ['temporary', 'elevated', 'break_glass'], default: 'temporary' })
  access_type: string;

  @Column({ nullable: true })
  reason: string;

  @Column({ nullable: true })
  justification: string;

  @Column({ nullable: true })
  business_justification: string;

  @Column({ nullable: true })
  urgency: 'low' | 'medium' | 'high' | 'critical';

  @Column({ nullable: true })
  pre_approval_required: boolean;

  @Column({ nullable: true })
  approval_threshold: number;

  @Column({ type: 'enum', enum: ['pending', 'approved', 'denied', 'expired', 'revoked'], default: 'pending' })
  status: string;

  @Column({ nullable: true })
  approved_by: string;

  @Column({ nullable: true })
  approved_at: Date;

  @Column({ nullable: true })
  approval_notes: string;

  @Column({ nullable: true })
  granted_at: Date;

  @Column({ nullable: true })
  expires_at: Date;

  @Column({ default: 0 })
  auto_revoke_after_minutes: number;

  @Column({ nullable: true })
  extension_count: number;

  @Column({ type: 'simple-json', nullable: true })
  constraints: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  audit_metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'requester_id' })
  requester: User;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'target_user_id' })
  target_user: User;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'approved_by' })
  approver: User;
}

@Entity('advanced_iam_role_hierarchies')
export class RoleHierarchy {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 100 })
  @Index()
  organization_id: string;

  @Column({ length: 255 })
  parent_role: string;

  @Column({ length: 255 })
  child_role: string;

  @Column({ default: 0 })
  inheritance_depth: number;

  @Column({ type: 'simple-json', nullable: true })
  inherited_permissions: string[];

  @Column({ default: true })
  is_active: boolean;

  @Column({ nullable: true })
  notes: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;
}
