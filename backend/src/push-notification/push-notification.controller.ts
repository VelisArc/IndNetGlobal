import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { PushNotificationService } from './services/push-notification.service';
import { parsePagination } from '../utils/validation.util';

const WRITE_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
];

const READ_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.APPROVER,
  Role.FINANCE_VIEWER,
  Role.VIEWER,
];

@Controller('api/v1/private/push-notifications')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class PushNotificationController {
  constructor(private readonly pushService: PushNotificationService) {}

  @Post('devices/register')
  @Roles(...WRITE_ROLES)
  registerDevice(@Req() req: any, @Body() body: any) {
    return this.pushService.registerDevice(req.user.organization_id, req.user.id, body);
  }

  @Get('devices')
  @Roles(...READ_ROLES)
  listDevices(@Req() req: any, @Query('user_id') userId?: string) {
    return this.pushService.listDevices(req.user.organization_id, userId);
  }

  @Delete('devices/:id')
  @Roles(...WRITE_ROLES)
  deleteDevice(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.pushService.deleteDevice(req.user.organization_id, req.user.id, id);
  }

  @Post('send')
  @Roles(...WRITE_ROLES)
  sendNotification(@Req() req: any, @Body() body: any) {
    return this.pushService.sendNotification(req.user.organization_id, req.user.id, body);
  }

  @Get('notifications')
  @Roles(...READ_ROLES)
  listNotifications(
    @Req() req: any,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const pagination = parsePagination({ page, limit }, { defaultLimit: 20, maxLimit: 100 });
    return this.pushService.listNotifications(req.user.organization_id, {
      page: pagination.page,
      limit: pagination.limit,
    });
  }

  @Get('stats')
  @Roles(...READ_ROLES)
  stats(@Req() req: any) {
    return this.pushService.getDeliveryStats(req.user.organization_id);
  }
}
