import {
  Body,
  Controller,
  Get,
  Post,
  Param,
  UseGuards,
  ParseUUIDPipe,
  Req,
} from '@nestjs/common';
import { PushNotificationsService } from './service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';

const pushRoles = [
  Role.SUPER_ADMIN,
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.APPROVER,
];

@Controller('api/v1/private/push-notifications')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class PushNotificationsController {
  constructor(private readonly push: PushNotificationsService) {}

  @Post('devices/register')
  @Roles(...pushRoles)
  async register(@Req() req: any, @Body() body: any) {
    return this.push.registerDevice(req.user.organization_id, body);
  }

  @Get('devices')
  @Roles(...pushRoles)
  async devices(@Req() req: any) {
    return this.push.listDevices(req.user.organization_id);
  }

  @Post('campaigns')
  @Roles(...pushRoles)
  async createCampaign(@Req() req: any, @Body() body: any) {
    return this.push.createCampaign(req.user.organization_id, req.user.id, body);
  }

  @Get('campaigns')
  @Roles(...pushRoles)
  async campaigns(@Req() req: any) {
    return this.push.listCampaigns(req.user.organization_id);
  }

  @Get('campaigns/:id')
  @Roles(...pushRoles)
  async getCampaign(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.push.getCampaign(id, req.user.organization_id);
  }

  @Post('notifications/send')
  @Roles(...pushRoles)
  async send(@Req() req: any, @Body() body: any) {
    return this.push.sendNotification({ ...body, organization_id: req.user.organization_id });
  }

  @Get('notifications')
  @Roles(...pushRoles)
  async notifications(@Req() req: any) {
    return this.push.listNotifications(req.user.organization_id);
  }
}
