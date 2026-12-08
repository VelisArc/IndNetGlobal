import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { OrganizationContext } from '../iam/decorators/organization-context.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { SocService } from './services/soc.service';
import {
  CreateAlertDto,
  UpdateAlertDto,
  AlertListQueryDto,
  CreateIncidentDto,
  UpdateIncidentDto,
  IncidentListQueryDto,
  CreatePlaybookDto,
  UpdatePlaybookDto,
  PlaybookListQueryDto,
  ExecutePlaybookDto,
  CreateThreatFeedDto,
  ThreatFeedListQueryDto,
  ThreatIndicatorDto,
} from './dto/soc.dto';
import { AlertStatus, IncidentStatus, PlaybookStatus } from './entities/soc.entity';

@ApiTags('Security Operations Center (SOC)')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('security-operations-center')
export class SocController {
  constructor(private readonly socService: SocService) {}

  @Post('alerts')
  @ApiOperation({ summary: 'Create a new security alert' })
  @ApiResponse({ status: 201, description: 'Alert created successfully' })
  async createAlert(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
    @Body() dto: CreateAlertDto,
  ) {
    return this.socService.createAlert(organizationId, user.id, dto);
  }

  @Get('alerts')
  @ApiOperation({ summary: 'List security alerts with filters' })
  @ApiResponse({ status: 200, description: 'List of alerts' })
  async listAlerts(
    @OrganizationContext() organizationId: string,
    @Query() query: AlertListQueryDto,
  ) {
    return this.socService.listAlerts(organizationId, query);
  }

  @Get('alerts/statistics')
  @ApiOperation({ summary: 'Get SOC statistics' })
  @ApiResponse({ status: 200, description: 'Statistics overview' })
  async getStatistics(@OrganizationContext() organizationId: string) {
    return this.socService.getStatistics(organizationId);
  }

  @Get('alerts/mitre-coverage')
  @ApiOperation({ summary: 'Get MITRE ATT&CK coverage' })
  @ApiResponse({ status: 200, description: 'MITRE coverage statistics' })
  async getMitreCoverage(@OrganizationContext() organizationId: string) {
    return this.socService.getMitreCoverage(organizationId);
  }

  @Get('alerts/:id')
  @ApiOperation({ summary: 'Get alert by ID' })
  @ApiResponse({ status: 200, description: 'Alert details' })
  async getAlert(
    @OrganizationContext() organizationId: string,
    @Param('id') alertId: string,
  ) {
    return this.socService.getAlert(organizationId, alertId);
  }

  @Put('alerts/:id')
  @ApiOperation({ summary: 'Update alert' })
  @ApiResponse({ status: 200, description: 'Alert updated successfully' })
  async updateAlert(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
    @Param('id') alertId: string,
    @Body() dto: UpdateAlertDto,
  ) {
    return this.socService.updateAlert(organizationId, alertId, user.id, dto);
  }

  @Put('alerts/bulk')
  @ApiOperation({ summary: 'Bulk update alerts' })
  @ApiResponse({ status: 200, description: 'Number of alerts updated' })
  async bulkUpdateAlerts(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
    @Body('alertIds') alertIds: string[],
    @Body() dto: UpdateAlertDto,
  ) {
    const count = await this.socService.bulkUpdateAlerts(organizationId, alertIds, user.id, dto);
    return { updated: count };
  }

  @Post('incidents')
  @ApiOperation({ summary: 'Create a new security incident' })
  @ApiResponse({ status: 201, description: 'Incident created successfully' })
  async createIncident(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
    @Body() dto: CreateIncidentDto,
  ) {
    return this.socService.createIncident(organizationId, user.id, dto);
  }

  @Get('incidents')
  @ApiOperation({ summary: 'List security incidents with filters' })
  @ApiResponse({ status: 200, description: 'List of incidents' })
  async listIncidents(
    @OrganizationContext() organizationId: string,
    @Query() query: IncidentListQueryDto,
  ) {
    return this.socService.listIncidents(organizationId, query);
  }

  @Get('incidents/:id')
  @ApiOperation({ summary: 'Get incident by ID' })
  @ApiResponse({ status: 200, description: 'Incident details' })
  async getIncident(
    @OrganizationContext() organizationId: string,
    @Param('id') incidentId: string,
  ) {
    return this.socService.getIncident(organizationId, incidentId);
  }

  @Put('incidents/:id')
  @ApiOperation({ summary: 'Update incident' })
  @ApiResponse({ status: 200, description: 'Incident updated successfully' })
  async updateIncident(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
    @Param('id') incidentId: string,
    @Body() dto: UpdateIncidentDto,
  ) {
    return this.socService.updateIncident(organizationId, incidentId, user.id, dto);
  }

  @Post('incidents/:id/timeline')
  @ApiOperation({ summary: 'Add timeline event to incident' })
  @ApiResponse({ status: 200, description: 'Timeline event added' })
  async addTimelineEvent(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
    @Param('id') incidentId: string,
    @Body() event: { event: string; details?: Record<string, any>; automated?: boolean },
  ) {
    return this.socService.addTimelineEvent(organizationId, incidentId, user.id, event);
  }

  @Post('playbooks')
  @ApiOperation({ summary: 'Create a new playbook' })
  @ApiResponse({ status: 201, description: 'Playbook created successfully' })
  async createPlaybook(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
    @Body() dto: CreatePlaybookDto,
  ) {
    return this.socService.createPlaybook(organizationId, user.id, dto);
  }

  @Get('playbooks')
  @ApiOperation({ summary: 'List playbooks with filters' })
  @ApiResponse({ status: 200, description: 'List of playbooks' })
  async listPlaybooks(
    @OrganizationContext() organizationId: string,
    @Query() query: PlaybookListQueryDto,
  ) {
    return this.socService.listPlaybooks(organizationId, query);
  }

  @Get('playbooks/:id')
  @ApiOperation({ summary: 'Get playbook by ID' })
  @ApiResponse({ status: 200, description: 'Playbook details' })
  async getPlaybook(
    @OrganizationContext() organizationId: string,
    @Param('id') playbookId: string,
  ) {
    return this.socService.getPlaybook(organizationId, playbookId);
  }

  @Put('playbooks/:id')
  @ApiOperation({ summary: 'Update playbook' })
  @ApiResponse({ status: 200, description: 'Playbook updated successfully' })
  async updatePlaybook(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
    @Param('id') playbookId: string,
    @Body() dto: UpdatePlaybookDto,
  ) {
    return this.socService.updatePlaybook(organizationId, playbookId, user.id, dto);
  }

  @Post('playbooks/:id/publish')
  @ApiOperation({ summary: 'Publish playbook (activate)' })
  @ApiResponse({ status: 200, description: 'Playbook published' })
  async publishPlaybook(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
    @Param('id') playbookId: string,
  ) {
    return this.socService.publishPlaybook(organizationId, playbookId, user.id);
  }

  @Post('playbooks/execute')
  @ApiOperation({ summary: 'Execute a playbook' })
  @ApiResponse({ status: 201, description: 'Playbook execution started' })
  async executePlaybook(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
    @Body() dto: ExecutePlaybookDto,
  ) {
    return this.socService.executePlaybook(organizationId, user.id, dto);
  }

  @Get('playbooks/:id/executions')
  @ApiOperation({ summary: 'List playbook executions' })
  @ApiResponse({ status: 200, description: 'List of executions' })
  async listPlaybookExecutions(
    @OrganizationContext() organizationId: string,
    @Param('id') playbookId: string,
    @Query('page') page: number = 1,
    @Query('limit') limit: number = 20,
  ) {
    return this.socService.listPlaybookExecutions(organizationId, playbookId, page, limit);
  }

  @Get('playbooks/executions/:executionId')
  @ApiOperation({ summary: 'Get playbook execution by ID' })
  @ApiResponse({ status: 200, description: 'Execution details' })
  async getPlaybookExecution(
    @OrganizationContext() organizationId: string,
    @Param('executionId') executionId: string,
  ) {
    return this.socService.getPlaybookExecution(organizationId, executionId);
  }

  @Post('threat-feeds')
  @ApiOperation({ summary: 'Create a threat intelligence feed' })
  @ApiResponse({ status: 201, description: 'Feed created successfully' })
  async createThreatFeed(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
    @Body() dto: CreateThreatFeedDto,
  ) {
    return this.socService.createThreatFeed(organizationId, user.id, dto);
  }

  @Get('threat-feeds')
  @ApiOperation({ summary: 'List threat intelligence feeds' })
  @ApiResponse({ status: 200, description: 'List of feeds' })
  async listThreatFeeds(
    @OrganizationContext() organizationId: string,
    @Query() query: ThreatFeedListQueryDto,
  ) {
    return this.socService.listThreatFeeds(organizationId, query);
  }

  @Get('threat-feeds/:id')
  @ApiOperation({ summary: 'Get threat feed by ID' })
  @ApiResponse({ status: 200, description: 'Feed details' })
  async getThreatFeed(
    @OrganizationContext() organizationId: string,
    @Param('id') feedId: string,
  ) {
    return this.socService.getThreatFeed(organizationId, feedId);
  }

  @Put('threat-feeds/:id')
  @ApiOperation({ summary: 'Update threat feed' })
  @ApiResponse({ status: 200, description: 'Feed updated successfully' })
  async updateThreatFeed(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
    @Param('id') feedId: string,
    @Body() dto: any,
  ) {
    return this.socService.updateThreatFeed(organizationId, feedId, user.id, dto);
  }

  @Delete('threat-feeds/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete threat feed' })
  @ApiResponse({ status: 204, description: 'Feed deleted successfully' })
  async deleteThreatFeed(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
    @Param('id') feedId: string,
  ) {
    return this.socService.deleteThreatFeed(organizationId, feedId, user.id);
  }

  @Post('threat-feeds/:id/fetch')
  @ApiOperation({ summary: 'Manually fetch threat feed' })
  @ApiResponse({ status: 200, description: 'Number of new indicators fetched' })
  async fetchThreatFeed(
    @Param('id') feedId: string,
  ) {
    const count = await this.socService.fetchThreatFeed(feedId);
    return { newIndicators: count };
  }

  @Get('threat-indicators')
  @ApiOperation({ summary: 'List threat indicators' })
  @ApiResponse({ status: 200, description: 'List of indicators' })
  async listThreatIndicators(
    @OrganizationContext() organizationId: string,
    @Query() query: any,
  ) {
    return this.socService.listThreatIndicators(organizationId, query);
  }

  @Post('threat-indicators/:id/blocklist')
  @ApiOperation({ summary: 'Add indicator to blocklist' })
  @ApiResponse({ status: 200, description: 'Indicator blocklisted' })
  async blocklistIndicator(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
    @Param('id') indicatorId: string,
    @Body('reason') reason: string,
  ) {
    return this.socService.blocklistIndicator(organizationId, indicatorId, user.id, reason);
  }
}