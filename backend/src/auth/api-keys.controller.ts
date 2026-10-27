import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Roles } from './decorators/roles.decorator';
import { RolesGuard } from './guards/roles.guard';
import { ApiKeyService } from './services/api-key.service';
import { PLATFORM_READ_ROLES } from '../admin/platform-team.constants';

const workspaceKeyRoles = [
  'owner',
  'super_admin',
  'workspace_owner',
  'org_admin',
  'procurement_manager',
  'approver',
  'finance_viewer',
  'product_designer',
  'viewer',
];

@Controller('api/v1/private/api-keys')
@UseGuards(RolesGuard)
export class WorkspaceApiKeysController {
  constructor(private readonly apiKeys: ApiKeyService) {}

  @Get('templates')
  @Roles(...workspaceKeyRoles)
  templates(@Req() req: any) {
    return this.apiKeys.templates('workspace', req.user.role);
  }

  @Get()
  @Roles(...workspaceKeyRoles)
  list(@Req() req: any) {
    return this.apiKeys.list('workspace', req.user);
  }

  @Post()
  @Roles(...workspaceKeyRoles)
  create(@Req() req: any, @Body() body: any) {
    return this.apiKeys.create('workspace', req.user, body);
  }

  @Delete(':id')
  @Roles(...workspaceKeyRoles)
  revoke(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.apiKeys.revoke('workspace', id, req.user);
  }

  @Patch(':id')
  @Roles(...workspaceKeyRoles)
  update(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.apiKeys.update('workspace', id, req.user, body);
  }

  @Post(':id/enable')
  @Roles(...workspaceKeyRoles)
  enable(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.apiKeys.setEnabled(
      'workspace',
      id,
      req.user,
      body.enabled === true,
    );
  }

  @Post(':id/rotate')
  @Roles(...workspaceKeyRoles)
  rotate(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.apiKeys.rotate('workspace', id, req.user);
  }
}

@Controller('api/v1/private/admin/api-keys')
@UseGuards(RolesGuard)
export class PlatformApiKeysController {
  constructor(private readonly apiKeys: ApiKeyService) {}

  @Get('templates')
  @Roles(...PLATFORM_READ_ROLES)
  templates(@Req() req: any) {
    return this.apiKeys.templates('platform', req.user.role);
  }

  @Get()
  @Roles(...PLATFORM_READ_ROLES)
  list(@Req() req: any) {
    return this.apiKeys.list('platform', req.user);
  }

  @Post()
  @Roles(...PLATFORM_READ_ROLES)
  create(@Req() req: any, @Body() body: any) {
    return this.apiKeys.create('platform', req.user, body);
  }

  @Delete(':id')
  @Roles(...PLATFORM_READ_ROLES)
  revoke(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.apiKeys.revoke('platform', id, req.user);
  }

  @Patch(':id')
  @Roles(...PLATFORM_READ_ROLES)
  update(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.apiKeys.update('platform', id, req.user, body);
  }

  @Post(':id/enable')
  @Roles(...PLATFORM_READ_ROLES)
  enable(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.apiKeys.setEnabled(
      'platform',
      id,
      req.user,
      body.enabled === true,
    );
  }

  @Post(':id/rotate')
  @Roles(...PLATFORM_READ_ROLES)
  rotate(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.apiKeys.rotate('platform', id, req.user);
  }
}
