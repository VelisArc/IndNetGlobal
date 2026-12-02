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
import { OidcService } from './services/oidc.service';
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

@Controller('api/v1/private/sso/oidc')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class OidcController {
  constructor(private readonly oidcService: OidcService) {}

  @Get('providers')
  @Roles(...READ_ROLES)
  list(@Req() req: any) {
    return this.oidcService.listProviders(req.user.organization_id);
  }

  @Post('providers')
  @Roles(...WRITE_ROLES)
  create(@Req() req: any, @Body() body: any) {
    return this.oidcService.createProvider(req.user.organization_id, req.user.id, body);
  }

  @Get('providers/:id')
  @Roles(...READ_ROLES)
  detail(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.oidcService.getProvider(req.user.organization_id, id);
  }

  @Patch('providers/:id/toggle')
  @Roles(...WRITE_ROLES)
  toggle(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: { is_active: boolean }) {
    return this.oidcService.toggleProvider(req.user.organization_id, id, req.user.id, Boolean(body?.is_active));
  }

  @Delete('providers/:id')
  @Roles(...WRITE_ROLES)
  remove(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.oidcService.deleteProvider(req.user.organization_id, id, req.user.id);
  }

  @Post('providers/:id/authorize')
  @Roles(...READ_ROLES)
  authorize(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: { redirect_uri?: string }) {
    return this.oidcService.getAuthorizationUrl(req.user.organization_id, id, body.redirect_uri);
  }

  @Post('callback')
  @Roles(...READ_ROLES)
  callback(@Req() req: any, @Body() body: { state: string; code: string }) {
    return this.oidcService.handleCallback(req.user.organization_id, body.state, body.code);
  }

  @Get('sessions')
  @Roles(...READ_ROLES)
  sessions(@Req() req: any, @Query('status') status?: string, @Query('limit') limit?: string) {
    const pagination = parsePagination({ page: '1', limit }, { defaultLimit: 50, maxLimit: 200 });
    return this.oidcService.getSessions(req.user.organization_id, { status, limit: pagination.limit });
  }
}
