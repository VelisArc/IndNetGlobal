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
import { EmployeeOnboardingService } from './employee-onboarding.service';

@ApiTags('employee-onboarding')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('api/v1/private/employee-onboarding')
export class EmployeeOnboardingController {
  constructor(private readonly onboarding: EmployeeOnboardingService) {}

  /* ---------- Plans ---------- */

  @Post('plans')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Create an onboarding plan' })
  createPlan(@CurrentUser() user: any, @Body() dto: any) {
    return this.onboarding.createPlan({ id: user.sub, organization_id: user.organization_id }, dto);
  }

  @Get('plans')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List onboarding plans' })
  listPlans(
    @CurrentUser() user: any,
    @Query('status') status?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.onboarding.listPlans(user.organization_id, { status, page: parseInt(page, 10), limit: parseInt(limit, 10) });
  }

  @Get('plans/:id')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Get an onboarding plan' })
  getPlan(@CurrentUser() user: any, @Param('id') id: string) {
    return this.onboarding.getPlan(user.organization_id, id);
  }

  @Patch('plans/:id')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Update an onboarding plan' })
  updatePlan(@CurrentUser() user: any, @Param('id') id: string, @Body() dto: any) {
    return this.onboarding.updatePlan({ id: user.sub, organization_id: user.organization_id }, id, dto);
  }

  /* ---------- Tasks ---------- */

  @Post('tasks')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Create an onboarding task' })
  createTask(@CurrentUser() user: any, @Body() dto: any) {
    return this.onboarding.createTask({ id: user.sub, organization_id: user.organization_id }, dto);
  }

  @Get('tasks')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List onboarding tasks' })
  listTasks(
    @CurrentUser() user: any,
    @Query('planId') planId?: string,
    @Query('status') status?: string,
    @Query('category') category?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.onboarding.listTasks(user.organization_id, {
      planId, status, category, page: parseInt(page, 10), limit: parseInt(limit, 10),
    });
  }

  @Get('tasks/:id')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Get an onboarding task' })
  getTask(@CurrentUser() user: any, @Param('id') id: string) {
    return this.onboarding.getTask(user.organization_id, id);
  }

  @Patch('tasks/:id')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Update an onboarding task' })
  updateTask(@CurrentUser() user: any, @Param('id') id: string, @Body() dto: any) {
    return this.onboarding.updateTask({ id: user.sub, organization_id: user.organization_id }, id, dto);
  }

  /* ---------- Instances ---------- */

  @Post('instances')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Start an onboarding instance for an employee' })
  createInstance(@CurrentUser() user: any, @Body() dto: any) {
    return this.onboarding.createInstance({ id: user.sub, organization_id: user.organization_id }, dto);
  }

  @Get('instances')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List onboarding instances' })
  listInstances(
    @CurrentUser() user: any,
    @Query('employeeId') employeeId?: string,
    @Query('planId') planId?: string,
    @Query('status') status?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.onboarding.listInstances(user.organization_id, {
      employeeId, planId, status, page: parseInt(page, 10), limit: parseInt(limit, 10),
    });
  }

  @Get('instances/:id')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Get an onboarding instance' })
  getInstance(@CurrentUser() user: any, @Param('id') id: string) {
    return this.onboarding.getInstance(user.organization_id, id);
  }

  @Patch('instances/:id')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Update an onboarding instance' })
  updateInstance(@CurrentUser() user: any, @Param('id') id: string, @Body() dto: any) {
    return this.onboarding.updateInstance({ id: user.sub, organization_id: user.organization_id }, id, dto);
  }

  @Post('instances/:id/complete')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Mark an onboarding instance complete' })
  completeInstance(@CurrentUser() user: any, @Param('id') id: string) {
    return this.onboarding.completeInstance({ id: user.sub, organization_id: user.organization_id }, id);
  }

  /* ---------- Offboarding ---------- */

  @Post('offboarding')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Initiate an offboarding process' })
  createOffboardingProcess(@CurrentUser() user: any, @Body() dto: any) {
    return this.onboarding.createOffboardingProcess({ id: user.sub, organization_id: user.organization_id }, dto);
  }

  @Get('offboarding')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List offboarding processes' })
  listOffboardingProcesses(
    @CurrentUser() user: any,
    @Query('employeeId') employeeId?: string,
    @Query('status') status?: string,
    @Query('reason') reason?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.onboarding.listOffboardingProcesses(user.organization_id, {
      employeeId, status, reason, page: parseInt(page, 10), limit: parseInt(limit, 10),
    });
  }

  @Get('offboarding/:id')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Get an offboarding process' })
  getOffboardingProcess(@CurrentUser() user: any, @Param('id') id: string) {
    return this.onboarding.getOffboardingProcess(user.organization_id, id);
  }

  @Patch('offboarding/:id')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Update an offboarding process' })
  updateOffboardingProcess(@CurrentUser() user: any, @Param('id') id: string, @Body() dto: any) {
    return this.onboarding.updateOffboardingProcess({ id: user.sub, organization_id: user.organization_id }, id, dto);
  }

  /* ---------- Offboarding Tasks ---------- */

  @Post('offboarding-tasks')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Create an offboarding task' })
  createOffboardingTask(@CurrentUser() user: any, @Body() dto: any) {
    return this.onboarding.createOffboardingTask({ id: user.sub, organization_id: user.organization_id }, dto);
  }

  @Get('offboarding-tasks')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List offboarding tasks' })
  listOffboardingTasks(
    @CurrentUser() user: any,
    @Query('processId') processId?: string,
    @Query('status') status?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.onboarding.listOffboardingTasks(user.organization_id, {
      processId, status, page: parseInt(page, 10), limit: parseInt(limit, 10),
    });
  }

  @Get('offboarding-tasks/:id')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Get an offboarding task' })
  getOffboardingTask(@CurrentUser() user: any, @Param('id') id: string) {
    return this.onboarding.getOffboardingTask(user.organization_id, id);
  }

  @Patch('offboarding-tasks/:id')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Update an offboarding task' })
  updateOffboardingTask(@CurrentUser() user: any, @Param('id') id: string, @Body() dto: any) {
    return this.onboarding.updateOffboardingTask({ id: user.sub, organization_id: user.organization_id }, id, dto);
  }

  /* ---------- Analytics ---------- */

  @Get('instance-stats')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Onboarding instance statistics' })
  instanceStats(@CurrentUser() user: any) {
    return this.onboarding.instanceStats(user.organization_id);
  }

  @Get('offboarding-stats')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Offboarding clearance statistics' })
  offboardingStats(@CurrentUser() user: any) {
    return this.onboarding.offboardingStats(user.organization_id);
  }
}
