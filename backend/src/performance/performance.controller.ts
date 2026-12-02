import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { PerformanceService } from './performance.service';
import {
  CreateObjectiveDto,
  UpdateObjectiveDto,
  ListObjectivesQuery,
  CreateKeyResultDto,
  UpdateKeyResultDto,
  CreateReviewCycleDto,
  UpdateReviewCycleDto,
  CreateReviewDto,
  UpdateReviewDto,
  CreateFeedbackDto,
  ListReviewsQuery,
  PerformanceStatsQuery,
} from './dto';

@ApiTags('performance')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('api/v1/private/performance')
export class PerformanceController {
  constructor(private readonly performance: PerformanceService) {}

  /* ---------- Objectives ---------- */

  @Get('objectives')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List objectives (OKRs)' })
  listObjectives(@CurrentUser() user: any, @Query() query: ListObjectivesQuery) {
    return this.performance.listObjectives(user.organization_id, query);
  }

  @Post('objectives')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Create an objective' })
  createObjective(@CurrentUser() user: any, @Body() dto: CreateObjectiveDto) {
    return this.performance.createObjective(user, dto);
  }

  @Patch('objectives/:id')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Update an objective' })
  updateObjective(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateObjectiveDto,
  ) {
    return this.performance.updateObjective(user, id, dto);
  }

  /* ---------- Key Results ---------- */

  @Get('objectives/:objectiveId/key-results')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List key results for an objective' })
  listKeyResults(
    @CurrentUser() user: any,
    @Param('objectiveId', ParseUUIDPipe) objectiveId: string,
  ) {
    return this.performance.listKeyResults(user.organization_id, objectiveId);
  }

  @Post('key-results')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Create a key result' })
  createKeyResult(@CurrentUser() user: any, @Body() dto: CreateKeyResultDto) {
    return this.performance.createKeyResult(user, dto);
  }

  @Patch('key-results/:id')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Update a key result' })
  updateKeyResult(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateKeyResultDto,
  ) {
    return this.performance.updateKeyResult(user, id, dto);
  }

  /* ---------- Review Cycles ---------- */

  @Get('review-cycles')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List review cycles' })
  listReviewCycles(@CurrentUser() user: any) {
    return this.performance.listReviewCycles(user.organization_id);
  }

  @Post('review-cycles')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Create a review cycle' })
  createReviewCycle(@CurrentUser() user: any, @Body() dto: CreateReviewCycleDto) {
    return this.performance.createReviewCycle(user, dto);
  }

  @Patch('review-cycles/:id')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Update a review cycle' })
  updateReviewCycle(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateReviewCycleDto,
  ) {
    return this.performance.updateReviewCycle(user, id, dto);
  }

  /* ---------- Reviews ---------- */

  @Get('reviews')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List performance reviews' })
  listReviews(@CurrentUser() user: any, @Query() query: ListReviewsQuery) {
    return this.performance.listReviews(user.organization_id, query);
  }

  @Post('reviews')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Create a performance review' })
  createReview(@CurrentUser() user: any, @Body() dto: CreateReviewDto) {
    return this.performance.createReview(user, dto);
  }

  @Patch('reviews/:id')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Update a performance review' })
  updateReview(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateReviewDto,
  ) {
    return this.performance.updateReview(user, id, dto);
  }

  /* ---------- Feedback ---------- */

  @Post('feedback')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Create 360 feedback' })
  createFeedback(@CurrentUser() user: any, @Body() dto: CreateFeedbackDto) {
    return this.performance.createFeedback(user, dto);
  }

  @Get('feedback')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List feedback for a review' })
  listFeedback(
    @CurrentUser() user: any,
    @Query('reviewId') reviewId: string,
  ) {
    return this.performance.listFeedback(user.organization_id, reviewId);
  }

  /* ---------- Stats ---------- */

  @Get('stats')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Performance dashboard statistics' })
  stats(@CurrentUser() user: any, @Query() query: PerformanceStatsQuery) {
    return this.performance.stats(user.organization_id, query);
  }
}
