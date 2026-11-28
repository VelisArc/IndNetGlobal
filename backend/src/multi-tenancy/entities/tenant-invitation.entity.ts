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
import { Tenant } from './tenant.entity';
import { User } from '../../iam/entities/user.entity';
import { Organization } from '../../iam/entities/organization.entity';

export enum TenantInvitationStatus {
  PENDING = 'pending',
  ACCEPTED = 'accepted',
  DECLINED = 'declined',
  EXPIRED = 'expired',
  REVOKED = 'revoked',
}

export enum TenantInvitationRole {
  ADMIN = 'admin',
  MEMBER = 'member',
  VIEWER = 'viewer',
  DEVELOPER = 'developer',
  BILLING = 'billing',
  CUSTOM = 'custom',
}

@Entity('tenant_invitations')
@Index(['tenant_id', 'email'])
@Index(['tenant_id', 'status'])
@Index(['token'], { unique: true })
@Index(['email', 'status'])
export class TenantInvitation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  tenant_id: string;

  @ManyToOne(() => Tenant)
  @JoinColumn({ name: 'tenant_id' })
  tenant: Tenant;

  @Column()
  organization_id: string; // Inviter's organization

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 255 })
  email: string;

  @Column({ length: 100, nullable: true })
  name: string;

  @Column({
    type: 'enum',
    enum: TenantInvitationRole,
    default: TenantInvitationRole.MEMBER,
  })
  role: TenantInvitationRole;

  @Column({ length: 500 })
  token: string; // Secure random token

  @Column({
    type: 'enum',
    enum: TenantInvitationStatus,
    default: TenantInvitationStatus.PENDING,
  })
  status: TenantInvitationStatus;

  @Column({ nullable: true })
  invited_by: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'invited_by' })
  inviter: User;

  @Column({ nullable: true })
  accepted_by: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'accepted_by' })
  acceptor: User;

  @Column({ nullable: true })
  accepted_at: Date;

  @Column({ nullable: true })
  expires_at: Date;

  @Column({ nullable: true })
  revoked_at: Date;

  @Column({ nullable: true })
  revoked_by: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'revoked_by' })
  revoker: User;

  @Column({ type: 'text', nullable: true })
  revocation_reason: string;

  @Column('simple-json', { nullable: true })
  custom_data: Record<string, any>; // Additional data for invitation (e.g., team assignments, project access)

  @Column('simple-json', { nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}