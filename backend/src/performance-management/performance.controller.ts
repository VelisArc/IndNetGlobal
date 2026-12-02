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
import { PerformanceService } from './performance.service';

@ApiTags('performance-management')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('api/v1/private/performance-management')
export class PerformanceController {
  constructor(private readonly performance: PerformanceService) {}

  /* ---------- Review Cycles ---------- */

  @Post('cycles')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Create a performance review cycle' })
  createCycle(@CurrentUser() user: any, @Body() dto: any) {
    return this.performance.createCycle({ id: user.sub, organization_id: user.organization_id }, dto);
  }

  @Get('cycles')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List review cycles' })
  listCycles(
    @CurrentUser() user: any,
    @Query('status') status?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.performance.listCycles(user.organization_id, { status, page: parseInt(page, 10), limit: parseInt(limit, 10) });
  }

  @Get('cycles/:id')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Get a review cycle' })
  getCycle(@CurrentUser() user: any, @Param('id') id: string) {
    return this.performance.getCycle(user.organization_id, id);
  }

  @Patch('cycles/:id')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Update a review cycle' })
  updateCycle(@CurrentUser() user: any, @Param('id') id: string, @Body() dto: any) {
    return this.performance.updateCycle({ id: user.sub, organization_id: user.organization_id }, id, dto);
  }

  /* ---------- Goals ---------- */

  @Post('goals')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Create a performance goal / OKR' })
  createGoal(@CurrentUser() user: any, @Body() dto: any) {
    return this.performance.createGoal({ id: user.sub, organization_id: user.organization_id }, dto);
  }

  @Get('goals')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List performance goals' })
  listGoals(
    @CurrentUser() user: any,
    @Query('employeeId') employeeId?: string,
    @Query('cycleId') cycleId?: string,
    @Query('status') status?: string,
    @Query('goalType') goalType?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.performance.listGoals(user.organization_id, {
      employeeId, cycleId, status, goalType, page: parseInt(page, 10), limit: parseInt(limit, 10),
    });
  }

  @Get('goals/:id')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Get a performance goal' })
  getGoal(@CurrentUser() user: any, @Param('id') id: string) {
    return this.performance.getGoal(user.organization_id, id);
  }

  @Patch('goals/:id')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Update a performance goal' })
  updateGoal(@CurrentUser() user: any, @Param('id') id: string, @Body() dto: any) {
    return this.performance.updateGoal({ id: user.sub, organization_id: user.organization_id }, id, dto);
  }

  /* ---------- Reviews ---------- */

  @Post('reviews')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Create a performance review' })
  createReview(@CurrentUser() user: any, @Body() dto: any) {
    return this.performance.createReview({ id: user.sub, organization_id: user.organization_id }, dto);
  }

  @Get('reviews')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List performance reviews' })
  listReviews(
    @CurrentUser() user: any,
    @Query('employeeId') employeeId?: string,
    @Query('cycleId') cycleId?: string,
    @Query('reviewType') reviewType?: string,
    @Query('status') status?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.performance.listReviews(user.organization_id, {
      employeeId, cycleId, reviewType, status, page: parseInt(page, 10), limit: parseInt(limit, 10),
    });
  }

  @Get('reviews/:id')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Get a performance review' })
  getReview(@CurrentUser() user: any, @Param('id') id: string) {
    return this.performance.getReview(user.organization_id, id);
  }

  @Patch('reviews/:id')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Update a performance review' })
  updateReview(@CurrentUser() user: any, @Param('id') id: string, @Body() dto: any) {
    return this.performance.updateReview({ id: user.sub, organization_id: user.organization_id }, id, dto);
  }

  /* ---------- Competencies ---------- */

  @Post('competencies')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Create a competency definition' })
  createCompetency(@CurrentUser() user: any, @Body() dto: any) {
    return this.performance.createCompetency({ id: user.sub, organization_id: user.organization_id }, dto);
  }

  @Get('competencies')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List competencies' })
  listCompetencies(
    @CurrentUser() user: any,
    @Query('category') category?: string,
    @Query('isCore') isCore?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.performance.listCompetencies(user.organization_id, {
      category, isCore: isCore !== undefined ? isCore === 'true' : undefined, page: parseInt(page, 10), limit: parseInt(limit, 10),
    });
  }

  @Get('competencies/:id')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Get a competency' })
  getCompetency(@CurrentUser() user: any, @Param('id') id: string) {
    return this.performance.getCompetency(user.organization_id, id);
  }

  @Patch('competencies/:id')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Update a competency' })
  updateCompetency(@CurrentUser() user: any, @Param('id') id: string, @Body() dto: any) {
    return this.performance.updateCompetency({ id: user.sub, organization_id: user.organization_id }, id, dto);
  }

  /* ---------- Competency Ratings ---------- */

  @Post('competency-ratings')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Rate an employee on a competency' })
  createCompetencyRating(@CurrentUser() user: any, @Body() dto: any) {
    return this.performance.createCompetencyRating({ id: user.sub, organization_id: user.organization_id }, dto);
  }

  @Get('competency-ratings')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List competency ratings' })
  listCompetencyRatings(
    @CurrentUser() user: any,
    @Query('employeeId') employeeId?: string,
    @Query('cycleId') cycleId?: string,
    @Query('competencyId') competencyId?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.performance.listCompetencyRatings(user.organization_id, {
      employeeId, cycleId, competencyId, page: parseInt(page, 10), limit: parseInt(limit, 10),
    });
  }

  @Get('competency-ratings/:id')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Get a competency rating' })
  getCompetencyRating(@CurrentUser() user: any, @Param('id') id: string) {
    return this.performance.getCompetencyRating(user.organization_id, id);
  }

  @Patch('competency-ratings/:id')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Update a competency rating' })
  updateCompetencyRating(@CurrentUser() user: any, @Param('id') id: string, @Body() dto: any) {
    return this.performance.updateCompetencyRating({ id: user.sub, organization_id: user.organization_id }, id, dto);
  }

  /* ---------- Analytics ---------- */

  @Get('review-stats')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Review statistics and rating distribution' })
  reviewStats(@CurrentUser() user: any, @Query('cycleId') cycleId?: string) {
    return this.performance.reviewStats(user.organization_id, cycleId);
  }

  @Get('goal-stats')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Goal attainment statistics' })
  goalStats(@CurrentUser() user: any, @Query('cycleId') cycleId?: string) {
    return this.performance.goalStats(user.organization_id, cycleId);
  }

  @Get('nine-box')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: '9-box performance/potential matrix' })
  nineBox(@CurrentUser() user: any, @Query('cycleId') cycleId?: string) {
    return this.performance.nineBoxMatrix(user.organization_id, cycleId);
  }
}
