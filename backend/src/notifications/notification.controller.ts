import {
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
} from '@nestjs/common';
import { NotificationService } from './services/notification.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';

@Controller('api/v1/private/notifications')
@UseGuards(JwtAuthGuard)
export class NotificationController {
  constructor(private readonly notificationService: NotificationService) {}

  @Get()
  async getNotifications(@Query('unread') unreadOnly: string, @Req() req: any) {
    return this.notificationService.getUserNotifications(
      req.user.id,
      unreadOnly === 'true',
    );
  }

  @Get('count')
  async getUnreadCount(@Req() req: any) {
    return {
      unread_count: await this.notificationService.getUnreadCount(req.user.id),
    };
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
    return this.notificationService.createNotification({
      ...body,
      user_id: req.user.id,
    });
  }

  @Post(':id/read')
  async markAsRead(@Param('id', ParseUUIDPipe) id: string, @Req() req: any) {
    return this.notificationService.markAsRead(id, req.user.id);
  }

  @Post('read-all')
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
    return this.notificationService.renderTemplate(body.template, body.context);
  }

  // ============================================================
  // Preferences
  // ============================================================

  @Get('preferences')
  async getPreferences(@Req() req: any) {
    return this.notificationService.getUserPreferences(req.user.id);
  }

  @Put('preferences')
  async updatePreferences(@Body() body: any, @Req() req: any) {
    return this.notificationService.updateUserPreferences(req.user.id, body);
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
    return this.notificationService.registerPushDevice(req.user.id, body);
  }

  @Post('push/send')
  @UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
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
    return this.notificationService.sendPush(body.user_id || req.user.id, body);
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
    return this.notificationService.broadcast(req.user.organization_id, body);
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
    return this.notificationService.dispatch(
      body.user_id || req.user.id,
      body.type,
      body.context,
    );
  }
}
