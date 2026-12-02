import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export type MfaMethod = 'totp' | 'sms' | 'email';
export type MfaStatus = 'disabled' | 'pending' | 'enabled';

@Entity('mfa_settings')
@Index('UQ_mfa_org_user', ['organization_id', 'user_id'], { unique: true })
export class MfaSetting {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ length: 36 }) organization_id: string;
  @Column({ length: 36 }) user_id: string;
  @Column({ type: 'varchar', length: 20 }) method: MfaMethod;
  @Column({ type: 'varchar', length: 20, default: 'disabled' }) status: MfaStatus;
  @Column({ nullable: true }) secret: string | null;
  @Column({ length: 20, nullable: true }) phone: string | null;
  @Column({ length: 255, nullable: true }) email: string | null;
  @Column({ type: 'simple-json', default: '[]' }) recovery_codes: string[];
  @Column({ nullable: true }) verified_at: Date | null;
  @Column({ nullable: true }) last_used_at: Date | null;
  @CreateDateColumn() created_at: Date;
  @UpdateDateColumn() updated_at: Date;
}

export type TrustLevel = 'trusted' | 'recognized' | 'untrusted';

@Entity('trusted_devices')
@Index('UQ_trusted_device_fingerprint', ['device_fingerprint'], { unique: true })
@Index('IDX_trusted_device_org_user', ['organization_id', 'user_id'])
export class TrustedDevice {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ length: 36 }) organization_id: string;
  @Column({ length: 36 }) user_id: string;
  @Column({ length: 128 }) device_fingerprint: string;
  @Column({ length: 200, nullable: true }) device_name: string | null;
  @Column({ length: 100, nullable: true }) ip_address: string | null;
  @Column({ nullable: true }) user_agent: string | null;
  @Column({ type: 'varchar', length: 20, default: 'trusted' }) trust_level: TrustLevel;
  @Column({ nullable: true }) last_seen_at: Date | null;
  @Column({ nullable: true }) expires_at: Date | null;
  @Column({ default: true }) is_active: boolean;
  @CreateDateColumn() created_at: Date;
  @UpdateDateColumn() updated_at: Date;
}

export const SECURITY_EVENT_SEVERITIES = ['low', 'medium', 'high', 'critical'] as const;
export type SecurityEventSeverity = (typeof SECURITY_EVENT_SEVERITIES)[number];

@Entity('security_events')
@Index('IDX_security_event_org_type', ['organization_id', 'event_type'])
@Index('IDX_security_event_org_created', ['organization_id', 'created_at'])
@Index('IDX_security_event_user_created', ['user_id', 'created_at'])
export class SecurityEvent {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ length: 36 }) organization_id: string;
  @Column({ length: 36, nullable: true }) user_id: string | null;
  @Column({ length: 80 }) event_type: string;
  @Column({ type: 'varchar', length: 40 }) severity: SecurityEventSeverity;
  @Column('text') description: string;
  @Column({ type: 'simple-json', default: '{}' }) metadata: Record<string, any>;
  @Column({ length: 100, nullable: true }) ip_address: string | null;
  @Column({ nullable: true }) user_agent: string | null;
  @Column({ default: false }) is_resolved: boolean;
  @Column({ length: 36, nullable: true }) resolved_by: string | null;
  @Column({ nullable: true }) resolved_at: Date | null;
  @CreateDateColumn() created_at: Date;
}

export type ApiSessionStatus = 'active' | 'expired' | 'revoked';

@Entity('api_sessions')
@Index('UQ_api_session_token', ['session_token'], { unique: true })
@Index('IDX_api_session_org_user', ['organization_id', 'user_id'])
@Index('IDX_api_session_expires', ['expires_at'])
export class ApiSession {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ length: 36 }) organization_id: string;
  @Column({ length: 36 }) user_id: string;
  @Column({ length: 255 }) session_token: string;
  @Column({ type: 'varchar', length: 20, default: 'active' }) status: ApiSessionStatus;
  @Column({ length: 100, nullable: true }) ip_address: string | null;
  @Column({ nullable: true }) user_agent: string | null;
  @Column({ length: 128, nullable: true }) device_fingerprint: string | null;
  @Column() expires_at: Date;
  @Column({ nullable: true }) last_activity_at: Date | null;
  @Column({ default: false }) mfa_verified: boolean;
  @CreateDateColumn() created_at: Date;
  @UpdateDateColumn() updated_at: Date;
}
