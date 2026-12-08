import {
  Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PayrollManagementService } from '../services/payroll-management.service';
import {
  CreateAdjustmentDto,
  CreatePayrollRunDto,
  CreateTaxSlabDto,
  GeneratePayslipsDto,
  ListPayrollRunsDto,
  MarkPaidDto,
  UpdatePayrollRunDto,
  UpdateTaxSlabDto,
} from '../dto';
import { PayrollRunStatus } from '../entities/payroll-run.entity';
import { AuthGuard } from '../../guards/auth.guard';
import { PermissionsGuard } from '../../guards/permissions.guard';
import { RequirePermissions } from '../../guards/permissions.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { User } from '../../iam/entities/user.entity';

@ApiTags('Payroll Management')
@ApiBearerAuth()
@Controller('api/v1/private/payroll-management')
@UseGuards(AuthGuard, PermissionsGuard)
export class PayrollManagementController {
  constructor(private readonly service: PayrollManagementService) {}

  @Post('runs')
  @RequirePermissions('payroll:write')
  @ApiOperation({ summary: 'Create a payroll run' })
  createRun(@CurrentUser() user: User, @Body() dto: CreatePayrollRunDto) {
    return this.service.createRun(user.organization_id, dto, user.id);
  }

  @Get('runs')
  @RequirePermissions('payroll:read')
  listRuns(@CurrentUser() user: User, @Query() query: ListPayrollRunsDto) {
    return this.service.listRuns(user.organization_id, query);
  }

  @Get('runs/:id')
  @RequirePermissions('payroll:read')
  getRun(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getRun(user.organization_id, id);
  }

  @Patch('runs/:id')
  @RequirePermissions('payroll:write')
  updateRun(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdatePayrollRunDto) {
    return this.service.updateRun(user.organization_id, id, dto);
  }

  @Delete('runs/:id')
  @RequirePermissions('payroll:delete')
  archiveRun(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.archiveRun(user.organization_id, id);
  }

  @Post('runs/:id/status')
  @RequirePermissions('payroll:approve')
  transition(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Body('status') status: PayrollRunStatus) {
    return this.service.transitionRun(user.organization_id, id, status, user.id);
  }

  @Post('runs/:id/generate')
  @RequirePermissions('payroll:write')
  @ApiOperation({ summary: 'Generate payslips for the employees in a run' })
  generate(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Body() dto: GeneratePayslipsDto) {
    return this.service.generatePayslips(user.organization_id, id, dto);
  }

  @Get('runs/:id/payslips')
  @RequirePermissions('payroll:read')
  listPayslips(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.listPayslips(user.organization_id, id);
  }

  @Post('runs/:id/mark-paid')
  @RequirePermissions('payroll:approve')
  markPaid(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Body() dto: MarkPaidDto) {
    return this.service.markPaid(user.organization_id, id, dto);
  }

  @Post('payslips/:payslipId/reverse')
  @RequirePermissions('payroll:approve')
  reversePayslip(@CurrentUser() user: User, @Param('payslipId', ParseUUIDPipe) payslipId: string) {
    return this.service.reversePayslip(user.organization_id, payslipId);
  }

  @Get('employees/:employeeId/history')
  @RequirePermissions('payroll:read')
  employeeHistory(@CurrentUser() user: User, @Param('employeeId') employeeId: string) {
    return this.service.employeeHistory(user.organization_id, employeeId);
  }

  @Post('runs/:id/adjustments')
  @RequirePermissions('payroll:write')
  createAdjustment(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CreateAdjustmentDto) {
    return this.service.createAdjustment(user.organization_id, id, dto);
  }

  @Get('adjustments')
  @RequirePermissions('payroll:read')
  listAdjustments(@CurrentUser() user: User, @Query('runId') runId?: string) {
    return this.service.listAdjustments(user.organization_id, runId);
  }

  @Post('adjustments/:adjustmentId/approve')
  @RequirePermissions('payroll:approve')
  approveAdjustment(@CurrentUser() user: User, @Param('adjustmentId', ParseUUIDPipe) adjustmentId: string) {
    return this.service.reviewAdjustment(user.organization_id, adjustmentId, true, user.id);
  }

  @Post('adjustments/:adjustmentId/reject')
  @RequirePermissions('payroll:approve')
  rejectAdjustment(@CurrentUser() user: User, @Param('adjustmentId', ParseUUIDPipe) adjustmentId: string) {
    return this.service.reviewAdjustment(user.organization_id, adjustmentId, false, user.id);
  }

  @Post('tax-slabs')
  @RequirePermissions('payroll:write')
  createTaxSlab(@CurrentUser() user: User, @Body() dto: CreateTaxSlabDto) {
    return this.service.createTaxSlab(user.organization_id, dto);
  }

  @Get('tax-slabs')
  @RequirePermissions('payroll:read')
  listTaxSlabs(@CurrentUser() user: User) {
    return this.service.listTaxSlabs(user.organization_id);
  }

  @Patch('tax-slabs/:id')
  @RequirePermissions('payroll:write')
  updateTaxSlab(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateTaxSlabDto) {
    return this.service.updateTaxSlab(user.organization_id, id, dto);
  }

  @Get('summary')
  @RequirePermissions('payroll:read')
  summary(@CurrentUser() user: User) {
    return this.service.summary(user.organization_id);
  }
}
