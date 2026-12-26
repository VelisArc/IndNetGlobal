import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Param,
  Body,
  BadRequestException,
  NotFoundException,
  Req,
  ServiceUnavailableException,
  UseGuards,
  UsePipes,
  ValidationPipe,
  Query,
  ParseUUIDPipe,
  Res,
} from '@nestjs/common';
import { AuthService } from './services/auth.service';
import { SessionService } from './services/session.service';
import { TOTPService } from './services/totp.service';
import { AuthSecurityService } from './services/auth-security.service';
import { PrivacyDeletionService } from './services/privacy-deletion.service';
import { AccountDataExportService } from './services/account-data-export.service';
import { EmailService } from './services/email.service';
import { Public } from './decorators/public.decorator';
import { Roles } from './decorators/roles.decorator';
import { RolesGuard } from './guards/roles.guard';
import {
  Role,
  LoginDto,
  RegisterDto,
  RegisterStartDto,
  RegisterVerifyOtpDto,
  RegisterResendOtpDto,
  RegisterCompleteDto,
  RefreshTokenDto,
  ForgotPasswordDto,
  ResetPasswordDto,
  VerifyEmailDto,
  Verify2FADto,
  ResendOTPDto,
  InviteMemberDto,
  AcceptInviteDto,
  UpdateUserDto,
  ChangePasswordDto,
  VerifyOtpDto,
  Disable2FADto,
  RequestAccountDeletionDto,
  ConfirmAccountDeletionDto,
  ReactivateAccountRequestDto,
  ReactivateAccountConfirmDto,
} from './dto/index';
import { Session } from './entities/session.entity';
import { AuthResult } from './services/auth.service';
import { Throttle } from '@nestjs/throttler';
import { FeatureFlagGuard } from '../platform-flags/feature-flag.guard';
import { RequiresFeatureFlag } from '../platform-flags/feature-flag.decorator';
import { getClientIp } from '../utils/request-client.util';
import { parseBoundedInt, requireString } from '../utils/validation.util';
import { appConfig } from '../config/app.config';

const OAUTH_STATE_COOKIE = 'indnet_oauth_state';

function readCookie(
  header: string | undefined,
  name: string,
): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index < 0) continue;
    if (part.slice(0, index).trim() !== name) continue;
    try {
      return decodeURIComponent(part.slice(index + 1).trim());
    } catch {
      return undefined;
    }
  }
  return undefined;
}

@Controller('api/v1/auth')
@UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly sessionService: SessionService,
    private readonly totpService: TOTPService,
    private readonly authSecurityService: AuthSecurityService,
    private readonly privacyDeletion: PrivacyDeletionService,
    private readonly accountExport: AccountDataExportService,
    private readonly emailService: EmailService,
  ) {}

  @Get('me')
  async me(@Req() req: any) {
    const user = await this.authService.findUser(req.user?.id);
    if (!user) {
      throw new BadRequestException('User not found');
    }
    return {
      id: user.id,
      email: user.email,
      organization_id: user.organization_id,
      role: user.role,
      first_name: user.first_name || undefined,
      last_name: user.last_name || undefined,
      phone: user.phone || undefined,
      country_code: user.country_code || undefined,
      address_line: user.address_line || undefined,
      city: user.city || undefined,
      country: user.country || undefined,
      email_verified: !!user.email_verified,
      requires2FA: !!user.totp_secret,
    };
  }

  @Public()
  @Get('health/smtp')
  async smtpHealth() {
    // Public probe: do not expose SMTP host/user or raw error details.
    const config = this.emailService.getConfig();
    const verify = await this.emailService.verifyConnection();
    return {
      configured: config.configured,
      ok: verify.ok,
      timestamp: new Date().toISOString(),
    };
  }

  @Public()
  // Registration sends a verification email, so the per-IP rate doubles as an
  // outbound-mail guard against inbox flooding.
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @UseGuards(FeatureFlagGuard)
  @RequiresFeatureFlag('public_registration')
  @Post('register')
  async register(@Body() dto: RegisterDto): Promise<AuthResult> {
    return this.authService.register(dto);
  }

  // Two-step sign-up used by the web app: identity -> emailed code -> contact
  // details. The account row is only created by the last step.
  @Public()
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @UseGuards(FeatureFlagGuard)
  @RequiresFeatureFlag('public_registration')
  @Post('register/start')
  async registerStart(@Body() dto: RegisterStartDto, @Req() req: any) {
    return this.authService.startRegistration(dto, getClientIp(req));
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @UseGuards(FeatureFlagGuard)
  @RequiresFeatureFlag('public_registration')
  @Post('register/verify-otp')
  async registerVerifyOtp(@Body() dto: RegisterVerifyOtpDto) {
    return this.authService.verifyRegistrationOtp(dto.email, dto.otp);
  }

  @Public()
  @Throttle({ default: { limit: 3, ttl: 60000 } })
  @UseGuards(FeatureFlagGuard)
  @RequiresFeatureFlag('public_registration')
  @Post('register/resend-otp')
  async registerResendOtp(@Body() dto: RegisterResendOtpDto) {
    return this.authService.resendRegistrationOtp(dto.email);
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @UseGuards(FeatureFlagGuard)
  @RequiresFeatureFlag('public_registration')
  @Post('register/complete')
  async registerComplete(
    @Body() dto: RegisterCompleteDto,
  ): Promise<AuthResult> {
    return this.authService.completeRegistration(dto);
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('login')
  async login(@Body() dto: LoginDto, @Req() req: any): Promise<AuthResult> {
    const result = await this.authService.login(
      dto.email,
      dto.password,
      dto.mfa_token,
      {
        rememberMe: dto.remember_me === true,
        ipAddress: getClientIp(req),
        userAgent: req.headers?.['user-agent'],
      },
    );
    return result;
  }

  @Public()
  @Post('refresh-token')
  async refreshToken(@Body() dto: RefreshTokenDto): Promise<{
    access_token: string;
    refresh_token: string;
    expires_in: number;
    token_type: 'Bearer';
    sessionId: string;
  }> {
    return this.authService.refreshToken(dto.refresh_token);
  }

  @Post('logout')
  async logout(@Req() req: any): Promise<{ message: string }> {
    await this.authService.logout(req.user.id, req.headers['x-session-id']);
    return { message: 'Logged out successfully' };
  }

  @Post('logout-all')
  async logoutAll(@Req() req: any): Promise<{ message: string }> {
    await this.authService.logoutAll(req.user.id);
    return { message: 'All sessions logged out' };
  }

  @Public()
  @Throttle({ default: { limit: 3, ttl: 60000 } })
  @Post('forgot-password')
  async forgotPassword(
    @Body() dto: ForgotPasswordDto,
  ): Promise<{ message: string }> {
    return this.authService.forgotPassword(dto.email);
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('verify-otp')
  async verifyOtp(
    @Body() dto: VerifyOtpDto,
  ): Promise<{ valid: boolean; reset_token: string; expires_in: number }> {
    return this.authService.verifyOtp(dto.email, dto.otp);
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post('reset-password')
  async resetPassword(
    @Body() dto: ResetPasswordDto,
  ): Promise<{ message: string }> {
    if (dto.password !== dto.confirm_password) {
      throw new BadRequestException('Passwords do not match');
    }
    return this.authService.resetPassword(
      dto.email,
      dto.reset_token,
      dto.password,
    );
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('verify-email')
  async verifyEmail(@Body() dto: VerifyEmailDto): Promise<{ message: string }> {
    await this.authService.verifyEmail(dto.token);
    return { message: 'Email verified successfully' };
  }

  @Public()
  @Throttle({ default: { limit: 3, ttl: 60000 } })
  @Post('resend-otp')
  async resendOTP(@Body() dto: ResendOTPDto): Promise<{ message: string }> {
    return this.authService.resendOTP(dto.email);
  }

  /**
   * Authenticated resend used by the workspace banner. Sending the mail for
   * the signed-in address avoids trusting an email address from the body.
   */
  @Throttle({ default: { limit: 3, ttl: 60000 } })
  @Post('resend-verification')
  async resendVerification(
    @Req() req: any,
  ): Promise<{ message: string; verified: boolean }> {
    return this.authService.resendVerification(req.user.id);
  }

  @Get('2fa/status')
  async twoFactorStatus(@Req() req: any) {
    return this.totpService.getStatus(req.user.id);
  }

  @Post('2fa/setup')
  async setup2FA(@Req() req: any): Promise<{ secret: string; qrCode: string }> {
    return this.totpService.enableAndGetSecret(req.user.id);
  }

  @Post('2fa/verify')
  async verify2FA(
    @Body() dto: Verify2FADto,
    @Req() req: any,
  ): Promise<{ verified: boolean }> {
    return this.totpService.verifyAndEnable(req.user.id, dto.code);
  }

  @Delete('2fa/disable')
  async disable2FA(
    @Req() req: any,
    @Body() dto: Disable2FADto,
  ): Promise<{ message: string }> {
    await this.totpService.disable(req.user.id, dto?.code);
    return { message: '2FA disabled' };
  }

  @Post('invite')
  @UseGuards(RolesGuard)
  @Roles('super_admin', 'org_admin')
  async inviteMember(
    @Req() req: any,
    @Body() dto: InviteMemberDto,
  ): Promise<any> {
    return this.authService.inviteMember(
      req.user.organization_id,
      req.user.id,
      dto,
    );
  }

  @Get('invitations')
  @UseGuards(RolesGuard)
  @Roles('super_admin', 'org_admin')
  async getInvitations(@Req() req: any) {
    const invitations = await this.authService.getPendingInvitations(
      req.user.organization_id,
    );
    // Never expose the invite token through the listings endpoint.
    return invitations.map(({ token, ...invitation }: any) => invitation);
  }

  @Delete('invitations/:id')
  @UseGuards(RolesGuard)
  @Roles('super_admin', 'org_admin')
  async revokeInvitation(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    await this.authService.revokeInvitation(id, req.user.organization_id);
    return { message: 'Invitation revoked' };
  }

  @Get('sessions')
  async getSessions(@Req() req: any): Promise<Partial<Session>[]> {
    const sessions = await this.sessionService.getUserSessions(req.user.id);
    // token_hash is a credential-adjacent value; keep it server-side.
    return sessions.map(({ token_hash, ...session }) => session);
  }

  @Delete('sessions/:id')
  async revokeSession(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) sessionId: string,
  ): Promise<{ message: string }> {
    await this.sessionService.revoke(sessionId, req.user.id);
    return { message: 'Session revoked' };
  }

  @Public()
  @Post('accept-invite')
  async acceptInvite(@Body() dto: AcceptInviteDto): Promise<AuthResult> {
    return this.authService.acceptInvite({
      token: dto.token,
      password: dto.password,
      first_name: dto.first_name,
      last_name: dto.last_name,
      phone: dto.phone,
    });
  }

  @Post('change-password')
  async changePassword(
    @Req() req: any,
    @Body() dto: ChangePasswordDto,
  ): Promise<{ message: string }> {
    return this.authService.changePassword(
      req.user.id,
      dto.current_password,
      dto.new_password,
      req.headers['x-session-id'],
    );
  }

  @Post('update-profile')
  async updateProfile(@Req() req: any, @Body() dto: any): Promise<any> {
    if (!dto || typeof dto !== 'object' || Object.keys(dto).length === 0) {
      throw new BadRequestException('At least one profile field is required');
    }
    return this.authService.updateProfile(req.user.id, dto);
  }

  @Post('update-address')
  async updateAddress(@Req() req: any, @Body() dto: any): Promise<any> {
    if (!dto || typeof dto !== 'object' || Object.keys(dto).length === 0) {
      throw new BadRequestException('At least one address field is required');
    }
    return this.authService.updateAddress(req.user.id, dto);
  }

  // ============================================================
  // SSO Configuration
  // ============================================================

  @Post('sso/providers')
  @UseGuards(RolesGuard)
  @Roles('super_admin', 'org_admin')
  async registerSSO(
    @Req() req: any,
    @Body()
    body: {
      type:
        | 'saml'
        | 'oidc'
        | 'oauth2'
        | 'google_workspace'
        | 'azure_ad'
        | 'okta'
        | 'ldap';
      name: string;
      enabled?: boolean;
      config: any;
      domain_whitelist?: string[];
      default_role?: string;
      auto_provision?: boolean;
    },
  ) {
    return await this.authSecurityService.registerSSOProvider(
      req.user.organization_id,
      {
        type: body.type,
        name: body.name,
        enabled: body.enabled ?? true,
        config: body.config || {},
        domain_whitelist: body.domain_whitelist || [],
        default_role: body.default_role || 'viewer',
        auto_provision: body.auto_provision ?? false,
      },
    );
  }

  @Get('sso/providers')
  @UseGuards(RolesGuard)
  @Roles('super_admin', 'org_admin')
  async listSSO(@Req() req: any) {
    return await this.authSecurityService.listSSOProviders(
      req.user.organization_id,
    );
  }

  @Delete('sso/providers/:id')
  @UseGuards(RolesGuard)
  @Roles('super_admin', 'org_admin')
  async removeSSO(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    const removed = await this.authSecurityService.removeSSOProvider(
      req.user.organization_id,
      id,
    );
    if (!removed) throw new NotFoundException('SSO provider not found');
    return { removed: true, id };
  }

  // ============================================================
  // OAuth Login Flow
  // ============================================================

  @Public()
  @Get('oauth/:provider/url')
  async oauthUrl(
    @Param('provider') provider: 'google' | 'github' | 'microsoft',
    @Query('frontend_origin') frontendOrigin: string | undefined,
    @Req() req: any,
    @Res({ passthrough: true }) res: any,
  ) {
    if (!['google', 'github', 'microsoft'].includes(provider)) {
      throw new BadRequestException(`${provider} OAuth is not supported.`);
    }
    const clientId = process.env[`${provider.toUpperCase()}_CLIENT_ID`];
    if (!clientId) {
      throw new ServiceUnavailableException(
        `${provider} OAuth is not configured.`,
      );
    }
    const userAgent = String(req.headers?.['user-agent'] || '');
    const state = this.authSecurityService.generateOAuthState(
      provider,
      userAgent,
      frontendOrigin,
    );
    res.cookie(OAUTH_STATE_COOKIE, state, {
      httpOnly: true,
      sameSite: 'lax',
      secure: appConfig.nodeEnv === 'production',
      path: '/api/v1/auth/oauth',
      maxAge: 10 * 60 * 1000,
    });
    const redirectUri = this.providerRedirectUri(provider);
    const url = this.authSecurityService.buildOAuthUrl(
      provider,
      clientId,
      redirectUri,
      state,
    );
    return { provider, url, state };
  }

  /** One source of truth for the callback URL used by both OAuth legs. */
  private providerRedirectUri(provider: string): string {
    return (
      process.env[`${provider.toUpperCase()}_REDIRECT_URI`] ||
      `${process.env.BACKEND_URL || 'http://localhost:3001'}/api/v1/auth/oauth/${provider}/callback`
    );
  }

  @Public()
  @Get('oauth/:provider/callback')
  async oauthCallbackRedirect(
    @Param('provider') provider: 'google' | 'github' | 'microsoft',
    @Query('code') code: string | undefined,
    @Query('state') state: string | undefined,
    @Query('error') oauthError: string | undefined,
    @Req() req: any,
    @Res() res: any,
  ) {
    const frontendUrl = (
      process.env.FRONTEND_URL || 'http://localhost:3000'
    ).replace(/\/+$/, '');
    try {
      if (!['google', 'github', 'microsoft'].includes(provider)) {
        throw new BadRequestException(`${provider} OAuth is not supported.`);
      }
      if (oauthError) {
        throw new BadRequestException(`OAuth was cancelled (${oauthError})`);
      }
      if (!code || !state) {
        throw new BadRequestException(
          'OAuth callback is missing code or state.',
        );
      }
      this.authSecurityService.assertOAuthStateBinding(
        state,
        readCookie(req.headers?.cookie, OAUTH_STATE_COOKIE),
        String(req.headers?.['user-agent'] || ''),
      );
      res.clearCookie(OAUTH_STATE_COOKIE, {
        path: '/api/v1/auth/oauth',
      });
      const redirectUri = this.providerRedirectUri(provider);
      const { accessToken, idToken } =
        await this.authSecurityService.exchangeOAuthCode(
          provider,
          code,
          redirectUri,
        );
      const result = await this.authSecurityService.handleOAuthLogin(
        '',
        provider,
        { access_token: accessToken, id_token: idToken, state },
      );
      const fragment = new URLSearchParams({
        access_token: result.access_token,
        refresh_token: result.refresh_token,
        session_id: result.sessionId,
        is_new: String(result.is_new),
      }).toString();
      // Return to the same public site that started the flow (both indnet.in
      // and indnetglobal.com are allow-listed) instead of forcing a domain.
      const target = (result.frontend_origin || frontendUrl).replace(
        /\/+$/,
        '',
      );
      return res.redirect(302, `${target}/auth/callback#${fragment}`);
    } catch (err: any) {
      const raw = Array.isArray(err?.message) ? err.message[0] : err?.message;
      const message = String(raw || 'OAuth sign-in failed');
      const target = (
        this.authSecurityService.resolveOAuthFrontendOrigin(state) ||
        frontendUrl
      ).replace(/\/+$/, '');
      return res.redirect(
        302,
        `${target}/login#oauth_error=${encodeURIComponent(message)}`,
      );
    }
  }

  @Public()
  @Post('oauth/:provider/callback')
  async oauthCallback(
    @Param('provider') provider: 'google' | 'github' | 'microsoft',
    @Body()
    body: {
      code?: string;
      state?: string;
      organization_id?: string;
      name?: string;
      picture?: string;
      access_token?: string;
    },
    @Req() req: any,
  ) {
    if (!['google', 'github', 'microsoft'].includes(provider)) {
      throw new BadRequestException(`${provider} OAuth is not supported.`);
    }
    if (!body.state || !body.access_token) {
      throw new BadRequestException(
        'OAuth callback requires state and provider access token.',
      );
    }
    // Same login-CSRF binding as the redirect flow. Browsers that drop the
    // cross-site cookie still have to present the original user agent.
    this.authSecurityService.assertOAuthStateBinding(
      body.state,
      readCookie(req.headers?.cookie, OAUTH_STATE_COOKIE),
      String(req.headers?.['user-agent'] || ''),
    );
    return await this.authSecurityService.handleOAuthLogin(
      // Never let the client choose which organisation a new OAuth account
      // joins. SSO domain mapping is enforced server-side; otherwise the
      // account receives its own personal organisation.
      '',
      provider,
      {
        name: body.name,
        picture: body.picture,
        access_token: body.access_token,
        state: body.state,
      },
    );
  }

  // ============================================================
  // Device Management
  // ============================================================

  @Post('devices')
  async registerDevice(
    @Req() req: any,
    @Body()
    body: {
      device_name?: string;
      device_type?: 'desktop' | 'mobile' | 'tablet' | 'unknown';
      os?: string;
      browser?: string;
      ip_address?: string;
      is_trusted?: boolean;
    },
  ) {
    if (!body || typeof body !== 'object' || Object.keys(body).length === 0) {
      throw new BadRequestException(
        'At least one device field is required (device_name, device_type, os or browser)',
      );
    }
    // Clients send partial device metadata; every column is NOT NULL, so fill
    // safe defaults instead of failing at the database layer.
    const allowedTypes = ['desktop', 'mobile', 'tablet', 'unknown'];
    const text = (value: unknown, fallback: string, max: number) => {
      const trimmed = typeof value === 'string' ? value.trim() : '';
      return (trimmed || fallback).slice(0, max);
    };
    const requestedType = body?.device_type;
    return await this.authSecurityService.registerDevice(req.user.id, {
      device_name: text(body?.device_name, 'Unknown device', 150),
      device_type:
        requestedType && allowedTypes.includes(requestedType)
          ? requestedType
          : 'unknown',
      os: text(body?.os, 'Unknown OS', 100),
      browser: text(body?.browser, 'Unknown browser', 100),
      ip_address: text(body?.ip_address || getClientIp(req), 'unknown', 64),
      is_trusted: body?.is_trusted === true,
    });
  }

  @Get('devices')
  async listDevices(@Req() req: any) {
    return await this.authSecurityService.listDevices(req.user.id);
  }

  @Post('devices/:id/trust')
  async trustDevice(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    const device = await this.authSecurityService.trustDevice(req.user.id, id);
    if (!device) throw new NotFoundException('Device not found');
    return device;
  }

  @Delete('devices/:id')
  async removeDevice(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    const removed = await this.authSecurityService.removeDevice(
      req.user.id,
      id,
    );
    if (!removed) throw new NotFoundException('Device not found');
    return { removed: true, id };
  }

  // ============================================================
  // Backup Codes
  // ============================================================

  @Post('2fa/backup-codes')
  async generateBackupCodes(@Req() req: any, @Body() body: { count?: number }) {
    return {
      codes: await this.authSecurityService.generateBackupCodes(
        req.user.id,
        body.count || 10,
      ),
    };
  }

  @Post('2fa/backup-codes/verify')
  async verifyBackupCode(@Req() req: any, @Body() body: { code: string }) {
    return {
      valid: await this.authSecurityService.verifyBackupCode(
        req.user.id,
        body.code,
      ),
    };
  }

  // ============================================================
  // Password Policy
  // ============================================================

  @Public()
  @Post('password/validate')
  async validatePassword(@Body() body: { password: string }) {
    return this.authSecurityService.validatePasswordPolicy(
      requireString(body?.password, 'password', {
        required: true,
        max: 200,
      }),
    );
  }

  // ============================================================
  // Login History & Suspicious Activity
  // ============================================================

  @Get('login-history')
  async loginHistory(@Req() req: any, @Query('limit') limit: string) {
    return await this.authSecurityService.getLoginHistory(
      req.user.id,
      parseBoundedInt(limit, 50, 1, 200),
    );
  }

  @Get('security/suspicious-activity')
  async suspiciousActivity(@Req() req: any) {
    return await this.authSecurityService.getSuspiciousActivities(req.user.id);
  }

  // ============================================================
  // Account Deletion & Reactivation Lifecycle (OTP Verified)
  // ============================================================

  @Get('account/deletion-status')
  async accountDeletionStatus(@Req() req: any) {
    return this.privacyDeletion.getDeletionStatus(req.user.id);
  }

  @Post('account/delete/request')
  @Throttle({ default: { limit: 3, ttl: 60000 } })
  async requestAccountDeletion(
    @Req() req: any,
    @Body() dto: RequestAccountDeletionDto,
  ) {
    return this.privacyDeletion.requestDeletionOtp(
      req.user.id,
      { reason: dto?.reason, feedback: dto?.feedback },
      {
        ip: getClientIp(req),
        userAgent: req.headers?.['user-agent'],
      },
    );
  }

  @Post('account/delete/confirm')
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  async confirmAccountDeletion(
    @Req() req: any,
    @Body() dto: ConfirmAccountDeletionDto,
  ) {
    return this.privacyDeletion.confirmDeletion(
      req.user.id,
      {
        otp: dto.otp,
        mfaCode: dto.mfa_code,
        reason: dto.reason,
        feedback: dto.feedback,
      },
      {
        ip: getClientIp(req),
        userAgent: req.headers?.['user-agent'],
      },
    );
  }

  @Public()
  @Throttle({ default: { limit: 3, ttl: 60000 } })
  @Post('account/reactivate/request')
  async requestAccountReactivation(
    @Req() req: any,
    @Body() dto: ReactivateAccountRequestDto,
  ) {
    return this.privacyDeletion.requestReactivationOtp(
      dto.email,
      dto.password,
      {
        ip: getClientIp(req),
        userAgent: req.headers?.['user-agent'],
      },
    );
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post('account/reactivate/confirm')
  async confirmAccountReactivation(
    @Req() req: any,
    @Body() dto: ReactivateAccountConfirmDto,
  ): Promise<AuthResult> {
    return this.privacyDeletion.confirmReactivation(
      dto.email,
      dto.password,
      dto.otp,
      dto.mfa_token,
      {
        ip: getClientIp(req),
        userAgent: req.headers?.['user-agent'],
      },
    );
  }

  // ============================================================
  // GDPR Data Export / Deletion
  // ============================================================

  @Get('gdpr/export')
  async gdprExport(@Req() req: any) {
    const account = await this.authSecurityService.exportUserDataGDPR(req.user.id);
    return { ...account, records: await this.accountExport.firstPages(req.user.id, req.user.organization_id) };
  }

  @Get('gdpr/export/records/:section')
  async gdprExportRecords(@Req() req: any, @Param('section') section: string, @Query('cursor') cursor?: string) {
    return this.accountExport.records(req.user.id, req.user.organization_id, section, cursor);
  }

  @Post('gdpr/delete/request')
  @Throttle({ default: { limit: 3, ttl: 60000 } })
  async requestGdprDelete(@Req() req: any, @Body() body: RequestAccountDeletionDto) {
    return this.privacyDeletion.requestDeletionOtp(
      req.user.id,
      { reason: body?.reason, feedback: body?.feedback },
      { ip: getClientIp(req), userAgent: req.headers?.['user-agent'] },
    );
  }

  @Post('gdpr/delete')
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  async gdprDelete(
    @Req() req: any,
    @Body()
    body: {
      otp?: string;
      confirmation?: string;
      mfa_code?: string;
      reason?: string;
      feedback?: string;
    },
  ) {
    return this.privacyDeletion.confirmDeletion(
      req.user.id,
      {
        otp: String(body?.otp || body?.confirmation || ''),
        mfaCode: body?.mfa_code,
        reason: body?.reason,
        feedback: body?.feedback,
      },
      { ip: getClientIp(req), userAgent: req.headers?.['user-agent'] },
    );
  }
}
