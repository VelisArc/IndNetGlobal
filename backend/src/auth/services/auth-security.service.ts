import {
  Injectable,
  Logger,
  BadRequestException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../../iam/entities/user.entity';
import { AuditService } from '../../audit/audit.service';
import { JwtService } from '@nestjs/jwt';
import * as crypto from 'crypto';

export interface SSOProvider {
  id: string;
  type:
    | 'saml'
    | 'oidc'
    | 'oauth2'
    | 'google_workspace'
    | 'azure_ad'
    | 'okta'
    | 'ldap';
  name: string;
  enabled: boolean;
  config: Record<string, any>;
  domain_whitelist: string[];
  default_role: string;
  auto_provision: boolean;
}

export interface UserDevice {
  id: string;
  user_id: string;
  device_name: string;
  device_type: 'desktop' | 'mobile' | 'tablet' | 'unknown';
  os: string;
  browser: string;
  ip_address: string;
  last_used_at: Date;
  is_trusted: boolean;
  fingerprint: string;
  location?: { country?: string; city?: string };
}

export interface SuspiciousActivity {
  type:
    | 'unusual_login_location'
    | 'multiple_failed_logins'
    | 'new_device'
    | 'password_changed'
    | 'concurrent_sessions'
    | 'privilege_escalation'
    | 'unusual_time';
  severity: 'low' | 'medium' | 'high' | 'critical';
  user_id: string;
  detected_at: Date;
  details: Record<string, any>;
}

@Injectable()
export class AuthSecurityService {
  private readonly logger = new Logger(AuthSecurityService.name);
  private readonly ssoProviders: Map<string, SSOProvider> = new Map();
  private readonly devices: Map<string, UserDevice[]> = new Map();
  private readonly backupCodes: Map<string, string[]> = new Map();
  private readonly suspiciousActivities: SuspiciousActivity[] = [];
  private readonly recentLoginAttempts: Map<
    string,
    Array<{ success: boolean; timestamp: Date; ip: string }>
  > = new Map();

  constructor(
    @InjectRepository(User) private readonly userRepo: Repository<User>,
    private readonly auditService: AuditService,
    private readonly jwtService: JwtService,
  ) {}

  // ============================================================
  // SSO Configuration
  // ============================================================

  registerSSOProvider(
    orgId: string,
    provider: Omit<SSOProvider, 'id'>,
  ): SSOProvider {
    const id = `sso-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`;
    const full: SSOProvider = { id, ...provider };
    this.ssoProviders.set(`${orgId}:${id}`, full);
    return full;
  }

  listSSOProviders(orgId: string): SSOProvider[] {
    return Array.from(this.ssoProviders.entries())
      .filter(([k]) => k.startsWith(`${orgId}:`))
      .map(([_, v]) => v);
  }

  removeSSOProvider(orgId: string, providerId: string): boolean {
    return this.ssoProviders.delete(`${orgId}:${providerId}`);
  }

  // ============================================================
  // OAuth Login (Google, LinkedIn, etc.)
  // ============================================================

  async handleOAuthLogin(
    orgId: string,
    provider: 'google' | 'linkedin' | 'github' | 'microsoft',
    oauthData: {
      email: string;
      name: string;
      picture?: string;
      provider_id: string;
      access_token: string;
    },
  ): Promise<{ access_token: string; user: Partial<User>; is_new: boolean }> {
    if (!oauthData.email)
      throw new BadRequestException('Email is required for OAuth login');
    let user = await this.userRepo.findOne({
      where: { email: oauthData.email },
    });
    let isNew = false;
    if (!user) {
      const [firstName, ...lastNameParts] = (oauthData.name || '').split(' ');
      user = this.userRepo.create({
        email: oauthData.email,
        first_name: firstName || '',
        last_name: lastNameParts.join(' '),
        avatar_url: oauthData.picture,
        email_verified: true,
        organization_id: orgId,
        role: 'user',
        oauth_provider_id: oauthData.provider_id,
        last_login_at: new Date(),
      } as any) as unknown as User;
      user = await this.userRepo.save(user);
      isNew = true;
    } else {
      user.last_login_at = new Date();
      user = await this.userRepo.save(user);
    }
    const access_token = this.jwtService.sign({
      sub: user.id,
      email: user.email,
      organization_id: user.organization_id,
      role: user.role,
    });
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: user.id,
      action: 'auth.oauth_login',
      resource_type: 'user',
      resource_id: user.id,
      metadata: { provider, is_new: isNew },
    });
    return { access_token, user, is_new: isNew };
  }

  generateOAuthState(): string {
    return crypto.randomBytes(32).toString('hex');
  }

  buildOAuthUrl(
    provider: 'google' | 'linkedin' | 'github' | 'microsoft',
    clientId: string,
    redirectUri: string,
    state: string,
  ): string {
    const scopes: Record<string, string> = {
      google:
        'https://www.googleapis.com/auth/userinfo.email https://www.googleapis.com/auth/userinfo.profile',
      linkedin: 'r_liteprofile r_emailaddress',
      github: 'user:email',
      microsoft: 'openid profile email',
    };
    const authUrls: Record<string, string> = {
      google: 'https://accounts.google.com/o/oauth2/v2/auth',
      linkedin: 'https://www.linkedin.com/oauth/v2/authorization',
      github: 'https://github.com/login/oauth/authorize',
      microsoft:
        'https://login.microsoftonline.com/common/oauth2/v2.0/authorize',
    };
    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: scopes[provider],
      state,
    });
    return `${authUrls[provider]}?${params.toString()}`;
  }

  // ============================================================
  // Device Management
  // ============================================================

  registerDevice(
    userId: string,
    deviceData: Omit<
      UserDevice,
      'id' | 'user_id' | 'last_used_at' | 'fingerprint'
    >,
  ): UserDevice {
    const fingerprint = this.computeDeviceFingerprint(deviceData);
    const devices = this.devices.get(userId) || [];
    const existing = devices.find((d) => d.fingerprint === fingerprint);
    if (existing) {
      existing.last_used_at = new Date();
      existing.ip_address = deviceData.ip_address;
      return existing;
    }
    const device: UserDevice = {
      id: `dev-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
      user_id: userId,
      ...deviceData,
      last_used_at: new Date(),
      fingerprint,
      is_trusted: false,
    };
    devices.push(device);
    this.devices.set(userId, devices);
    this.suspiciousActivities.push({
      type: 'new_device',
      severity: 'medium',
      user_id: userId,
      detected_at: new Date(),
      details: {
        device_name: device.device_name,
        ip_address: device.ip_address,
      },
    });
    return device;
  }

  listDevices(userId: string): UserDevice[] {
    return this.devices.get(userId) || [];
  }

  trustDevice(userId: string, deviceId: string): UserDevice | undefined {
    const device = (this.devices.get(userId) || []).find(
      (d) => d.id === deviceId,
    );
    if (device) device.is_trusted = true;
    return device;
  }

  removeDevice(userId: string, deviceId: string): boolean {
    const devices = this.devices.get(userId) || [];
    const idx = devices.findIndex((d) => d.id === deviceId);
    if (idx >= 0) {
      devices.splice(idx, 1);
      return true;
    }
    return false;
  }

  private computeDeviceFingerprint(d: any): string {
    const seed = `${d.device_name}|${d.device_type}|${d.os}|${d.browser}`;
    return crypto.createHash('sha256').update(seed).digest('hex');
  }

  // ============================================================
  // Backup Codes (2FA recovery)
  // ============================================================

  generateBackupCodes(userId: string, count: number = 10): string[] {
    const codes: string[] = [];
    for (let i = 0; i < count; i++) {
      codes.push(
        crypto
          .randomBytes(4)
          .toString('hex')
          .toUpperCase()
          .match(/.{1,4}/g)
          .join('-'),
      );
    }
    this.backupCodes.set(userId, codes);
    return codes;
  }

  verifyBackupCode(userId: string, code: string): boolean {
    const codes = this.backupCodes.get(userId) || [];
    const idx = codes.indexOf(code);
    if (idx >= 0) {
      codes.splice(idx, 1);
      return true;
    }
    return false;
  }

  // ============================================================
  // Password Policy Validation
  // ============================================================

  validatePasswordPolicy(password: string): {
    valid: boolean;
    errors: string[];
    strength: 'weak' | 'medium' | 'strong' | 'very_strong';
  } {
    const errors: string[] = [];
    if (password.length < 8)
      errors.push('Password must be at least 8 characters');
    if (password.length < 12)
      errors.push('Recommended: password should be 12+ characters');
    if (!/[A-Z]/.test(password))
      errors.push('Password must contain at least one uppercase letter');
    if (!/[a-z]/.test(password))
      errors.push('Password must contain at least one lowercase letter');
    if (!/\d/.test(password))
      errors.push('Password must contain at least one digit');
    if (!/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(password))
      errors.push('Password must contain at least one special character');
    if (/(.)\1{2,}/.test(password))
      errors.push('Password cannot contain 3+ repeated characters');
    if (
      /^(?:password|123456|qwerty|admin|letmein|welcome|monkey|dragon|1234567890)$/i.test(
        password,
      )
    )
      errors.push('Password is too common');
    let strength: 'weak' | 'medium' | 'strong' | 'very_strong' = 'weak';
    if (
      password.length >= 16 &&
      /[A-Z]/.test(password) &&
      /[a-z]/.test(password) &&
      /\d/.test(password) &&
      /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(password)
    )
      strength = 'very_strong';
    else if (password.length >= 12 && errors.length === 0) strength = 'strong';
    else if (password.length >= 10 && errors.length <= 1) strength = 'medium';
    return { valid: errors.length === 0, errors, strength };
  }

  // ============================================================
  // Suspicious Activity Detection
  // ============================================================

  recordLoginAttempt(
    userId: string,
    success: boolean,
    ip: string,
    userAgent?: string,
  ): void {
    const key = `${userId}:${ip}`;
    if (!this.recentLoginAttempts.has(key))
      this.recentLoginAttempts.set(key, []);
    const attempts = this.recentLoginAttempts.get(key);
    attempts.push({ success, timestamp: new Date(), ip });
    if (attempts.length > 20) attempts.shift();
    const recentFailures = attempts.filter(
      (a) => !a.success && Date.now() - a.timestamp.getTime() < 15 * 60 * 1000,
    ).length;
    if (recentFailures >= 5) {
      this.suspiciousActivities.push({
        type: 'multiple_failed_logins',
        severity: 'high',
        user_id: userId,
        detected_at: new Date(),
        details: { failed_attempts: recentFailures, ip },
      });
    }
  }

  detectAnomalousLogin(
    userId: string,
    currentLocation: { country: string; city: string },
    currentTime: Date,
  ): boolean {
    const devices = this.devices.get(userId) || [];
    const lastKnownLocations = devices.map((d) => d.location).filter((l) => l);
    if (lastKnownLocations.length > 0) {
      const isNewLocation = !lastKnownLocations.some(
        (loc) => loc?.country === currentLocation.country,
      );
      if (isNewLocation) {
        this.suspiciousActivities.push({
          type: 'unusual_login_location',
          severity: 'high',
          user_id: userId,
          detected_at: currentTime,
          details: {
            new_location: currentLocation,
            known_locations: lastKnownLocations,
          },
        });
        return true;
      }
    }
    const hour = currentTime.getHours();
    if (hour < 6 || hour > 23) {
      this.suspiciousActivities.push({
        type: 'unusual_time',
        severity: 'low',
        user_id: userId,
        detected_at: currentTime,
        details: { hour, location: currentLocation },
      });
    }
    return false;
  }

  getSuspiciousActivities(userId?: string, since?: Date): SuspiciousActivity[] {
    return this.suspiciousActivities.filter((a) => {
      if (userId && a.user_id !== userId) return false;
      if (since && a.detected_at < since) return false;
      return true;
    });
  }

  // ============================================================
  // GDPR Data Export
  // ============================================================

  async exportUserDataGDPR(userId: string): Promise<any> {
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user) throw new UnauthorizedException('User not found');
    const devices = this.listDevices(userId);
    const suspicious = this.getSuspiciousActivities(userId);
    return {
      export_date: new Date().toISOString(),
      user_data: {
        id: user.id,
        email: user.email,
        name: `${user.first_name} ${user.last_name}`.trim(),
        role: user.role,
        organization_id: user.organization_id,
        created_at: user.created_at,
        last_login_at: user.last_login_at,
        is_email_verified: user.email_verified,
        avatar_url: user.avatar_url,
        phone: (user as any).phone,
        timezone: (user as any).timezone,
        locale: (user as any).locale,
      },
      sessions: {
        device_count: devices.length,
        devices: devices.map((d) => ({
          name: d.device_name,
          last_used: d.last_used_at,
          trusted: d.is_trusted,
        })),
      },
      security: { suspicious_activities: suspicious },
      backup_codes_remaining: (this.backupCodes.get(userId) || []).length,
      note: 'This export contains all personal data we hold about you. Contact privacy@indnetglobal.com to request deletion.',
    };
  }

  async deleteUserDataGDPR(
    userId: string,
  ): Promise<{ deleted: boolean; anonymized_fields: string[] }> {
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user) throw new UnauthorizedException('User not found');
    const anonymizedFields: string[] = [];
    user.email = `deleted-${Date.now()}@anonymized.local`;
    user.first_name = 'Deleted';
    user.last_name = 'User';
    user.avatar_url = null;
    (user as any).phone = null;
    (user as any).is_deleted = true;
    (user as any).deleted_at = new Date();
    anonymizedFields.push(
      'email',
      'first_name',
      'last_name',
      'avatar_url',
      'phone',
    );
    await this.userRepo.save(user);
    this.devices.delete(userId);
    this.backupCodes.delete(userId);
    this.recentLoginAttempts.forEach((_, key) => {
      if (key.startsWith(`${userId}:`)) this.recentLoginAttempts.delete(key);
    });
    await this.auditService.log({
      organization_id: user.organization_id,
      actor_user_id: userId,
      action: 'gdpr.delete',
      resource_type: 'user',
      resource_id: userId,
      metadata: { anonymized_fields: anonymizedFields },
    });
    return { deleted: true, anonymized_fields: anonymizedFields };
  }

  // ============================================================
  // Login History
  // ============================================================

  getLoginHistory(
    userId: string,
    limit: number = 50,
  ): Array<{
    timestamp: Date;
    ip: string;
    success: boolean;
    user_agent?: string;
  }> {
    const allAttempts: Array<{
      timestamp: Date;
      ip: string;
      success: boolean;
      user_agent?: string;
    }> = [];
    this.recentLoginAttempts.forEach((attempts, key) => {
      if (key.startsWith(`${userId}:`)) {
        const ip = key.split(':')[1];
        allAttempts.push(
          ...attempts.map((a) => ({
            timestamp: a.timestamp,
            ip,
            success: a.success,
          })),
        );
      }
    });
    return allAttempts
      .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime())
      .slice(0, limit);
  }
}
