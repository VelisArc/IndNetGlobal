import {
  Controller,
  Get,
  Post,
  Put,
  Body,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { CurrentUser, CurrentOrg } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { TimeTrackingService } from './time-tracking.service';
import { TimeEntry, Timesheet, TimeOffRequest } from './entities';
import {
  CreateTimeEntryDto,
  UpdateTimeEntryDto,
  ListTimeEntriesQuery,
  SubmitTimesheetDto,
  ApproveTimesheetDto,
  CreateTimeOffRequestDto,
  ApproveTimeOffDto,
} from './dto';
import { User } from '../iam/entities/user.entity';
import { Organization } from '../iam/entities/organization.entity';

@ApiTags('Time Tracking')
@ApiBearerAuth()
@Controller('api/v1/private/time-tracking')
@UseGuards(JwtAuthGuard, RolesGuard)
export class TimeTrackingController {
  constructor(private readonly service: TimeTrackingService) {}

  // ==================== TIME ENTRIES ====================

  @Post('entries')
  @Roles('admin', 'employee', 'manager')
  @ApiOperation({ summary: 'Create a time entry' })
  @ApiResponse({ status: 201, type: TimeEntry })
  async createTimeEntry(
    @CurrentOrg() org: Organization,
    @CurrentUser() user: User,
    @Body() data: CreateTimeEntryDto,
  ): Promise<TimeEntry> {
    return this.service.createTimeEntry(org.id, user.id, data);
  }

  @Post('entries/clock-in')
  @Roles('admin', 'employee', 'manager')
  @ApiOperation({ summary: 'Clock in' })
  @ApiResponse({ status: 201, type: TimeEntry })
  async clockIn(
    @CurrentOrg() org: Organization,
    @CurrentUser() user: User,
    @Body() data: { projectCode?: string; taskCode?: string; description?: string; location?: string; ip?: string },
  ): Promise<TimeEntry> {
    return this.service.clockIn(org.id, user.id, data);
  }

  @Post('entries/clock-out')
  @Roles('admin', 'employee', 'manager')
  @ApiOperation({ summary: 'Clock out' })
  @ApiResponse({ status: 200, type: TimeEntry })
  async clockOut(
    @CurrentOrg() org: Organization,
    @CurrentUser() user: User,
    @Body() data: { location?: string; ip?: string },
  ): Promise<TimeEntry> {
    return this.service.clockOut(org.id, user.id, data);
  }

  @Get('entries')
  @Roles('admin', 'employee', 'manager', 'viewer')
  @ApiOperation({ summary: 'List time entries' })
  @ApiResponse({ status: 200, type: [TimeEntry] })
  async listTimeEntries(
    @CurrentOrg() org: Organization,
    @Query() query: ListTimeEntriesQuery,
  ): Promise<TimeEntry[]> {
    return this.service.listTimeEntries(org.id, query);
  }

  @Get('entries/:id')
  @Roles('admin', 'employee', 'manager', 'viewer')
  @ApiOperation({ summary: 'Get time entry' })
  @ApiResponse({ status: 200, type: TimeEntry })
  async getTimeEntry(
    @CurrentOrg() org: Organization,
    @Param('id') id: string,
  ): Promise<TimeEntry> {
    return this.service.getTimeEntry(id, org.id);
  }

  @Put('entries/:id')
  @Roles('admin', 'employee', 'manager')
  @ApiOperation({ summary: 'Update time entry' })
  @ApiResponse({ status: 200, type: TimeEntry })
  async updateTimeEntry(
    @CurrentOrg() org: Organization,
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() data: UpdateTimeEntryDto,
  ): Promise<TimeEntry> {
    return this.service.updateTimeEntry(id, org.id, user.id, data);
  }

  @Post('entries/:id/submit')
  @Roles('admin', 'employee', 'manager')
  @ApiOperation({ summary: 'Submit time entry for approval' })
  @ApiResponse({ status: 200, type: TimeEntry })
  async submitTimeEntry(
    @CurrentOrg() org: Organization,
    @CurrentUser() user: User,
    @Param('id') id: string,
  ): Promise<TimeEntry> {
    return this.service.submitTimeEntry(id, org.id, user.id);
  }

  @Post('entries/:id/approve')
  @Roles('admin', 'manager')
  @ApiOperation({ summary: 'Approve time entry' })
  @ApiResponse({ status: 200, type: TimeEntry })
  async approveTimeEntry(
    @CurrentOrg() org: Organization,
    @CurrentUser() user: User,
    @Param('id') id: string,
  ): Promise<TimeEntry> {
    return this.service.approveTimeEntry(id, org.id, user.id);
  }

  // ==================== TIMESHEETS ====================

  @Get('timesheets')
  @Roles('admin', 'employee', 'manager', 'viewer')
  @ApiOperation({ summary: 'List timesheets in the current workspace' })
  @ApiResponse({ status: 200, type: [Timesheet] })
  async listTimesheets(
    @CurrentOrg() org: Organization,
    @CurrentUser() user: User,
    @Query('status') status?: string,
    @Query('limit') limit?: string,
  ): Promise<Timesheet[]> {
    const privileged = ['admin', 'owner', 'manager', 'viewer', 'org_admin'].includes(user.role);
    return this.service.listTimesheets(org.id, {
      status: status as Timesheet['status'],
      userId: privileged ? undefined : user.id,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Post('timesheets')
  @Roles('admin', 'employee', 'manager')
  @ApiOperation({ summary: 'Submit a weekly timesheet' })
  @ApiResponse({ status: 201, type: Timesheet })
  async submitTimesheet(
    @CurrentOrg() org: Organization,
    @CurrentUser() user: User,
    @Body() data: SubmitTimesheetDto,
  ): Promise<Timesheet> {
    return this.service.submitTimesheet(org.id, user.id, data);
  }

  @Post('timesheets/:id/approve')
  @Roles('admin', 'manager')
  @ApiOperation({ summary: 'Approve a timesheet' })
  @ApiResponse({ status: 200, type: Timesheet })
  async approveTimesheet(
    @CurrentOrg() org: Organization,
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() data: ApproveTimesheetDto,
  ): Promise<Timesheet> {
    return this.service.approveTimesheet(id, org.id, user.id, data);
  }

  // ==================== TIME OFF ====================

  @Post('time-off')
  @Roles('admin', 'employee', 'manager')
  @ApiOperation({ summary: 'Create a time off request' })
  @ApiResponse({ status: 201, type: TimeOffRequest })
  async createTimeOffRequest(
    @CurrentOrg() org: Organization,
    @CurrentUser() user: User,
    @Body() data: CreateTimeOffRequestDto,
  ): Promise<TimeOffRequest> {
    return this.service.createTimeOffRequest(org.id, user.id, data);
  }

  @Get('time-off')
  @Roles('admin', 'employee', 'manager', 'viewer')
  @ApiOperation({ summary: 'List time off requests' })
  @ApiResponse({ status: 200, type: [TimeOffRequest] })
  async listTimeOffRequests(@CurrentOrg() org: Organization): Promise<TimeOffRequest[]> {
    return this.service.listTimeOffRequests(org.id);
  }

  @Post('time-off/:id/review')
  @Roles('admin', 'manager')
  @ApiOperation({ summary: 'Approve or reject a time off request' })
  @ApiResponse({ status: 200, type: TimeOffRequest })
  async reviewTimeOff(
    @CurrentOrg() org: Organization,
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() data: ApproveTimeOffDto,
  ): Promise<TimeOffRequest> {
    return this.service.approveTimeOffRequest(id, org.id, user.id, data);
  }

  // ==================== STATS ====================

  @Get('stats')
  @Roles('admin', 'manager', 'viewer')
  @ApiOperation({ summary: 'Get time tracking statistics' })
  @ApiResponse({ status: 200 })
  async getStats(@CurrentOrg() org: Organization) {
    return this.service.getStats(org.id);
  }

  @Get('users/summaries')
  @Roles('admin', 'manager', 'viewer')
  @ApiOperation({ summary: 'Get per-user time summaries' })
  @ApiResponse({ status: 200 })
  async getUserSummaries(@CurrentOrg() org: Organization) {
    return this.service.getUserSummaries(org.id);
  }
}
