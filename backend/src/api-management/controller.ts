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
} from '@nestjs/common';
import { ApiManagementService } from './service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';

const apiMgmtRoles = [Role.SUPER_ADMIN, Role.OWNER, Role.WORKSPACE_OWNER, Role.ORG_ADMIN];

@Controller('api/v1/private/api-management')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class ApiManagementController {
  constructor(private readonly api: ApiManagementService) {}

  @Get('keys')
  @Roles(...apiMgmtRoles)
  async keys(@Req() req: any) {
    return this.api.listKeys(req.user.organization_id);
  }

  @Post('keys')
  @Roles(...apiMgmtRoles)
  async createKey(@Req() req: any, @Body() body: any) {
    return this.api.createKey(req.user.organization_id, req.user.id, body);
  }

  @Get('keys/:id')
  @Roles(...apiMgmtRoles)
  async getKey(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.api.getKey(id, req.user.organization_id);
  }

  @Delete('keys/:id/revoke')
  @Roles(...apiMgmtRoles)
  async revokeKey(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    await this.api.revokeKey(id, req.user.organization_id);
    return { revoked: true };
  }

  @Get('versions')
  @Roles(...apiMgmtRoles)
  async versions(@Req() req: any) {
    return this.api.listVersions(req.user.organization_id);
  }

  @Post('versions')
  @Roles(...apiMgmtRoles)
  async createVersion(@Req() req: any, @Body() body: any) {
    return this.api.createVersion(req.user.organization_id, req.user.id, body);
  }

  @Get('docs')
  @Roles(...apiMgmtRoles)
  async docs(@Req() req: any) {
    return this.api.listDocs(req.user.organization_id);
  }

  @Post('docs')
  @Roles(...apiMgmtRoles)
  async createDoc(@Req() req: any, @Body() body: any) {
    return this.api.createDoc(req.user.organization_id, req.user.id, body);
  }

  @Get('docs/:id/view')
  @Roles(...apiMgmtRoles)
  async viewDoc(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    await this.api.incrementView(id);
    return { viewed: true };
  }
}
