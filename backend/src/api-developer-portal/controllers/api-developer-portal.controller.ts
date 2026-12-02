import {
  Controller,
  Get,
  Post,
  Put,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  HttpCode,
  HttpStatus,
  ParseUUIDPipe,
  DefaultValuePipe,
  ParseIntPipe,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery, ApiParam } from '@nestjs/swagger';
import { ApiDeveloperPortalService } from '../services/api-developer-portal.service';
import {
  CreateApiSpecificationDto,
  UpdateApiSpecificationDto,
  ApiSpecificationResponseDto,
  ListApiSpecificationsDto,
  CreateApiEndpointDto,
  ApiEndpointResponseDto,
  CreateApiDeveloperKeyDto,
  ApiDeveloperKeyResponseDto,
  CreateApiConsoleSessionDto,
  ApiConsoleSessionResponseDto,
  ExecuteConsoleRequestDto,
  ConsoleExecutionResultDto,
  ApiPortalStatsDto,
} from '../dto';
import { AuthGuard } from '../../guards/auth.guard';
import { PermissionsGuard } from '../../guards/permissions.guard';
import { RequirePermissions } from '../../guards/permissions.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { User } from '../../iam/entities/user.entity';
import {
  ApiSpecification,
  ApiEndpoint,
  ApiDeveloperKey,
  ApiConsoleSession,
  ApiSpecStatus,
  ApiEndpointStatus,
} from '../entities';

@ApiTags('API Developer Portal')
@ApiBearerAuth()
@Controller('api/v1/private/api-developer-portal')
@UseGuards(AuthGuard, PermissionsGuard)
export class ApiDeveloperPortalController {
  constructor(
    private readonly portalService: ApiDeveloperPortalService,
  ) {}

  @Post('specifications')
  @RequirePermissions('api_portal:write')
  @ApiOperation({ summary: 'Create an API specification' })
  @ApiResponse({ status: 201, description: 'Specification created', type: ApiSpecification })
  async createSpecification(
    @CurrentUser() user: User,
    @Body() createDto: CreateApiSpecificationDto,
  ): Promise<ApiSpecification> {
    return this.portalService.createSpecification(
      user.organization_id,
      createDto,
      user.id,
    );
  }

  @Get('specifications')
  @RequirePermissions('api_portal:read')
  @ApiOperation({ summary: 'List API specifications' })
  @ApiQuery({ name: 'status', required: false, enum: Object.values(ApiSpecStatus) })
  @ApiQuery({ name: 'search', required: false, type: String })
  @ApiQuery({ name: 'page', required: false, type: Number, example: 1 })
  @ApiQuery({ name: 'limit', required: false, type: Number, example: 20 })
  async listSpecifications(
    @CurrentUser() user: User,
    @Query() filters: ListApiSpecificationsDto,
  ): Promise<{ data: ApiSpecification[]; total: number }> {
    return this.portalService.findSpecifications(user.organization_id, filters);
  }

  @Get('specifications/:specId')
  @RequirePermissions('api_portal:read')
  @ApiOperation({ summary: 'Get an API specification by ID' })
  @ApiResponse({ status: 200, description: 'Specification found', type: ApiSpecification })
  @ApiParam({ name: 'specId', description: 'Specification UUID' })
  async getSpecification(
    @CurrentUser() user: User,
    @Param('specId', ParseUUIDPipe) specId: string,
  ): Promise<ApiSpecification> {
    return this.portalService.findSpecificationById(user.organization_id, specId);
  }

  @Patch('specifications/:specId')
  @RequirePermissions('api_portal:write')
  @ApiOperation({ summary: 'Update an API specification' })
  @ApiResponse({ status: 200, description: 'Specification updated', type: ApiSpecification })
  @ApiParam({ name: 'specId', description: 'Specification UUID' })
  async updateSpecification(
    @CurrentUser() user: User,
    @Param('specId', ParseUUIDPipe) specId: string,
    @Body() updateDto: UpdateApiSpecificationDto,
  ): Promise<ApiSpecification> {
    return this.portalService.updateSpecification(
      user.organization_id,
      specId,
      updateDto,
      user.id,
    );
  }

  @Delete('specifications/:specId')
  @RequirePermissions('api_portal:delete')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete an API specification' })
  @ApiParam({ name: 'specId', description: 'Specification UUID' })
  async deleteSpecification(
    @CurrentUser() user: User,
    @Param('specId', ParseUUIDPipe) specId: string,
  ): Promise<void> {
    return this.portalService.deleteSpecification(user.organization_id, specId);
  }

  @Post('specifications/:specId/endpoints')
  @RequirePermissions('api_portal:write')
  @ApiOperation({ summary: 'Create an API endpoint' })
  @ApiResponse({ status: 201, description: 'Endpoint created', type: ApiEndpoint })
  @ApiParam({ name: 'specId', description: 'Specification UUID' })
  async createEndpoint(
    @CurrentUser() user: User,
    @Param('specId', ParseUUIDPipe) specId: string,
    @Body() createDto: CreateApiEndpointDto,
  ): Promise<ApiEndpoint> {
    return this.portalService.createEndpoint(
      user.organization_id,
      specId,
      createDto,
    );
  }

  @Get('specifications/:specId/endpoints')
  @RequirePermissions('api_portal:read')
  @ApiOperation({ summary: 'List API endpoints' })
  @ApiParam({ name: 'specId', description: 'Specification UUID' })
  async listEndpoints(
    @CurrentUser() user: User,
    @Param('specId', ParseUUIDPipe) specId: string,
  ): Promise<ApiEndpoint[]> {
    return this.portalService.findEndpoints(user.organization_id, specId);
  }

  @Post('developer-keys')
  @RequirePermissions('api_portal:write')
  @ApiOperation({ summary: 'Create a developer API key' })
  @ApiResponse({ status: 201, description: 'Developer key created', type: ApiDeveloperKey })
  async createDeveloperKey(
    @CurrentUser() user: User,
    @Body() createDto: CreateApiDeveloperKeyDto,
  ): Promise<ApiDeveloperKey> {
    return this.portalService.createDeveloperKey(
      user.organization_id,
      createDto,
      user.id,
    );
  }

  @Get('developer-keys')
  @RequirePermissions('api_portal:read')
  @ApiOperation({ summary: 'List developer API keys' })
  async listDeveloperKeys(
    @CurrentUser() user: User,
  ): Promise<ApiDeveloperKey[]> {
    return this.portalService.findDeveloperKeys(user.organization_id);
  }

  @Delete('developer-keys/:keyId')
  @RequirePermissions('api_portal:write')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Revoke a developer API key' })
  @ApiParam({ name: 'keyId', description: 'Developer key UUID' })
  async revokeDeveloperKey(
    @CurrentUser() user: User,
    @Param('keyId', ParseUUIDPipe) keyId: string,
    @Body() body: { reason?: string },
  ): Promise<void> {
    await this.portalService.revokeDeveloperKey(
      user.organization_id,
      keyId,
      body.reason || 'Revoked by user',
    );
  }

  @Post('console-sessions')
  @RequirePermissions('api_portal:write')
  @ApiOperation({ summary: 'Create an API console session' })
  @ApiResponse({ status: 201, description: 'Session created', type: ApiConsoleSession })
  async createConsoleSession(
    @CurrentUser() user: User,
    @Body() createDto: CreateApiConsoleSessionDto,
  ): Promise<ApiConsoleSession> {
    return this.portalService.createConsoleSession(
      user.organization_id,
      createDto,
    );
  }

  @Get('console-sessions')
  @RequirePermissions('api_portal:read')
  @ApiOperation({ summary: 'List API console sessions' })
  async listConsoleSessions(
    @CurrentUser() user: User,
  ): Promise<ApiConsoleSession[]> {
    return this.portalService.findConsoleSessions(user.organization_id);
  }

  @Post('console/execute')
  @RequirePermissions('api_portal:write')
  @ApiOperation({ summary: 'Execute a console request' })
  @ApiResponse({ status: 200, description: 'Execution result', type: ConsoleExecutionResultDto })
  async executeConsoleRequest(
    @CurrentUser() user: User,
    @Body() executeDto: ExecuteConsoleRequestDto,
  ): Promise<ConsoleExecutionResultDto> {
    return this.portalService.executeConsoleRequest(
      user.organization_id,
      executeDto,
    );
  }

  @Get('stats')
  @RequirePermissions('api_portal:read')
  @ApiOperation({ summary: 'Get API portal statistics' })
  @ApiResponse({ status: 200, description: 'Portal stats', type: ApiPortalStatsDto })
  async getStats(
    @CurrentUser() user: User,
  ): Promise<ApiPortalStatsDto> {
    return this.portalService.getStats(user.organization_id);
  }
}
