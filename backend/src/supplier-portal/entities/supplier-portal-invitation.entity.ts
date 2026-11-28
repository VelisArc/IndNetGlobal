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
import { SupplierPortalUser } from './supplier-portal-user.entity';
import { Supplier } from '../../srm/entities/supplier.entity';

export enum InvitationStatus {
  PENDING = 'pending',
  ACCEPTED = 'accepted',
  DECLINED = 'declined',
  EXPIRED = 'expired',
  REVOKED = 'revoked',
}

export enum InvitationType {
  NEW_USER = 'new_user',
  ADDITIONAL_ACCESS = 'additional_access',
  ROLE_CHANGE = 'role_change',
}

@Entity('supplier_portal_invitations')
@Index(['organizationId', 'status'])
@Index(['supplierId', 'status'])
@Index(['email', 'status'])
@Index(['token'], { unique: true })
@Index(['expiresAt'])
export class SupplierPortalInvitation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 255 })
  email: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  firstName: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  lastName: string;

  @Column({ type: 'enum', enum: InvitationType, default: InvitationType.NEW_USER })
  type: InvitationType;

  @Column({ type: 'enum', enum: InvitationStatus, default: InvitationStatus.PENDING })
  status: InvitationStatus;

  @Column({ type: 'varchar', length: 500, unique: true })
  token: string;

  @Column({ type: 'enum', enum: ['admin', 'manager', 'user', 'viewer', 'finance', 'operations'], default: 'user' })
  role: string;

  @Column({ type: 'jsonb', nullable: true })
  permissions: {
    modules: string[];
    actions: Record<string, string[]>;
    dataAccess: Record<string, any>;
  };

  @Column({ type: 'text', nullable: true })
  message: string;

  @Column({ type: 'timestamp' })
  expiresAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  acceptedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  declinedAt: Date;

  @Column({ type: 'text', nullable: true })
  declineReason: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    tags?: string[];
    source?: string;
    campaignId?: string;
    customFields?: Record<string, any>;
  };

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Supplier, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'supplier_id' })
  supplier: Supplier;

  @Column({ type: 'uuid', nullable: true })
  supplierId: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'invited_by_id' })
  invitedBy: User;

  @Column({ type: 'uuid' })
  invitedById: string;

  @ManyToOne(() => SupplierPortalUser, (user) => user.sentInvitations, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'invited_user_id' })
  invitedUser: SupplierPortalUser;

  @Column({ type: 'uuid', nullable: true })
  invitedUserId: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}