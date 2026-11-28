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
import { SupplierPortalUser } from './supplier-portal-user.entity';

export enum SessionStatus {
  ACTIVE = 'active',
  EXPIRED = 'expired',
  REVOKED = 'revoked',
  LOGGED_OUT = 'logged_out',
}

@Entity('supplier_portal_sessions')
@Index(['userId', 'status'])
@Index(['token'], { unique: true })
@Index(['refreshToken'], { unique: true })
@Index(['expiresAt'])
export class SupplierPortalSession {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 500 })
  token: string;

  @Column({ type: 'varchar', length: 500 })
  refreshToken: string;

  @Column({ type: 'enum', enum: SessionStatus, default: SessionStatus.ACTIVE })
  status: SessionStatus;

  @Column({ type: 'varchar', length: 255, nullable: true })
  ipAddress: string;

  @Column({ type: 'text', nullable: true })
  userAgent: string;

  @Column({ type: 'jsonb', nullable: true })
  deviceInfo: {
    type?: 'desktop' | 'mobile' | 'tablet';
    os?: string;
    browser?: string;
    deviceId?: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  geolocation: {
    country?: string;
    region?: string;
    city?: string;
    lat?: number;
    lng?: number;
  };

  @Column({ type: 'timestamp' })
  expiresAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  lastActivityAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  revokedAt: Date;

  @Column({ type: 'text', nullable: true })
  revokedReason: string;

  @ManyToOne(() => SupplierPortalUser, (user) => user.sessions, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: SupplierPortalUser;

  @Column({ type: 'uuid' })
  userId: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}