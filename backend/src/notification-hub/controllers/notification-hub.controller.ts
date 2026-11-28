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
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { CurrentOrganization } from '../../auth/decorators/current-organization.decorator';

import { NotificationHubService } from '../services/notification-hub.service';
import {
  NotificationTemplateEntity,
  TemplateEngine,
  TemplateType,
  NotificationChannel,
} from '../entities/notification-hub.entity';
import {
  NotificationCampaignEntity,
  CampaignStatus,
} from '../entities/notification-hub.entity';
import {
  NotificationSegmentEntity,
  SegmentType,
} from '../entities/notification-hub.entity';
import {
  NotificationProviderEntity,
} from '../entities/notification-hub.entity';
import {
  NotificationWebhookEntity,
} from '../entities/notification-hub.entity';
import { User } from '../../iam/entities/user.entity';

@ApiTags('Notification Hub')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('api/v1/notification-hub')
export class NotificationHubController {
  constructor(private readonly notificationHubService: NotificationHubService) {}

  @Get('dashboard/summary')
  @ApiOperation({ summary: 'Get organization notification and campaign totals' })
  async getDashboardSummary(@CurrentOrganization() organizationId: string) {
    return this.notificationHubService.getDashboardSummary(organizationId);
  }

  @Get('deliveries')
  @ApiOperation({ summary: 'List notification deliveries' })
  async getDeliveries(
    @CurrentOrganization() organizationId: string,
    @Query('status') status?: string,
    @Query('channel') channel?: NotificationChannel,
    @Query('offset') offset?: string,
    @Query('limit') limit?: string,
  ) {
    return this.notificationHubService.getDeliveries(organizationId, {
      status,
      channel,
      offset: Math.max(0, Number.parseInt(offset || '0', 10) || 0),
      limit: Math.min(100, Math.max(1, Number.parseInt(limit || '20', 10) || 20)),
    });
  }

  @Post('deliveries/:id/retry')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Retry a failed notification delivery' })
  async retryDelivery(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Param('id') dispatchId: string,
  ) {
    return this.notificationHubService.retryDelivery(organizationId, user.id, dispatchId);
  }

  @Get('ab-tests')
  @ApiOperation({ summary: 'List campaigns configured for A/B testing' })
  async getAbTests(
    @CurrentOrganization() organizationId: string,
    @Query('status') status?: string,
    @Query('offset') offset?: string,
    @Query('limit') limit?: string,
  ) {
    return this.notificationHubService.getAbTests(organizationId, {
      status,
      offset: Math.max(0, Number.parseInt(offset || '0', 10) || 0),
      limit: Math.min(100, Math.max(1, Number.parseInt(limit || '20', 10) || 20)),
    });
  }

  @Get('preferences')
  @ApiOperation({ summary: 'Get current user notification preferences' })
  async getPreferences(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
  ) {
    return this.notificationHubService.getPreferences(organizationId, user.id);
  }

  @Put('preferences')
  @ApiOperation({ summary: 'Update current user notification preferences' })
  async updatePreferences(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Body() body: { channel_preferences: Record<string, boolean> },
  ) {
    return this.notificationHubService.updatePreferences(organizationId, user.id, body.channel_preferences || {});
  }

  @Get('suppression')
  @ApiOperation({ summary: 'List organization suppression entries' })
  async listSuppressions(
    @CurrentOrganization() organizationId: string,
    @Query('reason') reason?: string,
    @Query('is_active') isActive?: string,
    @Query('offset') offset?: string,
    @Query('limit') limit?: string,
  ) {
    return this.notificationHubService.listSuppressions(organizationId, {
      reason,
      isActive,
      offset: Math.max(0, Number.parseInt(offset || '0', 10) || 0),
      limit: Math.min(100, Math.max(1, Number.parseInt(limit || '20', 10) || 20)),
    });
  }

  @Post('suppression')
  @ApiOperation({ summary: 'Suppress a notification recipient' })
  async addSuppression(
    @CurrentOrganization() organizationId: string,
    @Body() body: { email?: string; phone?: string; pushToken?: string; reason?: string; details?: string },
  ) {
    return this.notificationHubService.addSuppression(organizationId, body);
  }

  @Delete('suppression/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remove an organization suppression entry' })
  async removeSuppression(
    @CurrentOrganization() organizationId: string,
    @Param('id') id: string,
  ) {
    return this.notificationHubService.removeSuppression(organizationId, id);
  }

  // ==================== TEMPLATE ENDPOINTS ====================

  @Post('templates')
  @ApiOperation({ summary: 'Create a notification template' })
  @ApiResponse({ status: 201, description: 'Template created successfully' })
  async createTemplate(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Body() body: {
      key: string;
      name: string;
      description?: string;
      channel: NotificationChannel;
      type?: TemplateType;
      engine?: TemplateEngine;
      subject?: string;
      content: string;
      textContent?: string;
      variablesSchema?: any;
      sampleData?: Record<string, any>;
      channelConfig?: Record<string, any>;
      metadata?: Record<string, any>;
    },
  ): Promise<NotificationTemplateEntity> {
    return this.notificationHubService.createTemplate(organizationId, user.id, body);
  }

  @Get('templates')
  @ApiOperation({ summary: 'List notification templates' })
  @ApiResponse({ status: 200, description: 'List of templates' })
  async getTemplates(
    @CurrentOrganization() organizationId: string,
    @Query('channel') channel?: NotificationChannel,
    @Query('type') type?: TemplateType,
    @Query('search') search?: string,
    @Query('isActive') isActive?: string,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ): Promise<{ data: NotificationTemplateEntity[]; total: number }> {
    return this.notificationHubService.getTemplates(organizationId, {
      channel, type, search,
      isActive: isActive === undefined ? undefined : isActive === 'true',
      page: Math.max(1, Number(page) || 1),
      limit: Math.min(100, Math.max(1, Number(limit) || 20)),
    });
  }

  @Get('templates/:id')
  @ApiOperation({ summary: 'Get template by ID' })
  @ApiResponse({ status: 200, description: 'Template details' })
  async getTemplate(
    @CurrentOrganization() organizationId: string,
    @Param('id') templateId: string,
  ): Promise<NotificationTemplateEntity> {
    return this.notificationHubService.getTemplate(organizationId, templateId);
  }

  @Put('templates/:id')
  @ApiOperation({ summary: 'Update template' })
  @ApiResponse({ status: 200, description: 'Template updated successfully' })
  async updateTemplate(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Param('id') templateId: string,
    @Body() body: Partial<Pick<NotificationTemplateEntity, 'name' | 'description' | 'subject' | 'content' | 'textContent' | 'variablesSchema' | 'sampleData' | 'channelConfig' | 'metadata' | 'isActive'>>,
  ): Promise<NotificationTemplateEntity> {
    return this.notificationHubService.updateTemplate(organizationId, user.id, templateId, body);
  }

  @Post('templates/:id/render')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Render template with variables' })
  @ApiResponse({ status: 200, description: 'Rendered template' })
  async renderTemplate(
    @CurrentOrganization() organizationId: string,
    @Param('id') templateId: string,
    @Body() body: { variables: Record<string, any> },
  ): Promise<{ subject: string; content: string; textContent?: string }> {
    return this.notificationHubService.renderTemplate(organizationId, templateId, body.variables);
  }

  // ==================== CAMPAIGN ENDPOINTS ====================

  @Post('campaigns')
  @ApiOperation({ summary: 'Create a notification campaign' })
  @ApiResponse({ status: 201, description: 'Campaign created successfully' })
  async createCampaign(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Body() body: {
      key: string;
      name: string;
      description?: string;
      templateId: string;
      segmentId?: string;
      audience?: any;
      schedule?: any;
      throttling?: any;
      abTest?: any;
      tracking?: any;
      metadata?: Record<string, any>;
    },
  ): Promise<NotificationCampaignEntity> {
    return this.notificationHubService.createCampaign(organizationId, user.id, body);
  }

  @Get('campaigns')
  @ApiOperation({ summary: 'List campaigns' })
  @ApiResponse({ status: 200, description: 'List of campaigns' })
  async getCampaigns(
    @CurrentOrganization() organizationId: string,
    @Query('status') status?: CampaignStatus,
    @Query('type') type?: string,
    @Query('templateId') templateId?: string,
    @Query('segmentId') segmentId?: string,
    @Query('search') search?: string,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ): Promise<{ data: NotificationCampaignEntity[]; total: number }> {
    return this.notificationHubService.getCampaigns(organizationId, { status, type, templateId, segmentId, search, page, limit });
  }

  @Get('campaigns/:id')
  @ApiOperation({ summary: 'Get campaign by ID' })
  @ApiResponse({ status: 200, description: 'Campaign details' })
  async getCampaign(
    @CurrentOrganization() organizationId: string,
    @Param('id') campaignId: string,
  ): Promise<NotificationCampaignEntity> {
    return this.notificationHubService.getCampaign(organizationId, campaignId);
  }

  @Post('campaigns/:id/launch')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Launch a campaign' })
  @ApiResponse({ status: 200, description: 'Campaign launched successfully' })
  async launchCampaign(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Param('id') campaignId: string,
    @Body() body: { launchImmediately?: boolean },
  ): Promise<NotificationCampaignEntity> {
    return this.notificationHubService.launchCampaign(organizationId, user.id, campaignId, body?.launchImmediately === true);
  }

  @Post('campaigns/:id/pause')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Pause a running campaign' })
  @ApiResponse({ status: 200, description: 'Campaign paused successfully' })
  async pauseCampaign(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Param('id') campaignId: string,
  ): Promise<NotificationCampaignEntity> {
    return this.notificationHubService.pauseCampaign(organizationId, user.id, campaignId);
  }

  @Post('campaigns/:id/resume')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Resume a paused campaign' })
  @ApiResponse({ status: 200, description: 'Campaign resumed successfully' })
  async resumeCampaign(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Param('id') campaignId: string,
  ): Promise<NotificationCampaignEntity> {
    return this.notificationHubService.resumeCampaign(organizationId, user.id, campaignId);
  }

  @Post('campaigns/:id/cancel')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cancel a campaign' })
  @ApiResponse({ status: 200, description: 'Campaign cancelled successfully' })
  async cancelCampaign(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Param('id') campaignId: string,
  ): Promise<NotificationCampaignEntity> {
    return this.notificationHubService.cancelCampaign(organizationId, user.id, campaignId);
  }

  @Get('campaigns/:id/analytics')
  @ApiOperation({ summary: 'Get campaign analytics' })
  @ApiResponse({ status: 200, description: 'Campaign analytics' })
  async getCampaignAnalytics(
    @CurrentOrganization() organizationId: string,
    @Param('id') campaignId: string,
  ): Promise<any> {
    return this.notificationHubService.getCampaignAnalytics(organizationId, campaignId);
  }

  @Post('campaigns/:id/complete-ab-test')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Select the winning A/B test variant after the campaign finishes' })
  async completeAbTest(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Param('id') campaignId: string,
  ): Promise<NotificationCampaignEntity> {
    return this.notificationHubService.completeAbTest(organizationId, user.id, campaignId);
  }

  // ==================== SEGMENT ENDPOINTS ====================

  @Post('segments')
  @ApiOperation({ summary: 'Create a segment' })
  @ApiResponse({ status: 201, description: 'Segment created successfully' })
  async createSegment(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Body() body: {
      key: string;
      name: string;
      description?: string;
      type?: SegmentType;
      definition?: any;
      metadata?: Record<string, any>;
    },
  ): Promise<NotificationSegmentEntity> {
    return this.notificationHubService.createSegment(organizationId, user.id, body);
  }

  @Post('segments/:id/recalculate')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Recalculate segment size' })
  @ApiResponse({ status: 200, description: 'Segment recalculated' })
  async recalculateSegment(
    @CurrentOrganization() organizationId: string,
    @Param('id') segmentId: string,
  ): Promise<number> {
    return this.notificationHubService.recalculateSegment(segmentId, organizationId);
  }

  // ==================== PROVIDER ENDPOINTS ====================

  @Get('providers')
  @ApiOperation({ summary: 'List notification providers without exposing credentials' })
  @ApiResponse({ status: 200, description: 'Provider configurations' })
  async listProviders(
    @CurrentOrganization() organizationId: string,
    @Query('channel') channel?: NotificationChannel,
    @Query('is_active') isActive?: string,
    @Query('limit') limit?: number,
    @Query('offset') offset?: number,
  ) {
    return this.notificationHubService.listProviders(organizationId, {
      channel,
      isActive: isActive === undefined ? undefined : isActive === 'true',
      limit,
      offset,
    });
  }

  @Post('providers')
  @ApiOperation({ summary: 'Create a notification provider' })
  @ApiResponse({ status: 201, description: 'Provider created successfully' })
  async createProvider(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Body() body: {
      name: string;
      channel: NotificationChannel;
      provider: string;
      configuration: Record<string, any>;
      capabilities?: any;
      priority?: number;
      isDefault?: boolean;
      isActive?: boolean;
    },
  ): Promise<Omit<NotificationProviderEntity, 'configuration'>> {
    return this.notificationHubService.createProvider(organizationId, user.id, body);
  }

  // ==================== WEBHOOK ENDPOINTS ====================

  @Post('webhooks')
  @ApiOperation({ summary: 'Create a webhook' })
  @ApiResponse({ status: 201, description: 'Webhook created successfully' })
  async createWebhook(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Body() body: {
      name: string;
      url: string;
      events: string[];
      secret?: string;
      headers?: Record<string, string>;
    },
  ): Promise<Omit<NotificationWebhookEntity, 'secret'>> {
    return this.notificationHubService.createWebhook(organizationId, user.id, body);
  }
}
