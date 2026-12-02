import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { WorkforceService } from './services/workforce.service';
import {
  CreateEmployeeDto,
  UpdateEmployeeDto,
  ChangeEmployeeStatusDto,
  CreateShiftDto,
  ClockEntryDto,
  ReviewTimeEntryDto,
  CreateLeaveDto,
  ReviewLeaveDto,
  CreatePayrollPeriodDto,
  CalculatePayrollDto,
  PeriodStatusDto,
} from './dto';

@ApiTags('workforce-management')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('api/v1/private/workforce')
export class WorkforceController {
  constructor(private readonly workforce: WorkforceService) {}

  @Post('employees')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Create an employee master record' })
  createEmployee(@CurrentUser() user: any, @Body() dto: CreateEmployeeDto) {
    return this.workforce.createEmployee(user.sub, user.organization_id, dto);
  }

  @Get('employees')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List employees' })
  listEmployees(
    @CurrentUser() user: any,
    @Query('status') status?: string,
    @Query('department') department?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.workforce.listEmployees(user.organization_id, {
      status,
      department,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
    });
  }

  @Get('employees/:id')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Get an employee with live leave balance' })
  getEmployee(@CurrentUser() user: any, @Param('id') id: string) {
    return this.workforce.getEmployee(user.organization_id, id);
  }

  @Patch('employees/:id')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Update an employee (whitelisted fields)' })
  updateEmployee(@CurrentUser() user: any, @Param('id') id: string, @Body() dto: UpdateEmployeeDto) {
    return this.workforce.updateEmployee(user.sub, user.organization_id, id, dto);
  }

  @Patch('employees/:id/status')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Change employee status' })
  changeEmployeeStatus(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Body() dto: ChangeEmployeeStatusDto,
  ) {
    return this.workforce.changeEmployeeStatus(user.sub, user.organization_id, id, dto.status);
  }

  @Post('shifts')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Create a shift' })
  createShift(@CurrentUser() user: any, @Body() dto: CreateShiftDto) {
    return this.workforce.createShift(user.sub, user.organization_id, dto);
  }

  @Get('shifts')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List shifts' })
  listShifts(
    @CurrentUser() user: any,
    @Query('employeeId') employeeId?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.workforce.listShifts(user.organization_id, {
      employeeId,
      from,
      to,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
    });
  }

  @Patch('shifts/:id/status')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Change shift status' })
  setShiftStatus(@CurrentUser() user: any, @Param('id') id: string, @Body() dto: { status: string }) {
    return this.workforce.setShiftStatus(user.sub, user.organization_id, id, dto.status);
  }

  @Post('time-entries')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Record a clock entry with computed work and overtime minutes' })
  recordTimeEntry(@CurrentUser() user: any, @Body() dto: ClockEntryDto) {
    return this.workforce.recordTimeEntry(user.sub, user.organization_id, dto);
  }

  @Get('time-entries')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List time entries' })
  listTimeEntries(
    @CurrentUser() user: any,
    @Query('employeeId') employeeId?: string,
    @Query('status') status?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.workforce.listTimeEntries(user.organization_id, {
      employeeId,
      status,
      from,
      to,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
    });
  }

  @Patch('time-entries/:id/review')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Approve or reject a time entry' })
  reviewTimeEntry(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Body() dto: ReviewTimeEntryDto,
  ) {
    return this.workforce.reviewTimeEntry(
      user.sub,
      user.organization_id,
      id,
      dto.status,
      dto.notes,
    );
  }

  @Post('leaves')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Create a leave request with computed chargeable days' })
  createLeave(@CurrentUser() user: any, @Body() dto: CreateLeaveDto) {
    return this.workforce.createLeave(user.sub, user.organization_id, dto);
  }

  @Get('leaves')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List leave requests' })
  listLeaves(
    @CurrentUser() user: any,
    @Query('employeeId') employeeId?: string,
    @Query('status') status?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.workforce.listLeaves(user.organization_id, {
      employeeId,
      status,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
    });
  }

  @Post('leaves/:id/submit')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Submit a draft leave request' })
  submitLeave(@CurrentUser() user: any, @Param('id') id: string) {
    return this.workforce.submitLeave(user.sub, user.organization_id, id);
  }

  @Patch('leaves/:id/review')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Approve, reject or cancel a submitted leave' })
  reviewLeave(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Body() dto: ReviewLeaveDto,
  ) {
    return this.workforce.reviewLeave(
      user.sub,
      user.organization_id,
      id,
      dto.status,
      dto.decision_notes,
    );
  }

  @Post('payroll-periods')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Create a payroll period' })
  createPayrollPeriod(@CurrentUser() user: any, @Body() dto: CreatePayrollPeriodDto) {
    return this.workforce.createPayrollPeriod(user.sub, user.organization_id, dto);
  }

  @Get('payroll-periods')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List payroll periods' })
  listPeriods(
    @CurrentUser() user: any,
    @Query('status') status?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.workforce.listPeriods(user.organization_id, {
      status,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
    });
  }

  @Post('payroll-periods/:id/calculate')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Calculate all payslips for a period' })
  calculatePayroll(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Body() dto: CalculatePayrollDto,
  ) {
    return this.workforce.calculatePayroll(user.sub, user.organization_id, id, dto);
  }

  @Patch('payroll-periods/:id/status')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Approve, pay or lock a payroll period' })
  setPeriodStatus(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Body() dto: PeriodStatusDto,
  ) {
    return this.workforce.setPeriodStatus(user.sub, user.organization_id, id, dto.status);
  }

  @Get('payslips')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List payslips' })
  listPayslips(
    @CurrentUser() user: any,
    @Query('periodId') periodId?: string,
    @Query('employeeId') employeeId?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.workforce.listPayslips(user.organization_id, {
      periodId,
      employeeId,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
    });
  }

  @Get('dashboard')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Workforce dashboard stats' })
  dashboard(@CurrentUser() user: any) {
    return this.workforce.getDashboardStats(user.organization_id);
  }
}
