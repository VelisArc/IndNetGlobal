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

export enum TotpStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  PENDING_VERIFICATION = 'pending_verification',
}

@Entity('totp_devices')
@Index(['organization_id', 'user_id', 'status'])
@Index(['user_id', 'status'])
export class TotpDevice {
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

  @Column({ type: 'varchar', length: 100 })
  device_name: string;

  @Column({ type: 'text' })
  secret_encrypted: string;

  @Column({ type: 'boolean', default: false })
  is_verified: boolean;

  @Column({ type: 'boolean', default: false })
  is_primary: boolean;

  @Column({ type: 'simple-enum', enum: TotpStatus, default: TotpStatus.PENDING_VERIFICATION })
  status: TotpStatus;

  @Column({ type: 'int', default: 0 })
  failed_attempts: number;

  @Column({ type: Date, nullable: true })
  last_used_at: Date;

  @Column({ type: Date, nullable: true })
  verified_at: Date;

  @Column({ type: Date, nullable: true })
  backup_codes_generated_at: Date;

  @Column('simple-json', { nullable: true })
  backup_codes: string[];

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}
