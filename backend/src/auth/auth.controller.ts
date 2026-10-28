import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Param,
  Body,
  BadRequestException,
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
import { EmailService } from './services/email.service';
import { Public } from './decorators/public.decorator';
import { Roles } from './decorators/roles.decorator';
import { RolesGuard } from './guards/roles.guard';
import {
  Role,
  LoginDto,
  RegisterDto,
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
} from './dto/index';
import { Session } from './entities/session.entity';
import { AuthResult } from './services/auth.service';
import { Throttle } from '@nestjs/throttler';
import { FeatureFlagGuard } from '../platform-flags/feature-flag.guard';
import { RequiresFeatureFlag } from '../platform-flags/feature-flag.decorator';
import { getClientIp } from '../utils/request-client.util';

@Controller('api/v1/auth')
@UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly sessionService: SessionService,
    private readonly totpService: TOTPService,
    private readonly authSecurityService: AuthSecurityService,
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
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @UseGuards(FeatureFlagGuard)
  @RequiresFeatureFlag('public_registration')
  @Post('register')
  async register(@Body() dto: RegisterDto): Promise<AuthResult> {
    return this.authService.register(dto);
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
  @Throttle({ default: { limit: 5, ttl: 60000 } })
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
    await this.totpService.disable(req.user.id, dto.code);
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
    );
  }

  @Post('update-profile')
  async updateProfile(@Req() req: any, @Body() dto: any): Promise<any> {
    return this.authService.updateProfile(req.user.id, dto);
  }

  @Post('update-address')
  async updateAddress(@Req() req: any, @Body() dto: any): Promise<any> {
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
    return {
      removed: await this.authSecurityService.removeSSOProvider(
        req.user.organization_id,
        id,
      ),
    };
  }

  // ============================================================
  // OAuth Login Flow
  // ============================================================

  @Public()
  @Get('oauth/:provider/url')
  async oauthUrl(
    @Param('provider') provider: 'google' | 'github' | 'microsoft',
  ) {
    if (!['google', 'github', 'microsoft'].includes(provider)) {
      throw new BadRequestException(`${provider} OAuth is not supported.`);
    }
    const state = this.authSecurityService.generateOAuthState(provider);
    const clientId = process.env[`${provider.toUpperCase()}_CLIENT_ID`];
    if (!clientId) {
      throw new ServiceUnavailableException(
        `${provider} OAuth is not configured.`,
      );
    }
    const redirectUri =
      process.env[`${provider.toUpperCase()}_REDIRECT_URI`] ||
      `${process.env.BACKEND_URL || 'http://localhost:3001'}/api/v1/auth/oauth/${provider}/callback`;
    const url = this.authSecurityService.buildOAuthUrl(
      provider,
      clientId,
      redirectUri,
      state,
    );
    return { provider, url, state };
  }

  @Public()
  @Get('oauth/:provider/callback')
  async oauthCallbackRedirect(
    @Param('provider') provider: 'google' | 'github' | 'microsoft',
    @Query('code') code: string | undefined,
    @Query('state') state: string | undefined,
    @Query('error') oauthError: string | undefined,
    @Res() res: any,
  ) {
    const frontendUrl = (process.env.FRONTEND_URL || 'http://localhost:3000')
      .replace(/\/+$/, '');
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
      const redirectUri = `${process.env.BACKEND_URL || 'http://localhost:3001'}/api/v1/auth/oauth/${provider}/callback`;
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
      return res.redirect(302, `${frontendUrl}/auth/callback#${fragment}`);
    } catch (err: any) {
      const raw = Array.isArray(err?.message) ? err.message[0] : err?.message;
      const message = String(raw || 'OAuth sign-in failed');
      return res.redirect(
        302,
        `${frontendUrl}/login#oauth_error=${encodeURIComponent(message)}`,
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
  ) {
    if (!['google', 'github', 'microsoft'].includes(provider)) {
      throw new BadRequestException(`${provider} OAuth is not supported.`);
    }
    if (!body.state || !body.access_token) {
      throw new BadRequestException(
        'OAuth callback requires state and provider access token.',
      );
    }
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
      device_name: string;
      device_type: 'desktop' | 'mobile' | 'tablet' | 'unknown';
      os: string;
      browser: string;
      ip_address: string;
      is_trusted?: boolean;
    },
  ) {
    return await this.authSecurityService.registerDevice(req.user.id, {
      ...body,
      is_trusted: body.is_trusted ?? false,
    });
  }

  @Get('devices')
  async listDevices(@Req() req: any) {
    return await this.authSecurityService.listDevices(req.user.id);
  }

  @Post('devices/:id/trust')
  async trustDevice(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return await this.authSecurityService.trustDevice(req.user.id, id);
  }

  @Delete('devices/:id')
  async removeDevice(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return {
      removed: await this.authSecurityService.removeDevice(req.user.id, id),
    };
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
    return this.authSecurityService.validatePasswordPolicy(body.password);
  }

  // ============================================================
  // Login History & Suspicious Activity
  // ============================================================

  @Get('login-history')
  async loginHistory(@Req() req: any, @Query('limit') limit: string) {
    return await this.authSecurityService.getLoginHistory(
      req.user.id,
      limit ? parseInt(limit, 10) : 50,
    );
  }

  @Get('security/suspicious-activity')
  async suspiciousActivity(@Req() req: any) {
    return await this.authSecurityService.getSuspiciousActivities(req.user.id);
  }

  // ============================================================
  // GDPR Data Export / Deletion
  // ============================================================

  @Get('gdpr/export')
  async gdprExport(@Req() req: any) {
    return await this.authSecurityService.exportUserDataGDPR(req.user.id);
  }

  @Post('gdpr/delete')
  async gdprDelete(@Req() req: any) {
    return await this.authSecurityService.deleteUserDataGDPR(req.user.id);
  }
}
