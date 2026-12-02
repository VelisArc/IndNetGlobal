import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  OneToOne,
  JoinColumn,
} from 'typeorm';
import { Organization } from './organization.entity';

@Entity('organization_security_settings')
export class OrganizationSecuritySetting {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ unique: true })
  organization_id: string;

  // Session Security
  @Column({ default: 8 })
  max_session_duration_hours: number;

  @Column({ default: 3 })
  max_concurrent_sessions: number;

  @Column({ default: false })
  enforce_centralized_auth: boolean;

  @Column({ default: true })
  allow_personal_devices: boolean;

  // Password Policy
  @Column({ default: 12 })
  min_password_length: number;

  @Column({ default: true })
  require_uppercase: boolean;

  @Column({ default: true })
  require_lowercase: boolean;

  @Column({ default: true })
  require_numbers: boolean;

  @Column({ default: false })
  require_special_chars: boolean;

  @Column({ default: 90 })
  password_expiry_days: number;

  @Column({ default: 5 })
  password_history_count: number;

  // Account Lockout
  @Column({ default: 5 })
  max_login_attempts: number;

  @Column({ default: 30 })
  lockout_duration_minutes: number;

  // MFA Settings
  @Column({ default: false })
  mfa_required: boolean;

  @Column({ default: true })
  allow_mfa_enrollment: boolean;

  @Column({ default: true })
  mfa_per_user: boolean;

  @Column({ default: 'totp' })
  mfa_default_method: string;

  // IP Security
  @Column({ default: false })
  ip_whitelist_enabled: boolean;

  @Column({ type: 'simple-json', nullable: true })
  ip_whitelist: string[];

  @Column({ default: false })
  geo_restriction_enabled: boolean;

  @Column({ type: 'simple-json', nullable: true })
  allowed_countries: string[];

  // API Key Security
  @Column({ default: true })
  require_key_rotation: boolean;

  @Column({ default: 90 })
  key_rotation_days: number;

  @Column({ default: true })
  require_descriptive_names: boolean;

  // Audit & Compliance
  @Column({ default: true })
  audit_all_requests: boolean;

  @Column({ default: '365' })
  audit_retention_days: number;

  @Column({ default: true })
  gdpr_compliance_enabled: boolean;

  @Column({ default: true })
  soc2_compliance_enabled: boolean;

  @Column({ default: false })
  hipaa_compliance_enabled: boolean;

  @Column({ default: false })
  sox_compliance_enabled: boolean;

  // Risk Detection
  @Column({ default: true })
  anomaly_detection_enabled: boolean;

  @Column({ default: 50 })
  anomaly_threshold: number;

  @Column({ default: true })
  blocked_ip_detection: boolean;

  @Column({ default: true })
  brute_force_detection: boolean;

  // Notification Settings
  @Column({ default: true })
  notify_on_suspicious_activity: boolean;

  @Column({ default: true })
  notify_on_mfa_enrollment: boolean;

  @Column({ default: true })
  notify_on_password_change: boolean;

  @Column({ default: true })
  notify_on_key_creation: boolean;

  @Column({ default: true })
  notify_on_lockout: boolean;

  // Custom Security Headers
  @Column({ default: true })
  enable_security_headers: boolean;

  @Column({ type: 'simple-json', nullable: true })
  custom_security_headers: {
    'X-Content-Type-Options'?: string;
    'X-Frame-Options'?: string;
    'X-XSS-Protection'?: string;
    'Content-Security-Policy'?: string;
    'Strict-Transport-Security'?: string;
  };

  // Data Loss Prevention
  @Column({ default: false })
  dlp_enabled: boolean;

  @Column({ type: 'simple-json', nullable: true })
  dlp_rules: Record<string, any>[];

  @Column({ default: false })
  watermark_enabled: boolean;

  // Advanced Settings
  @Column({ type: 'simple-json', nullable: true })
  advanced_settings: Record<string, any>;

  @Column({ default: false })
  beta_features_enabled: boolean;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;
}