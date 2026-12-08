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
import { GrantsService } from './grants.service';
import {
  CreateApplicationDto,
  CreateAwardDto,
  CreateComplianceDto,
  CreateMilestoneDto,
  CreateProgramDto,
  DisbursementDto,
  DisbursementScheduleDto,
  ApplicationStatusDto,
  AwardStatusDto,
  ComplianceStatusDto,
  MilestoneStatusDto,
  ProgramStatusDto,
  UpdateApplicationDto,
  UpdateProgramDto,
} from './dto';

@ApiTags('grants-management')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('api/v1/private/grants')
export class GrantsController {
  constructor(private readonly grants: GrantsService) {}

  // ------------------------------------------------------------ Programs

  @Get('programs')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List grant programs' })
  listPrograms(
    @CurrentUser() user: any,
    @Query('status') status?: string,
    @Query('type') type?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.grants.listPrograms(user.organization_id, {
      status,
      type,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
    });
  }

  @Post('programs')
  @Roles('admin', 'owner', 'member')
  createProgram(@CurrentUser() user: any, @Body() dto: CreateProgramDto) {
    return this.grants.createProgram(user.sub, user.organization_id, dto);
  }

  @Get('programs/:id')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Get a grant program' })
  getProgram(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.grants.getProgram(user.organization_id, id);
  }

  @Patch('programs/:id')
  @Roles('admin', 'owner', 'member')
  updateProgram(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateProgramDto,
  ) {
    return this.grants.updateProgram(user.sub, user.organization_id, id, dto);
  }

  @Post('programs/:id/status')
  @Roles('admin', 'owner')
  setProgramStatus(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ProgramStatusDto,
  ) {
    return this.grants.setProgramStatus(
      user.sub,
      user.organization_id,
      id,
      dto.status,
      dto.reason,
    );
  }

  // ----------------------------------------------------- Applications

  @Get('applications')
  @Roles('admin', 'owner', 'member', 'viewer')
  listApplications(
    @CurrentUser() user: any,
    @Query('programId') programId?: string,
    @Query('status') status?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.grants.listApplications(user.organization_id, {
      programId,
      status,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
    });
  }

  @Post('applications')
  @Roles('admin', 'owner', 'member')
  createApplication(@CurrentUser() user: any, @Body() dto: CreateApplicationDto) {
    return this.grants.createApplication(user.sub, user.organization_id, dto);
  }

  @Get('applications/:id')
  @Roles('admin', 'owner', 'member', 'viewer')
  getApplication(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.grants.getApplication(user.organization_id, id);
  }

  @Patch('applications/:id')
  @Roles('admin', 'owner', 'member')
  updateApplication(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateApplicationDto,
  ) {
    return this.grants.updateApplication(user.sub, user.organization_id, id, dto);
  }

  @Post('applications/:id/status')
  @Roles('admin', 'owner')
  setApplicationStatus(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ApplicationStatusDto,
  ) {
    return this.grants.setApplicationStatus(
      user.sub,
      user.organization_id,
      id,
      dto.status,
      dto.decision_reason,
      dto.reviewer,
    );
  }

  // ------------------------------------------------------------ Awards

  @Get('awards')
  @Roles('admin', 'owner', 'member', 'viewer')
  listAwards(
    @CurrentUser() user: any,
    @Query('status') status?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.grants.listAwards(user.organization_id, {
      status,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
    });
  }

  @Post('awards')
  @Roles('admin', 'owner', 'member')
  createAward(@CurrentUser() user: any, @Body() dto: CreateAwardDto) {
    return this.grants.createAward(user.sub, user.organization_id, dto);
  }

  @Get('awards/:id')
  @Roles('admin', 'owner', 'member', 'viewer')
  getAward(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.grants.getAward(user.organization_id, id);
  }

  @Post('awards/:id/status')
  @Roles('admin', 'owner')
  setAwardStatus(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AwardStatusDto,
  ) {
    return this.grants.setAwardStatus(user.sub, user.organization_id, id, dto.status, dto.termination_reason);
  }

  @Post('awards/:id/disburse')
  @Roles('admin', 'owner', 'member')
  disburseAward(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DisbursementDto,
  ) {
    return this.grants.disburseAward(
      user.sub,
      user.organization_id,
      id,
      dto.amount,
      dto.reference,
    );
  }

  // ------------------------------------------------------- Milestones

  @Get('milestones')
  @Roles('admin', 'owner', 'member', 'viewer')
  listMilestones(
    @CurrentUser() user: any,
    @Query('awardId') awardId?: string,
    @Query('status') status?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.grants.listMilestones(user.organization_id, {
      awardId,
      status,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
    });
  }

  @Post('milestones')
  @Roles('admin', 'owner', 'member')
  createMilestone(@CurrentUser() user: any, @Body() dto: CreateMilestoneDto) {
    return this.grants.createMilestone(user.sub, user.organization_id, dto);
  }

  @Post('milestones/:id/status')
  @Roles('admin', 'owner', 'member')
  setMilestoneStatus(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: MilestoneStatusDto,
  ) {
    return this.grants.setMilestoneStatus(
      user.sub,
      user.organization_id,
      id,
      dto.status,
      dto.reviewer,
      dto.outcome_notes,
      dto.submitted_at,
      dto.due_date,
      dto.amount,
    );
  }

  // ------------------------------------------------------ Compliance

  @Get('compliance')
  @Roles('admin', 'owner', 'member', 'viewer')
  listCompliance(
    @CurrentUser() user: any,
    @Query('awardId') awardId?: string,
    @Query('status') status?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.grants.listCompliance(user.organization_id, {
      awardId,
      status,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
    });
  }

  @Post('compliance')
  @Roles('admin', 'owner', 'member')
  createCompliance(@CurrentUser() user: any, @Body() dto: CreateComplianceDto) {
    return this.grants.createCompliance(user.sub, user.organization_id, dto);
  }

  @Post('compliance/:id/status')
  @Roles('admin', 'owner', 'member')
  setComplianceStatus(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ComplianceStatusDto,
  ) {
    return this.grants.setComplianceStatus(
      user.sub,
      user.organization_id,
      id,
      dto.status,
      dto.evidence_ref,
      dto.reviewer,
      dto.waiver_reason,
    );
  }

  // --------------------------------------------------------- Calculators

  @Post('calculate/milestone-schedule')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Build a milestone disbursement schedule for an award' })
  milestoneSchedule(
    @Body() dto: DisbursementScheduleDto,
    @Query('award_id') awardId = '',
    @Query('award_amount') awardAmount = '0',
  ) {
    return this.grants.milestoneSchedule(
      awardId,
      Number(awardAmount) || 0,
      dto.milestones,
    );
  }

  @Post('calculate/allowable-expenses')
  @Roles('admin', 'owner', 'member', 'viewer')
  allowableExpenses(
    @Body() body: { expenses: Array<{ amount: number; allowable?: boolean; category?: string }>; disbursed?: number },
  ) {
    return this.grants.allowableExpenseSummary(body.expenses, body.disbursed);
  }

  @Post('calculate/matching-requirement')
  @Roles('admin', 'owner', 'member', 'viewer')
  matchingRequirement(
    @Body() body: { award_amount: number; match_rate_percent: number },
  ) {
    return this.grants.matchingRequirement(body.award_amount, body.match_rate_percent);
  }

  @Post('calculate/matching-ratio')
  @Roles('admin', 'owner', 'member', 'viewer')
  matchingRatio(
    @Body() body: { grant_amount: number; matching_amount: number },
  ) {
    return this.grants.matchingRatio(body.grant_amount, body.matching_amount);
  }

  // --------------------------------------------------------- Dashboard

  @Get('dashboard')
  @Roles('admin', 'owner', 'member', 'viewer')
  dashboard(@CurrentUser() user: any) {
    return this.grants.dashboard(user.organization_id);
  }

  @Get('events')
  @Roles('admin', 'owner', 'member', 'viewer')
  listEvents(
    @CurrentUser() user: any,
    @Query('entityType') entityType?: string,
    @Query('entityId') entityId?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '50',
  ) {
    return this.grants.events(user.organization_id, {
      entityType,
      entityId,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
    });
  }

  @Get('export')
  @Roles('admin', 'owner', 'member', 'viewer')
  export(@CurrentUser() user: any, @Query('kind') kind = 'programs') {
    return this.grants.exportCsv(kind, user.organization_id);
  }
}
