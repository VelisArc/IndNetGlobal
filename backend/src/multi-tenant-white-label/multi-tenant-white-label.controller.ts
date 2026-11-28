import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { Role } from '../iam/enums/role.enum';
import { TenantOwnershipGuard } from '../multi-tenancy/guards/tenant-ownership.guard';
import { MultiTenantWhiteLabelService, type ThemeInput } from './multi-tenant-white-label.service';

const WHITE_LABEL_ROLES = [Role.ORG_ADMIN, Role.WORKSPACE_OWNER, Role.PLATFORM_ADMIN] as const;
const WHITE_LABEL_READ_ROLES = [...WHITE_LABEL_ROLES, Role.ANALYST, Role.VIEWER] as const;

@ApiTags('multi-tenant-white-label')
@ApiBearerAuth()
@Controller('api/v1/multi-tenant-white-label')
@UseGuards(JwtAuthGuard, OrgScopeGuard, TenantOwnershipGuard, RolesGuard)
export class MultiTenantWhiteLabelController {
  constructor(private readonly whiteLabelService: MultiTenantWhiteLabelService) {}

  @Get('tenants')
  @Roles(...WHITE_LABEL_READ_ROLES)
  @ApiOperation({ summary: 'List tenants available to the active organization' })
  listTenants(
    @CurrentUser() user: { organization_id: string },
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.whiteLabelService.listTenants(user.organization_id, page, limit);
  }

  @Get('tenants/:tenantId')
  @Roles(...WHITE_LABEL_READ_ROLES)
  @ApiOperation({ summary: 'Get a tenant branding profile' })
  getTenant(
    @CurrentUser() user: { organization_id: string },
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
  ) {
    return this.whiteLabelService.getTenant(user.organization_id, tenantId);
  }

  @Patch('tenants/:tenantId/branding')
  @Roles(...WHITE_LABEL_ROLES)
  @ApiOperation({ summary: 'Update a tenant branding profile' })
  updateBranding(
    @CurrentUser() user: { id: string; organization_id: string },
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Body()
    body: {
      logo_url?: string;
      favicon_url?: string;
      primary_color?: string;
      secondary_color?: string;
      font_family?: string;
      custom_css?: string;
    },
  ) {
    return this.whiteLabelService.updateBranding(
      user.organization_id,
      tenantId,
      user.id,
      body,
    );
  }

  @Get('tenants/:tenantId/themes')
  @Roles(...WHITE_LABEL_READ_ROLES)
  @ApiOperation({ summary: 'List tenant themes' })
  listThemes(
    @CurrentUser() user: { organization_id: string },
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
  ) {
    return this.whiteLabelService.listThemes(user.organization_id, tenantId);
  }

  @Post('tenants/:tenantId/themes')
  @Roles(...WHITE_LABEL_ROLES)
  @ApiOperation({ summary: 'Create a tenant theme' })
  createTheme(
    @CurrentUser() user: { id: string; organization_id: string },
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Body() body: ThemeInput,
  ) {
    return this.whiteLabelService.createTheme(user.organization_id, tenantId, user.id, body);
  }

  @Patch('tenants/:tenantId/themes/:themeId')
  @Roles(...WHITE_LABEL_ROLES)
  @ApiOperation({ summary: 'Update a tenant theme' })
  updateTheme(
    @CurrentUser() user: { id: string; organization_id: string },
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Param('themeId', ParseUUIDPipe) themeId: string,
    @Body() body: Partial<ThemeInput>,
  ) {
    return this.whiteLabelService.updateTheme(
      user.organization_id,
      tenantId,
      themeId,
      user.id,
      body,
    );
  }

  @Post('tenants/:tenantId/themes/:themeId/default')
  @Roles(...WHITE_LABEL_ROLES)
  @ApiOperation({ summary: 'Set the active default theme' })
  setDefaultTheme(
    @CurrentUser() user: { id: string; organization_id: string },
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Param('themeId', ParseUUIDPipe) themeId: string,
  ) {
    return this.whiteLabelService.setDefaultTheme(
      user.organization_id,
      tenantId,
      themeId,
      user.id,
    );
  }

  @Delete('tenants/:tenantId/themes/:themeId')
  @Roles(...WHITE_LABEL_ROLES)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a non-default theme' })
  async deleteTheme(
    @CurrentUser() user: { id: string; organization_id: string },
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Param('themeId', ParseUUIDPipe) themeId: string,
  ): Promise<void> {
    await this.whiteLabelService.deleteTheme(
      user.organization_id,
      tenantId,
      themeId,
      user.id,
    );
  }
}
