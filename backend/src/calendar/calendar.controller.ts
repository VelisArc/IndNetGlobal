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
import { CalendarService } from './services/calendar.service';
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

@Controller('api/v1/private/calendar')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class CalendarController {
  constructor(private readonly calendarService: CalendarService) {}

  @Get('events')
  @Roles(...READ_ROLES)
  listEvents(
    @Req() req: any,
    @Query('user_id') userId?: string,
    @Query('team_id') teamId?: string,
    @Query('start_at') startAt?: string,
    @Query('end_at') endAt?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const pagination = parsePagination({ page, limit }, { defaultLimit: 20, maxLimit: 100 });
    return this.calendarService.listEvents(req.user.organization_id, {
      userId, teamId, startAt, endAt, page: pagination.page, limit: pagination.limit,
    });
  }

  @Post('events')
  @Roles(...WRITE_ROLES)
  createEvent(@Req() req: any, @Body() body: any) {
    return this.calendarService.createEvent(req.user.organization_id, req.user.id, body);
  }

  @Get('events/:id')
  @Roles(...READ_ROLES)
  getEvent(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.calendarService.getEvent(req.user.organization_id, id);
  }

  @Patch('events/:id')
  @Roles(...WRITE_ROLES)
  updateEvent(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.calendarService.updateEvent(req.user.organization_id, req.user.id, id, body);
  }

  @Delete('events/:id')
  @Roles(...WRITE_ROLES)
  deleteEvent(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.calendarService.deleteEvent(req.user.organization_id, req.user.id, id);
  }

  @Get('reminders')
  @Roles(...READ_ROLES)
  listReminders(
    @Req() req: any,
    @Query('user_id') userId?: string,
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const pagination = parsePagination({ page, limit }, { defaultLimit: 20, maxLimit: 100 });
    return this.calendarService.listReminders(req.user.organization_id, {
      userId, status, page: pagination.page, limit: pagination.limit,
    });
  }

  @Get('upcoming')
  @Roles(...READ_ROLES)
  upcoming(
    @Req() req: any,
    @Query('minutes_ahead') minutesAhead?: string,
  ) {
    return this.calendarService.getUpcomingEvents(req.user.organization_id, req.user.id, Number(minutesAhead) || 60);
  }
}
