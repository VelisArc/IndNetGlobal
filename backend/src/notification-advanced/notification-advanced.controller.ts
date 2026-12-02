import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AdvancedNotificationsService } from './notification-advanced.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';

@Controller('api/v1/private/notifications-advanced')
@UseGuards(JwtAuthGuard, RolesGuard)
export class AdvancedNotificationsController {
  constructor(private readonly service: AdvancedNotificationsService) {}

  // ==================== TEMPLATES ====================
  @Post('templates')
  createTemplate(@Req() req: any, @Body() body: any) {
    return this.service.createTemplate(req.user.organization_id, req.user.id, body);
  }

  @Get('templates')
  getTemplates(@Req() req: any, @Query('channel') channel?: string) {
    return this.service.getTemplates(req.user.organization_id, channel);
  }

  @Post('templates/:id/render')
  renderTemplate(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { variables: Record<string, any> },
  ) {
    return this.service.renderTemplate(req.user.organization_id, id, body.variables);
  }

  // ==================== PREFERENCES ====================
  @Post('preferences')
  setPreference(@Req() req: any, @Body() body: any) {
    return this.service.setPreference(req.user.organization_id, req.user.id, body);
  }

  @Get('preferences')
  getPreferences(@Req() req: any) {
    return this.service.getPreferences(req.user.organization_id, req.user.id);
  }

  // ==================== BROADCASTS ====================
  @Post('broadcasts')
  createBroadcast(@Req() req: any, @Body() body: any) {
    return this.service.createBroadcast(req.user.organization_id, req.user.id, body);
  }

  @Get('broadcasts')
  getBroadcasts(@Req() req: any) {
    return this.service.getBroadcasts(req.user.organization_id);
  }

  @Post('broadcasts/:id/send')
  sendBroadcast(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.sendBroadcast(req.user.organization_id, id, req.user.id);
  }

  // ==================== DASHBOARD ====================
  @Get('dashboard')
  getDashboard(@Req() req: any) {
    return this.service.getNotificationDashboard(req.user.organization_id);
  }
}