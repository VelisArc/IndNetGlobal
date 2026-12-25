import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { EventQueryDto } from './dto';
import { CreateScheduleDto, UpdateScheduleDto } from './schedule.dto';
import { OperationScheduleService } from './operation-schedule.service';

@Controller('api/v1/private/operations/schedules')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.OWNER, Role.SUPER_ADMIN, Role.WORKSPACE_OWNER, Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
export class OperationScheduleController {
  constructor(private readonly schedules: OperationScheduleService) {}
  @Get() list(@Req() req: any, @Query() query: EventQueryDto) { return this.schedules.list(req.user, query.page); }
  @Post() create(@Req() req: any, @Body() dto: CreateScheduleDto) { return this.schedules.create(req.user, dto); }
  @Put(':id') update(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateScheduleDto) {
    return this.schedules.update(req.user, id, dto);
  }
  @Get(':id/events') history(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Query() query: EventQueryDto) {
    return this.schedules.history(req.user, id, query.page);
  }
}
