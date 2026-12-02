import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { FinancialCloseService } from './financial-close.service';
import {
  CreateClosePeriodDto,
  CreateCloseTaskDto,
  CompleteCloseTaskDto,
  CloseSignoffDto,
  CloseLockDto,
} from './dto';

@ApiTags('financial-close')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('api/v1/private/financial-close')
export class FinancialCloseController {
  constructor(private readonly close: FinancialCloseService) {}

  @Get('dashboard')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Close dashboard' })
  dashboard(@CurrentUser() user: any) {
    return this.close.getDashboard(user.organization_id);
  }

  @Get('periods')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List close periods' })
  listPeriods(
    @CurrentUser() user: any,
    @Query('status') status?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.close.listPeriods(user.organization_id, {
      status,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
    });
  }

  @Post('periods')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Create a close period' })
  createPeriod(@CurrentUser() user: any, @Body() dto: CreateClosePeriodDto) {
    return this.close.createPeriod(user.sub, user.organization_id, dto);
  }

  @Get('periods/:id')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Get a close period with tasks/signoffs/locks' })
  getPeriod(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.close.getPeriod(user.organization_id, id);
  }

  @Post('periods/:id/close')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Close a period' })
  closePeriod(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.close.closePeriod(user.sub, user.organization_id, id);
  }

  @Post('periods/:id/reopen')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Reopen a closed/locked period' })
  reopenPeriod(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.close.reopenPeriod(user.sub, user.organization_id, id);
  }

  @Get('periods/:id/tasks')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List close tasks' })
  listTasks(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.close.listTasks(user.organization_id, id);
  }

  @Post('periods/:id/tasks')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Create a close task' })
  createTask(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateCloseTaskDto,
  ) {
    return this.close.createTask(user.sub, user.organization_id, id, dto);
  }

  @Patch('periods/:periodId/tasks/:taskId')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Complete/update a close task' })
  completeTask(
    @CurrentUser() user: any,
    @Param('periodId', ParseUUIDPipe) periodId: string,
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @Body() dto: CompleteCloseTaskDto,
  ) {
    return this.close.completeTask(user.sub, user.organization_id, periodId, taskId, dto);
  }

  @Get('periods/:id/signoffs')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List close signoffs' })
  listSignoffs(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.close.listSignoffs(user.organization_id, id);
  }

  @Post('periods/:id/signoffs')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Sign off a close period' })
  signoff(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CloseSignoffDto,
  ) {
    return this.close.signoff(user.sub, user.organization_id, id, dto);
  }

  @Get('periods/:id/locks')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List close module locks' })
  listLocks(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.close.listLocks(user.organization_id, id);
  }

  @Post('periods/:id/locks')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Set a close module lock' })
  setLock(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CloseLockDto,
  ) {
    return this.close.setLock(user.sub, user.organization_id, id, dto);
  }

  @Get('periods/:id/checklist')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Close readiness checklist' })
  checklist(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.close.getChecklist(user.organization_id, id);
  }
}
