import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

@Entity('auth_sso_providers')
@Index(['organization_id'])
export class SsoProviderEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column()
  type: string;

  @Column()
  name: string;

  @Column({ default: true })
  enabled: boolean;

  @Column({ type: 'simple-json', nullable: true })
  config: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  domain_whitelist: string[];

  @Column({ default: 'user' })
  default_role: string;

  @Column({ default: true })
  auto_provision: boolean;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('auth_user_devices')
@Index(['user_id'])
@Index(['fingerprint'])
export class UserDeviceEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  user_id: string;

  @Column()
  device_name: string;

  @Column()
  device_type: string;

  @Column()
  os: string;

  @Column()
  browser: string;

  @Column()
  ip_address: string;

  @Column()
  last_used_at: Date;

  @Column({ default: false })
  is_trusted: boolean;

  @Column()
  fingerprint: string;

  @Column({ type: 'simple-json', nullable: true })
  location: { country?: string; city?: string };

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('auth_backup_codes')
@Index(['user_id'])
export class BackupCodeEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  user_id: string;

  @Column()
  code: string;

  @CreateDateColumn()
  created_at: Date;
}

@Entity('auth_suspicious_activities')
@Index(['user_id'])
export class SuspiciousActivityEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  type: string;

  @Column()
  severity: string;

  @Column()
  user_id: string;

  @Column()
  detected_at: Date;

  @Column({ type: 'simple-json', nullable: true })
  details: Record<string, any>;
}

@Entity('auth_recent_login_attempts')
@Index(['user_id'])
export class RecentLoginAttemptEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  user_id: string;

  @Column()
  success: boolean;

  @Column()
  timestamp: Date;

  @Column()
  ip: string;

  @Column({ nullable: true, type: 'text' })
  user_agent: string | null;
}
