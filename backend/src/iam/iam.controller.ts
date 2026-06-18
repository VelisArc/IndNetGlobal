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
} from '@nestjs/common';
import { IamService } from './iam.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { Public } from '../auth/decorators/public.decorator';

@Controller('api/v1')
@UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
export class IamController {
  constructor(private readonly iamService: IamService) {}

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

  @Get('public/organizations/:id')
  @Public()
  async getOrganization(@Param('id', ParseUUIDPipe) id: string) {
    return this.iamService.findOrganizationById(id);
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
  async listUsers(@Req() req: any, @Query('teamId') teamId?: string) {
    if (teamId) return this.iamService.findUsersByTeam(teamId);
    return this.iamService.findUsersByOrg(req.user.organization_id);
  }

  @Get('private/iam/users/me')
  @UseGuards(JwtAuthGuard)
  async getMe(@Req() req: any) {
    return this.iamService.findUserById(req.user.id);
  }

  @Get('private/iam/users/:id')
  @UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
  @Roles(
    Role.ORG_ADMIN,
    Role.PROCUREMENT_MANAGER,
    Role.APPROVER,
    Role.FINANCE_VIEWER,
  )
  async getUser(@Param('id', ParseUUIDPipe) id: string) {
    return this.iamService.findUserById(id);
  }

  @Post('private/iam/users')
  @UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
  @Roles(Role.ORG_ADMIN)
  async createUser(@Body() body: any, @Req() req: any) {
    return this.iamService.createUser(
      { ...body, organization_id: req.user.organization_id },
      req.user.id,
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
    return this.iamService.updateUser(id, body, req.user.id);
  }

  @Delete('private/iam/users/:id')
  @UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
  @Roles(Role.ORG_ADMIN)
  async deleteUser(@Param('id', ParseUUIDPipe) id: string, @Req() req: any) {
    await this.iamService.deleteUser(id, req.user.id);
    return { message: 'User deleted' };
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
  async getTeam(@Param('id', ParseUUIDPipe) id: string) {
    return this.iamService.findTeamById(id);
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
    return this.iamService.updateTeam(id, body, req.user.id);
  }

  @Delete('private/iam/teams/:id')
  @UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
  @Roles(Role.ORG_ADMIN)
  async deleteTeam(@Param('id', ParseUUIDPipe) id: string, @Req() req: any) {
    await this.iamService.deleteTeam(id, req.user.id);
    return { message: 'Team deleted' };
  }

  // ============================================================
  // Permissions
  // ============================================================

  @Get('private/iam/users/:id/permissions')
  @UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.APPROVER)
  async getUserPermissions(@Param('id', ParseUUIDPipe) id: string) {
    const permissions = await this.iamService.getUserPermissions(id);
    return { user_id: id, permissions };
  }

  @Get('private/iam/users/:id/has-permission')
  @UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.APPROVER)
  async hasPermission(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('permission') permission: string,
  ) {
    const has = await this.iamService.hasPermission(id, permission);
    return { user_id: id, permission, has };
  }

  // ============================================================
  // B2B Organization Connections (Ecosystem Connect)
  // ============================================================

  @Post('private/iam/connections')
  @UseGuards(JwtAuthGuard)
  async createConnection(
    @Req() req: any,
    @Body() body: { receiver_org_id: string },
  ) {
    return this.iamService.createConnectionRequest(
      req.user.organization_id,
      body.receiver_org_id,
    );
  }

  @Get('private/iam/connections')
  @UseGuards(JwtAuthGuard)
  async listConnections(@Req() req: any) {
    return this.iamService.listMyConnections(req.user.organization_id);
  }

  @Put('private/iam/connections/:id/accept')
  @UseGuards(JwtAuthGuard)
  async acceptConnection(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.iamService.acceptConnectionRequest(
      req.user.organization_id,
      id,
    );
  }

  @Put('private/iam/connections/:id/reject')
  @UseGuards(JwtAuthGuard)
  async rejectConnection(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.iamService.rejectConnectionRequest(
      req.user.organization_id,
      id,
    );
  }

  @Get('private/iam/connections/status/:targetOrgId')
  @UseGuards(JwtAuthGuard)
  async getConnectionStatus(
    @Req() req: any,
    @Param('targetOrgId') targetOrgId: string,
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

  // ============================================================
  // Geo / Map Endpoints
  // ============================================================

  @Put('private/iam/organizations/my/coordinates')
  @UseGuards(JwtAuthGuard)
  async updateMyCoordinates(
    @Req() req: any,
    @Body() body: { latitude: number; longitude: number },
  ) {
    return this.iamService.updateOrgCoordinates(
      req.user.organization_id,
      body.latitude,
      body.longitude,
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
      latitude: org?.latitude ? Number(org.latitude) : null,
      longitude: org?.longitude ? Number(org.longitude) : null,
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
    const results = await this.iamService.findNearbyOrganizations(
      parseFloat(lat),
      parseFloat(lng),
      radius ? parseFloat(radius) : 100,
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
        latitude: myOrg?.latitude ? Number(myOrg.latitude) : null,
        longitude: myOrg?.longitude ? Number(myOrg.longitude) : null,
        city: myOrg?.city,
        state: myOrg?.state,
        country: myOrg?.country,
      },
      partners,
    };
  }
}
