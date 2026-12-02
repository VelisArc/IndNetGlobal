import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JobCostingService } from './job-costing.service';
import {
  CreateEntryDto,
  CreateJobDto,
  CreateMilestoneDto,
  UpdateProgressDto,
} from './dto';

@ApiTags('job-costing')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('api/v1/private/job-costing')
export class JobCostingController {
  constructor(private readonly service: JobCostingService) {}

  @Get('dashboard')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Job costing portfolio dashboard' })
  dashboard(@CurrentUser() user: any) {
    return this.service.getDashboard(user.organization_id);
  }

  @Get('jobs')
  @Roles('admin', 'owner', 'member', 'viewer')
  listJobs(
    @CurrentUser() user: any,
    @Query('status') status?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.service.listJobs(user.organization_id, {
      status,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
    });
  }

  @Post('jobs')
  @Roles('admin', 'owner', 'member')
  createJob(@CurrentUser() user: any, @Body() dto: CreateJobDto) {
    return this.service.createJob(user.sub, user.organization_id, dto);
  }

  @Get('jobs/:id')
  @Roles('admin', 'owner', 'member', 'viewer')
  getJob(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getJob(user.organization_id, id);
  }

  @Post('jobs/:id/progress')
  @Roles('admin', 'owner', 'member')
  updateProgress(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateProgressDto,
  ) {
    return this.service.updateProgress(user.sub, user.organization_id, id, dto);
  }

  @Post('jobs/:id/entries')
  @Roles('admin', 'owner', 'member')
  addEntry(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateEntryDto,
  ) {
    return this.service.addEntry(user.sub, user.organization_id, id, dto);
  }

  @Post('jobs/:id/milestones')
  @Roles('admin', 'owner', 'member')
  addMilestone(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateMilestoneDto,
  ) {
    return this.service.addMilestone(user.sub, user.organization_id, id, dto);
  }

  @Post('milestones/:id/achieve')
  @Roles('admin', 'owner', 'member')
  achieveMilestone(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.achieveMilestone(user.sub, user.organization_id, id);
  }

  @Post('jobs/:id/status')
  @Roles('admin', 'owner')
  setStatus(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body('status') status: string,
  ) {
    return this.service.setStatus(user.sub, user.organization_id, id, status);
  }

  @Get('events')
  @Roles('admin', 'owner', 'member', 'viewer')
  listEvents(@CurrentUser() user: any, @Query('jobId') jobId?: string) {
    return this.service.listEvents(user.organization_id, jobId);
  }

  @Get('jobs/:id/export')
  @Roles('admin', 'owner', 'member', 'viewer')
  export(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.exportJobCsv(user.organization_id, id);
  }
}