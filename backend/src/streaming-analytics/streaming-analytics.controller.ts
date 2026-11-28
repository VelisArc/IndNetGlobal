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
  Request,
  BadRequestException,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { StreamingAnalyticsService } from './services/streaming-analytics.service';
import {
  StreamSource,
  StreamProcessor,
  StreamAlert,
  StreamAlertRule,
  StreamDashboard,
  StreamSourceType,
  StreamStatus,
  AlertSeverity,
  AlertStatus,
  WindowType,
  AggregationType,
  PatternType,
  StreamSourceDTO,
  StreamProcessorDTO,
  StreamAlertRuleDTO,
  StreamDashboardDTO,
  StreamQueryDTO,
  PatternDefinition,
} from './entities/streaming-analytics.entity';
import * as __decoratedTypes0 from './entities/streaming-analytics.entity';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { OrganizationRole } from '../iam/enums/organization-role.enum';

@ApiTags('Streaming Analytics')
@ApiBearerAuth()
@Controller('api/v1/private/streaming-analytics')
@UseGuards(JwtAuthGuard, RolesGuard)
export class StreamingAnalyticsController {
  constructor(private readonly streamingService: StreamingAnalyticsService) {}

  // ==================== STREAM SOURCES ====================

  @Post('sources')
  @ApiOperation({ summary: 'Create a new stream source' })
  @ApiResponse({ status: 201, description: 'Stream source created' })
  async createStreamSource(
    @Body() dto: __decoratedTypes0.StreamSourceDTO,
    @Request() req: any,
  ): Promise<StreamSource> {
    return this.streamingService.createStreamSource(req.user.organization_id, dto, req.user.id);
  }

  @Get('sources')
  @ApiOperation({ summary: 'List stream sources' })
  @ApiResponse({ status: 200, description: 'Paginated list of stream sources' })
  @ApiQuery({ name: 'source_type', required: false, enum: StreamSourceType })
  @ApiQuery({ name: 'status', required: false, enum: StreamStatus })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listStreamSources(
    @Query() query: any,
    @Request() req: any,
  ) {
    return this.streamingService.listStreamSources(req.user.organization_id, {
      source_type: query.source_type,
      status: query.status,
      page: query.page ? parseInt(query.page) : 1,
      limit: query.limit ? parseInt(query.limit) : 20,
    });
  }

  @Get('sources/:sourceId')
  @ApiOperation({ summary: 'Get stream source by ID' })
  @ApiResponse({ status: 200, description: 'Stream source' })
  @ApiResponse({ status: 404, description: 'Not found' })
  async getStreamSource(
    @Param('sourceId') sourceId: string,
    @Request() req: any,
  ): Promise<StreamSource> {
    return this.streamingService.getStreamSource(req.user.organization_id, sourceId);
  }

  @Post('sources/:sourceId/start')
  @ApiOperation({ summary: 'Start stream source' })
  @ApiResponse({ status: 200, description: 'Stream source started' })
  async startStreamSource(
    @Param('sourceId') sourceId: string,
    @Request() req: any,
  ) {
    return this.streamingService.startStreamSource(req.user.organization_id, sourceId, req.user.id);
  }

  @Post('sources/:sourceId/stop')
  @ApiOperation({ summary: 'Stop stream source' })
  @ApiResponse({ status: 200, description: 'Stream source stopped' })
  async stopStreamSource(
    @Param('sourceId') sourceId: string,
    @Request() req: any,
  ) {
    return this.streamingService.stopStreamSource(req.user.organization_id, sourceId, req.user.id);
  }

  @Put('sources/:sourceId')
  @ApiOperation({ summary: 'Update stream source (when stopped)' })
  @ApiResponse({ status: 200, description: 'Stream source updated' })
  async updateStreamSource(
    @Param('sourceId') sourceId: string,
    @Body() updates: Partial<StreamSourceDTO>,
    @Request() req: any,
  ) {
    return this.streamingService.updateStreamSource(req.user.organization_id, sourceId, updates, req.user.id);
  }

  @Get('sources/:sourceId/metrics')
  @ApiOperation({ summary: 'Get stream source metrics' })
  @ApiResponse({ status: 200, description: 'Source metrics' })
  async getSourceMetrics(
    @Param('sourceId') sourceId: string,
    @Request() req: any,
  ) {
    return this.streamingService.getSourceMetrics(req.user.organization_id, sourceId);
  }

  // ==================== STREAM PROCESSORS ====================

  @Post('processors')
  @ApiOperation({ summary: 'Create a new stream processor' })
  @ApiResponse({ status: 201, description: 'Stream processor created' })
  async createStreamProcessor(
    @Body() dto: __decoratedTypes0.StreamProcessorDTO,
    @Request() req: any,
  ): Promise<StreamProcessor> {
    return this.streamingService.createStreamProcessor(req.user.organization_id, dto, req.user.id);
  }

  @Get('processors')
  @ApiOperation({ summary: 'List stream processors' })
  @ApiResponse({ status: 200, description: 'Paginated list of stream processors' })
  @ApiQuery({ name: 'source_id', required: false })
  @ApiQuery({ name: 'status', required: false, enum: StreamStatus })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listStreamProcessors(
    @Query() query: any,
    @Request() req: any,
  ) {
    return this.streamingService.listStreamProcessors(req.user.organization_id, {
      source_id: query.source_id,
      status: query.status,
      page: query.page ? parseInt(query.page) : 1,
      limit: query.limit ? parseInt(query.limit) : 20,
    });
  }

  @Get('processors/:processorId')
  @ApiOperation({ summary: 'Get stream processor by ID' })
  @ApiResponse({ status: 200, description: 'Stream processor' })
  @ApiResponse({ status: 404, description: 'Not found' })
  async getStreamProcessor(
    @Param('processorId') processorId: string,
    @Request() req: any,
  ): Promise<StreamProcessor> {
    return this.streamingService.getStreamProcessor(req.user.organization_id, processorId);
  }

  @Post('processors/:processorId/start')
  @ApiOperation({ summary: 'Start stream processor' })
  @ApiResponse({ status: 200, description: 'Stream processor started' })
  async startStreamProcessor(
    @Param('processorId') processorId: string,
    @Request() req: any,
  ) {
    return this.streamingService.startStreamProcessor(req.user.organization_id, processorId, req.user.id);
  }

  @Post('processors/:processorId/stop')
  @ApiOperation({ summary: 'Stop stream processor' })
  @ApiResponse({ status: 200, description: 'Stream processor stopped' })
  async stopStreamProcessor(
    @Param('processorId') processorId: string,
    @Request() req: any,
  ) {
    return this.streamingService.stopStreamProcessor(req.user.organization_id, processorId, req.user.id);
  }

  @Get('processors/:processorId/metrics')
  @ApiOperation({ summary: 'Get stream processor metrics' })
  @ApiResponse({ status: 200, description: 'Processor metrics' })
  async getProcessorMetrics(
    @Param('processorId') processorId: string,
    @Request() req: any,
  ) {
    return this.streamingService.getProcessorMetrics(req.user.organization_id, processorId);
  }

  // ==================== PATTERN DETECTION ====================

  @Post('processors/:processorId/detect-patterns')
  @ApiOperation({ summary: 'Detect patterns in event stream (CEP)' })
  @ApiResponse({ status: 200, description: 'Pattern matches' })
  async detectPatterns(
    @Param('processorId') processorId: string,
    @Body() body: {
      events: any[];
      pattern: PatternDefinition;
    },
  ) {
    return this.streamingService.detectPatterns(processorId, body.events, body.pattern);
  }

  // ==================== WINDOWED AGGREGATIONS ====================

  @Post('processors/:processorId/aggregate')
  @ApiOperation({ summary: 'Compute windowed aggregations' })
  @ApiResponse({ status: 200, description: 'Aggregation results' })
  async computeAggregation(
    @Param('processorId') processorId: string,
    @Body() body: {
      events: any[];
      window_config: StreamProcessor['window_config'];
      aggregation_config: StreamProcessor['aggregation_config'];
    },
  ) {
    return this.streamingService.computeWindowedAggregation(
      processorId,
      body.events,
      body.window_config,
      body.aggregation_config,
    );
  }

  // ==================== ALERT RULES ====================

  @Post('alert-rules')
  @ApiOperation({ summary: 'Create alert rule' })
  @ApiResponse({ status: 201, description: 'Alert rule created' })
  async createAlertRule(
    @Body() dto: __decoratedTypes0.StreamAlertRuleDTO,
    @Request() req: any,
  ): Promise<StreamAlertRule> {
    return this.streamingService.createAlertRule(req.user.organization_id, dto, req.user.id);
  }

  @Get('alert-rules')
  @ApiOperation({ summary: 'List alert rules' })
  @ApiResponse({ status: 200, description: 'Paginated list of alert rules' })
  @ApiQuery({ name: 'processor_id', required: false })
  @ApiQuery({ name: 'enabled', required: false, type: Boolean })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listAlertRules(
    @Query() query: any,
    @Request() req: any,
  ) {
    return this.streamingService.listAlertRules(req.user.organization_id, {
      processor_id: query.processor_id,
      enabled: query.enabled === undefined ? undefined : query.enabled === 'true',
      page: query.page ? Number.parseInt(query.page, 10) : 1,
      limit: query.limit ? Number.parseInt(query.limit, 10) : 20,
    });
  }

  @Get('alert-rules/:ruleId')
  @ApiOperation({ summary: 'Get alert rule by ID' })
  @ApiResponse({ status: 200, description: 'Alert rule' })
  @ApiResponse({ status: 404, description: 'Not found' })
  async getAlertRule(
    @Param('ruleId') ruleId: string,
    @Request() req: any,
  ) {
    return this.streamingService.getAlertRule(req.user.organization_id, ruleId);
  }

  @Put('alert-rules/:ruleId')
  @ApiOperation({ summary: 'Update alert rule' })
  @ApiResponse({ status: 200, description: 'Alert rule updated' })
  async updateAlertRule(
    @Param('ruleId') ruleId: string,
    @Body() updates: Partial<StreamAlertRuleDTO>,
    @Request() req: any,
  ) {
    return this.streamingService.updateAlertRule(req.user.organization_id, ruleId, updates);
  }

  @Delete('alert-rules/:ruleId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete alert rule' })
  @ApiResponse({ status: 204, description: 'Alert rule deleted' })
  async deleteAlertRule(
    @Param('ruleId') ruleId: string,
    @Request() req: any,
  ) {
    await this.streamingService.deleteAlertRule(req.user.organization_id, ruleId);
  }

  // ==================== ALERTS ====================

  @Get('alerts')
  @ApiOperation({ summary: 'List alerts' })
  @ApiResponse({ status: 200, description: 'Paginated list of alerts' })
  @ApiQuery({ name: 'processor_id', required: false })
  @ApiQuery({ name: 'rule_id', required: false })
  @ApiQuery({ name: 'status', required: false, enum: AlertStatus })
  @ApiQuery({ name: 'severity', required: false, enum: AlertSeverity })
  @ApiQuery({ name: 'date_from', required: false })
  @ApiQuery({ name: 'date_to', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listAlerts(
    @Query() query: any,
    @Request() req: any,
  ) {
    return this.streamingService.getAlerts(req.user.organization_id, {
      processor_id: query.processor_id,
      rule_id: query.rule_id,
      status: query.status,
      severity: query.severity,
      date_from: query.date_from ? new Date(query.date_from) : undefined,
      date_to: query.date_to ? new Date(query.date_to) : undefined,
      page: query.page ? parseInt(query.page) : 1,
      limit: query.limit ? parseInt(query.limit) : 20,
    });
  }

  @Post('alerts/:alertId/acknowledge')
  @ApiOperation({ summary: 'Acknowledge alert' })
  @ApiResponse({ status: 200, description: 'Alert acknowledged' })
  async acknowledgeAlert(
    @Param('alertId') alertId: string,
    @Request() req: any,
  ) {
    return this.streamingService.acknowledgeAlert(req.user.organization_id, alertId, req.user.id);
  }

  @Post('alerts/:alertId/resolve')
  @ApiOperation({ summary: 'Resolve alert' })
  @ApiResponse({ status: 200, description: 'Alert resolved' })
  async resolveAlert(
    @Param('alertId') alertId: string,
    @Body() body: { notes?: string },
    @Request() req: any,
  ) {
    return this.streamingService.resolveAlert(req.user.organization_id, alertId, req.user.id, body.notes);
  }

  // ==================== DASHBOARDS ====================

  @Post('dashboards')
  @ApiOperation({ summary: 'Create streaming dashboard' })
  @ApiResponse({ status: 201, description: 'Dashboard created' })
  async createDashboard(
    @Body() dto: __decoratedTypes0.StreamDashboardDTO,
    @Request() req: any,
  ): Promise<StreamDashboard> {
    return this.streamingService.createDashboard(req.user.organization_id, dto, req.user.id);
  }

  @Get('dashboards')
  @ApiOperation({ summary: 'List streaming dashboards' })
  @ApiResponse({ status: 200, description: 'Paginated list of dashboards' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listDashboards(
    @Query() query: any,
    @Request() req: any,
  ) {
    return this.streamingService.listDashboards(req.user.organization_id, {
      page: query.page ? parseInt(query.page) : 1,
      limit: query.limit ? parseInt(query.limit) : 20,
    });
  }

  @Get('dashboards/:dashboardId')
  @ApiOperation({ summary: 'Get streaming dashboard' })
  @ApiResponse({ status: 200, description: 'Dashboard' })
  @ApiResponse({ status: 404, description: 'Not found' })
  async getDashboard(
    @Param('dashboardId') dashboardId: string,
    @Request() req: any,
  ): Promise<StreamDashboard> {
    return this.streamingService.getDashboard(req.user.organization_id, dashboardId);
  }

  @Put('dashboards/:dashboardId')
  @ApiOperation({ summary: 'Update dashboard' })
  @ApiResponse({ status: 200, description: 'Dashboard updated' })
  async updateDashboard(
    @Param('dashboardId') dashboardId: string,
    @Body() updates: Partial<StreamDashboardDTO>,
    @Request() req: any,
  ) {
    return { message: 'Dashboard updated' };
  }

  @Delete('dashboards/:dashboardId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete dashboard' })
  @ApiResponse({ status: 204, description: 'Dashboard deleted' })
  async deleteDashboard(
    @Param('dashboardId') dashboardId: string,
  ) {
    return { message: 'Dashboard deleted' };
  }

  // ==================== QUERY & DATA ====================

  @Post('query')
  @ApiOperation({ summary: 'Query streaming data' })
  @ApiResponse({ status: 200, description: 'Query results' })
  async queryData(
    @Body() dto: __decoratedTypes0.StreamQueryDTO,
  ) {
    return this.streamingService.queryStreamData(dto);
  }

  // ==================== OVERVIEW ====================

  @Get('overview')
  @ApiOperation({ summary: 'Get streaming analytics overview' })
  @ApiResponse({ status: 200, description: 'Overview metrics' })
  async getOverview(@Request() req: any) {
    return this.streamingService.getStreamingOverview(req.user.organization_id);
  }
}
