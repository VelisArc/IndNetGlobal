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
import { RecruitmentService } from './recruitment.service';
import {
  CreateJobDto,
  UpdateJobDto,
  ListJobsQuery,
  CreateCandidateDto,
  UpdateCandidateDto,
  ListCandidatesQuery,
  CreateApplicationDto,
  UpdateApplicationStatusDto,
  CreateInterviewDto,
  UpdateInterviewOutcomeDto,
  CreateOfferDto,
  UpdateOfferStatusDto,
  RecruitmentStatsQuery,
} from './dto';

@ApiTags('recruitment')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('api/v1/private/recruitment')
export class RecruitmentController {
  constructor(private readonly recruitment: RecruitmentService) {}

  /* ---------- Jobs ---------- */

  @Get('jobs')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List job openings' })
  listJobs(@CurrentUser() user: any, @Query() query: ListJobsQuery) {
    return this.recruitment.listJobs(user.organization_id, query);
  }

  @Post('jobs')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Create a job opening' })
  createJob(@CurrentUser() user: any, @Body() dto: CreateJobDto) {
    return this.recruitment.createJob(user, dto);
  }

  @Get('jobs/:id')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Get a job opening' })
  getJob(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.recruitment.getJob(user.organization_id, id);
  }

  @Patch('jobs/:id')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Update a job opening' })
  updateJob(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateJobDto,
  ) {
    return this.recruitment.updateJob(user, id, dto);
  }

  /* ---------- Candidates ---------- */

  @Get('candidates')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List candidates' })
  listCandidates(@CurrentUser() user: any, @Query() query: ListCandidatesQuery) {
    return this.recruitment.listCandidates(user.organization_id, query);
  }

  @Post('candidates')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Create a candidate' })
  createCandidate(@CurrentUser() user: any, @Body() dto: CreateCandidateDto) {
    return this.recruitment.createCandidate(user, dto);
  }

  @Get('candidates/:id')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Get a candidate' })
  getCandidate(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.recruitment.getCandidate(user.organization_id, id);
  }

  /* ---------- Applications ---------- */

  @Post('applications')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Apply to a job' })
  apply(@CurrentUser() user: any, @Body() dto: CreateApplicationDto) {
    return this.recruitment.apply(user, dto);
  }

  @Get('applications')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List applications' })
  listApplications(@CurrentUser() user: any, @Query() query: any) {
    return this.recruitment.listApplications(user.organization_id, query);
  }

  @Patch('applications/:id/status')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Update application status' })
  updateApplicationStatus(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateApplicationStatusDto,
  ) {
    return this.recruitment.updateApplicationStatus(user, id, dto);
  }

  /* ---------- Interviews ---------- */

  @Post('interviews')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Schedule an interview' })
  scheduleInterview(@CurrentUser() user: any, @Body() dto: CreateInterviewDto) {
    return this.recruitment.scheduleInterview(user, dto);
  }

  @Get('interviews')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List interviews' })
  listInterviews(@CurrentUser() user: any, @Query() query: any) {
    return this.recruitment.listInterviews(user.organization_id, query);
  }

  @Patch('interviews/:id/outcome')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Record interview outcome' })
  updateInterviewOutcome(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateInterviewOutcomeDto,
  ) {
    return this.recruitment.updateInterviewOutcome(user, id, dto);
  }

  /* ---------- Offers ---------- */

  @Get('offers')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List offers' })
  listOffers(@CurrentUser() user: any, @Query() query: any) {
    return this.recruitment.listOffers(user.organization_id, query);
  }

  @Post('offers')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Create a job offer' })
  createOffer(@CurrentUser() user: any, @Body() dto: CreateOfferDto) {
    return this.recruitment.createOffer(user, dto);
  }

  @Patch('offers/:id/status')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Update offer status' })
  updateOfferStatus(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateOfferStatusDto,
  ) {
    return this.recruitment.updateOfferStatus(user, id, dto);
  }

  /* ---------- Stats ---------- */

  @Get('stats')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Recruitment dashboard statistics' })
  stats(@CurrentUser() user: any, @Query() query: RecruitmentStatsQuery) {
    return this.recruitment.stats(user.organization_id, query);
  }
}
