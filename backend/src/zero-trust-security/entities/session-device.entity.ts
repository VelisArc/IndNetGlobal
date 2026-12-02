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

export enum SessionStatus {
  ACTIVE = 'active',
  EXPIRED = 'expired',
  REVOKED = 'revoked',
  SUSPICIOUS = 'suspicious',
}

@Entity('session_devices')
@Index(['organization_id', 'user_id', 'status'])
@Index(['user_id', 'status'])
@Index(['session_token_hash'])
export class SessionDevice {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid' })
  user_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ type: 'varchar', length: 255 })
  session_token_hash: string;

  @Column({ type: 'varchar', length: 255 })
  device_name: string;

  @Column({ type: 'varchar', length: 100 })
  device_type: string;

  @Column({ type: 'varchar', length: 100 })
  os: string;

  @Column({ type: 'varchar', length: 100 })
  browser: string;

  @Column({ type: 'varchar', length: 45 })
  ip_address: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  city: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  country: string;

  @Column({ type: 'text', nullable: true })
  user_agent: string;

  @Column({ type: 'simple-enum', enum: SessionStatus, default: SessionStatus.ACTIVE })
  status: SessionStatus;

  @Column({ type: 'boolean', default: false })
  is_trusted: boolean;

  @Column({ type: 'boolean', default: false })
  is_current: boolean;

  @Column({ type: Date })
  last_activity_at: Date;

  @Column({ type: Date })
  expires_at: Date;

  @Column({ type: Date, nullable: true })
  revoked_at: Date;

  @Column({ type: 'text', nullable: true })
  revoked_reason: string;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}
