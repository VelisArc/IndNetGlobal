import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { parseBoundedInt } from '../utils/validation.util';
import { ReportScheduleService } from './report-schedule.service';

@Controller('api/v1/private/analytics/report-schedules')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
@Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
export class ReportScheduleController {
  constructor(private readonly schedules: ReportScheduleService) {}

  @Get()
  list(@Req() req: any, @Query('definition_id') definition: string, @Query('page') page: string, @Query('limit') limit: string) {
    return this.schedules.list(req.user.organization_id, definition,
      parseBoundedInt(page, 1, 1, 100000), parseBoundedInt(limit, 25, 1, 100));
  }

  @Post()
  create(@Req() req: any, @Body() body: any) {
    return this.schedules.create(req.user.organization_id, req.user.id, body?.definition_id, body?.request_id, body);
  }

  @Patch(':id')
  update(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.schedules.update(req.user.organization_id, req.user.id, id, body?.version, body);
  }

  @Post(':id/archive')
  archive(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.schedules.archive(req.user.organization_id, req.user.id, id, body?.version);
  }

  @Get(':id/history')
  history(@Req() req: any, @Param('id', ParseUUIDPipe) id: string,
    @Query('page') page: string, @Query('limit') limit: string) {
    return this.schedules.history(req.user.organization_id, id,
      parseBoundedInt(page, 1, 1, 100000), parseBoundedInt(limit, 25, 1, 100));
  }
}
