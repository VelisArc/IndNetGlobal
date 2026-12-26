import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Param,
  Body,
  Query,
  Req,
  UseGuards,
  UsePipes,
  ValidationPipe,
  ParseUUIDPipe,
  ForbiddenException,
  NotFoundException,
  BadRequestException,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { IamService } from './iam.service';
import { DirectoryQueryDto } from './dto/directory-query.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { Public } from '../auth/decorators/public.decorator';
import { ApiKeyService } from '../auth/services/api-key.service';
import { WorkspaceWebhookConfigService } from '../notifications/services/workspace-webhook-config.service';
import {
  requireNumber,
  parseBoundedInt,
  parsePagination,
  parseOptionalPagination,
} from '../utils/validation.util';

@Controller('api/v1')
@UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
export class IamController {
  constructor(private readonly iamService: IamService, private readonly webhookConfig: WorkspaceWebhookConfigService) {}

  // ============================================================
  // Organization endpoints (public discoverability + admin CRUD)
  // ============================================================

  @Get('public/organizations')
  @Public()
  async listOrganizations(@Query() query: any) {
    return this.iamService.findAllOrganizations({
      q: query.q,
      type: query.type,
      country: query.country,
      is_active:
        query.is_active !== undefined ? query.is_active === 'true' : undefined,
    });
  }

  @Get('public/organizations/directory')
  @Public()
  async organizationDirectory(@Query() query: DirectoryQueryDto) {
    const paging = parsePagination(query, { defaultLimit: 24, maxLimit: 60 });
    return this.iamService.findOrganizationDirectory(
      {
        q: query.q,
        type: query.type,
        country: query.country,
        city: query.city,
        state: query.state,
        sort: query.sort,
        verified:
          query.verified === 'true'
            ? true
            : query.verified === 'false'
              ? false
              : undefined,
      },
      paging.page,
      paging.limit,
    );
  }

  @Get('public/organizations/directory/filters')
  @Public()
  async organizationDirectoryFilters() {
    return this.iamService.organizationDirectoryFilters();
  }

  @Get('public/organizations/:id')
  @Public()
  async getOrganization(@Param('id', ParseUUIDPipe) id: string) {
    const organization = await this.iamService.findPublicOrganizationById(id);
    if (!organization) {
      throw new NotFoundException('Organization not found');
    }
    return organization;
  }

  @Post('private/iam/organizations')
  @UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
  @Roles(Role.SUPER_ADMIN)
  async createOrganization(@Body() body: any, @Req() req: any) {
    return this.iamService.createOrganization(body, req.user.id);
  }

  @Put('private/iam/organizations/:id')
  @UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
  @Roles(Role.SUPER_ADMIN, Role.ORG_ADMIN)
  async updateOrganization(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
    @Req() req: any,
  ) {
    if (
      req.user.role !== Role.SUPER_ADMIN &&
      req.user.role !== Role.OWNER &&
      id !== req.user.organization_id
    ) {
      throw new ForbiddenException('You can only update your own organization');
    }
    return this.iamService.updateOrganization(id, body, req.user.id);
  }

  @Delete('private/iam/organizations/:id')
  @UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
  @Roles(Role.SUPER_ADMIN)
  async deleteOrganization(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: any,
  ) {
    await this.iamService.deleteOrganization(id, req.user.id);
    return { message: 'Organization deleted' };
  }

  // ============================================================
  // User endpoints
  // ============================================================

  @Get('private/iam/users')
  @UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
  @Roles(
    Role.ORG_ADMIN,
    Role.PROCUREMENT_MANAGER,
    Role.APPROVER,
    Role.FINANCE_VIEWER,
  )
  async listUsers(@Req() req: any, @Query() query: any) {
    const paging = parseOptionalPagination(query, {
      defaultLimit: 50,
      maxLimit: 100,
    });
    if (query.teamId) {
      return this.iamService.findUsersByTeam(
        query.teamId,
        req.user.organization_id,
        paging,
      );
    }
    return this.iamService.findUsersByOrg(req.user.organization_id, paging);
  }

  @Get('private/iam/users/me')
  @UseGuards(JwtAuthGuard)
  async getMe(@Req() req: any) {
    return this.iamService.findUserById(
      req.user.id,
      req.user.organization_id,
      req.user.role,
      req.user.id,
    );
  }

  @Get('private/iam/users/:id')
  @UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
  @Roles(
    Role.ORG_ADMIN,
    Role.PROCUREMENT_MANAGER,
    Role.APPROVER,
    Role.FINANCE_VIEWER,
  )
  async getUser(@Param('id', ParseUUIDPipe) id: string, @Req() req: any) {
    return this.iamService.findUserById(
      id,
      req.user.organization_id,
      req.user.role,
      req.user.id,
      false,
    );
  }

  @Post('private/iam/users')
  @UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
  @Roles(Role.ORG_ADMIN)
  async createUser(@Body() body: any, @Req() req: any) {
    return this.iamService.createUser(
      { ...body, organization_id: req.user.organization_id },
      req.user.id,
      req.user.role,
    );
  }

  @Put('private/iam/users/:id')
  @UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
  @Roles(Role.ORG_ADMIN)
  async updateUser(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.iamService.updateUser(
      id,
      body,
      req.user.id,
      req.user.organization_id,
      req.user.role,
    );
  }

  @Delete('private/iam/users/:id')
  @UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
  @Roles(Role.ORG_ADMIN)
  async deleteUser(@Param('id', ParseUUIDPipe) id: string, @Req() req: any) {
    await this.iamService.deleteUser(
      id,
      req.user.id,
      req.user.organization_id,
      req.user.role,
    );
    return { message: 'User deactivated' };
  }

  // ============================================================
  // Team endpoints
  // ============================================================

  @Get('private/iam/teams')
  @UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
  @Roles(
    Role.ORG_ADMIN,
    Role.PROCUREMENT_MANAGER,
    Role.APPROVER,
    Role.FINANCE_VIEWER,
  )
  async listTeams(@Req() req: any) {
    return this.iamService.findTeamsByOrg(req.user.organization_id);
  }

  @Get('private/iam/teams/:id')
  @UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
  @Roles(
    Role.ORG_ADMIN,
    Role.PROCUREMENT_MANAGER,
    Role.APPROVER,
    Role.FINANCE_VIEWER,
  )
  async getTeam(@Param('id', ParseUUIDPipe) id: string, @Req() req: any) {
    return this.iamService.findTeamById(id, req.user.organization_id);
  }

  @Post('private/iam/teams')
  @UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
  @Roles(Role.ORG_ADMIN)
  async createTeam(@Body() body: any, @Req() req: any) {
    return this.iamService.createTeam(
      { ...body, organization_id: req.user.organization_id },
      req.user.id,
    );
  }

  @Put('private/iam/teams/:id')
  @UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
  @Roles(Role.ORG_ADMIN)
  async updateTeam(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.iamService.updateTeam(
      id,
      body,
      req.user.id,
      req.user.organization_id,
    );
  }

  @Delete('private/iam/teams/:id')
  @UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
  @Roles(Role.ORG_ADMIN)
  async deleteTeam(@Param('id', ParseUUIDPipe) id: string, @Req() req: any) {
    await this.iamService.deleteTeam(id, req.user.id, req.user.organization_id);
    return { message: 'Team deleted' };
  }

  // ============================================================
  // Permissions
  // ============================================================

  @Get('private/iam/users/:id/permissions')
  @UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.APPROVER)
  async getUserPermissions(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: any,
  ) {
    const permissions = await this.iamService.getUserPermissions(
      id,
      req.user.organization_id,
      req.user.role,
    );
    return { user_id: id, permissions };
  }

  @Get('private/iam/users/:id/has-permission')
  @UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.APPROVER)
  async hasPermission(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('permission') permission: string,
    @Req() req: any,
  ) {
    if (typeof permission !== 'string' || !permission.trim()) {
      throw new BadRequestException('permission query parameter is required');
    }
    const requested = permission.trim();
    // RBAC permissions ("product.view") and API-key scopes ("products:read")
    // are different namespaces. Returning one boolean for both made a
    // full-scope API key look unauthorised for its own scopes and made
    // role-only permissions look usable through a key.
    const rbacHas = await this.iamService.hasPermission(
      id,
      requested,
      req.user.organization_id,
      req.user.role,
    );
    let apiKeyHas: boolean | null = null;
    const keyContext = req.apiKeyContext;
    if (keyContext) {
      apiKeyHas =
        Array.isArray(keyContext.scopes) &&
        keyContext.scopes.includes(requested) &&
        ApiKeyService.roleCanUseScope(
          keyContext.key_scope,
          req.user.role,
          requested,
        );
    }
    return {
      user_id: id,
      permission: requested,
      has: rbacHas || Boolean(apiKeyHas),
      rbac_has: rbacHas,
      api_key_has: apiKeyHas,
      authorization: keyContext ? 'api_key' : 'bearer',
    };
  }

  // ============================================================
  // Workspace Settings & Favorites
  // ============================================================

  @Get('private/settings/preferences')
  @UseGuards(JwtAuthGuard)
  async getPreferences(@Req() req: any) {
    return this.iamService.getUserPreferences(req.user.id);
  }

  @Get('private/settings/webhook-status')
  @UseGuards(JwtAuthGuard)
  async getWebhookStatus(@Req() req: any) {
    return { ...await this.webhookConfig.status(req.user.organization_id),
      canManage: ['org_admin', 'workspace_owner'].includes(req.user.role) && !req.apiKeyContext };
  }

  private assertWebhookManager(req: any) {
    if (!req.user.organization_id || req.apiKeyContext || !['org_admin', 'workspace_owner'].includes(req.user.role))
      throw new ForbiddenException('A workspace administrator session is required');
  }

  @Put('private/settings/webhook')
  @UseGuards(JwtAuthGuard, OrgScopeGuard)
  async configureWebhook(@Req() req: any, @Body() body: { url?: unknown }) {
    this.assertWebhookManager(req);
    if (typeof body?.url !== 'string') throw new BadRequestException('A webhook URL is required');
    return this.webhookConfig.update(req.user.organization_id, req.user.id, body.url);
  }

  @Delete('private/settings/webhook')
  @UseGuards(JwtAuthGuard, OrgScopeGuard)
  async disableWebhook(@Req() req: any) {
    this.assertWebhookManager(req);
    return this.webhookConfig.update(req.user.organization_id, req.user.id, null);
  }

  @Post('private/settings/webhook/rotate-key')
  @UseGuards(JwtAuthGuard, OrgScopeGuard)
  async rotateWebhookKey(@Req() req: any) {
    this.assertWebhookManager(req);
    return this.webhookConfig.rotate(req.user.organization_id, req.user.id);
  }

  @Post('private/settings/preferences')
  @UseGuards(JwtAuthGuard)
  async updatePreferences(@Req() req: any, @Body() body: any) {
    if (!body || typeof body !== 'object' || Object.keys(body).length === 0) {
      throw new BadRequestException(
        'At least one preference field is required',
      );
    }
    if (Object.prototype.hasOwnProperty.call(body, 'webhookConsent') &&
        (typeof body.webhookConsent !== 'boolean' || req.apiKeyContext ||
         !['org_admin', 'workspace_owner'].includes(req.user.role))) {
      throw new ForbiddenException('Only workspace administrators using a session can change webhook consent');
    }
    return this.iamService.updateUserPreferences(req.user.id, body);
  }

  @Get('private/favorites')
  @UseGuards(JwtAuthGuard)
  async getFavorites(@Req() req: any) {
    return this.iamService.getFavorites(req.user.id);
  }

  @Post('private/favorites/sync')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  async syncFavorites(
    @Req() req: any,
    @Body() body: { product_ids?: string[] },
  ) {
    return this.iamService.syncFavorites(req.user.id, body?.product_ids || []);
  }

  // ============================================================
  // B2B Organization Connections (Ecosystem Connect)
  // ============================================================

  @Post('private/iam/connections')
  @UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
  @Roles(Role.ORG_ADMIN, Role.SUPER_ADMIN, Role.OWNER)
  async createConnection(
    @Req() req: any,
    @Body() body: { receiver_org_id: string },
  ) {
    return this.iamService.createConnectionRequest(
      req.user.organization_id,
      body?.receiver_org_id,
      req.user.id,
    );
  }

  @Get('private/iam/connections')
  @UseGuards(JwtAuthGuard)
  async listConnections(@Req() req: any) {
    return this.iamService.listMyConnections(req.user.organization_id);
  }

  @Get('private/iam/connections/suggestions')
  @UseGuards(JwtAuthGuard)
  async connectionSuggestions(@Req() req: any, @Query('limit') limit?: string) {
    return this.iamService.getConnectionSuggestions(
      req.user.organization_id,
      parseBoundedInt(limit, 8, 1, 20),
    );
  }

  @Put('private/iam/connections/:id/accept')
  @UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
  @Roles(Role.ORG_ADMIN, Role.SUPER_ADMIN, Role.OWNER)
  async acceptConnection(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.iamService.acceptConnectionRequest(
      req.user.organization_id,
      id,
      req.user.id,
    );
  }

  @Put('private/iam/connections/:id/reject')
  @UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
  @Roles(Role.ORG_ADMIN, Role.SUPER_ADMIN, Role.OWNER)
  async rejectConnection(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.iamService.rejectConnectionRequest(
      req.user.organization_id,
      id,
      req.user.id,
    );
  }

  @Get('private/iam/connections/status/:targetOrgId')
  @UseGuards(JwtAuthGuard)
  async getConnectionStatus(
    @Req() req: any,
    @Param('targetOrgId', ParseUUIDPipe) targetOrgId: string,
  ) {
    const status = await this.iamService.getConnectionStatus(
      req.user.organization_id,
      targetOrgId,
    );
    return {
      status: status ? status.status : 'not_connected',
      connection: status,
    };
  }

  @Get('private/iam/connections/:targetOrgId/contacts')
  @UseGuards(JwtAuthGuard)
  async getPartnerContacts(
    @Req() req: any,
    @Param('targetOrgId', ParseUUIDPipe) targetOrgId: string,
  ) {
    return this.iamService.getPartnerContacts(
      req.user.organization_id,
      targetOrgId,
    );
  }

  @Delete('private/iam/connections/:id')
  @UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
  @Roles(Role.ORG_ADMIN, Role.SUPER_ADMIN, Role.OWNER)
  async removeConnection(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.iamService.removeConnection(
      req.user.organization_id,
      id,
      req.user.id,
    );
  }

  // ============================================================
  // Product-level connections (Product Ecosystem)
  // ============================================================

  @Post('private/iam/product-connections')
  @UseGuards(JwtAuthGuard, OrgScopeGuard)
  async createProductConnection(
    @Req() req: any,
    @Body() body: { product_id: string },
  ) {
    return this.iamService.createProductConnection(
      req.user.organization_id,
      body?.product_id,
      req.user.id,
    );
  }

  @Get('private/iam/product-connections')
  @UseGuards(JwtAuthGuard)
  async listProductConnections(@Req() req: any) {
    return this.iamService.listMyProductConnections(req.user.organization_id);
  }

  @Get('private/iam/product-connections/status/:productId')
  @UseGuards(JwtAuthGuard)
  async getProductConnectionStatus(
    @Req() req: any,
    @Param('productId', ParseUUIDPipe) productId: string,
  ) {
    const connection = await this.iamService.getProductConnectionStatus(
      req.user.organization_id,
      productId,
    );
    return {
      status: connection ? connection.status : 'not_connected',
      connection,
    };
  }

  @Put('private/iam/product-connections/:id/accept')
  @UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
  @Roles(Role.ORG_ADMIN, Role.SUPER_ADMIN, Role.OWNER)
  async acceptProductConnection(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.iamService.acceptProductConnection(
      req.user.organization_id,
      id,
      req.user.id,
    );
  }

  @Put('private/iam/product-connections/:id/reject')
  @UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
  @Roles(Role.ORG_ADMIN, Role.SUPER_ADMIN, Role.OWNER)
  async rejectProductConnection(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.iamService.rejectProductConnection(
      req.user.organization_id,
      id,
      req.user.id,
    );
  }

  @Delete('private/iam/product-connections/:id')
  @UseGuards(JwtAuthGuard, OrgScopeGuard)
  async removeProductConnection(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.iamService.removeProductConnection(
      req.user.organization_id,
      id,
      req.user.id,
    );
  }

  // ============================================================
  // Geo / Map Endpoints
  // ============================================================

  @Put('private/iam/organizations/my/coordinates')
  @UseGuards(JwtAuthGuard)
  async updateMyCoordinates(
    @Req() req: any,
    @Body() body: { latitude: number; longitude: number },
  ) {
    const latitude = requireNumber(body.latitude, 'latitude', {
      min: -90,
      max: 90,
      required: true,
    });
    const longitude = requireNumber(body.longitude, 'longitude', {
      min: -180,
      max: 180,
      required: true,
    });
    return this.iamService.updateOrgCoordinates(
      req.user.organization_id,
      latitude,
      longitude,
      req.user.id,
    );
  }

  @Get('private/iam/organizations/my/coordinates')
  @UseGuards(JwtAuthGuard)
  async getMyCoordinates(@Req() req: any) {
    const org = await this.iamService.findOrganizationById(
      req.user.organization_id,
    );
    return {
      // 0 is a real coordinate (equator / prime meridian); only null means unset.
      latitude: org?.latitude != null ? Number(org.latitude) : null,
      longitude: org?.longitude != null ? Number(org.longitude) : null,
      name: org?.name || null,
    };
  }

  @Get('private/iam/organizations/nearby')
  @UseGuards(JwtAuthGuard)
  async findNearby(
    @Req() req: any,
    @Query('lat') lat: string,
    @Query('lng') lng: string,
    @Query('radius') radius?: string,
  ) {
    const latitude = requireNumber(lat, 'lat', {
      min: -90,
      max: 90,
      required: true,
    });
    const longitude = requireNumber(lng, 'lng', {
      min: -180,
      max: 180,
      required: true,
    });
    const radiusKm = requireNumber(radius ?? 100, 'radius', {
      min: 0.1,
      max: 20000,
    });
    const results = await this.iamService.findNearbyOrganizations(
      latitude,
      longitude,
      radiusKm,
      req.user.organization_id,
    );
    return { results, total: results.length };
  }

  @Get('private/iam/connections/map')
  @UseGuards(JwtAuthGuard)
  async getConnectionsMap(@Req() req: any) {
    const partners = await this.iamService.getConnectedOrgsWithCoordinates(
      req.user.organization_id,
    );
    const myOrg = await this.iamService.findOrganizationById(
      req.user.organization_id,
    );
    return {
      my_org: {
        id: myOrg?.id,
        name: myOrg?.name,
        type: myOrg?.type,
        latitude: myOrg?.latitude != null ? Number(myOrg.latitude) : null,
        longitude: myOrg?.longitude != null ? Number(myOrg.longitude) : null,
        city: myOrg?.city,
        state: myOrg?.state,
        country: myOrg?.country,
      },
      partners,
    };
  }
}
