import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { CollectionsService, CollectionActor } from './collections.service';
import type {
  AgingBucket,
  CollectionCaseStatus,
  CollectionPolicyStatus,
  CollectionPriority,
  DunningCampaignStatus,
  DunningNoticeStatus,
  PtpStatus,
} from './entities';

const READ_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.APPROVER,
  Role.FINANCE_VIEWER,
  Role.VIEWER,
];
const WRITE_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
];

@Controller('api/v1/private/collections')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class CollectionsController {
  constructor(private readonly service: CollectionsService) {}

  private actor(req: any): CollectionActor {
    return {
      id: req.user.id || req.user.sub,
      organization_id: req.user.organization_id,
    };
  }

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.service.summary(req.user.organization_id);
  }

  @Get('policies')
  @Roles(...READ_ROLES)
  policies(@Req() req: any, @Query('status') status?: CollectionPolicyStatus) {
    return this.service.listPolicies(req.user.organization_id, status);
  }

  @Post('policies')
  @Roles(...WRITE_ROLES)
  createPolicy(@Req() req: any, @Body() body: Record<string, any>) {
    return this.service.createPolicy(this.actor(req), body || {});
  }

  @Patch('policies/:id')
  @Roles(...WRITE_ROLES)
  updatePolicy(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.updatePolicy(this.actor(req), id, body || {});
  }

  @Post('policies/:id/activate')
  @Roles(...WRITE_ROLES)
  activatePolicy(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.activatePolicy(this.actor(req), id);
  }

  @Get('cases')
  @Roles(...READ_ROLES)
  cases(
    @Req() req: any,
    @Query('status') status?: CollectionCaseStatus,
    @Query('bucket') bucket?: AgingBucket,
    @Query('priority') priority?: CollectionPriority,
    @Query('assigned_to') assignedTo?: string,
  ) {
    return this.service.listCases(req.user.organization_id, {
      status,
      bucket,
      priority,
      assignedTo,
    });
  }

  @Get('cases/:id')
  @Roles(...READ_ROLES)
  case(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getCase(req.user.organization_id, id);
  }

  @Post('cases')
  @Roles(...WRITE_ROLES)
  createCase(@Req() req: any, @Body() body: Record<string, any>) {
    return this.service.createCase(this.actor(req), body || {});
  }

  @Patch('cases/:id')
  @Roles(...WRITE_ROLES)
  updateCase(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.updateCase(this.actor(req), id, body || {});
  }

  @Post('cases/:id/assign')
  @Roles(...WRITE_ROLES)
  assign(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.assignCase(this.actor(req), id, body || {});
  }

  @Post('cases/:id/escalate')
  @Roles(...WRITE_ROLES)
  escalate(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.escalateCase(this.actor(req), id, body || {});
  }

  @Post('cases/:id/close')
  @Roles(...WRITE_ROLES)
  close(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.closeCase(this.actor(req), id, body || {});
  }

  @Get('cases/:id/activities')
  @Roles(...READ_ROLES)
  activities(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.listActivities(req.user.organization_id, id);
  }

  @Post('cases/:id/activities')
  @Roles(...WRITE_ROLES)
  addActivity(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.addActivity(this.actor(req), id, body || {});
  }

  @Post('aging/snapshot')
  @Roles(...WRITE_ROLES)
  snapshot(@Req() req: any, @Body() body: Record<string, any> = {}) {
    return this.service.snapshotAging(this.actor(req), body || {});
  }

  @Get('aging/snapshots')
  @Roles(...READ_ROLES)
  snapshots(@Req() req: any, @Query('as_of') asOf?: string) {
    return this.service.listSnapshots(req.user.organization_id, asOf);
  }

  @Get('campaigns')
  @Roles(...READ_ROLES)
  campaigns(@Req() req: any, @Query('status') status?: DunningCampaignStatus) {
    return this.service.listCampaigns(req.user.organization_id, status);
  }

  @Post('campaigns')
  @Roles(...WRITE_ROLES)
  createCampaign(@Req() req: any, @Body() body: Record<string, any>) {
    return this.service.createCampaign(this.actor(req), body || {});
  }

  @Post('campaigns/:id/execute')
  @Roles(...WRITE_ROLES)
  executeCampaign(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.executeCampaign(this.actor(req), id);
  }

  @Get('notices')
  @Roles(...READ_ROLES)
  notices(
    @Req() req: any,
    @Query('campaign_id') campaignId?: string,
    @Query('case_id') caseId?: string,
    @Query('status') status?: DunningNoticeStatus,
  ) {
    return this.service.listNotices(req.user.organization_id, {
      campaignId,
      caseId,
      status,
    });
  }

  @Post('notices/:id/status')
  @Roles(...WRITE_ROLES)
  noticeStatus(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { status?: DunningNoticeStatus },
  ) {
    return this.service.transitionNotice(
      this.actor(req),
      id,
      body?.status as DunningNoticeStatus,
    );
  }

  @Get('ptps')
  @Roles(...READ_ROLES)
  ptps(
    @Req() req: any,
    @Query('case_id') caseId?: string,
    @Query('status') status?: PtpStatus,
  ) {
    return this.service.listPtps(req.user.organization_id, { caseId, status });
  }

  @Post('cases/:id/ptps')
  @Roles(...WRITE_ROLES)
  createPtp(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.createPtp(this.actor(req), id, body || {});
  }

  @Post('ptps/:id/status')
  @Roles(...WRITE_ROLES)
  ptpStatus(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.transitionPtp(this.actor(req), id, body || {});
  }
}
