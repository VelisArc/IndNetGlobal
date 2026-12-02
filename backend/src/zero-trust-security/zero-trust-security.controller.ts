import {
  Body,
  Controller,
  Get,
  Post,
  Req,
  UseGuards,
  Query,
  Param,
  ParseUUIDPipe,
  Patch,
} from '@nestjs/common';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { ZeroTrustSecurityService } from './zero-trust-security.service';

const READ_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PLATFORM_AUDITOR,
  Role.VIEWER,
];

const WRITE_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PLATFORM_ADMIN,
];

@Controller('api/v1/private/security')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class ZeroTrustSecurityController {
  constructor(private readonly security: ZeroTrustSecurityService) {}

  // ------------------------------------------------------------ SSO
  @Get('sso')
  @Roles(...READ_ROLES)
  listSso(@Req() req: any) {
    return this.security.listSsoProviders(req.user.organization_id);
  }

  @Post('sso')
  @Roles(...WRITE_ROLES)
  createSso(@Req() req: any, @Body() body: any) {
    return this.security.createSsoProvider(req.user, body);
  }

  @Post('sso/:id/activate')
  @Roles(...WRITE_ROLES)
  activateSso(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.security.activateSsoProvider(req.user, id);
  }

  @Post('sso/login-url')
  @Roles(...READ_ROLES)
  getSsoLoginUrl(
    @Req() req: any,
    @Body() body: { provider_id: string; redirect_to?: string },
  ) {
    return this.security.getSsoLoginUrl(req.user.organization_id, body.provider_id, body.redirect_to);
  }

  // ------------------------------------------------------------ TOTP
  @Get('totp')
  @Roles(...READ_ROLES)
  listTotp(@Req() req: any) {
    return this.security.listTotpDevices(req.user.organization_id, req.user.id);
  }

  @Post('totp')
  @Roles(...WRITE_ROLES)
  createTotp(
    @Req() req: any,
    @Body() body: { device_name: string; secret: string; is_primary?: boolean },
  ) {
    return this.security.createTotpDevice(req.user, req.user.id, body);
  }

  @Post('totp/:id/verify')
  @Roles(...WRITE_ROLES)
  verifyTotp(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { token: string; backup_code?: string },
  ) {
    return this.security.verifyTotpDevice(req.user.organization_id, req.user.id, id, body);
  }

  @Post('totp/validate')
  @Roles(...READ_ROLES)
  validateTotp(@Req() req: any, @Body() body: { token: string }) {
    return this.security.validateTotpToken(req.user.organization_id, req.user.id, body);
  }

  // ------------------------------------------------------------ Sessions
  @Get('sessions')
  @Roles(...READ_ROLES)
  listSessions(@Req() req: any) {
    return this.security.listSessionDevices(req.user.organization_id, req.user.id);
  }

  @Post('sessions/:id/revoke')
  @Roles(...WRITE_ROLES)
  revokeSession(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { reason?: string },
  ) {
    return this.security.revokeSession(req.user.organization_id, req.user.id, id, body);
  }

  @Post('sessions/revoke-all')
  @Roles(...WRITE_ROLES)
  revokeAllSessions(
    @Req() req: any,
    @Body() body: { except_session_id?: string },
  ) {
    return this.security.revokeAllSessions(req.user.organization_id, req.user.id, body.except_session_id);
  }

  @Post('sessions/:id/suspicious')
  @Roles(...WRITE_ROLES)
  markSuspicious(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.security.markSuspicious(req.user.organization_id, req.user.id, id);
  }

  // ------------------------------------------------------------ Breach Events
  @Get('breach-events')
  @Roles(...READ_ROLES)
  listBreachEvents(
    @Req() req: any,
    @Query('event_type') eventType?: string,
    @Query('severity') severity?: string,
    @Query('status') status?: string,
  ) {
    return this.security.listBreachEvents(req.user.organization_id, {
      event_type: eventType,
      severity,
      status,
    });
  }

  @Post('breach-events')
  @Roles(...READ_ROLES)
  recordBreachEvent(@Req() req: any, @Body() body: any) {
    return this.security.recordBreachEvent(req.user, body);
  }

  @Patch('breach-events/:id/resolve')
  @Roles(...WRITE_ROLES)
  resolveBreachEvent(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { status: string; resolution_note?: string },
  ) {
    return this.security.resolveBreachEvent(req.user, id, body);
  }

  // ------------------------------------------------------------ Access Policies
  @Get('access-policies')
  @Roles(...READ_ROLES)
  listAccessPolicies(@Req() req: any) {
    return this.security.listAccessPolicies(req.user.organization_id);
  }

  @Post('access-policies')
  @Roles(...WRITE_ROLES)
  createAccessPolicy(@Req() req: any, @Body() body: any) {
    return this.security.createAccessPolicy(req.user, body);
  }

  @Post('access-policies/evaluate')
  @Roles(...READ_ROLES)
  evaluateAccess(@Req() req: any, @Body() body: any) {
    return this.security.evaluateAccess(req.user.organization_id, body);
  }

  // ------------------------------------------------------------ Summary
  @Get('summary')
  @Roles(...READ_ROLES)
  getSummary(@Req() req: any) {
    return this.security.getSecuritySummary(req.user.organization_id);
  }
}
