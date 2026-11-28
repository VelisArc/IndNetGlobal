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
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiQuery, ApiParam, ApiBody } from '@nestjs/swagger';
import { WebhooksService } from './webhooks.service';
import {
  Webhook,
  WebhookEvent,
  WebhookStatus,
  WebhookCreateRequest,
  WebhookDelivery,
  DeliveryStatus,
} from './entities';
import * as __decoratedTypes0 from './entities';

@ApiTags('Webhooks')
@Controller('api/v1/private/webhooks')
export class WebhooksController {
  constructor(private readonly webhooksService: WebhooksService) {}

  // ============================================================
  // Webhook Management
  // ============================================================

  @Post()
  @ApiOperation({ summary: 'Create a new webhook' })
  @ApiResponse({ status: 201, description: 'Webhook created' })
  async createWebhook(@Body() request: __decoratedTypes0.WebhookCreateRequest) {
    if (!request.organization_id) throw new BadRequestException('organization_id is required');
    if (!request.created_by) throw new BadRequestException('created_by is required');
    if (!request.name) throw new BadRequestException('name is required');
    if (!request.event) throw new BadRequestException('event is required');
    if (!request.target_url) throw new BadRequestException('target_url is required');
    return this.webhooksService.createWebhook(request);
  }

  @Get()
  @ApiOperation({ summary: 'List webhooks' })
  @ApiQuery({ name: 'organization_id', required: true })
  @ApiQuery({ name: 'status', required: false, enum: WebhookStatus })
  @ApiQuery({ name: 'event', required: false, enum: WebhookEvent })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listWebhooks(
    @Query('organization_id') organizationId: string,
    @Query('status') status?: WebhookStatus,
    @Query('event') event?: WebhookEvent,
    @Query('page') page: number = 1,
    @Query('limit') limit: number = 20,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.webhooksService.listWebhooks(organizationId, { status, event, page, limit });
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get webhook details' })
  @ApiParam({ name: 'id', description: 'Webhook ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  async getWebhook(
    @Param('id') webhookId: string,
    @Query('organization_id') organizationId: string,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.webhooksService.getWebhook(organizationId, webhookId);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update webhook' })
  @ApiParam({ name: 'id', description: 'Webhook ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  async updateWebhook(
    @Param('id') webhookId: string,
    @Query('organization_id') organizationId: string,
    @Body() data: Partial<WebhookCreateRequest>,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.webhooksService.updateWebhook(organizationId, webhookId, data);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete webhook' })
  @ApiParam({ name: 'id', description: 'Webhook ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteWebhook(
    @Param('id') webhookId: string,
    @Query('organization_id') organizationId: string,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    await this.webhooksService.deleteWebhook(organizationId, webhookId);
  }

  @Post(':id/pause')
  @ApiOperation({ summary: 'Pause webhook' })
  @ApiParam({ name: 'id', description: 'Webhook ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  @ApiQuery({ name: 'paused_by', required: true })
  @ApiQuery({ name: 'reason', required: false })
  async pauseWebhook(
    @Param('id') webhookId: string,
    @Query('organization_id') organizationId: string,
    @Query('paused_by') pausedBy: string,
    @Query('reason') reason?: string,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    if (!pausedBy) throw new BadRequestException('paused_by is required');
    return this.webhooksService.pauseWebhook(organizationId, webhookId, pausedBy, reason);
  }

  @Post(':id/resume')
  @ApiOperation({ summary: 'Resume webhook' })
  @ApiParam({ name: 'id', description: 'Webhook ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  async resumeWebhook(
    @Param('id') webhookId: string,
    @Query('organization_id') organizationId: string,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.webhooksService.resumeWebhook(organizationId, webhookId);
  }

  @Post(':id/rotate-secret')
  @ApiOperation({ summary: 'Rotate webhook secret' })
  @ApiParam({ name: 'id', description: 'Webhook ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  async rotateSecret(
    @Param('id') webhookId: string,
    @Query('organization_id') organizationId: string,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.webhooksService.rotateSecret(organizationId, webhookId);
  }

  // ============================================================
  // Event Triggering
  // ============================================================

  @Post('trigger')
  @ApiOperation({ summary: 'Trigger webhook event for organization' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        organization_id: { type: 'string' },
        event: { type: 'string', enum: Object.values(WebhookEvent) },
        data: { type: 'object' },
        metadata: {
          type: 'object',
          properties: {
            correlation_id: { type: 'string' },
            causation_id: { type: 'string' },
          },
        },
      },
      required: ['organization_id', 'event', 'data'],
    },
  })
  async triggerEvent(@Body() body: { organization_id: string; event: WebhookEvent; data: any; metadata?: any }) {
    if (!body.organization_id) throw new BadRequestException('organization_id is required');
    if (!body.event) throw new BadRequestException('event is required');
    if (!body.data) throw new BadRequestException('data is required');
    return this.webhooksService.triggerEvent(body.organization_id, body.event, body.data, body.metadata);
  }

  // ============================================================
  // Delivery History
  // ============================================================

  @Get('deliveries')
  @ApiOperation({ summary: 'Get delivery history' })
  @ApiQuery({ name: 'organization_id', required: true })
  @ApiQuery({ name: 'webhook_id', required: false })
  @ApiQuery({ name: 'status', required: false, enum: DeliveryStatus })
  @ApiQuery({ name: 'event', required: false, enum: WebhookEvent })
  @ApiQuery({ name: 'from', required: false })
  @ApiQuery({ name: 'to', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async getDeliveryHistory(
    @Query('organization_id') organizationId: string,
    @Query('webhook_id') webhookId: string,
    @Query('status') status?: DeliveryStatus,
    @Query('event') event?: WebhookEvent,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('page') page: number = 1,
    @Query('limit') limit: number = 50,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.webhooksService.getDeliveryHistory(organizationId, webhookId, {
      status,
      event,
      from: from ? new Date(from) : undefined,
      to: to ? new Date(to) : undefined,
      page,
      limit,
    });
  }

  @Get('deliveries/stats')
  @ApiOperation({ summary: 'Get delivery statistics' })
  @ApiQuery({ name: 'organization_id', required: true })
  @ApiQuery({ name: 'webhook_id', required: false })
  @ApiQuery({ name: 'from', required: false })
  @ApiQuery({ name: 'to', required: false })
  async getDeliveryStats(
    @Query('organization_id') organizationId: string,
    @Query('webhook_id') webhookId: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.webhooksService.getDeliveryStats(organizationId, webhookId, from ? new Date(from) : undefined, to ? new Date(to) : undefined);
  }

  @Post('deliveries/:id/replay')
  @ApiOperation({ summary: 'Replay a delivery' })
  @ApiParam({ name: 'id', description: 'Delivery ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  async replayDelivery(
    @Param('id') deliveryId: string,
    @Query('organization_id') organizationId: string,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.webhooksService.replayDelivery(organizationId, deliveryId);
  }

  // ============================================================
  // Testing
  // ============================================================

  @Post(':id/test')
  @ApiOperation({ summary: 'Test webhook with sample payload' })
  @ApiParam({ name: 'id', description: 'Webhook ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        test_payload: { type: 'object' },
      },
    },
  })
  async testWebhook(
    @Param('id') webhookId: string,
    @Query('organization_id') organizationId: string,
    @Body() body: { test_payload?: any },
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.webhooksService.testWebhook(organizationId, webhookId, body.test_payload);
  }

  // ============================================================
  // Health Check
  // ============================================================

  @Get('health')
  @ApiOperation({ summary: 'Health check' })
  async healthCheck() {
    return {
      status: 'ok',
      module: 'webhooks',
      timestamp: new Date().toISOString(),
      services: {
        webhooks: 'available',
        deliveries: 'available',
        retry_processor: 'running',
      },
    };
  }
}
