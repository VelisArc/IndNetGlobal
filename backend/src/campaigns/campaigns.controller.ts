import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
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
import { CampaignsService } from './campaigns.service';
import type {
  CreateCampaignDto,
  CreateSegmentDto,
  LaunchRecipient,
} from './campaigns.service';
import { CampaignStatus } from './entities/campaign.entity';
import { CampaignEventType } from './entities/campaign-event.entity';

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

@Controller('api/v1/private/campaigns')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class CampaignsController {
  constructor(private readonly campaignsService: CampaignsService) {}

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.campaignsService.summary(req.user.organization_id);
  }

  @Get('segments')
  @Roles(...READ_ROLES)
  listSegments(@Req() req: any) {
    return this.campaignsService.listSegments(req.user.organization_id);
  }

  @Post('segments')
  @Roles(...WRITE_ROLES)
  createSegment(@Req() req: any, @Body() body: CreateSegmentDto) {
    return this.campaignsService.createSegment(
      req.user.organization_id,
      body,
      req.user.id,
    );
  }

  @Get('segments/:id')
  @Roles(...READ_ROLES)
  getSegment(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.campaignsService.getSegment(req.user.organization_id, id);
  }

  @Post('segments/:id/evaluate')
  @Roles(...WRITE_ROLES)
  evaluateSegment(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { records?: Record<string, any>[]; limit?: number },
  ) {
    return this.campaignsService.evaluateSegment(
      req.user.organization_id,
      id,
      body?.records ?? [],
      body?.limit ?? 50,
      req.user.id,
    );
  }

  @Get('campaigns')
  @Roles(...READ_ROLES)
  listCampaigns(@Req() req: any) {
    return this.campaignsService.listCampaigns(req.user.organization_id);
  }

  @Post('campaigns')
  @Roles(...WRITE_ROLES)
  createCampaign(@Req() req: any, @Body() body: CreateCampaignDto) {
    return this.campaignsService.createCampaign(
      req.user.organization_id,
      body,
      req.user.id,
    );
  }

  @Get('campaigns/:id')
  @Roles(...READ_ROLES)
  getCampaign(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.campaignsService.getCampaign(req.user.organization_id, id);
  }

  @Get('campaigns/:id/report')
  @Roles(...READ_ROLES)
  campaignReport(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.campaignsService.campaignReport(req.user.organization_id, id);
  }

  @Get('campaigns/:id/variants')
  @Roles(...READ_ROLES)
  listVariants(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.campaignsService.listVariants(req.user.organization_id, id);
  }

  @Post('campaigns/:id/variants')
  @Roles(...WRITE_ROLES)
  addVariant(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body()
    body: {
      variant_key: string;
      subject?: string;
      content?: string;
      weight?: number;
    },
  ) {
    return this.campaignsService.addVariant(
      req.user.organization_id,
      id,
      body,
      req.user.id,
    );
  }

  @Post('campaigns/:id/schedule')
  @Roles(...WRITE_ROLES)
  scheduleCampaign(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { scheduled_at?: string },
  ) {
    return this.campaignsService.scheduleCampaign(
      req.user.organization_id,
      id,
      body?.scheduled_at,
      req.user.id,
    );
  }

  @Post('campaigns/:id/transition')
  @Roles(...WRITE_ROLES)
  transitionCampaign(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { status: CampaignStatus },
  ) {
    return this.campaignsService.transitionCampaign(
      req.user.organization_id,
      id,
      body?.status,
      req.user.id,
    );
  }

  @Post('campaigns/:id/launch')
  @Roles(...WRITE_ROLES)
  launchCampaign(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { recipients?: LaunchRecipient[] },
  ) {
    return this.campaignsService.launchCampaign(
      req.user.organization_id,
      id,
      body?.recipients ?? [],
      req.user.id,
    );
  }

  @Get('sends')
  @Roles(...READ_ROLES)
  listSends(
    @Req() req: any,
    @Query('campaign_id') campaignId?: string,
    @Query('limit') limit?: string,
  ) {
    return this.campaignsService.listSends(
      req.user.organization_id,
      campaignId,
      limit ? Number(limit) : 100,
    );
  }

  @Get('sends/:id')
  @Roles(...READ_ROLES)
  getSend(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.campaignsService.getSend(req.user.organization_id, id);
  }

  @Post('sends/:id/events')
  @Roles(...WRITE_ROLES)
  recordEvent(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { event_type: CampaignEventType; revenue?: number },
  ) {
    return this.campaignsService.recordEvent(
      req.user.organization_id,
      id,
      body,
      req.user.id,
    );
  }

  @Get('suppressions')
  @Roles(...READ_ROLES)
  listSuppressions(@Req() req: any) {
    return this.campaignsService.listSuppressions(req.user.organization_id);
  }

  @Post('suppressions')
  @Roles(...WRITE_ROLES)
  addSuppression(
    @Req() req: any,
    @Body() body: { address: string; channel: string; reason?: string },
  ) {
    return this.campaignsService.addSuppression(
      req.user.organization_id,
      body,
      req.user.id,
    );
  }
}
