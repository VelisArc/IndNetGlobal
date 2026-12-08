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
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { Public } from '../auth/decorators/public.decorator';
import { ApiGatewayService } from './api-gateway.service';
import {
  CreateApiRouteDto,
  UpdateApiRouteDto,
  CreateApiKeyDto,
  RequestLogFilterDto,
  ApiVersionDto,
  HttpMethod,
} from './dto/api-gateway.dto';

const ADMIN_ROLES = [Role.ORG_ADMIN, Role.OWNER, Role.WORKSPACE_OWNER, Role.SUPER_ADMIN];

@ApiTags('API Gateway')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('api/v1/private/api-gateway')
export class ApiGatewayController {
  constructor(private readonly service: ApiGatewayService) {}

  // ============================================================
  // Route Management
  // ============================================================

  @Get('routes')
  @Roles(...ADMIN_ROLES)
  @ApiOperation({ summary: 'List all API routes' })
  @ApiQuery({ name: 'status', required: false, enum: ['active', 'paused', 'disabled', 'deprecated', 'all'] })
  @ApiQuery({ name: 'method', required: false, enum: HttpMethod })
  async getRoutes(@Req() req: any, @Query() query: any) {
    return this.service.getRoutes(req.user.organization_id, {
      status: query.status,
      method: query.method,
    });
  }

  @Get('routes/:id')
  @Roles(...ADMIN_ROLES)
  @ApiOperation({ summary: 'Get a specific API route' })
  async getRoute(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getRoute(req.user.organization_id, id);
  }

  @Post('routes')
  @Roles(...ADMIN_ROLES)
  @ApiOperation({ summary: 'Create a new API route' })
  async createRoute(@Req() req: any, @Body() dto: CreateApiRouteDto) {
    return this.service.createRoute(req.user.organization_id, req.user.id, dto);
  }

  @Put('routes/:id')
  @Roles(...ADMIN_ROLES)
  @ApiOperation({ summary: 'Update an API route' })
  async updateRoute(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateApiRouteDto,
  ) {
    return this.service.updateRoute(req.user.organization_id, req.user.id, id, dto);
  }

  @Delete('routes/:id')
  @Roles(...ADMIN_ROLES)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete an API route' })
  async deleteRoute(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    await this.service.deleteRoute(req.user.organization_id, req.user.id, id);
  }

  @Post('routes/:id/duplicate')
  @Roles(...ADMIN_ROLES)
  @ApiOperation({ summary: 'Duplicate an API route' })
  async duplicateRoute(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { new_path?: string },
  ) {
    return this.service.duplicateRoute(req.user.organization_id, req.user.id, id, body.new_path);
  }

  @Post('routes/:id/activate')
  @Roles(...ADMIN_ROLES)
  @ApiOperation({ summary: 'Activate a paused/deprecated route' })
  async activateRoute(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.updateRoute(req.user.organization_id, req.user.id, id, { is_active: true, status: 'active' });
  }

  @Post('routes/:id/pause')
  @Roles(...ADMIN_ROLES)
  @ApiOperation({ summary: 'Pause an active route' })
  async pauseRoute(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.updateRoute(req.user.organization_id, req.user.id, id, { is_active: false, status: 'paused' });
  }

  // ============================================================
  // API Key Management
  // ============================================================

  @Post('keys')
  @Roles(...ADMIN_ROLES)
  @ApiOperation({ summary: 'Create a new API key' })
  async createApiKey(@Req() req: any, @Body() dto: CreateApiKeyDto) {
    return this.service.createApiKey(req.user.organization_id, req.user.id, dto);
  }

  @Get('keys')
  @Roles(...ADMIN_ROLES)
  @ApiOperation({ summary: 'List all API keys' })
  async getApiKeys(@Req() req: any) {
    return this.service.getApiKeys(req.user.organization_id);
  }

  @Get('keys/:id')
  @Roles(...ADMIN_ROLES)
  @ApiOperation({ summary: 'Get API key details' })
  async getApiKey(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getApiKey(req.user.organization_id, id);
  }

  @Post('keys/:id/rotate')
  @Roles(...ADMIN_ROLES)
  @ApiOperation({ summary: 'Rotate an API key' })
  async rotateApiKey(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.rotateApiKey(req.user.organization_id, req.user.id, id);
  }

  @Delete('keys/:id')
  @Roles(...ADMIN_ROLES)
  @ApiOperation({ summary: 'Revoke an API key' })
  async revokeApiKey(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.revokeApiKey(req.user.organization_id, req.user.id, id);
  }

  @Get('keys/:id/stats')
  @Roles(...ADMIN_ROLES)
  @ApiOperation({ summary: 'Get API key usage statistics' })
  async getKeyStats(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getKeyStats(req.user.organization_id, id);
  }

  // ============================================================
  // Request Logging
  // ============================================================

  @Get('logs')
  @Roles(...ADMIN_ROLES)
  @ApiOperation({ summary: 'Get API request logs' })
  @ApiQuery({ name: 'route_id', required: false })
  @ApiQuery({ name: 'route_path', required: false })
  @ApiQuery({ name: 'method', required: false, enum: HttpMethod })
  @ApiQuery({ name: 'min_status', required: false })
  @ApiQuery({ name: 'max_status', required: false })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async getRequestLogs(
    @Req() req: any,
    @Query('route_id') routeId?: string,
    @Query('route_path') routePath?: string,
    @Query('method') method?: string,
    @Query('min_status') minStatus?: string,
    @Query('max_status') maxStatus?: string,
    @Query('limit') limit?: string,
  ) {
    return this.service.getRequestLogs(req.user.organization_id, {
      route_id: routeId,
      route_path: routePath,
      method,
      min_status: minStatus ? parseInt(minStatus, 10) : undefined,
      max_status: maxStatus ? parseInt(maxStatus, 10) : undefined,
      limit: limit ? parseInt(limit, 10) : undefined,
    });
  }

  @Post('logs')
  @Roles(...ADMIN_ROLES)
  @ApiOperation({ summary: 'Log an API request' })
  async logRequest(@Req() req: any, @Body() body: any) {
    return this.service.logRequest(req.user.organization_id, body);
  }

  @Get('analytics')
  @Roles(...ADMIN_ROLES)
  @ApiQuery({ name: 'period', required: false, enum: ['hour', 'day', 'week', 'month'] })
  @ApiOperation({ summary: 'Get API gateway analytics' })
  async getAnalytics(@Req() req: any, @Query('period') period: 'hour' | 'day' | 'week' | 'month' = 'day') {
    return this.service.getGatewayAnalytics(req.user.organization_id, period);
  }

  // ============================================================
  // API Versioning
  // ============================================================

  @Post('versions')
  @Roles(...ADMIN_ROLES)
  @ApiOperation({ summary: 'Create a new API version' })
  async createApiVersion(@Req() req: any, @Body() dto: ApiVersionDto) {
    return this.service.createApiVersion(req.user.organization_id, req.user.id, dto);
  }

  @Get('versions')
  @Roles(...ADMIN_ROLES)
  @ApiOperation({ summary: 'List all API versions' })
  async listApiVersions(@Req() req: any) {
    return this.service.listApiVersions(req.user.organization_id);
  }

  @Get('versions/active')
  @Roles(...ADMIN_ROLES)
  @ApiOperation({ summary: 'Get active API versions' })
  async getActiveVersions(@Req() req: any) {
    return this.service.getActiveVersions(req.user.organization_id);
  }

  @Post('versions/:id/deprecate')
  @Roles(...ADMIN_ROLES)
  @ApiOperation({ summary: 'Deprecate an API version' })
  async deprecateVersion(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { message?: string },
  ) {
    return this.service.deprecateVersion(req.user.organization_id, req.user.id, id, body.message);
  }

  @Post('versions/:id/sunset')
  @Roles(...ADMIN_ROLES)
  @ApiOperation({ summary: 'Set sunset date for an API version' })
  async setVersionSunset(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { sunset_date: string },
  ) {
    return this.service.setVersionSunset(req.user.organization_id, req.user.id, id, new Date(body.sunset_date));
  }

  // ============================================================
  // Public/Edge Endpoints
  // ============================================================

  @Get('routes/:id/validate')
  @ApiOperation({ summary: 'Validate route access' })
  @UseGuards(JwtAuthGuard)
  async validateRouteAccess(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('method') method: string,
  ) {
    return this.service.validateRouteAccess(req.user.organization_id, method, `/routes/${id}`, req.apiKeyContext?.key_hash);
  }

  @Public()
  @Get('health')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'API Gateway health check' })
  async healthCheck() {
    return { status: 'healthy', timestamp: new Date().toISOString() };
  }
}

@ApiTags('API Gateway')
@Controller('api/v1/public/api-gateway')
export class ApiGatewayPublicController {
  @Public()
  @Get('health')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Public API Gateway health check' })
  async healthCheck() {
    return { status: 'healthy', timestamp: new Date().toISOString() };
  }
}