import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
  UseGuards,
  Request,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';

import { ApiGatewayAdvancedService } from './api-gateway-advanced.service';
import {
  ApiGatewayEntity,
  GatewayType,
  GatewayStatus,
  ApiRouteEntity,
  ApiPolicyEntity,
  ApiConsumerEntity,
  ApiSubscriptionEntity,
  ApiKeyEntity,
  ApiAnalyticsEntity,
  ApiLogEntity,
} from './entities/api-gateway.entity';

function getOrganizationId(req: any): string {
  return req.user?.organization_id || req.user?.organizationId;
}

function getUserId(req: any): string {
  return req.user?.id || req.user?.sub;
}

@ApiTags('API Gateway Advanced')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, OrgScopeGuard)
@Controller('api/v1/private/api-gateway-advanced')
export class ApiGatewayAdvancedController {
  constructor(private readonly service: ApiGatewayAdvancedService) {}

  // ==================== GATEWAY ENDPOINTS ====================

  @Post('gateways')
  @ApiOperation({ summary: 'Create a new API gateway' })
  @ApiResponse({ status: 201, type: ApiGatewayEntity })
  async createGateway(@Request() req: any, @Body() data: Partial<ApiGatewayEntity>) {
    const organizationId = getOrganizationId(req);
    const userId = getUserId(req);
    return this.service.createGateway(organizationId, userId, data);
  }

  @Get('gateways')
  @ApiOperation({ summary: 'List API gateways' })
  @ApiResponse({ status: 200, description: 'List of gateways with pagination' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'status', required: false, enum: GatewayStatus })
  @ApiQuery({ name: 'type', required: false, enum: GatewayType })
  @ApiQuery({ name: 'q', required: false, type: String })
  async getGateways(@Request() req: any, @Query() query: any) {
    const organizationId = getOrganizationId(req);
    return this.service.getGateways(organizationId, query);
  }

  @Get('gateways/:id')
  @ApiOperation({ summary: 'Get API gateway by ID' })
  @ApiResponse({ status: 200, type: ApiGatewayEntity })
  async getGateway(@Request() req: any, @Param('id') id: string) {
    const organizationId = getOrganizationId(req);
    return this.service.getGateway(organizationId, id);
  }

  @Put('gateways/:id')
  @ApiOperation({ summary: 'Update API gateway' })
  @ApiResponse({ status: 200, type: ApiGatewayEntity })
  async updateGateway(@Request() req: any, @Param('id') id: string, @Body() data: Partial<ApiGatewayEntity>) {
    const organizationId = getOrganizationId(req);
    const userId = getUserId(req);
    return this.service.updateGateway(organizationId, id, userId, data);
  }

  @Delete('gateways/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete API gateway' })
  @ApiResponse({ status: 204 })
  async deleteGateway(@Request() req: any, @Param('id') id: string) {
    const organizationId = getOrganizationId(req);
    const userId = getUserId(req);
    return this.service.deleteGateway(organizationId, id, userId);
  }

  @Get('gateways/:id/summary')
  @ApiOperation({ summary: 'Get gateway summary with statistics' })
  @ApiResponse({ status: 200, description: 'Gateway summary with traffic stats' })
  async getGatewaySummary(@Request() req: any, @Param('id') id: string) {
    const organizationId = getOrganizationId(req);
    return this.service.getSummary(organizationId, id);
  }

  @Post('gateways/:gatewayId/execute')
  @ApiOperation({ summary: 'Execute request through gateway (for testing/debugging)' })
  @ApiResponse({ status: 200, description: 'Execution result with matched route and policies' })
  async executeRequest(
    @Request() req: any,
    @Param('gatewayId') gatewayId: string,
    @Body() request: {
      method: string;
      path: string;
      headers: Record<string, any>;
      body?: any;
      query?: Record<string, any>;
      ip?: string;
      userAgent?: string;
    },
  ) {
    const organizationId = getOrganizationId(req);
    // Verify gateway belongs to organization
    await this.service.getGateway(organizationId, gatewayId);
    return this.service.executeRequest(gatewayId, request);
  }

  // ==================== ROUTE ENDPOINTS ====================

  @Post('gateways/:gatewayId/routes')
  @ApiOperation({ summary: 'Create a new route' })
  @ApiResponse({ status: 201, type: ApiRouteEntity })
  async createRoute(
    @Request() req: any,
    @Param('gatewayId') gatewayId: string,
    @Body() data: Partial<ApiRouteEntity>,
  ) {
    const organizationId = getOrganizationId(req);
    const userId = getUserId(req);
    return this.service.createRoute(organizationId, userId, gatewayId, data);
  }

  @Get('gateways/:gatewayId/routes')
  @ApiOperation({ summary: 'List routes for a gateway' })
  @ApiResponse({ status: 200, description: 'List of routes with pagination' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'isActive', required: false, type: Boolean })
  @ApiQuery({ name: 'method', required: false, type: String })
  @ApiQuery({ name: 'q', required: false, type: String })
  async getRoutes(@Request() req: any, @Param('gatewayId') gatewayId: string, @Query() query: any) {
    const organizationId = getOrganizationId(req);
    return this.service.getRoutes(organizationId, gatewayId, query);
  }

  @Get('gateways/:gatewayId/routes/:id')
  @ApiOperation({ summary: 'Get route by ID' })
  @ApiResponse({ status: 200, type: ApiRouteEntity })
  async getRoute(@Request() req: any, @Param('gatewayId') gatewayId: string, @Param('id') id: string) {
    const organizationId = getOrganizationId(req);
    return this.service.getRoute(organizationId, gatewayId, id);
  }

  @Put('gateways/:gatewayId/routes/:id')
  @ApiOperation({ summary: 'Update route' })
  @ApiResponse({ status: 200, type: ApiRouteEntity })
  async updateRoute(
    @Request() req: any,
    @Param('gatewayId') gatewayId: string,
    @Param('id') id: string,
    @Body() data: Partial<ApiRouteEntity>,
  ) {
    const organizationId = getOrganizationId(req);
    const userId = getUserId(req);
    return this.service.updateRoute(organizationId, gatewayId, id, userId, data);
  }

  @Delete('gateways/:gatewayId/routes/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete route' })
  @ApiResponse({ status: 204 })
  async deleteRoute(@Request() req: any, @Param('gatewayId') gatewayId: string, @Param('id') id: string) {
    const organizationId = getOrganizationId(req);
    const userId = getUserId(req);
    return this.service.deleteRoute(organizationId, gatewayId, id, userId);
  }

  // ==================== POLICY ENDPOINTS ====================

  @Post('gateways/:gatewayId/policies')
  @ApiOperation({ summary: 'Create a new policy' })
  @ApiResponse({ status: 201, type: ApiPolicyEntity })
  async createPolicy(
    @Request() req: any,
    @Param('gatewayId') gatewayId: string,
    @Body() data: Partial<ApiPolicyEntity>,
  ) {
    const organizationId = getOrganizationId(req);
    const userId = getUserId(req);
    return this.service.createPolicy(organizationId, userId, gatewayId, data);
  }

  @Get('gateways/:gatewayId/policies')
  @ApiOperation({ summary: 'List policies for a gateway' })
  @ApiResponse({ status: 200, type: [ApiPolicyEntity] })
  @ApiQuery({ name: 'routeId', required: false, type: String })
  async getPolicies(@Request() req: any, @Param('gatewayId') gatewayId: string, @Query('routeId') routeId?: string) {
    const organizationId = getOrganizationId(req);
    return this.service.getPolicies(organizationId, gatewayId, routeId);
  }

  @Put('gateways/:gatewayId/policies/:id')
  @ApiOperation({ summary: 'Update policy' })
  @ApiResponse({ status: 200, type: ApiPolicyEntity })
  async updatePolicy(
    @Request() req: any,
    @Param('gatewayId') gatewayId: string,
    @Param('id') id: string,
    @Body() data: Partial<ApiPolicyEntity>,
  ) {
    const organizationId = getOrganizationId(req);
    const userId = getUserId(req);
    return this.service.updatePolicy(organizationId, gatewayId, id, userId, data);
  }

  @Delete('gateways/:gatewayId/policies/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete policy' })
  @ApiResponse({ status: 204 })
  async deletePolicy(@Request() req: any, @Param('gatewayId') gatewayId: string, @Param('id') id: string) {
    const organizationId = getOrganizationId(req);
    const userId = getUserId(req);
    return this.service.deletePolicy(organizationId, gatewayId, id, userId);
  }

  // ==================== CONSUMER ENDPOINTS ====================

  @Post('consumers')
  @ApiOperation({ summary: 'Create a new API consumer' })
  @ApiResponse({ status: 201, type: ApiConsumerEntity })
  async createConsumer(@Request() req: any, @Body() data: Partial<ApiConsumerEntity>) {
    const organizationId = getOrganizationId(req);
    const userId = getUserId(req);
    return this.service.createConsumer(organizationId, userId, data);
  }

  @Get('consumers')
  @ApiOperation({ summary: 'List API consumers' })
  @ApiResponse({ status: 200, description: 'List of consumers with pagination' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'isActive', required: false, type: Boolean })
  @ApiQuery({ name: 'gatewayId', required: false, type: String })
  @ApiQuery({ name: 'q', required: false, type: String })
  async getConsumers(@Request() req: any, @Query() query: any) {
    const organizationId = getOrganizationId(req);
    return this.service.getConsumers(organizationId, query);
  }

  @Get('consumers/:id')
  @ApiOperation({ summary: 'Get consumer by ID' })
  @ApiResponse({ status: 200, type: ApiConsumerEntity })
  async getConsumer(@Request() req: any, @Param('id') id: string) {
    const organizationId = getOrganizationId(req);
    return this.service.getConsumer(organizationId, id);
  }

  @Put('consumers/:id')
  @ApiOperation({ summary: 'Update consumer' })
  @ApiResponse({ status: 200, type: ApiConsumerEntity })
  async updateConsumer(
    @Request() req: any,
    @Param('id') id: string,
    @Body() data: Partial<ApiConsumerEntity>,
  ) {
    const organizationId = getOrganizationId(req);
    const userId = getUserId(req);
    return this.service.updateConsumer(organizationId, id, userId, data);
  }

  @Delete('consumers/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete consumer' })
  @ApiResponse({ status: 204 })
  async deleteConsumer(@Request() req: any, @Param('id') id: string) {
    const organizationId = getOrganizationId(req);
    const userId = getUserId(req);
    return this.service.deleteConsumer(organizationId, id, userId);
  }

  // ==================== SUBSCRIPTION ENDPOINTS ====================

  @Post('consumers/:consumerId/subscriptions')
  @ApiOperation({ summary: 'Create a new subscription' })
  @ApiResponse({ status: 201, type: ApiSubscriptionEntity })
  async createSubscription(
    @Request() req: any,
    @Param('consumerId') consumerId: string,
    @Body() data: { routeId: string; plan: string; configuration?: Record<string, any>; expiresAt?: Date },
  ) {
    const organizationId = getOrganizationId(req);
    const userId = getUserId(req);
    return this.service.createSubscription(organizationId, userId, consumerId, data);
  }

  @Get('subscriptions')
  @ApiOperation({ summary: 'List subscriptions' })
  @ApiResponse({ status: 200, type: [ApiSubscriptionEntity] })
  @ApiQuery({ name: 'consumerId', required: false, type: String })
  @ApiQuery({ name: 'status', required: false, type: String })
  async getSubscriptions(
    @Request() req: any,
    @Query('consumerId') consumerId?: string,
    @Query('status') status?: string,
  ) {
    const organizationId = getOrganizationId(req);
    return this.service.getSubscriptions(organizationId, consumerId, status);
  }

  @Post('subscriptions/:id/approve')
  @ApiOperation({ summary: 'Approve a subscription' })
  @ApiResponse({ status: 200, type: ApiSubscriptionEntity })
  async approveSubscription(@Request() req: any, @Param('id') id: string) {
    const organizationId = getOrganizationId(req);
    const userId = getUserId(req);
    return this.service.approveSubscription(organizationId, id, userId);
  }

  @Post('subscriptions/:id/cancel')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Cancel a subscription' })
  @ApiResponse({ status: 204 })
  async cancelSubscription(@Request() req: any, @Param('id') id: string) {
    const organizationId = getOrganizationId(req);
    const userId = getUserId(req);
    return this.service.cancelSubscription(organizationId, id, userId);
  }

  // ==================== API KEY ENDPOINTS ====================

  @Post('consumers/:consumerId/api-keys')
  @ApiOperation({ summary: 'Create a new API key' })
  @ApiResponse({ status: 201, description: 'API key with raw key value (only shown once)' })
  async createApiKey(
    @Request() req: any,
    @Param('consumerId') consumerId: string,
    @Body() data: {
      gatewayId: string;
      name: string;
      scopes?: string[];
      rateLimiting?: Record<string, any>;
      ipWhitelist?: string[];
      ipBlacklist?: string[];
      expiresAt?: Date;
      metadata?: Record<string, any>;
    },
  ) {
    const organizationId = getOrganizationId(req);
    const userId = getUserId(req);
    return this.service.createApiKey(organizationId, userId, consumerId, data.gatewayId, data);
  }

  @Get('consumers/:consumerId/api-keys')
  @ApiOperation({ summary: 'List API keys for a consumer' })
  @ApiResponse({ status: 200, type: [ApiKeyEntity] })
  async getApiKeys(@Request() req: any, @Param('consumerId') consumerId: string) {
    const organizationId = getOrganizationId(req);
    return this.service.getApiKeys(organizationId, consumerId);
  }

  @Delete('api-keys/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Revoke an API key' })
  @ApiResponse({ status: 204 })
  async revokeApiKey(@Request() req: any, @Param('id') id: string) {
    const organizationId = getOrganizationId(req);
    const userId = getUserId(req);
    return this.service.revokeApiKey(organizationId, id, userId);
  }

  // ==================== ANALYTICS ENDPOINTS ====================

  @Get('gateways/:gatewayId/analytics')
  @ApiOperation({ summary: 'Get gateway analytics' })
  @ApiResponse({ status: 200, type: [ApiAnalyticsEntity] })
  @ApiQuery({ name: 'startDate', required: true, type: String })
  @ApiQuery({ name: 'endDate', required: true, type: String })
  async getGatewayAnalytics(
    @Request() req: any,
    @Param('gatewayId') gatewayId: string,
    @Query('startDate') startDate: string,
    @Query('endDate') endDate: string,
  ) {
    const organizationId = getOrganizationId(req);
    return this.service.getGatewayAnalytics(organizationId, gatewayId, new Date(startDate), new Date(endDate));
  }

  @Get('routes/:routeId/analytics')
  @ApiOperation({ summary: 'Get route analytics' })
  @ApiResponse({ status: 200, type: [ApiAnalyticsEntity] })
  @ApiQuery({ name: 'startDate', required: true, type: String })
  @ApiQuery({ name: 'endDate', required: true, type: String })
  async getRouteAnalytics(
    @Request() req: any,
    @Param('routeId') routeId: string,
    @Query('startDate') startDate: string,
    @Query('endDate') endDate: string,
  ) {
    const organizationId = getOrganizationId(req);
    return this.service.getRouteAnalytics(organizationId, routeId, new Date(startDate), new Date(endDate));
  }

  // ==================== LOG ENDPOINTS ====================

  @Get('gateways/:gatewayId/logs')
  @ApiOperation({ summary: 'Get gateway request logs' })
  @ApiResponse({ status: 200, description: 'List of logs with pagination' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'routeId', required: false, type: String })
  @ApiQuery({ name: 'consumerId', required: false, type: String })
  @ApiQuery({ name: 'statusCode', required: false, type: Number })
  @ApiQuery({ name: 'since', required: false, type: String })
  @ApiQuery({ name: 'until', required: false, type: String })
  async getLogs(@Request() req: any, @Param('gatewayId') gatewayId: string, @Query() query: any) {
    const organizationId = getOrganizationId(req);
    return this.service.getLogs(organizationId, gatewayId, query);
  }
}