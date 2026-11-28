import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { Supplier } from '../../srm/entities/supplier.entity';
import { SupplierPortalSession } from './supplier-portal-session.entity';
import { SupplierPortalInvitation } from './supplier-portal-invitation.entity';

export enum PortalUserStatus {
  PENDING = 'pending',
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  SUSPENDED = 'suspended',
  REVOKED = 'revoked',
}

export enum PortalUserRole {
  ADMIN = 'admin',
  MANAGER = 'manager',
  USER = 'user',
  VIEWER = 'viewer',
  FINANCE = 'finance',
  OPERATIONS = 'operations',
}

@Entity('supplier_portal_users')
@Index(['organizationId', 'status'])
@Index(['supplierId', 'status'])
@Index(['email'], { unique: true })
@Index(['organizationId', 'email'], { unique: true })
export class SupplierPortalUser {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 255 })
  firstName: string;

  @Column({ type: 'varchar', length: 255 })
  lastName: string;

  @Column({ type: 'varchar', length: 255 })
  email: string;

  @Column({ name: 'password_hash', type: 'varchar', length: 255, nullable: true, select: false })
  passwordHash: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  phone: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  title: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  department: string;

  @Column({ type: 'enum', enum: PortalUserStatus, default: PortalUserStatus.PENDING })
  status: PortalUserStatus;

  @Column({ type: 'enum', enum: PortalUserRole, default: PortalUserRole.USER })
  role: PortalUserRole;

  @Column({ type: 'jsonb', nullable: true })
  permissions: {
    modules: string[];
    actions: Record<string, string[]>;
    dataAccess: Record<string, any>;
  };

  @Column({ type: 'jsonb', nullable: true })
  preferences: {
    language?: string;
    timezone?: string;
    dateFormat?: string;
    currency?: string;
    notifications: {
      email: boolean;
      push: boolean;
      sms: boolean;
      inApp: boolean;
      categories: Record<string, boolean>;
    };
    dashboard?: {
      layout?: string;
      widgets?: string[];
    };
  };

  @Column({ type: 'timestamp', nullable: true })
  lastLoginAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  lastActiveAt: Date;

  @Column({ type: 'int', default: 0 })
  loginCount: number;

  @Column({ type: 'timestamp', nullable: true })
  invitedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  activatedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  suspendedAt: Date;

  @Column({ type: 'text', nullable: true })
  suspensionReason: string;

  @Column({ type: 'jsonb', nullable: true, select: false })
  mfa: {
    enabled: boolean;
    type?: 'totp' | 'sms' | 'email';
    secret?: string;
    backupCodes?: string[];
    verifiedAt?: Date;
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    tags?: string[];
    externalId?: string;
    sourceSystem?: string;
    customFields?: Record<string, any>;
  };

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Supplier, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'supplier_id' })
  supplier: Supplier;

  @Column({ type: 'uuid' })
  supplierId: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @Column({ type: 'uuid' })
  createdById: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'updated_by_id' })
  updatedBy: User;

  @Column({ type: 'uuid', nullable: true })
  updatedById: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @OneToMany(() => SupplierPortalSession, (session) => session.user)
  sessions: SupplierPortalSession[];

  @OneToMany(() => SupplierPortalInvitation, (invitation) => invitation.invitedUser)
  sentInvitations: SupplierPortalInvitation[];
}
