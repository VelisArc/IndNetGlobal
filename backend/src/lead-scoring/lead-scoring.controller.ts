import {
  Body,
  Controller,
  Get,
  Post,
  Patch,
  Req,
  UseGuards,
  Query,
  Param,
  ParseUUIDPipe,
} from '@nestjs/common';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { LeadScoringService } from './lead-scoring.service';

const READ_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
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

@Controller('api/v1/private/lead-scoring')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class LeadScoringController {
  constructor(private readonly ls: LeadScoringService) {}

  // ------------------------------------------------------------ Leads
  @Get('leads')
  @Roles(...READ_ROLES)
  listLeads(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('source') source?: string,
    @Query('min_score') minScore?: string,
  ) {
    return this.ls.listLeads(req.user.organization_id, {
      status,
      source,
      min_score: minScore ? Number(minScore) : undefined,
    });
  }

  @Post('leads')
  @Roles(...WRITE_ROLES)
  createLead(@Req() req: any, @Body() body: any) {
    return this.ls.createLead(req.user, body);
  }

  @Post('leads/:id/score')
  @Roles(...WRITE_ROLES)
  scoreLead(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.ls.scoreLead(req.user.organization_id, id, req.user.id);
  }

  @Post('leads/:id/convert')
  @Roles(...WRITE_ROLES)
  convertLead(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { contact_id?: string; notes?: string },
  ) {
    return this.ls.convertLead(req.user, id, body);
  }

  // ------------------------------------------------------------ Templates
  @Get('templates')
  @Roles(...READ_ROLES)
  listTemplates(
    @Req() req: any,
    @Query('channel') channel?: string,
  ) {
    return this.ls.listTemplates(req.user.organization_id, channel);
  }

  @Post('templates')
  @Roles(...WRITE_ROLES)
  createTemplate(@Req() req: any, @Body() body: any) {
    return this.ls.createTemplate(req.user, body);
  }

  @Post('templates/:id/render')
  @Roles(...READ_ROLES)
  renderTemplate(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.ls.renderTemplate(req.user.organization_id, id, body);
  }

  // ------------------------------------------------------------ Campaigns
  @Get('campaigns')
  @Roles(...READ_ROLES)
  listCampaigns(
    @Req() req: any,
    @Query('status') status?: string,
  ) {
    return this.ls.listCampaigns(req.user.organization_id, status);
  }

  @Post('campaigns')
  @Roles(...WRITE_ROLES)
  createCampaign(@Req() req: any, @Body() body: any) {
    return this.ls.createCampaign(req.user, body);
  }

  @Post('campaigns/:id/launch')
  @Roles(...WRITE_ROLES)
  launchCampaign(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.ls.launchCampaign(req.user.organization_id, id, req.user.id);
  }

  // ------------------------------------------------------------ Deal Rot
  @Get('deal-rot')
  @Roles(...READ_ROLES)
  listDealRotAlerts(
    @Req() req: any,
    @Query('status') status?: string,
  ) {
    return this.ls.listDealRotAlerts(req.user.organization_id, status);
  }

  @Post('deal-rot/detect')
  @Roles(...WRITE_ROLES)
  detectDealRot(@Req() req: any) {
    return this.ls.detectDealRot(req.user.organization_id, req.user.id);
  }

  @Post('deal-rot/:id/acknowledge')
  @Roles(...WRITE_ROLES)
  acknowledgeRotAlert(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.ls.acknowledgeRotAlert(req.user.organization_id, id, req.user.id);
  }

  // ------------------------------------------------------------ Summary
  @Get('summary')
  @Roles(...READ_ROLES)
  getSummary(@Req() req: any) {
    return this.ls.getSummary(req.user.organization_id);
  }
}
