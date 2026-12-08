import {
  IsString,
  IsBoolean,
  IsNumber,
  IsOptional,
  IsArray,
  Min,
  Max,
  IsIn,
  IsObject,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

export class AlertChannelsDto {
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  email?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  sms?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  slack?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  webhook?: string[];
}

export class UpdateSecuritySettingsDto {
  // Password Policy
  @IsOptional()
  @Min(6)
  @Max(50)
  password_min_length?: number;

  @IsOptional()
  @IsBoolean()
  password_require_uppercase?: boolean;

  @IsOptional()
  @IsBoolean()
  password_require_lowercase?: boolean;

  @IsOptional()
  @IsBoolean()
  password_require_digit?: boolean;

  @IsOptional()
  @IsBoolean()
  password_require_special?: boolean;

  @IsOptional()
  @Min(1)
  @Max(365)
  password_max_age_days?: number;

  @IsOptional()
  @Min(1)
  @Max(24)
  password_history_count?: number;

  // Two-Factor Authentication
  @IsOptional()
  @IsBoolean()
  require_2fa_for_all?: boolean;

  @IsOptional()
  @IsIn(['none', 'admin_only', 'all', 'any'])
  enforce_2fa_for_roles?: 'none' | 'admin_only' | 'all' | 'any';

  @IsOptional()
  @IsIn(['totp', 'sms', 'email', 'authenticator_app'])
  preferred_2fa_method?: 'totp' | 'sms' | 'email' | 'authenticator_app';

  @IsOptional()
  @Min(1)
  @Max(20)
  totp_window?: number;

  @IsOptional()
  @Min(1)
  @Max(100)
  backup_codes_count?: number;

  // Session Security
  @IsOptional()
  @Min(1)
  @Max(168)
  session_duration_hours?: number;

  @IsOptional()
  @Min(1)
  @Max(100)
  max_concurrent_sessions?: number;

  @IsOptional()
  @IsBoolean()
  ip_locking?: boolean;

  @IsOptional()
  @IsBoolean()
  require_mfa_for_sensitive_actions?: boolean;

  // Device Security
  @IsOptional()
  @IsBoolean()
  device_trust_enforcement?: boolean;

  @IsOptional()
  @Min(1)
  @Max(365)
  max_device_trust_days?: number;

  // Login Security
  @IsOptional()
  @Min(1)
  @Max(100)
  max_failed_login_attempts?: number;

  @IsOptional()
  @Min(1)
  @Max(1440)
  lockout_duration_minutes?: number;

  @IsOptional()
  @IsBoolean()
  account_lockout_enabled?: boolean;

  @IsOptional()
  @IsBoolean()
  login_from_trusted_devices_only?: boolean;

  // API Key Security
  @IsOptional()
  @Min(1)
  @Max(365)
  api_key_max_duration_days?: number;

  @IsOptional()
  @IsBoolean()
  require_ip_whitelist_for_api_keys?: boolean;

  @IsOptional()
  @IsBoolean()
  api_key_scoped_enforcement?: boolean;

  // Compliance & Auditing
  @IsOptional()
  @IsBoolean()
  log_all_access_events?: boolean;

  @IsOptional()
  @IsBoolean()
  gdpr_compliance_enabled?: boolean;

  @IsOptional()
  @IsBoolean()
  iso27001_compliance_enabled?: boolean;

  @IsOptional()
  @IsBoolean()
  soc2_compliance_enabled?: boolean;

  @IsOptional()
  @Min(1)
  @Max(3650)
  audit_log_retention_days?: number;

  @IsOptional()
  @IsBoolean()
  immutable_audit_log?: boolean;

  // SSO & Federation
  @IsOptional()
  @IsBoolean()
  sso_mandatory?: boolean;

  @IsOptional()
  @IsIn(['all', 'any', 'specific_roles'])
  sso_enforcement_scope?: 'all' | 'any' | 'specific_roles';

  @IsOptional()
  @IsIn(['all', 'enterprise', 'custom'])
  domain_whitelist_scope?: 'all' | 'enterprise' | 'custom';

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  domain_whitelist_custom?: string[];

  // Risk-based Security
  @IsOptional()
  @IsBoolean()
  anomaly_detection_enabled?: boolean;

  @IsOptional()
  @IsIn(['off', 'adaptive', 'strict'])
  risk_based_auth_mode?: 'off' | 'adaptive' | 'strict';

  @IsOptional()
  @Min(1)
  @Max(168)
  risk_review_interval_hours?: number;

  // Notification & Alerting
  @IsOptional()
  @IsBoolean()
  notify_on_suspicious_activity?: boolean;

  @IsOptional()
  @IsBoolean()
  notify_on_new_device?: boolean;

  @IsOptional()
  @IsBoolean()
  notify_on_role_change?: boolean;

  @IsOptional()
  @IsBoolean()
  notify_on_failed_login?: boolean;

  @IsOptional()
  @ValidateNested()
  @Type(() => AlertChannelsDto)
  alert_channels?: AlertChannelsDto;

  // Advanced Settings
  @IsOptional()
  @IsBoolean()
  breach_notification_required?: boolean;

  @IsOptional()
  @Min(1)
  @Max(3650)
  security_assessment_interval_days?: number;

  @IsOptional()
  @IsBoolean()
  pen_test_required?: boolean;

  @IsOptional()
  @IsBoolean()
  vulnerability_scan_enabled?: boolean;

  @IsOptional()
  @IsIn(['low', 'moderate', 'high', 'critical'])
  vulnerability_severity_threshold?: 'low' | 'moderate' | 'high' | 'critical';

  @IsOptional()
  @IsObject()
  custom_security_policies?: Record<string, any>;

  @IsOptional()
  @IsBoolean()
  experimental_features_enabled?: boolean;
}

/**
 * One organisation's security-settings payload for a bulk update. The route
 * body carries both the target organisation and its settings so a single
 * request can fan out across many tenants.
 */
export class OrganizationSecuritySettingsEntryDto {
  @IsString()
  organization_id!: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => UpdateSecuritySettingsDto)
  settings?: UpdateSecuritySettingsDto;
}

export class BulkSecuritySettingsDto {
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => OrganizationSecuritySettingsEntryDto)
  settings?: OrganizationSecuritySettingsEntryDto[];
}