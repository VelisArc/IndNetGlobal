import {
  Body,
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  UseGuards,
  ParseUUIDPipe,
  Req,
  Query,
} from '@nestjs/common';
import { SecurityCenterService } from './service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';

const securityRoles = [
  Role.SUPER_ADMIN,
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.ORG_ADMIN,
  Role.APPROVER,
];

@Controller('api/v1/private/security-center')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class SecurityCenterController {
  constructor(private readonly security: SecurityCenterService) {}

  @Get('mfa')
  @Roles(...securityRoles)
  async mfa(@Req() req: any) {
    return this.security.getMfa(req.user.organization_id, req.user.id);
  }

  @Post('mfa/setup')
  @Roles(...securityRoles)
  async setup(@Req() req: any, @Body() body: any) {
    return this.security.setupMfa(req.user.organization_id, req.user.id, body);
  }

  @Post('mfa/verify')
  @Roles(...securityRoles)
  async verify(@Req() req: any) {
    return this.security.verifyMfa(req.user.organization_id, req.user.id);
  }

  @Get('devices')
  @Roles(...securityRoles)
  async devices(@Req() req: any) {
    return this.security.listDevices(req.user.organization_id, req.user.id);
  }

  @Post('devices/register')
  @Roles(...securityRoles)
  async registerDevice(@Req() req: any, @Body() body: any) {
    return this.security.registerDevice(req.user.organization_id, req.user.id, body);
  }

  @Post('events/log')
  @Roles(...securityRoles)
  async logEvent(@Req() req: any, @Body() body: any) {
    return this.security.logEvent(req.user.organization_id, body);
  }

  @Get('events')
  @Roles(...securityRoles)
  async events(@Req() req: any, @Query('limit') limit = '100') {
    return this.security.listEvents(req.user.organization_id, parseInt(limit, 10));
  }

  @Post('sessions')
  @Roles(...securityRoles)
  async createSession(@Req() req: any, @Body() body: any) {
    return this.security.createSession(req.user.organization_id, req.user.id, body);
  }

  @Get('sessions')
  @Roles(...securityRoles)
  async sessions(@Req() req: any) {
    return this.security.listSessions(req.user.organization_id, req.user.id);
  }

  @Delete('sessions/:id')
  @Roles(...securityRoles)
  async revoke(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    await this.security.revokeSession(id, req.user.organization_id);
    return { revoked: true };
  }
}
