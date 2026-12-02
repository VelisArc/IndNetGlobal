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
import { CompensationService } from './compensation.service';

@ApiTags('compensation-benefits')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('api/v1/private/compensation-benefits')
export class CompensationController {
  constructor(private readonly compensation: CompensationService) {}

  /* ---------- Pay Grades ---------- */

  @Post('pay-grades')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Create a pay grade / salary band' })
  createPayGrade(@CurrentUser() user: any, @Body() dto: any) {
    return this.compensation.createPayGrade({ id: user.sub, organization_id: user.organization_id }, dto);
  }

  @Get('pay-grades')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List pay grades' })
  listPayGrades(
    @CurrentUser() user: any,
    @Query('department') department?: string,
    @Query('isActive') isActive?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.compensation.listPayGrades(user.organization_id, {
      department, isActive, page: parseInt(page, 10), limit: parseInt(limit, 10),
    });
  }

  @Get('pay-grades/:id')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Get a pay grade' })
  getPayGrade(@CurrentUser() user: any, @Param('id') id: string) {
    return this.compensation.getPayGrade(user.organization_id, id);
  }

  @Patch('pay-grades/:id')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Update a pay grade' })
  updatePayGrade(@CurrentUser() user: any, @Param('id') id: string, @Body() dto: any) {
    return this.compensation.updatePayGrade({ id: user.sub, organization_id: user.organization_id }, id, dto);
  }

  @Get('pay-grades/:id/compa-ratio')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Compa-ratio for a salary against a pay grade' })
  payGradeCompaRatio(@CurrentUser() user: any, @Param('id') id: string, @Query('salary') salary: string) {
    return this.compensation.payGradeCompaRatio(user.organization_id, id, Number(salary));
  }

  /* ---------- Compensation Plans ---------- */

  @Post('plans')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Create a compensation plan' })
  createPlan(@CurrentUser() user: any, @Body() dto: any) {
    return this.compensation.createPlan({ id: user.sub, organization_id: user.organization_id }, dto);
  }

  @Get('plans')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List compensation plans' })
  listPlans(
    @CurrentUser() user: any,
    @Query('planType') planType?: string,
    @Query('status') status?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.compensation.listPlans(user.organization_id, { planType, status, page: parseInt(page, 10), limit: parseInt(limit, 10) });
  }

  @Get('plans/:id')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Get a compensation plan' })
  getPlan(@CurrentUser() user: any, @Param('id') id: string) {
    return this.compensation.getPlan(user.organization_id, id);
  }

  @Patch('plans/:id')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Update a compensation plan' })
  updatePlan(@CurrentUser() user: any, @Param('id') id: string, @Body() dto: any) {
    return this.compensation.updatePlan({ id: user.sub, organization_id: user.organization_id }, id, dto);
  }

  @Post('plans/:id/allocate')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Allocate a bonus pool by employee weights' })
  allocatePool(@CurrentUser() user: any, @Param('id') id: string, @Body() body: { allocations: any[] }) {
    return this.compensation.allocatePool({ id: user.sub, organization_id: user.organization_id }, id, body.allocations);
  }

  /* ---------- Benefits ---------- */

  @Post('benefits')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Create a benefit definition' })
  createBenefit(@CurrentUser() user: any, @Body() dto: any) {
    return this.compensation.createBenefit({ id: user.sub, organization_id: user.organization_id }, dto);
  }

  @Get('benefits')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List benefits' })
  listBenefits(
    @CurrentUser() user: any,
    @Query('benefitType') benefitType?: string,
    @Query('isActive') isActive?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.compensation.listBenefits(user.organization_id, {
      benefitType, isActive, page: parseInt(page, 10), limit: parseInt(limit, 10),
    });
  }

  @Get('benefits/:id')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Get a benefit' })
  getBenefit(@CurrentUser() user: any, @Param('id') id: string) {
    return this.compensation.getBenefit(user.organization_id, id);
  }

  @Patch('benefits/:id')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Update a benefit' })
  updateBenefit(@CurrentUser() user: any, @Param('id') id: string, @Body() dto: any) {
    return this.compensation.updateBenefit({ id: user.sub, organization_id: user.organization_id }, id, dto);
  }

  /* ---------- Benefit Enrollments ---------- */

  @Post('enrollments')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Enroll an employee in a benefit' })
  createEnrollment(@CurrentUser() user: any, @Body() dto: any) {
    return this.compensation.createEnrollment({ id: user.sub, organization_id: user.organization_id }, dto);
  }

  @Get('enrollments')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List benefit enrollments' })
  listEnrollments(
    @CurrentUser() user: any,
    @Query('employeeId') employeeId?: string,
    @Query('benefitId') benefitId?: string,
    @Query('status') status?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.compensation.listEnrollments(user.organization_id, {
      employeeId, benefitId, status, page: parseInt(page, 10), limit: parseInt(limit, 10),
    });
  }

  @Get('enrollments/:id')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Get a benefit enrollment' })
  getEnrollment(@CurrentUser() user: any, @Param('id') id: string) {
    return this.compensation.getEnrollment(user.organization_id, id);
  }

  @Patch('enrollments/:id')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Update a benefit enrollment' })
  updateEnrollment(@CurrentUser() user: any, @Param('id') id: string, @Body() dto: any) {
    return this.compensation.updateEnrollment({ id: user.sub, organization_id: user.organization_id }, id, dto);
  }

  /* ---------- Open Enrollment Windows ---------- */

  @Post('windows')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Open an enrollment window' })
  createWindow(@CurrentUser() user: any, @Body() dto: any) {
    return this.compensation.createWindow({ id: user.sub, organization_id: user.organization_id }, dto);
  }

  @Get('windows')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List open enrollment windows' })
  listWindows(
    @CurrentUser() user: any,
    @Query('status') status?: string,
    @Query('planYear') planYear?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.compensation.listWindows(user.organization_id, { status, planYear, page: parseInt(page, 10), limit: parseInt(limit, 10) });
  }

  @Get('windows/:id')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Get an open enrollment window' })
  getWindow(@CurrentUser() user: any, @Param('id') id: string) {
    return this.compensation.getWindow(user.organization_id, id);
  }

  @Patch('windows/:id')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Update an open enrollment window' })
  updateWindow(@CurrentUser() user: any, @Param('id') id: string, @Body() dto: any) {
    return this.compensation.updateWindow({ id: user.sub, organization_id: user.organization_id }, id, dto);
  }

  /* ---------- Bonus Awards ---------- */

  @Post('awards')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Create a bonus award' })
  createAward(@CurrentUser() user: any, @Body() dto: any) {
    return this.compensation.createAward({ id: user.sub, organization_id: user.organization_id }, dto);
  }

  @Get('awards')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List bonus awards' })
  listAwards(
    @CurrentUser() user: any,
    @Query('employeeId') employeeId?: string,
    @Query('planId') planId?: string,
    @Query('status') status?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.compensation.listAwards(user.organization_id, {
      employeeId, planId, status, page: parseInt(page, 10), limit: parseInt(limit, 10),
    });
  }

  @Get('awards/:id')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Get a bonus award' })
  getAward(@CurrentUser() user: any, @Param('id') id: string) {
    return this.compensation.getAward(user.organization_id, id);
  }

  @Patch('awards/:id')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Update a bonus award' })
  updateAward(@CurrentUser() user: any, @Param('id') id: string, @Body() dto: any) {
    return this.compensation.updateAward({ id: user.sub, organization_id: user.organization_id }, id, dto);
  }

  /* ---------- Analytics ---------- */

  @Get('compa-ratio-audit')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Compa-ratio audit against a pay grade' })
  compaRatioAudit(
    @CurrentUser() user: any,
    @Query('salary') salary: string,
    @Query('payGradeId') payGradeId?: string,
  ) {
    return this.compensation.compaRatioAudit(user.organization_id, Number(salary), payGradeId);
  }

  @Get('cost-stats')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Benefits cost statistics' })
  costStats(@CurrentUser() user: any) {
    return this.compensation.costStats(user.organization_id);
  }

  @Get('band-audit')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Pay band audit for a list of salaries' })
  bandAudit(
    @CurrentUser() user: any,
    @Query('payGradeId') payGradeId: string,
    @Query('salaries') salaries: string,
  ) {
    const salaryList = salaries ? salaries.split(',').map((s) => Number(s)).filter((n) => Number.isFinite(n)) : [];
    return this.compensation.bandAudit(user.organization_id, payGradeId, salaryList);
  }

  @Get('merit-stats')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Approved bonus award statistics' })
  meritStats(@CurrentUser() user: any) {
    return this.compensation.meritStats(user.organization_id);
  }
}
