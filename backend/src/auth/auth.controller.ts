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
} from '@nestjs/common';
import { AuthService } from './services/auth.service';
import { SessionService } from './services/session.service';
import { TOTPService } from './services/totp.service';
import { AuthSecurityService } from './services/auth-security.service';
import { EmailService } from './services/email.service';
import { Public } from './decorators/public.decorator';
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
} from './dto/index';
import { Session } from './entities/session.entity';
import { AuthResult } from './services/auth.service';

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

  @Public()
  @Get('health/smtp')
  async smtpHealth() {
    const config = this.emailService.getConfig();
    const verify = await this.emailService.verifyConnection();
    return {
      ...config,
      verify,
      timestamp: new Date().toISOString(),
    };
  }

  @Public()
  @Post('register')
  async register(@Body() dto: RegisterDto): Promise<AuthResult> {
    return this.authService.register(dto);
  }

  @Public()
  @Post('login')
  async login(@Body() dto: LoginDto): Promise<AuthResult> {
    const result = await this.authService.login(
      dto.email,
      dto.password,
      dto.mfa_token,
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
  @Post('forgot-password')
  async forgotPassword(
    @Body() dto: ForgotPasswordDto,
  ): Promise<{ message: string }> {
    return this.authService.forgotPassword(dto.email);
  }

  @Public()
  @Post('verify-otp')
  async verifyOtp(
    @Body() dto: VerifyOtpDto,
  ): Promise<{ valid: boolean; reset_token: string; expires_in: number }> {
    return this.authService.verifyOtp(dto.email, dto.otp);
  }

  @Public()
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
  @Post('resend-otp')
  async resendOTP(@Body() dto: ResendOTPDto): Promise<{ message: string }> {
    return this.authService.resendOTP(dto.email);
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
  async disable2FA(@Req() req: any): Promise<{ message: string }> {
    await this.totpService.disable(req.user.id);
    return { message: '2FA disabled' };
  }

  @Post('invite')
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
  async getInvitations(@Req() req: any) {
    return this.authService.getPendingInvitations(req.user.organization_id);
  }

  @Delete('invitations/:id')
  async revokeInvitation(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    await this.authService.revokeInvitation(id, req.user.organization_id);
    return { message: 'Invitation revoked' };
  }

  @Get('sessions')
  async getSessions(@Req() req: any): Promise<Session[]> {
    return this.sessionService.getUserSessions(req.user.id);
  }

  @Delete('sessions/:id')
  async revokeSession(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) sessionId: string,
  ): Promise<{ message: string }> {
    await this.sessionService.revoke(sessionId);
    return { message: 'Session revoked' };
  }

  @Public()
  @Post('accept-invite')
  async acceptInvite(@Body() dto: any): Promise<AuthResult> {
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
        default_role: body.default_role || 'user',
        auto_provision: body.auto_provision ?? false,
      },
    );
  }

  @Get('sso/providers')
  async listSSO(@Req() req: any) {
    return await this.authSecurityService.listSSOProviders(
      req.user.organization_id,
    );
  }

  @Delete('sso/providers/:id')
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
    @Param('provider') provider: 'google' | 'linkedin' | 'github' | 'microsoft',
  ) {
    const state = this.authSecurityService.generateOAuthState();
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
  @Post('oauth/:provider/callback')
  async oauthCallback(
    @Param('provider') provider: 'google' | 'linkedin' | 'github' | 'microsoft',
    @Body()
    body: {
      code: string;
      organization_id?: string;
      email?: string;
      name?: string;
      picture?: string;
      provider_id?: string;
      access_token?: string;
    },
  ) {
    if (!body.organization_id) {
      throw new BadRequestException('organization_id is required.');
    }
    if (!body.email || !body.provider_id || !body.access_token) {
      throw new BadRequestException(
        'OAuth callback requires provider identity and access token.',
      );
    }
    return await this.authSecurityService.handleOAuthLogin(
      body.organization_id,
      provider,
      {
        email: body.email,
        name: body.name || body.email,
        picture: body.picture,
        provider_id: body.provider_id,
        access_token: body.access_token,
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
