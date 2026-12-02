import {
  Controller,
  Post,
  Get,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  NotFoundException,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { ScimService, type ScimBulkRequest } from './services/scim.service';

const USER_SCHEMA = 'urn:ietf:params:scim:schemas:core:2.0:User';
const GROUP_SCHEMA = 'urn:ietf:params:scim:schemas:core:2.0:Group';
const LIST_SCHEMA = 'urn:ietf:params:scim:api:messages:2.0:ListResponse';

@ApiTags('scim')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('api/v1/scim/v2')
export class ScimController {
  constructor(private readonly scimService: ScimService) {}

  /* ----------------------------------------------------------- SERVICE PROVIDER CONFIG */

  @Get('ServiceProviderConfig')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Get SCIM service provider configuration' })
  async getServiceProviderConfig() {
    return {
      schemas: ['urn:ietf:params:scim:schemas:core:2.0:ServiceProviderConfig'],
      documentationUri: 'https://docs.indnet.in/scim',
      patch: { supported: true },
      bulk: { supported: true, maxOperations: 1000, maxPayloadSize: 1048576 },
      filter: {
        supported: true,
        maxResults: 200,
      },
      changePassword: { supported: false },
      sort: { supported: true },
      etag: { supported: false },
      authenticationSchemes: [
        {
          name: 'Bearer',
          type: 'oauth2',
          description: 'JWT Bearer token',
          specUri: 'https://tools.ietf.org/html/rfc6750',
          documentationUri: 'https://docs.indnet.in/scim/auth',
        },
      ],
      meta: {
        resourceType: 'ServiceProviderConfig',
        created: new Date().toISOString(),
        lastModified: new Date().toISOString(),
      },
    };
  }

  /* ---------------------------------------------------------------- SCHEMAS */

  @Get('Schemas')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List SCIM schemas' })
  async listSchemas(@CurrentUser() user: any) {
    const schemas = await this.scimService.getSchemas(user.organization_id);
    return {
      schemas: [LIST_SCHEMA],
      totalResults: schemas.length,
      startIndex: 1,
      itemsPerPage: schemas.length,
      Resources: schemas,
    };
  }

  /* -------------------------------------------------------------------- USERS */

  @Post('Users')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Create a SCIM user' })
  @ApiResponse({ status: 201 })
  async createUser(@CurrentUser() user: any, @Body() data: any) {
    const created = await this.scimService.createUser(
      user.organization_id,
      data,
      user.sub,
    );
    return this.formatUser(created);
  }

  @Get('Users')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List / search SCIM users' })
  async listUsers(
    @CurrentUser() user: any,
    @Query('filter') filter?: string,
    @Query('startIndex') startIndex = '1',
    @Query('count') count = '20',
    @Query('sortBy') sortBy?: string,
    @Query('sortOrder') sortOrder: 'ascending' | 'descending' = 'ascending',
  ) {
    return this.scimService.listUsers(
      user.organization_id,
      filter,
      parseInt(startIndex, 10) || 1,
      parseInt(count, 10) || 20,
      sortBy,
      sortOrder,
    );
  }

  @Get('Users/:id')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Get a SCIM user' })
  async getUser(@CurrentUser() user: any, @Param('id') id: string) {
    const u = await this.scimService.getUser(user.organization_id, id);
    return this.formatUser(u);
  }

  @Patch('Users/:id')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Patch a SCIM user' })
  async patchUser(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Body() body: { Operations: Array<{ op: string; path: string; value?: any }> },
  ) {
    const u = await this.scimService.patchUser(
      user.organization_id,
      id,
      body.Operations,
    );
    return this.formatUser(u);
  }

  @Delete('Users/:id')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Delete a SCIM user' })
  async deleteUser(@CurrentUser() user: any, @Param('id') id: string) {
    await this.scimService.deleteUser(user.organization_id, id);
    return { deleted: true };
  }

  /* -------------------------------------------------------------------- GROUPS */

  @Post('Groups')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Create a SCIM group' })
  @ApiResponse({ status: 201 })
  async createGroup(@CurrentUser() user: any, @Body() data: any) {
    const created = await this.scimService.createGroup(
      user.organization_id,
      data,
      user.sub,
    );
    return this.formatGroup(created);
  }

  @Get('Groups')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List SCIM groups' })
  async listGroups(
    @CurrentUser() user: any,
    @Query('filter') filter?: string,
    @Query('startIndex') startIndex = '1',
    @Query('count') count = '20',
  ) {
    return this.scimService.listGroups(
      user.organization_id,
      filter,
      parseInt(startIndex, 10) || 1,
      parseInt(count, 10) || 20,
    );
  }

  @Get('Groups/:id')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Get a SCIM group' })
  async getGroup(@CurrentUser() user: any, @Param('id') id: string) {
    const g = await this.scimService.getGroup(user.organization_id, id);
    return this.formatGroup(g);
  }

  @Patch('Groups/:id')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Patch a SCIM group' })
  async patchGroup(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Body() data: any,
  ) {
    const g = await this.scimService.updateGroup(
      user.organization_id,
      id,
      data,
    );
    return this.formatGroup(g);
  }

  @Delete('Groups/:id')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Delete a SCIM group' })
  async deleteGroup(@CurrentUser() user: any, @Param('id') id: string) {
    await this.scimService.deleteGroup(user.organization_id, id);
    return { deleted: true };
  }

  /* -------------------------------------------------------------------- BULK */

  @Post('Bulk')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'SCIM bulk operations' })
  async bulk(
    @CurrentUser() user: any,
    @Body() body: ScimBulkRequest,
  ) {
    return this.scimService.processBulk(user.organization_id, body, user.sub);
  }

  /* ----------------------------------------------------------- HELPERS */

  private formatUser(u: any) {
    return {
      schemas: [USER_SCHEMA],
      id: u.id,
      externalId: u.externalId,
      userName: u.userName,
      displayName: u.displayName,
      name: u.name,
      emails: u.emails,
      phoneNumbers: u.phoneNumbers,
      addresses: u.addresses,
      groups: u.groups,
      roles: u.roles,
      active: u.active,
      meta: {
        resourceType: 'User',
        created: u.createdAt?.toISOString(),
        lastModified: u.updatedAt?.toISOString(),
        location: `/api/v1/scim/v2/Users/${u.id}`,
        version: '1.0',
      },
    };
  }

  private formatGroup(g: any) {
    return {
      schemas: [GROUP_SCHEMA],
      id: g.id,
      externalId: g.externalId,
      displayName: g.displayName,
      members: g.members,
      meta: {
        resourceType: 'Group',
        created: g.createdAt?.toISOString(),
        lastModified: g.updatedAt?.toISOString(),
        location: `/api/v1/scim/v2/Groups/${g.id}`,
        version: '1.0',
      },
    };
  }
}
