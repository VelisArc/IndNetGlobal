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
import { RecruitingService } from './recruiting.service';

@ApiTags('recruiting')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('api/v1/private/recruiting')
export class RecruitingController {
  constructor(private readonly recruiting: RecruitingService) {}

  @Get('dashboard')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Recruiting dashboard statistics' })
  dashboard(@CurrentUser() user: any) {
    return this.recruiting.getStats(user.organization_id);
  }

  @Get('requisitions')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List requisitions' })
  listRequisitions(
    @CurrentUser() user: any,
    @Query('status') status?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.recruiting.listRequisitions(user.organization_id, {
      status,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
    });
  }

  @Post('requisitions')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Create a requisition' })
  createRequisition(@CurrentUser() user: any, @Body() dto: any) {
    return this.recruiting.createRequisition(user.sub, user.organization_id, dto);
  }

  @Get('requisitions/:id')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Get a requisition with applications, interviews and offers' })
  getRequisition(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.recruiting.getRequisition(user.organization_id, id);
  }

  @Post('requisitions/:id/status')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Change requisition status' })
  updateRequisitionStatus(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: { status: string },
  ) {
    return this.recruiting.updateRequisitionStatus(user.organization_id, id, {
      status: dto.status,
      actor_id: user.sub,
    });
  }

  @Get('candidates')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List candidates' })
  listCandidates(
    @CurrentUser() user: any,
    @Query('status') status?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.recruiting.listCandidates(user.organization_id, {
      status,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
    });
  }

  @Post('candidates')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Create a candidate' })
  createCandidate(@CurrentUser() user: any, @Body() dto: any) {
    return this.recruiting.createCandidate(user.sub, user.organization_id, dto);
  }

  @Get('applications')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List applications' })
  listApplications(
    @CurrentUser() user: any,
    @Query('stage') stage?: string,
    @Query('status') status?: string,
    @Query('requisitionId') requisitionId?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.recruiting.listApplications(user.organization_id, {
      stage: stage || status,
      requisitionId,
      page: Number(page),
      limit: Number(limit),
    });
  }

  @Post('applications')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Create an application' })
  createApplication(@CurrentUser() user: any, @Body() dto: any) {
    return this.recruiting.createApplication(user.sub, user.organization_id, dto);
  }

  @Post('applications/:id/stage')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Advance an application stage' })
  updateApplicationStage(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: { stage: string; rating?: number; notes?: string },
  ) {
    return this.recruiting.updateApplicationStage(user.organization_id, id, {
      stage: dto.stage,
      rating: dto.rating,
      notes: dto.notes,
      actor_id: user.sub,
    });
  }

  @Get('interviews')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List interviews' })
  listInterviews(
    @CurrentUser() user: any,
    @Query('status') status?: string,
    @Query('applicationId') applicationId?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.recruiting.listInterviews(user.organization_id, {
      status,
      applicationId,
      page: Number(page),
      limit: Number(limit),
    });
  }

  @Post('interviews')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Schedule an interview' })
  createInterview(@CurrentUser() user: any, @Body() dto: any) {
    return this.recruiting.createInterview(user.sub, user.organization_id, dto);
  }

  @Post('interviews/:id/score')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Score a completed interview' })
  scoreInterview(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: { score: number; recommendation?: string; notes?: string },
  ) {
    return this.recruiting.scoreInterview(user.organization_id, id, {
      score: dto.score,
      recommendation: dto.recommendation,
      notes: dto.notes,
      actor_id: user.sub,
    });
  }

  @Get('offers')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List offers' })
  listOffers(
    @CurrentUser() user: any,
    @Query('status') status?: string,
    @Query('applicationId') applicationId?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.recruiting.listOffers(user.organization_id, {
      status,
      applicationId,
      page: Number(page),
      limit: Number(limit),
    });
  }

  @Post('offers')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Draft an offer' })
  createOffer(@CurrentUser() user: any, @Body() dto: any) {
    return this.recruiting.createOffer(user.sub, user.organization_id, dto);
  }

  @Post('offers/:id/status')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Change offer status' })
  updateOfferStatus(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: { status: string; notes?: string },
  ) {
    return this.recruiting.updateOfferStatus(user.organization_id, id, {
      status: dto.status,
      notes: dto.notes,
      actor_id: user.sub,
    });
  }

  @Get('requisitions/:id/health')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Requisition aging and fill health' })
  requisitionHealth(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.recruiting.getRequisitionHealth(user.organization_id, id);
  }
}
