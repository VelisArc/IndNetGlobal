import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { MessagingService } from './messaging.service';

const READ_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.FINANCE_VIEWER,
  Role.VIEWER,
];

const WRITE_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
];

@Controller('api/v1/private/messaging')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class MessagingController {
  constructor(private readonly messagingService: MessagingService) {}

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.messagingService.summary(req.user);
  }

  @Get('channels')
  @Roles(...READ_ROLES)
  channels(@Req() req: any) {
    return this.messagingService.listChannels(req.user);
  }

  @Post('channels')
  @Roles(...WRITE_ROLES)
  saveChannel(@Req() req: any, @Body() body: any) {
    return this.messagingService.saveChannel(req.user, body);
  }

  @Post('channels/:channel/test')
  @Roles(...WRITE_ROLES)
  testChannel(
    @Req() req: any,
    @Param('channel') channel: string,
  ) {
    return this.messagingService.testChannel(req.user, channel);
  }

  @Get('templates')
  @Roles(...READ_ROLES)
  templates(@Req() req: any, @Query('channel') channel?: string) {
    return this.messagingService.listTemplates(req.user, channel);
  }

  @Post('templates')
  @Roles(...WRITE_ROLES)
  saveTemplate(@Req() req: any, @Body() body: any) {
    return this.messagingService.saveTemplate(req.user, body);
  }

  @Get('sends')
  @Roles(...READ_ROLES)
  sends(
    @Req() req: any,
    @Query('channel') channel?: string,
    @Query('status') status?: string,
    @Query('q') q?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.messagingService.listSends(req.user, {
      channel,
      status,
      q,
      page: Number(page) || undefined,
      limit: Number(limit) || undefined,
    });
  }

  @Post('templates/:templateName/send')
  @Roles(...WRITE_ROLES)
  send(
    @Req() req: any,
    @Param('templateName') templateName: string,
    @Body() body: any,
  ) {
    return this.messagingService.sendMessage(req.user, {
      ...body,
      template_name: templateName,
    });
  }

  @Post('sends/:id/retry')
  @Roles(...WRITE_ROLES)
  retrySend(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.messagingService.retrySend(req.user, id);
  }
}