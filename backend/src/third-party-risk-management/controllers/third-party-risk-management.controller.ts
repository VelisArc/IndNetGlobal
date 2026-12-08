import {
  Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ThirdPartyRiskManagementService } from '../services/third-party-risk-management.service';
import {
  AssignTierDto,
  CreateAssessmentDto,
  CreateRemediationDto,
  CreateThirdPartyDto,
  IngestMonitoringEventDto,
  ListThirdPartiesDto,
  TransitionStatusDto,
  UpdateAssessmentDto,
  UpdateMonitoringEventDto,
  UpdateRemediationDto,
  UpdateThirdPartyDto,
} from '../dto';
import { AuthGuard } from '../../guards/auth.guard';
import { PermissionsGuard } from '../../guards/permissions.guard';
import { RequirePermissions } from '../../guards/permissions.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { User } from '../../iam/entities/user.entity';

@ApiTags('Third-Party Risk Management')
@ApiBearerAuth()
@Controller('api/v1/private/third-party-risk-management')
@UseGuards(AuthGuard, PermissionsGuard)
export class ThirdPartyRiskManagementController {
  constructor(private readonly service: ThirdPartyRiskManagementService) {}

  @Post('parties')
  @RequirePermissions('third_party_risk:write')
  @ApiOperation({ summary: 'Create a third party' })
  create(@CurrentUser() user: User, @Body() dto: CreateThirdPartyDto) {
    return this.service.createParty(user.organization_id, dto, user.id);
  }

  @Get('parties')
  @RequirePermissions('third_party_risk:read')
  @ApiOperation({ summary: 'List third parties (paginated, filterable)' })
  list(@CurrentUser() user: User, @Query() query: ListThirdPartiesDto) {
    return this.service.listParties(user.organization_id, query);
  }

  @Get('parties/high-risk')
  @RequirePermissions('third_party_risk:read')
  @ApiOperation({ summary: 'List critical/high risk third parties' })
  highRisk(@CurrentUser() user: User) {
    return this.service.highRisk(user.organization_id);
  }

  @Get('parties/due-for-review')
  @RequirePermissions('third_party_risk:read')
  @ApiOperation({ summary: 'List third parties whose review date has passed' })
  dueForReview(@CurrentUser() user: User) {
    return this.service.dueForReview(user.organization_id);
  }

  @Get('parties/:id')
  @RequirePermissions('third_party_risk:read')
  getOne(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getParty(user.organization_id, id);
  }

  @Patch('parties/:id')
  @RequirePermissions('third_party_risk:write')
  update(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateThirdPartyDto) {
    return this.service.updateParty(user.organization_id, id, dto);
  }

  @Delete('parties/:id')
  @RequirePermissions('third_party_risk:delete')
  archive(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.archiveParty(user.organization_id, id);
  }

  @Post('parties/:id/transition')
  @RequirePermissions('third_party_risk:write')
  transition(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Body() dto: TransitionStatusDto) {
    return this.service.transitionStatus(user.organization_id, id, dto.status);
  }

  @Post('parties/:id/tier')
  @RequirePermissions('third_party_risk:write')
  assignTier(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Body() dto: AssignTierDto) {
    return this.service.assignTier(user.organization_id, id, dto.tier);
  }

  @Post('parties/:id/assessments')
  @RequirePermissions('third_party_risk:write')
  createAssessment(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CreateAssessmentDto) {
    return this.service.createAssessment(user.organization_id, id, dto, user.id);
  }

  @Get('parties/:id/assessments')
  @RequirePermissions('third_party_risk:read')
  listAssessments(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.listAssessments(user.organization_id, id);
  }

  @Patch('parties/:id/assessments/:assessmentId')
  @RequirePermissions('third_party_risk:write')
  updateAssessment(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Param('assessmentId', ParseUUIDPipe) assessmentId: string, @Body() dto: UpdateAssessmentDto) {
    return this.service.updateAssessment(user.organization_id, id, assessmentId, dto);
  }

  @Post('parties/:id/assessments/:assessmentId/complete')
  @RequirePermissions('third_party_risk:write')
  completeAssessment(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Param('assessmentId', ParseUUIDPipe) assessmentId: string) {
    return this.service.completeAssessment(user.organization_id, id, assessmentId);
  }

  @Post('parties/:id/monitoring-events')
  @RequirePermissions('third_party_risk:write')
  ingestEvent(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Body() dto: IngestMonitoringEventDto) {
    return this.service.ingestMonitoringEvent(user.organization_id, id, dto);
  }

  @Get('monitoring-events')
  @RequirePermissions('third_party_risk:read')
  listEvents(@CurrentUser() user: User, @Query('partyId') partyId?: string) {
    return this.service.listMonitoringEvents(user.organization_id, partyId);
  }

  @Patch('monitoring-events/:eventId')
  @RequirePermissions('third_party_risk:write')
  updateEvent(@CurrentUser() user: User, @Param('eventId', ParseUUIDPipe) eventId: string, @Body() dto: UpdateMonitoringEventDto) {
    return this.service.updateMonitoringEvent(user.organization_id, eventId, dto);
  }

  @Post('parties/:id/remediations')
  @RequirePermissions('third_party_risk:write')
  createRemediation(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CreateRemediationDto) {
    return this.service.createRemediation(user.organization_id, id, dto);
  }

  @Get('remediations')
  @RequirePermissions('third_party_risk:read')
  listRemediations(@CurrentUser() user: User, @Query('partyId') partyId?: string) {
    return this.service.listRemediations(user.organization_id, partyId);
  }

  @Patch('remediations/:remediationId')
  @RequirePermissions('third_party_risk:write')
  updateRemediation(@CurrentUser() user: User, @Param('remediationId', ParseUUIDPipe) remediationId: string, @Body() dto: UpdateRemediationDto) {
    return this.service.updateRemediation(user.organization_id, remediationId, dto);
  }

  @Get('summary')
  @RequirePermissions('third_party_risk:read')
  summary(@CurrentUser() user: User) {
    return this.service.summary(user.organization_id);
  }
}
