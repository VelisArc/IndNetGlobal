import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Req,
  UseGuards,
  ParseUUIDPipe,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { ApiManagementService } from './api-management.service';

const WRITE_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
];

const READ_ROLES = [...WRITE_ROLES, Role.VIEWER];

@Controller('api/v1/private/api-management')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class ApiManagementController {
  constructor(private readonly apiService: ApiManagementService) {}

  // ---------------------------------------------------------------- API keys

  @Get('keys')
  @Roles(...READ_ROLES)
  listApiKeys(@Req() req: any) {
    return this.apiService.listApiKeys(req.user.organization_id);
  }

  @Post('keys')
  @Roles(...WRITE_ROLES)
  createApiKey(@Req() req: any, @Body() body: any) {
    return this.apiService.createApiKey(req.user, body);
  }

  @Post('keys/:id/revoke')
  @Roles(...WRITE_ROLES)
  revokeApiKey(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.apiService.revokeApiKey(req.user, id);
  }

  @Post('keys/:id/rotate')
  @Roles(...WRITE_ROLES)
  rotateApiKey(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.apiService.rotateApiKey(req.user, id);
  }

  // ---------------------------------------------------------------- API versions

  @Get('versions')
  @Roles(...READ_ROLES)
  listApiVersions(@Req() req: any) {
    return this.apiService.listApiVersions(req.user.organization_id);
  }

  @Post('versions')
  @Roles(...WRITE_ROLES)
  createApiVersion(@Req() req: any, @Body() body: any) {
    return this.apiService.createApiVersion(req.user, body);
  }

  @Post('versions/:id/publish')
  @Roles(...WRITE_ROLES)
  publishApiVersion(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.apiService.publishApiVersion(req.user, id);
  }

  // ---------------------------------------------------------------- API docs

  @Get('docs')
  @Roles(...READ_ROLES)
  listApiDocs(@Req() req: any) {
    return this.apiService.listApiDocs(req.user.organization_id);
  }

  @Post('docs')
  @Roles(...WRITE_ROLES)
  createApiDoc(@Req() req: any, @Body() body: any) {
    return this.apiService.createApiDoc(req.user, body);
  }

  @Get('docs/:id')
  @Roles(...READ_ROLES)
  getApiDoc(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.apiService.getApiDoc(req.user.organization_id, id);
  }

  // ---------------------------------------------------------------- stats

  @Get('stats')
  @Roles(...READ_ROLES)
  getStats(@Req() req: any) {
    return this.apiService.getApiStats(req.user.organization_id);
  }
}
