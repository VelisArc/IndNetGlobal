import {
  Injectable,
  Logger,
  BadRequestException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, MoreThan, In } from 'typeorm';
import { User } from '../../iam/entities/user.entity';
import { setUserLifecycleStatus } from '../../iam/user-lifecycle';
import { Organization } from '../../iam/entities/organization.entity';
import { Session } from '../entities/session.entity';
import { AuditService } from '../../audit/audit.service';
import { JwtUtil } from '../../utils/jwt.util';
import { appConfig } from '../../config/app.config';
import * as crypto from 'crypto';
import { v4 as uuidv4 } from 'uuid';
import {
  SsoProviderEntity,
  UserDeviceEntity,
  BackupCodeEntity,
  SuspiciousActivityEntity,
  RecentLoginAttemptEntity,
} from '../entities/security.entity';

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

  private get oauthStateSecret(): string {
    return process.env.OAUTH_STATE_SECRET || appConfig.jwtSecret;
  }

  constructor(
    @InjectRepository(User) private readonly userRepo: Repository<User>,
    @InjectRepository(Organization)
    private readonly organizationRepo: Repository<Organization>,
    @InjectRepository(Session)
    private readonly sessionRepo: Repository<Session>,
    @InjectRepository(SsoProviderEntity)
    private readonly ssoRepo: Repository<SsoProviderEntity>,
    @InjectRepository(UserDeviceEntity)
    private readonly deviceRepo: Repository<UserDeviceEntity>,
    @InjectRepository(BackupCodeEntity)
    private readonly backupCodeRepo: Repository<BackupCodeEntity>,
    @InjectRepository(SuspiciousActivityEntity)
    private readonly suspiciousActivityRepo: Repository<SuspiciousActivityEntity>,
    @InjectRepository(RecentLoginAttemptEntity)
    private readonly loginAttemptRepo: Repository<RecentLoginAttemptEntity>,
    private readonly auditService: AuditService,
    private readonly jwtUtil: JwtUtil,
  ) {}

  // ============================================================
  // SSO Configuration
  // ============================================================

  private static readonly SSO_PROVIDER_TYPES = [
    'saml',
    'oidc',
    'oauth2',
    'google_workspace',
    'azure_ad',
    'okta',
    'ldap',
  ] as const;

  /**
   * Roles that may be assigned through SSO auto-provisioning. Platform-level
   * `super_admin` is deliberately excluded so an organisation administrator
   * cannot mint cross-tenant accounts via an identity provider.
   */
  private static readonly SSO_ASSIGNABLE_ROLES = [
    'org_admin',
    'procurement_manager',
    'approver',
    'finance_viewer',
    'product_designer',
    'viewer',
  ];

  private maskSSOConfig(config: Record<string, any> | null | undefined) {
    if (!config || typeof config !== 'object' || Array.isArray(config)) {
      return {};
    }
    const masked: Record<string, any> = {};
    for (const [key, value] of Object.entries(config)) {
      // Never return credentials to the browser, not even masked values that
      // could be replayed: replace them with a fixed placeholder.
      if (
        value !== null &&
        value !== undefined &&
        /(secret|password|token|private[_-]?key|api[_-]?key)/i.test(key)
      ) {
        masked[key] = '********';
      } else {
        masked[key] = value;
      }
    }
    return masked;
  }

  private normalizeDomainWhitelist(domains: unknown): string[] {
    if (!Array.isArray(domains)) return [];
    return Array.from(
      new Set(
        domains
          .filter((domain): domain is string => typeof domain === 'string')
          .map((domain) => domain.trim().toLowerCase())
          .filter((domain) =>
            /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/.test(
              domain,
            ),
          ),
      ),
    );
  }

  async registerSSOProvider(
    orgId: string,
    provider: Omit<SSOProvider, 'id'>,
  ): Promise<SsoProviderEntity> {
    const type = provider.type;
    if (!AuthSecurityService.SSO_PROVIDER_TYPES.includes(type)) {
      throw new BadRequestException(
        `Unsupported SSO provider type. Expected one of: ${AuthSecurityService.SSO_PROVIDER_TYPES.join(', ')}`,
      );
    }
    const name = typeof provider.name === 'string' ? provider.name.trim() : '';
    if (!name || name.length > 200) {
      throw new BadRequestException(
        'SSO provider name is required (max 200 characters)',
      );
    }
    if (
      !provider.config ||
      typeof provider.config !== 'object' ||
      Array.isArray(provider.config)
    ) {
      throw new BadRequestException('SSO config must be an object');
    }

    const defaultRole = provider.default_role || 'viewer';
    if (!AuthSecurityService.SSO_ASSIGNABLE_ROLES.includes(defaultRole)) {
      throw new BadRequestException(
        `default_role must be one of: ${AuthSecurityService.SSO_ASSIGNABLE_ROLES.join(', ')}`,
      );
    }

    const sso = this.ssoRepo.create({
      organization_id: orgId,
      type,
      name,
      enabled: provider.enabled !== false,
      config: provider.config,
      domain_whitelist: this.normalizeDomainWhitelist(
        provider.domain_whitelist,
      ),
      default_role: defaultRole,
      auto_provision: provider.auto_provision === true,
    });
    return this.ssoRepo.save(sso);
  }

  async listSSOProviders(
    orgId: string,
  ): Promise<
    Array<Omit<SsoProviderEntity, 'config'> & { config: Record<string, any> }>
  > {
    const providers = await this.ssoRepo.find({
      where: { organization_id: orgId },
      order: { name: 'ASC' },
    });
    return providers.map((provider) => ({
      ...provider,
      config: this.maskSSOConfig(provider.config),
    }));
  }

  async removeSSOProvider(orgId: string, providerId: string): Promise<boolean> {
    const result = await this.ssoRepo.delete({
      organization_id: orgId,
      id: providerId,
    });
    return (result.affected ?? 0) > 0;
  }

  // ============================================================
  // OAuth Login (Google, GitHub, Microsoft)
  // ============================================================

  async handleOAuthLogin(
    orgId: string,
    provider: 'google' | 'github' | 'microsoft',
    oauthData: {
      access_token: string;
      id_token?: string;
      state: string;
      name?: string;
      picture?: string;
    },
  ): Promise<{
    access_token: string;
    refresh_token: string;
    sessionId: string;
    user: Partial<User>;
    is_new: boolean;
    /** Allow-listed site that started the flow, when it was supplied. */
    frontend_origin?: string;
  }> {
    const oauthState = this.consumeOAuthState(oauthData.state, provider);

    // Never trust client-supplied identity. The provider token is the sole
    // source of truth for email/subject.
    const identity = await this.verifyOAuthToken(
      provider,
      oauthData.access_token,
      oauthData.id_token,
    );

    let user = await this.userRepo.findOne({
      where: { email: identity.email.toLowerCase() },
    });
    let isNew = false;

    if (user) {
      if (user.status !== 'active') {
        throw new UnauthorizedException('Account is not active');
      }
      if (user.organization_id) {
        const organization = await this.organizationRepo.findOne({
          where: { id: user.organization_id },
        });
        if (
          organization &&
          ['suspended', 'deactivated', 'disabled'].includes(organization.status)
        ) {
          throw new UnauthorizedException('Organization is not active');
        }
      }
      // OAuth must not become a second factor bypass. Accounts with TOTP
      // enabled have to complete the password + code flow.
      if (user.totp_secret) {
        throw new UnauthorizedException(
          'This account requires two-factor authentication. Sign in with your email and password.',
        );
      }
      user.last_login_at = new Date();
      user = await this.userRepo.save(user);
    } else {
      // Resolve the target organisation. For existing organisations, only the
      // First member owns the workspace; everyone else is a viewer until promoted.
      let organization: Organization | null = null;
      if (orgId) {
        organization = await this.organizationRepo.findOne({
          where: { id: orgId },
        });
      }
      if (!organization) {
        const [firstName, ...lastNameParts] = (
          oauthData.name || identity.email
        ).split(' ');
        organization = this.organizationRepo.create({
          name: `${(firstName || '').trim()} ${lastNameParts.join(' ')} (Personal)`.trim(),
          type: 'personal',
          email: identity.email,
          status: 'personal',
          verification_status: 'unverified',
        });
        organization = await this.organizationRepo.save(organization);
      }
      if (
        ['suspended', 'deactivated', 'disabled'].includes(organization.status)
      ) {
        throw new UnauthorizedException('Organization is not active');
      }

      const memberCount = await this.userRepo.count({
        where: { organization_id: organization.id },
      });

      const [firstName, ...lastNameParts] = (
        oauthData.name || identity.email
      ).split(' ');
      user = this.userRepo.create({
        email: identity.email.toLowerCase(),
        first_name: firstName || '',
        last_name: lastNameParts.join(' '),
        avatar_url: oauthData.picture,
        email_verified: true,
        organization_id: organization.id,
        role: memberCount === 0 ? 'workspace_owner' : 'viewer',
        oauth_provider_id: identity.subject,
        status: 'active',
        last_login_at: new Date(),
        // The column is NOT NULL and OAuth accounts never use a password.
        // A random non-bcrypt value keeps password login disabled while
        // satisfying the schema (verifyPassword always fails on it).
        password_hash: crypto.randomBytes(48).toString('hex'),
      } as any) as unknown as User;
      user = await this.userRepo.save(user);
      isNew = true;
    }

    const sessionId = uuidv4();
    const tokenPair = this.jwtUtil.generateTokenPair({
      sub: user.id,
      email: user.email,
      organization_id: user.organization_id,
      role: user.role,
      session_id: sessionId,
    });

    await this.sessionRepo.save(
      this.sessionRepo.create({
        id: sessionId,
        user_id: user.id,
        organization_id: user.organization_id,
        token_hash: crypto
          .createHash('sha256')
          .update(tokenPair.access_token)
          .digest('hex'),
        expires_at: this.parseExpiryDate(appConfig.jwtRefreshExpiresIn),
      }),
    );

    // Same cap as password login: keep the newest N sessions.
    const maxSessions = Math.max(1, appConfig.maxSessionsPerUser);
    const activeSessions = await this.sessionRepo.find({
      where: { user_id: user.id, is_active: true },
      order: { created_at: 'DESC' },
    });
    if (activeSessions.length > maxSessions) {
      const revokeIds = activeSessions
        .filter((session) => session.id !== sessionId)
        .slice(maxSessions - 1)
        .map((session) => session.id);
      if (revokeIds.length > 0) {
        await this.sessionRepo.update(
          { id: In(revokeIds), user_id: user.id },
          { is_active: false },
        );
      }
    }

    await this.auditService.log({
      organization_id: user.organization_id,
      actor_user_id: user.id,
      action: 'auth.oauth_login',
      resource_type: 'user',
      resource_id: user.id,
      metadata: { provider, is_new: isNew },
    });

    return {
      access_token: tokenPair.access_token,
      refresh_token: tokenPair.refresh_token,
      sessionId,
      user,
      is_new: isNew,
      frontend_origin: oauthState.frontend_origin,
    };
  }

  // Exchanges an OAuth authorization code for a provider access token.
  async exchangeOAuthCode(
    provider: string,
    code: string,
    redirectUri: string,
  ): Promise<{ accessToken: string; idToken?: string }> {
    const clientId = process.env[`${provider.toUpperCase()}_CLIENT_ID`];
    const clientSecret = process.env[`${provider.toUpperCase()}_CLIENT_SECRET`];
    if (!clientId || !clientSecret) {
      throw new UnauthorizedException(
        `OAuth is not configured for ${provider}`,
      );
    }

    let url: string;
    const body: Record<string, string> = {
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
    };
    if (provider === 'google') {
      url = 'https://oauth2.googleapis.com/token';
      body.grant_type = 'authorization_code';
    } else if (provider === 'github') {
      url = 'https://github.com/login/oauth/access_token';
    } else if (provider === 'microsoft') {
      const tenant = process.env.MICROSOFT_TENANT_ID || 'common';
      url = `https://login.microsoftonline.com/${tenant}/oauth2/v2.0/token`;
      body.grant_type = 'authorization_code';
      body.scope = 'openid profile email';
    } else {
      throw new UnauthorizedException(`OAuth is not supported for ${provider}`);
    }

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'content-type': 'application/x-www-form-urlencoded',
        accept: 'application/json',
      },
      body: new URLSearchParams(body),
    });
    const json: any = await response.json().catch(() => ({}));
    if (!response.ok || !json?.access_token) {
      const detail =
        json?.error_description || json?.error || `HTTP ${response.status}`;
      this.logger.error(
        `OAuth code exchange failed for ${provider}: ${detail}`,
      );
      throw new UnauthorizedException(
        `OAuth code exchange failed for ${provider}`,
      );
    }
    return {
      accessToken: json.access_token as string,
      idToken: typeof json.id_token === 'string' ? json.id_token : undefined,
    };
  }

  private decodeJwtPayload(token: string): any {
    try {
      const part = token.split('.')[1];
      if (!part) return null;
      const normalized = part.replace(/-/g, '+').replace(/_/g, '/');
      return JSON.parse(Buffer.from(normalized, 'base64').toString('utf8'));
    } catch {
      return null;
    }
  }

  private async verifyOAuthToken(
    provider: string,
    accessToken: string,
    idToken?: string,
  ): Promise<{ email: string; subject: string }> {
    try {
      if (provider === 'google') {
        const response = await fetch(
          `https://www.googleapis.com/oauth2/v3/tokeninfo?access_token=${encodeURIComponent(
            accessToken,
          )}`,
        );
        if (!response.ok) {
          throw new UnauthorizedException(
            'OAuth token verification failed for google',
          );
        }
        const tokenInfo: any = await response.json();
        if (!tokenInfo.email || !tokenInfo.sub) {
          throw new UnauthorizedException(
            'OAuth provider did not return a verified identity',
          );
        }
        if (tokenInfo.email_verified === false) {
          throw new UnauthorizedException(
            'OAuth email not verified with provider',
          );
        }
        if (
          tokenInfo.aud &&
          process.env.GOOGLE_CLIENT_ID &&
          tokenInfo.aud !== process.env.GOOGLE_CLIENT_ID
        ) {
          throw new UnauthorizedException(
            'OAuth token was issued for a different client',
          );
        }
        return {
          email: String(tokenInfo.email).toLowerCase(),
          subject: String(tokenInfo.sub),
        };
      }

      if (provider === 'microsoft') {
        // The ID token was issued to us directly by Microsoft's token endpoint,
        // so its claims can be trusted without a second Graph round-trip.
        if (idToken) {
          const claims = this.decodeJwtPayload(idToken);
          const email =
            claims?.email || claims?.preferred_username || claims?.upn;
          const subject = claims?.oid || claims?.sub;
          if (email && subject) {
            return {
              email: String(email).toLowerCase(),
              subject: String(subject),
            };
          }
        }
        const response = await fetch(
          'https://graph.microsoft.com/v1.0/me?$select=id,mail,userPrincipalName',
          { headers: { authorization: `Bearer ${accessToken}` } },
        );
        if (!response.ok) {
          this.logger.error(
            `Microsoft Graph /me failed: HTTP ${response.status}`,
          );
          throw new UnauthorizedException(
            'OAuth token verification failed for microsoft',
          );
        }
        const profile: any = await response.json();
        const email = profile?.mail || profile?.userPrincipalName;
        if (!email || !profile?.id) {
          throw new UnauthorizedException(
            'OAuth provider did not return a verified identity',
          );
        }
        return {
          email: String(email).toLowerCase(),
          subject: String(profile.id),
        };
      }

      if (provider === 'github') {
        const headers = {
          authorization: `Bearer ${accessToken}`,
          accept: 'application/vnd.github+json',
          'user-agent': 'IndNetGlobal',
        };
        const response = await fetch('https://api.github.com/user', {
          headers,
        });
        if (!response.ok) {
          throw new UnauthorizedException(
            'OAuth token verification failed for github',
          );
        }
        const profile: any = await response.json();
        let email: string | null = profile?.email || null;
        let verified = Boolean(email);
        if (!email) {
          const emailsResponse = await fetch(
            'https://api.github.com/user/emails',
            { headers },
          );
          if (emailsResponse.ok) {
            const emails: any = await emailsResponse.json();
            const match = Array.isArray(emails)
              ? emails.find((entry: any) => entry.primary && entry.verified) ||
                emails.find((entry: any) => entry.verified)
              : null;
            if (match?.email) {
              email = match.email;
              verified = true;
            }
          }
        }
        if (!email || !verified || !profile?.id) {
          throw new UnauthorizedException(
            'OAuth provider did not return a verified email',
          );
        }
        return {
          email: String(email).toLowerCase(),
          subject: String(profile.id),
        };
      }

      throw new UnauthorizedException(
        `OAuth token verification is not configured for ${provider}`,
      );
    } catch (err: any) {
      if (err instanceof UnauthorizedException) throw err;
      this.logger.error(
        `OAuth token verification error for ${provider}: ${err.message}`,
      );
      throw new UnauthorizedException(
        `OAuth token verification failed for ${provider}`,
      );
    }
  }

  generateOAuthState(
    provider: string,
    userAgent?: string,
    frontendOrigin?: string,
  ): string {
    // Stateless, signed state: no process-local map, so callbacks work across
    // restarts and multiple API instances and the value cannot be forged.
    // The frontend origin is allow-listed, so the callback can return the
    // visitor to the exact domain (indnet.in or indnetglobal.com) they used.
    const payload = Buffer.from(
      JSON.stringify({
        provider,
        nonce: crypto.randomBytes(24).toString('hex'),
        // Bind the state to the browser that started the flow. The cookie is
        // the primary proof; the UA hash is a fallback for browsers that drop
        // the cross-site cookie.
        ua: userAgent
          ? crypto
              .createHash('sha256')
              .update(userAgent)
              .digest('hex')
              .slice(0, 24)
          : null,
        frontend_origin: this.normalizeFrontendOrigin(frontendOrigin),
        expires_at: Date.now() + 10 * 60 * 1000,
      }),
    ).toString('base64url');
    const signature = crypto
      .createHmac('sha256', this.oauthStateSecret)
      .update(payload)
      .digest('base64url');
    return `${payload}.${signature}`;
  }

  /**
   * Public sites allowed to receive an OAuth return. `CORS_ORIGINS` is the
   * single source of truth for browser origins; `FRONTEND_URLS`/`FRONTEND_URL`
   * are kept for deployments that configure them separately.
   */
  private allowedFrontendOrigins(): string[] {
    const raw = [
      ...appConfig.corsOrigins,
      ...(process.env.FRONTEND_URLS || '').split(','),
      process.env.FRONTEND_URL || '',
    ]
      .map((value) => value.trim().replace(/\/+$/, '').toLowerCase())
      .filter(Boolean);
    return Array.from(new Set(raw));
  }

  /** Only returns an origin that is configured for this deployment. */
  private normalizeFrontendOrigin(origin?: string | null): string | null {
    if (!origin) return null;
    try {
      const parsed = new URL(origin);
      if (!['http:', 'https:'].includes(parsed.protocol)) return null;
      const normalized = parsed.origin.toLowerCase();
      return this.allowedFrontendOrigins().includes(normalized)
        ? normalized
        : null;
    } catch {
      return null;
    }
  }

  /**
   * Reads the allow-listed frontend origin from a signed state without
   * consuming it. Used on the error path so a failed login still returns to
   * the domain the visitor started from.
   */
  resolveOAuthFrontendOrigin(state?: string): string | null {
    if (!state) return null;
    try {
      const [payload, signature] = state.split('.');
      if (!payload || !signature) return null;
      const expected = crypto
        .createHmac('sha256', this.oauthStateSecret)
        .update(payload)
        .digest();
      const received = Buffer.from(signature, 'base64url');
      if (
        received.length !== expected.length ||
        !crypto.timingSafeEqual(received, expected)
      ) {
        return null;
      }
      const entry = JSON.parse(
        Buffer.from(payload, 'base64url').toString('utf8'),
      ) as { expires_at?: number; frontend_origin?: string };
      if (!entry?.expires_at || entry.expires_at < Date.now()) return null;
      return this.normalizeFrontendOrigin(entry.frontend_origin);
    } catch {
      return null;
    }
  }

  /**
   * Reject a callback that was started in a different browser (login CSRF).
   * The HttpOnly state cookie is authoritative; when a privacy browser drops
   * it, the signed UA hash still has to match the original browser.
   */
  assertOAuthStateBinding(
    state: string,
    cookieState: string | undefined,
    userAgent: string | undefined,
  ): void {
    if (cookieState) {
      const a = Buffer.from(cookieState);
      const b = Buffer.from(state);
      if (a.length === b.length && crypto.timingSafeEqual(a, b)) return;
    }
    const payload = state?.split('.')[0];
    if (!payload) {
      throw new UnauthorizedException('Invalid or expired OAuth state');
    }
    let entry: { ua?: string | null };
    try {
      entry = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    } catch {
      throw new UnauthorizedException('Invalid or expired OAuth state');
    }
    const uaHash = userAgent
      ? crypto.createHash('sha256').update(userAgent).digest('hex').slice(0, 24)
      : null;
    if (!entry?.ua || !uaHash || entry.ua !== uaHash) {
      throw new UnauthorizedException(
        'OAuth state was started in a different browser',
      );
    }
  }

  private consumeOAuthState(
    state: string,
    provider: string,
  ): { frontend_origin?: string } {
    if (!state) {
      throw new UnauthorizedException('Missing OAuth state');
    }
    const [payload, signature] = state.split('.');
    if (!payload || !signature) {
      throw new UnauthorizedException('Invalid or expired OAuth state');
    }
    const expected = crypto
      .createHmac('sha256', this.oauthStateSecret)
      .update(payload)
      .digest();
    let received: Buffer;
    try {
      received = Buffer.from(signature, 'base64url');
    } catch {
      throw new UnauthorizedException('Invalid or expired OAuth state');
    }
    if (
      received.length !== expected.length ||
      !crypto.timingSafeEqual(received, expected)
    ) {
      throw new UnauthorizedException('Invalid or expired OAuth state');
    }
    let entry: {
      provider?: string;
      expires_at?: number;
      frontend_origin?: string;
    };
    try {
      entry = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    } catch {
      throw new UnauthorizedException('Invalid or expired OAuth state');
    }
    if (
      !entry?.expires_at ||
      entry.expires_at < Date.now() ||
      entry.provider !== provider
    ) {
      throw new UnauthorizedException('Invalid or expired OAuth state');
    }
    return {
      frontend_origin:
        this.normalizeFrontendOrigin(entry.frontend_origin) || undefined,
    };
  }

  buildOAuthUrl(
    provider: 'google' | 'github' | 'microsoft',
    clientId: string,
    redirectUri: string,
    state: string,
  ): string {
    const scopes: Record<string, string> = {
      google:
        'https://www.googleapis.com/auth/userinfo.email https://www.googleapis.com/auth/userinfo.profile',
      github: 'user:email',
      microsoft: 'openid profile email',
    };
    const authUrls: Record<string, string> = {
      google: 'https://accounts.google.com/o/oauth2/v2/auth',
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

  async registerDevice(
    userId: string,
    deviceData: Omit<
      UserDevice,
      'id' | 'user_id' | 'last_used_at' | 'fingerprint'
    >,
  ): Promise<UserDeviceEntity> {
    const fingerprint = this.computeDeviceFingerprint(deviceData);
    let device = await this.deviceRepo.findOne({
      where: { user_id: userId, fingerprint },
    });
    if (device) {
      device.last_used_at = new Date();
      device.ip_address = deviceData.ip_address;
      return this.deviceRepo.save(device);
    }
    device = this.deviceRepo.create({
      user_id: userId,
      device_name: deviceData.device_name,
      device_type: deviceData.device_type,
      os: deviceData.os,
      browser: deviceData.browser,
      ip_address: deviceData.ip_address,
      last_used_at: new Date(),
      fingerprint,
      is_trusted: false,
      location: deviceData.location,
    });
    const saved = await this.deviceRepo.save(device);
    const activity = this.suspiciousActivityRepo.create({
      type: 'new_device',
      severity: 'medium',
      user_id: userId,
      detected_at: new Date(),
      details: {
        device_name: saved.device_name,
        ip_address: saved.ip_address,
      },
    });
    await this.suspiciousActivityRepo.save(activity);
    return saved;
  }

  async listDevices(userId: string): Promise<UserDeviceEntity[]> {
    return this.deviceRepo.find({ where: { user_id: userId } });
  }

  async trustDevice(
    userId: string,
    deviceId: string,
  ): Promise<UserDeviceEntity | undefined> {
    const device = await this.deviceRepo.findOne({
      where: { user_id: userId, id: deviceId },
    });
    if (device) {
      device.is_trusted = true;
      return this.deviceRepo.save(device);
    }
    return undefined;
  }

  async removeDevice(userId: string, deviceId: string): Promise<boolean> {
    const result = await this.deviceRepo.delete({
      user_id: userId,
      id: deviceId,
    });
    return (result.affected ?? 0) > 0;
  }

  private computeDeviceFingerprint(d: any): string {
    const seed = `${d.device_name}|${d.device_type}|${d.os}|${d.browser}`;
    return crypto.createHash('sha256').update(seed).digest('hex');
  }

  // ============================================================
  // Backup Codes (2FA recovery)
  // ============================================================

  async generateBackupCodes(
    userId: string,
    count: number = 10,
  ): Promise<string[]> {
    if (!Number.isInteger(count) || count < 1 || count > 20) {
      throw new BadRequestException(
        'Backup code count must be between 1 and 20',
      );
    }
    const codes: string[] = [];
    for (let i = 0; i < count; i++) {
      codes.push(
        crypto
          .randomBytes(10)
          .toString('hex')
          .toUpperCase()
          .match(/.{1,4}/g)
          .join('-'),
      );
    }
    await this.backupCodeRepo.manager.transaction(async (manager) => {
      const repository = manager.getRepository(BackupCodeEntity);
      await repository.delete({ user_id: userId });
      await repository.save(
        codes.map((code) =>
          repository.create({
            user_id: userId,
            code: crypto.createHash('sha256').update(code).digest('hex'),
          }),
        ),
      );
    });
    return codes;
  }

  async verifyBackupCode(userId: string, code: string): Promise<boolean> {
    const compact = String(code || '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '');
    if (!compact || compact.length > 40) return false;
    const normalized = compact.match(/.{1,4}/g)?.join('-') || compact;
    const hash = crypto.createHash('sha256').update(normalized).digest('hex');
    const hashed = await this.backupCodeRepo.delete({
      user_id: userId,
      code: hash,
    });
    if ((hashed.affected || 0) > 0) return true;

    // Consume backup codes issued before hashes were stored, then remove the
    // plaintext legacy entry so this account is migrated incrementally.
    const legacy = await this.backupCodeRepo.delete({
      user_id: userId,
      code: normalized,
    });
    return (legacy.affected || 0) > 0;
  }

  // ============================================================
  // Password Policy Validation
  // ============================================================

  validatePasswordPolicy(password: string): {
    valid: boolean;
    errors: string[];
    strength: 'weak' | 'medium' | 'strong' | 'very_strong';
  } {
    // The controller binds this to an inline `{ password }` body type, which
    // bypasses the global ValidationPipe, so a missing/typed-wrong value must
    // not crash the request. Coerce to a string and grade it normally.
    const pw = typeof password === 'string' ? password : '';
    const errors: string[] = [];
    if (pw.length < 8) errors.push('Password must be at least 8 characters');
    if (pw.length < 12)
      errors.push('Recommended: password should be 12+ characters');
    if (!/[A-Z]/.test(pw))
      errors.push('Password must contain at least one uppercase letter');
    if (!/[a-z]/.test(pw))
      errors.push('Password must contain at least one lowercase letter');
    if (!/\d/.test(pw)) errors.push('Password must contain at least one digit');
    if (!/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(pw))
      errors.push('Password must contain at least one special character');
    if (/(.)\1{2,}/.test(pw))
      errors.push('Password cannot contain 3+ repeated characters');
    if (
      pw.length > 0 &&
      /^(?:password|123456|qwerty|admin|letmein|welcome|monkey|dragon|1234567890)$/i.test(
        pw,
      )
    )
      errors.push('Password is too common');
    let strength: 'weak' | 'medium' | 'strong' | 'very_strong' = 'weak';
    if (
      pw.length >= 16 &&
      /[A-Z]/.test(pw) &&
      /[a-z]/.test(pw) &&
      /\d/.test(pw) &&
      /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(pw)
    )
      strength = 'very_strong';
    else if (pw.length >= 12 && errors.length === 0) strength = 'strong';
    else if (pw.length >= 10 && errors.length <= 1) strength = 'medium';
    return { valid: pw.length > 0 && errors.length === 0, errors, strength };
  }

  // ============================================================
  // Suspicious Activity Detection
  // ============================================================

  async recordLoginAttempt(
    userId: string,
    success: boolean,
    ip: string,
    userAgent?: string,
  ): Promise<void> {
    const attempt = this.loginAttemptRepo.create({
      user_id: userId,
      success,
      timestamp: new Date(),
      ip,
      user_agent: userAgent || null,
    });
    await this.loginAttemptRepo.save(attempt);

    // Fetch failures in the last 15 minutes
    const fifteenMinsAgo = new Date(Date.now() - 15 * 60 * 1000);
    const recentFailures = await this.loginAttemptRepo.count({
      where: {
        user_id: userId,
        success: false,
        timestamp: MoreThan(fifteenMinsAgo),
      },
    });

    if (recentFailures >= 5) {
      const activity = this.suspiciousActivityRepo.create({
        type: 'multiple_failed_logins',
        severity: 'high',
        user_id: userId,
        detected_at: new Date(),
        details: { failed_attempts: recentFailures, ip, user_agent: userAgent },
      });
      await this.suspiciousActivityRepo.save(activity);
    }
  }

  async detectAnomalousLogin(
    userId: string,
    currentLocation: { country: string; city: string },
    currentTime: Date,
  ): Promise<boolean> {
    const devices = await this.deviceRepo.find({ where: { user_id: userId } });
    const lastKnownLocations = devices.map((d) => d.location).filter(Boolean);
    if (lastKnownLocations.length > 0) {
      const isNewLocation = !lastKnownLocations.some(
        (loc) => loc?.country === currentLocation.country,
      );
      if (isNewLocation) {
        const activity = this.suspiciousActivityRepo.create({
          type: 'unusual_login_location',
          severity: 'high',
          user_id: userId,
          detected_at: currentTime,
          details: {
            new_location: currentLocation,
            known_locations: lastKnownLocations,
          },
        });
        await this.suspiciousActivityRepo.save(activity);
        return true;
      }
    }
    const hour = currentTime.getHours();
    if (hour < 6 || hour > 23) {
      const activity = this.suspiciousActivityRepo.create({
        type: 'unusual_time',
        severity: 'low',
        user_id: userId,
        detected_at: currentTime,
        details: { hour, location: currentLocation },
      });
      await this.suspiciousActivityRepo.save(activity);
    }
    return false;
  }

  async getSuspiciousActivities(
    userId?: string,
    since?: Date,
  ): Promise<SuspiciousActivityEntity[]> {
    const where: any = {};
    if (userId) where.user_id = userId;
    if (since) where.detected_at = MoreThan(since);
    return this.suspiciousActivityRepo.find({
      where,
      order: { detected_at: 'DESC' },
    });
  }

  // ============================================================
  // GDPR Data Export
  // ============================================================

  async exportUserDataGDPR(userId: string): Promise<any> {
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user) throw new UnauthorizedException('User not found');
    const devices = await this.listDevices(userId);
    const suspicious = await this.getSuspiciousActivities(userId);
    const backupCodesCount = await this.backupCodeRepo.count({
      where: { user_id: userId },
    });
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
      backup_codes_remaining: backupCodesCount,
      note: 'This export contains all personal data we hold about you. Contact privacy@indnet.in to request deletion.',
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
    user.phone = null;
    // Deactivate the account so it can no longer authenticate. There are no
    // generic soft-delete columns on User; `status` is the authoritative flag.
    user.status = 'deactivated';
    user.totp_secret = null;
    user.totp_enabled_at = null;
    user.password_hash = crypto.randomBytes(32).toString('hex');
    anonymizedFields.push(
      'email',
      'first_name',
      'last_name',
      'avatar_url',
      'phone',
      'password_hash',
    );
    await this.userRepo.manager.transaction(async manager => {
      await manager.getRepository(User).save(user);
      await setUserLifecycleStatus(manager, userId, 'deactivated');
    });

    await this.deviceRepo.delete({ user_id: userId });
    await this.backupCodeRepo.delete({ user_id: userId });
    await this.loginAttemptRepo.delete({ user_id: userId });
    await this.suspiciousActivityRepo.delete({ user_id: userId });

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

  private parseExpiryDate(expiry: string): Date {
    const match = expiry.match(/(\d+)([smhd])/);
    const amount = match ? parseInt(match[1], 10) : 7;
    const unit = match?.[2] || 'd';
    const multipliers: Record<string, number> = {
      s: 1000,
      m: 60 * 1000,
      h: 60 * 60 * 1000,
      d: 24 * 60 * 60 * 1000,
    };
    return new Date(Date.now() + amount * (multipliers[unit] || multipliers.d));
  }

  async getLoginHistory(
    userId: string,
    limit: number = 50,
  ): Promise<
    Array<{
      timestamp: Date;
      ip: string;
      success: boolean;
      user_agent?: string;
    }>
  > {
    const attempts = await this.loginAttemptRepo.find({
      where: { user_id: userId },
      order: { timestamp: 'DESC' },
      take: Math.min(Math.max(Math.floor(Number(limit) || 50), 1), 100),
    });
    return attempts.map((a) => ({
      timestamp: a.timestamp,
      ip: a.ip,
      success: a.success,
      user_agent: a.user_agent || undefined,
    }));
  }
}
