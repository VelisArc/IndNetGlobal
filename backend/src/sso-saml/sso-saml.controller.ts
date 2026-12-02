import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { SamlService } from './sso-saml.service';
import { parsePagination } from '../utils/validation.util';

const WRITE_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
];

const READ_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.APPROVER,
  Role.FINANCE_VIEWER,
  Role.VIEWER,
];

@Controller('api/v1/private/sso/saml')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class SamlController {
  constructor(private readonly samlService: SamlService) {}

  @Get('providers')
  @Roles(...READ_ROLES)
  list(@Req() req: any) {
    return this.samlService.listProviders(req.user.organization_id);
  }

  @Post('providers')
  @Roles(...WRITE_ROLES)
  create(@Req() req: any, @Body() body: any) {
    return this.samlService.createProvider(req.user.organization_id, req.user.id, body);
  }

  @Get('providers/:id')
  @Roles(...READ_ROLES)
  detail(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.samlService.getProvider(req.user.organization_id, id);
  }

  @Patch('providers/:id')
  @Roles(...WRITE_ROLES)
  update(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.samlService.updateProvider(req.user.organization_id, id, req.user.id, body);
  }

  @Delete('providers/:id')
  @Roles(...WRITE_ROLES)
  remove(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.samlService.deleteProvider(req.user.organization_id, id, req.user.id);
  }

  @Patch('providers/:id/toggle')
  @Roles(...WRITE_ROLES)
  toggle(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: { is_active: boolean }) {
    return this.samlService.toggleProvider(req.user.organization_id, id, req.user.id, Boolean(body?.is_active));
  }

  @Post('login/initiate')
  @Roles(...READ_ROLES)
  async initiate(@Req() req: any, @Body() body: { provider_id: string; relay_state?: string }) {
    return this.samlService.initiateLogin(req.user.organization_id, body.provider_id, {
      relay_state: body.relay_state,
      ip_address: req.ip,
      user_agent: req.headers['user-agent'],
    });
  }

  @Post('login/acs')
  @Roles(...READ_ROLES)
  async acs(@Req() req: any, @Body() body: { session_id: string; SAMLResponse: string }) {
    return this.samlService.processResponse(req.user.organization_id, body.session_id, body.SAMLResponse);
  }

  @Get('metadata/:id')
  @Roles(...READ_ROLES)
  metadata(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.samlService.getMetadata(req.user.organization_id, id);
  }

  @Get('sessions')
  @Roles(...READ_ROLES)
  sessions(@Req() req: any, @Query('status') status?: string, @Query('limit') limit?: string) {
    const pagination = parsePagination({ page: '1', limit }, { defaultLimit: 50, maxLimit: 200 });
    return this.samlService.getLoginSessions(req.user.organization_id, {
      status,
      limit: pagination.limit,
    });
  }
}
