import {
  BadRequestException,
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Param,
  Query,
  Body,
  Req,
  UseGuards,
  ParseUUIDPipe,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { NotificationService } from './services/notification.service';
import { NotificationDeliveryWorker } from './services/notification-delivery-worker.service';
import { DeliveryJobStatus } from './entities/notification-delivery-job.entity';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import {
  requireFields,
  requireString,
  parsePagination,
  parseOptionalPagination,
} from '../utils/validation.util';

@Controller('api/v1/private/notifications')
@UseGuards(JwtAuthGuard)
export class NotificationController {
  constructor(
    private readonly notificationService: NotificationService,
    private readonly deliveryWorker: NotificationDeliveryWorker,
  ) {}

  @Get('delivery-queue')
  @UseGuards(OrgScopeGuard, RolesGuard)
  @Roles(Role.ORG_ADMIN, Role.WORKSPACE_OWNER)
  async getDeliveryQueue(@Req() req: any, @Query('page') page?: string, @Query('limit') limit?: string,
    @Query('status') status?: string, @Query('channel') channel?: string) {
    if (status && !['pending', 'processing', 'sent', 'skipped', 'failed'].includes(status))
      throw new BadRequestException('Invalid delivery status');
    if (channel && !['email', 'webhook'].includes(channel))
      throw new BadRequestException('Invalid delivery channel');
    const paging = parsePagination({ page, limit }, { defaultLimit: 20, maxLimit: 100 });
    return this.deliveryWorker.listForWorkspace(req.user.organization_id, paging.page, paging.limit, {
      ...(status ? { status: status as DeliveryJobStatus } : {}),
      ...(channel ? { channel: channel as 'email' | 'webhook' } : {}),
    });
  }

  @Post('delivery-queue/:id/cancel')
  @UseGuards(OrgScopeGuard, RolesGuard)
  @Roles(Role.ORG_ADMIN, Role.WORKSPACE_OWNER)
  async cancelDelivery(@Param('id', ParseUUIDPipe) id: string, @Req() req: any) {
    return this.deliveryWorker.cancelPending(req.user.organization_id, id, req.user.id);
  }

  @Post('delivery-queue/:id/retry')
  @UseGuards(OrgScopeGuard, RolesGuard)
  @Roles(Role.ORG_ADMIN, Role.WORKSPACE_OWNER)
  async retryDelivery(@Param('id', ParseUUIDPipe) id: string, @Req() req: any) {
    return this.deliveryWorker.retryFailed(req.user.organization_id, id, req.user.id);
  }

  @Get()
  async getNotifications(@Query() query: any, @Req() req: any) {
    const paging = parseOptionalPagination(query, {
      defaultLimit: 50,
      maxLimit: 100,
    });
    return this.notificationService.getUserNotifications(
      req.user.id,
      query.unread === 'true' || query.unread === '1',
      paging?.limit,
      paging?.skip,
    );
  }

  @Get('count')
  async getUnreadCount(@Req() req: any) {
    return {
      unread_count: await this.notificationService.getUnreadCount(req.user.id),
    };
  }

  @Get('page')
  async getNotificationPage(
    @Req() req: any,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('unread') unreadOnly?: string,
    @Query('type') type?: string,
  ) {
    const paging = parsePagination(
      { page, limit },
      { defaultLimit: 20, maxLimit: 100 },
    );
    return this.notificationService.getNotificationPage(
      req.user.id,
      paging.page,
      paging.limit,
      unreadOnly === 'true',
      type?.trim() || undefined,
    );
  }

  @Get('deliveries')
  async getDeliveryHistory(
    @Req() req: any,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const paging = parsePagination(
      { page, limit },
      { defaultLimit: 20, maxLimit: 100 },
    );
    return this.notificationService.getUserDeliveryHistory(
      req.user.id,
      paging.page,
      paging.limit,
    );
  }

  @Post()
  async createNotification(
    @Body()
    body: {
      user_id: string;
      type: string;
      title: string;
      body: string;
      priority?: string;
      action_data?: Record<string, any>;
    },
    @Req() req: any,
  ) {
    requireFields(body, ['type', 'title', 'body']);
    return this.notificationService.createNotification({
      ...body,
      type: requireString(body.type, 'type', { max: 100 }),
      title: requireString(body.title, 'title', { max: 300 }),
      body: requireString(body.body, 'body', { max: 10000 }),
      user_id: req.user.id,
    });
  }

  @Post(':id/read')
  @HttpCode(HttpStatus.OK)
  async markAsRead(@Param('id', ParseUUIDPipe) id: string, @Req() req: any) {
    return this.notificationService.markAsRead(id, req.user.id);
  }

  @Post('read-all')
  @HttpCode(HttpStatus.OK)
  async markAllAsRead(@Req() req: any) {
    return this.notificationService.markAllAsRead(req.user.id);
  }

  @Delete(':id')
  async deleteNotification(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: any,
  ) {
    await this.notificationService.deleteNotification(id, req.user.id);
    return { message: 'Notification deleted successfully' };
  }

  // ============================================================
  // Templates
  // ============================================================

  @Get('templates')
  async listTemplates() {
    return { templates: this.notificationService.listTemplates() };
  }

  @Post('templates/render')
  async renderTemplate(
    @Body() body: { template: string; context: Record<string, any> },
  ) {
    return this.notificationService.renderTemplate(
      requireString(body?.template, 'template', {
        required: true,
        max: 100,
      }),
      body?.context || {},
    );
  }

  // ============================================================
  // Preferences
  // ============================================================

  @Get('preferences')
  async getPreferences(@Req() req: any) {
    return this.notificationService.publicPreferences(
      await this.notificationService.getUserPreferences(req.user.id),
    );
  }

  @Put('preferences')
  async updatePreferences(@Body() body: any, @Req() req: any) {
    if (!body || typeof body !== 'object' || Object.keys(body).length === 0) {
      throw new BadRequestException(
        'At least one preference field is required',
      );
    }
    return this.notificationService.publicPreferences(
      await this.notificationService.updateUserPreferences(req.user.id, body),
    );
  }

  // ============================================================
  // Digest
  // ============================================================

  @Get('digest')
  async getDigest(
    @Req() req: any,
    @Query('period') period: 'hourly' | 'daily' | 'weekly' = 'daily',
  ) {
    return this.notificationService.generateDigest(req.user.id, period);
  }

  // ============================================================
  // Push
  // ============================================================

  @Post('push/register')
  async registerPush(
    @Body()
    body: {
      token: string;
      platform: 'ios' | 'android' | 'web';
      device_name?: string;
    },
    @Req() req: any,
  ) {
    requireFields(body, ['token', 'platform']);
    const platform = requireString(body.platform, 'platform', { max: 20 });
    if (!platform || !['ios', 'android', 'web'].includes(platform)) {
      throw new BadRequestException(
        'platform must be one of: ios, android, web',
      );
    }
    const token = requireString(body.token, 'token', {
      min: 1,
      max: 500,
      required: true,
    });
    return this.notificationService.registerPushDevice(req.user.id, {
      token,
      platform: platform as 'ios' | 'android' | 'web',
      device_name: requireString(body.device_name, 'device_name', { max: 100 }),
    });
  }

  @Delete('push/devices/:id')
  async removePushDevice(@Param('id') id: string, @Req() req: any) {
    return this.notificationService.removePushDevice(req.user.id, id);
  }

  @Post('push/send')
  @UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
  // Organisation admins may target any user in their tenant; every other role
  // (including PROCUREMENT_MANAGER) may only push to their own account — see
  // NotificationService.assertCanDispatch.
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async sendPush(
    @Body()
    body: {
      user_id?: string;
      title: string;
      body: string;
      icon?: string;
      click_action?: string;
      data?: any;
    },
    @Req() req: any,
  ) {
    requireFields(body, ['title', 'body']);
    const targetUserId = body.user_id || req.user.id;
    await this.notificationService.assertCanDispatch(req.user, targetUserId);
    return this.notificationService.sendPush(targetUserId, {
      ...body,
      title: requireString(body.title, 'title', { max: 300 }),
      body: requireString(body.body, 'body', { max: 10000 }),
    });
  }

  // ============================================================
  // Broadcast
  // ============================================================

  @Post('broadcast')
  @UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async broadcast(
    @Body()
    body: {
      type: string;
      title: string;
      body: string;
      priority?: string;
      metadata?: any;
    },
    @Req() req: any,
  ) {
    requireFields(body, ['type', 'title', 'body']);
    return this.notificationService.broadcast(req.user.organization_id, {
      ...body,
      type: requireString(body.type, 'type', { max: 100 }),
      title: requireString(body.title, 'title', { max: 300 }),
      body: requireString(body.body, 'body', { max: 10000 }),
    });
  }

  // ============================================================
  // Multi-channel dispatch
  // ============================================================

  @Post('dispatch')
  async dispatch(
    @Body()
    body: { user_id?: string; type: string; context: Record<string, any> },
    @Req() req: any,
  ) {
    requireFields(body, ['type']);
    const targetUserId = body.user_id || req.user.id;
    await this.notificationService.assertCanDispatch(req.user, targetUserId);
    return this.notificationService.dispatch(
      targetUserId,
      requireString(body.type, 'type', { max: 100 }),
      body.context && typeof body.context === 'object' ? body.context : {},
    );
  }
}
