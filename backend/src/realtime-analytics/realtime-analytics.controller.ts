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
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { RealtimeAnalyticsService } from './realtime-analytics.service';
import { StreamProcessingService } from './services/stream-processing.service';
import { ComplexEventProcessingService } from './services/complex-event-processing.service';
import { RealtimeDashboardService } from './services/realtime-dashboard.service';
import { AlertingService } from './services/alerting.service';
import { AnomalyDetectionService } from './services/anomaly-detection.service';
import { StreamEntity, StreamStatus, StreamType, ProcessingMode } from './entities/stream.entity';
import { EventPattern, PatternType, PatternStatus } from './entities/event-pattern.entity';
import { RealtimeMetric, MetricDataType, AggregationType } from './entities/realtime-metric.entity';
import { RealtimeAlert, RealtimeAlertType, RealtimeAlertSeverity, RealtimeAlertStatus } from './entities/realtime-alert.entity';
import { DashboardWidget, WidgetType, WidgetStatus, RefreshInterval } from './entities/dashboard-widget.entity';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';

@ApiTags('Realtime Analytics')
@ApiBearerAuth()
@Controller('api/v1/private/realtime-analytics')
@UseGuards(JwtAuthGuard, RolesGuard)
export class RealtimeAnalyticsController {
  constructor(
    private readonly realtimeAnalyticsService: RealtimeAnalyticsService,
    private readonly streamService: StreamProcessingService,
    private readonly cepService: ComplexEventProcessingService,
    private readonly dashboardService: RealtimeDashboardService,
    private readonly alertingService: AlertingService,
    private readonly anomalyService: AnomalyDetectionService,
  ) {}

  @Post('streams')
  @Roles('admin', 'manager')
  @ApiOperation({ summary: 'Create a new stream' })
  @ApiResponse({ status: 201, description: 'Stream created' })
  async createStream(@Request() req: any, @Body() body: any) {
    const organizationId = req.user.organizationId;
    return this.streamService.createStream({
      organizationId,
      name: body.name,
      description: body.description,
      streamType: body.streamType,
      processingMode: body.processingMode,
      sourceConfig: body.sourceConfig,
      sinkConfig: body.sinkConfig,
      processingConfig: body.processingConfig,
      parallelism: body.parallelism,
      bufferSize: body.bufferSize,
      checkpointIntervalMs: body.checkpointIntervalMs,
      createdBy: req.user.id,
    });
  }

  @Get('streams')
  @Roles('admin', 'manager', 'user', 'viewer')
  @ApiOperation({ summary: 'List streams' })
  @ApiResponse({ status: 200, description: 'List of streams' })
  async listStreams(@Request() req: any, @Query('status') status?: StreamStatus) {
    const organizationId = req.user.organizationId;
    return this.streamService.listStreams(organizationId, status);
  }

  @Get('streams/:id')
  @Roles('admin', 'manager', 'user', 'viewer')
  @ApiOperation({ summary: 'Get stream details' })
  @ApiResponse({ status: 200, description: 'Stream details' })
  async getStream(@Request() req: any, @Param('id') id: string) {
    return this.streamService.getStream(id);
  }

  @Put('streams/:id')
  @Roles('admin', 'manager')
  @ApiOperation({ summary: 'Update stream' })
  @ApiResponse({ status: 200, description: 'Stream updated' })
  async updateStream(@Request() req: any, @Param('id') id: string, @Body() body: any) {
    return this.streamService.updateStream(id, body);
  }

  @Post('streams/:id/start')
  @Roles('admin', 'manager')
  @ApiOperation({ summary: 'Start stream' })
  @ApiResponse({ status: 200, description: 'Stream started' })
  async startStream(@Request() req: any, @Param('id') id: string) {
    await this.streamService.startStream(id);
    return { success: true };
  }

  @Post('streams/:id/stop')
  @Roles('admin', 'manager')
  @ApiOperation({ summary: 'Stop stream' })
  @ApiResponse({ status: 200, description: 'Stream stopped' })
  async stopStream(@Request() req: any, @Param('id') id: string) {
    await this.streamService.stopStream(id);
    return { success: true };
  }

  @Post('streams/:id/pause')
  @Roles('admin', 'manager')
  @ApiOperation({ summary: 'Pause stream' })
  @ApiResponse({ status: 200, description: 'Stream paused' })
  async pauseStream(@Request() req: any, @Param('id') id: string) {
    await this.streamService.pauseStream(id);
    return { success: true };
  }

  @Post('streams/:id/resume')
  @Roles('admin', 'manager')
  @ApiOperation({ summary: 'Resume stream' })
  @ApiResponse({ status: 200, description: 'Stream resumed' })
  async resumeStream(@Request() req: any, @Param('id') id: string) {
    await this.streamService.resumeStream(id);
    return { success: true };
  }

  @Get('streams/:id/metrics')
  @Roles('admin', 'manager', 'user', 'viewer')
  @ApiOperation({ summary: 'Get stream metrics' })
  @ApiResponse({ status: 200, description: 'Stream metrics' })
  async getStreamMetrics(@Request() req: any, @Param('id') id: string) {
    return this.streamService.getStreamMetrics(id);
  }

  @Delete('streams/:id')
  @Roles('admin')
  @ApiOperation({ summary: 'Delete stream' })
  @ApiResponse({ status: 200, description: 'Stream deleted' })
  async deleteStream(@Request() req: any, @Param('id') id: string) {
    await this.streamService.deleteStream(id);
    return { success: true };
  }

  @Post('patterns')
  @Roles('admin', 'manager')
  @ApiOperation({ summary: 'Create event pattern' })
  @ApiResponse({ status: 201, description: 'Pattern created' })
  async createPattern(@Request() req: any, @Body() body: any) {
    const organizationId = req.user.organizationId;
    return this.cepService.createPattern({
      organizationId,
      name: body.name,
      description: body.description,
      patternType: body.patternType,
      patternDefinition: body.patternDefinition,
      conditions: body.conditions,
      actions: body.actions,
      windowConfig: body.windowConfig,
      outputConfig: body.outputConfig,
      priority: body.priority,
      caseSensitive: body.caseSensitive,
      createdBy: req.user.id,
    });
  }

  @Get('patterns')
  @Roles('admin', 'manager', 'user', 'viewer')
  @ApiOperation({ summary: 'List event patterns' })
  @ApiResponse({ status: 200, description: 'List of patterns' })
  async listPatterns(@Request() req: any, @Query('status') status?: PatternStatus) {
    const organizationId = req.user.organizationId;
    return this.cepService.listPatterns(organizationId, status);
  }

  @Post('patterns/:id/activate')
  @Roles('admin', 'manager')
  @ApiOperation({ summary: 'Activate pattern' })
  @ApiResponse({ status: 200, description: 'Pattern activated' })
  async activatePattern(@Request() req: any, @Param('id') id: string) {
    await this.cepService.activatePattern(id);
    return { success: true };
  }

  @Post('patterns/:id/deactivate')
  @Roles('admin', 'manager')
  @ApiOperation({ summary: 'Deactivate pattern' })
  @ApiResponse({ status: 200, description: 'Pattern deactivated' })
  async deactivatePattern(@Request() req: any, @Param('id') id: string) {
    await this.cepService.deactivatePattern(id);
    return { success: true };
  }

  @Get('patterns/:id/metrics')
  @Roles('admin', 'manager', 'user', 'viewer')
  @ApiOperation({ summary: 'Get pattern metrics' })
  @ApiResponse({ status: 200, description: 'Pattern metrics' })
  async getPatternMetrics(@Request() req: any, @Param('id') id: string) {
    return this.cepService.getPatternMetrics(id);
  }

  @Get('cep/stats')
  @Roles('admin', 'manager', 'user', 'viewer')
  @ApiOperation({ summary: 'Get CEP engine stats' })
  @ApiResponse({ status: 200, description: 'CEP engine statistics' })
  async getCEPStats() {
    return this.cepService.getEngineStats();
  }

  @Post('dashboards')
  @Roles('admin', 'manager', 'user')
  @ApiOperation({ summary: 'Create dashboard' })
  @ApiResponse({ status: 201, description: 'Dashboard created' })
  async createDashboard(@Request() req: any, @Body() body: any) {
    const organizationId = req.user.organizationId;
    return this.dashboardService.createDashboard({
      organizationId,
      name: body.name,
      description: body.description,
      layout: body.layout,
      tags: body.tags,
      isDefault: body.isDefault,
      createdBy: req.user.id,
    });
  }

  @Get('dashboards')
  @Roles('admin', 'manager', 'user', 'viewer')
  @ApiOperation({ summary: 'List dashboards' })
  @ApiResponse({ status: 200, description: 'List of dashboards' })
  async listDashboards(@Request() req: any) {
    const organizationId = req.user.organizationId;
    return this.dashboardService.listDashboards(organizationId);
  }

  @Get('dashboards/:id')
  @Roles('admin', 'manager', 'user', 'viewer')
  @ApiOperation({ summary: 'Get dashboard' })
  @ApiResponse({ status: 200, description: 'Dashboard details' })
  async getDashboard(@Request() req: any, @Param('id') id: string) {
    return this.dashboardService.getDashboard(id);
  }

  @Post('dashboards/:id/widgets')
  @Roles('admin', 'manager', 'user')
  @ApiOperation({ summary: 'Add widget to dashboard' })
  @ApiResponse({ status: 201, description: 'Widget added' })
  async addWidget(@Request() req: any, @Param('id') id: string, @Body() body: any) {
    return this.dashboardService.addWidgetToDashboard(id, body);
  }

  @Delete('dashboards/:id/widgets/:widgetId')
  @Roles('admin', 'manager', 'user')
  @ApiOperation({ summary: 'Remove widget from dashboard' })
  @ApiResponse({ status: 200, description: 'Widget removed' })
  async removeWidget(@Request() req: any, @Param('id') id: string, @Param('widgetId') widgetId: string) {
    await this.dashboardService.removeWidgetFromDashboard(id, widgetId);
    return { success: true };
  }

  @Get('widgets/:id/data')
  @Roles('admin', 'manager', 'user', 'viewer')
  @ApiOperation({ summary: 'Get widget data' })
  @ApiResponse({ status: 200, description: 'Widget data' })
  async getWidgetData(@Request() req: any, @Param('id') id: string, @Query('force') force?: string) {
    return this.dashboardService.getWidgetData(id, force === 'true');
  }

  @Get('metrics/realtime')
  @Roles('admin', 'manager', 'user', 'viewer')
  @ApiOperation({ summary: 'Get realtime metrics' })
  @ApiResponse({ status: 200, description: 'Realtime metrics' })
  async getRealtimeMetrics(
    @Request() req: any,
    @Query('metrics') metrics: string,
    @Query('timeRange') timeRange?: string,
  ) {
    const organizationId = req.user.organizationId;
    const metricNames = metrics.split(',');
    const timeRangeObj = timeRange ? JSON.parse(timeRange) : { type: 'relative', value: '1h' };
    return this.dashboardService.getRealtimeMetrics(organizationId, metricNames, timeRangeObj);
  }

  @Post('alert-rules')
  @Roles('admin', 'manager')
  @ApiOperation({ summary: 'Create alert rule' })
  @ApiResponse({ status: 201, description: 'Alert rule created' })
  async createAlertRule(@Request() req: any, @Body() body: any) {
    const organizationId = req.user.organizationId;
    return this.alertingService.createAlertRule({ ...body, organizationId, createdBy: req.user.id });
  }

  @Get('alert-rules')
  @Roles('admin', 'manager', 'user', 'viewer')
  @ApiOperation({ summary: 'List alert rules' })
  @ApiResponse({ status: 200, description: 'List of alert rules' })
  async listAlertRules(@Request() req: any, @Query('enabled') enabled?: boolean) {
    const organizationId = req.user.organizationId;
    return this.alertingService.listAlertRules(organizationId, enabled);
  }

  @Put('alert-rules/:id')
  @Roles('admin', 'manager')
  @ApiOperation({ summary: 'Update alert rule' })
  @ApiResponse({ status: 200, description: 'Alert rule updated' })
  async updateAlertRule(@Request() req: any, @Param('id') id: string, @Body() body: any) {
    return this.alertingService.updateAlertRule(id, body);
  }

  @Delete('alert-rules/:id')
  @Roles('admin')
  @ApiOperation({ summary: 'Delete alert rule' })
  @ApiResponse({ status: 200, description: 'Alert rule deleted' })
  async deleteAlertRule(@Request() req: any, @Param('id') id: string) {
    await this.alertingService.deleteAlertRule(id);
    return { success: true };
  }

  @Get('alerts')
  @Roles('admin', 'manager', 'user', 'viewer')
  @ApiOperation({ summary: 'Get active alerts' })
  @ApiResponse({ status: 200, description: 'Active alerts' })
  async getActiveAlerts(@Request() req: any, @Query('severity') severity?: RealtimeAlertSeverity) {
    const organizationId = req.user.organizationId;
    return this.alertingService.getActiveAlerts(organizationId, severity);
  }

  @Get('alerts/history')
  @Roles('admin', 'manager', 'user', 'viewer')
  @ApiOperation({ summary: 'Get alert history' })
  @ApiResponse({ status: 200, description: 'Alert history' })
  async getAlertHistory(
    @Request() req: any,
    @Query('startDate') startDate: string,
    @Query('endDate') endDate: string,
    @Query('status') status?: RealtimeAlertStatus,
  ) {
    const organizationId = req.user.organizationId;
    return this.alertingService.getAlertHistory(organizationId, new Date(startDate), new Date(endDate), status);
  }

  @Post('alerts/:id/acknowledge')
  @Roles('admin', 'manager', 'user')
  @ApiOperation({ summary: 'Acknowledge alert' })
  @ApiResponse({ status: 200, description: 'Alert acknowledged' })
  async acknowledgeAlert(@Request() req: any, @Param('id') id: string) {
    await this.alertingService.acknowledgeAlert(id, req.user.id);
    return { success: true };
  }

  @Post('alerts/:id/resolve')
  @Roles('admin', 'manager', 'user')
  @ApiOperation({ summary: 'Resolve alert' })
  @ApiResponse({ status: 200, description: 'Alert resolved' })
  async resolveAlert(@Request() req: any, @Param('id') id: string, @Body() body: { notes: string }) {
    await this.alertingService.resolveAlertManually(id, req.user.id, body.notes);
    return { success: true };
  }

  @Post('alerts/:id/suppress')
  @Roles('admin', 'manager')
  @ApiOperation({ summary: 'Suppress alert' })
  @ApiResponse({ status: 200, description: 'Alert suppressed' })
  async suppressAlert(@Request() req: any, @Param('id') id: string, @Body() body: { durationMs: number }) {
    await this.alertingService.suppressAlert(id, body.durationMs);
    return { success: true };
  }

  @Post('notification-channels')
  @Roles('admin', 'manager')
  @ApiOperation({ summary: 'Create notification channel' })
  @ApiResponse({ status: 201, description: 'Notification channel created' })
  async createNotificationChannel(@Request() req: any, @Body() body: any) {
    const organizationId = req.user.organizationId;
    return this.alertingService.createNotificationChannel({ ...body, organizationId });
  }

  @Get('notification-channels')
  @Roles('admin', 'manager', 'user', 'viewer')
  @ApiOperation({ summary: 'List notification channels' })
  @ApiResponse({ status: 200, description: 'List of notification channels' })
  async listNotificationChannels(@Request() req: any) {
    const organizationId = req.user.organizationId;
    return this.alertingService.listNotificationChannels(organizationId);
  }

  @Post('anomaly-configs')
  @Roles('admin', 'manager')
  @ApiOperation({ summary: 'Create anomaly detection config' })
  @ApiResponse({ status: 201, description: 'Anomaly config created' })
  async createAnomalyConfig(@Request() req: any, @Body() body: any) {
    return this.anomalyService.createConfig({ ...body, id: body.id });
  }

  @Get('anomaly-configs')
  @Roles('admin', 'manager', 'user', 'viewer')
  @ApiOperation({ summary: 'List anomaly configs' })
  @ApiResponse({ status: 200, description: 'List of anomaly configs' })
  async listAnomalyConfigs() {
    return this.anomalyService.getConfigs();
  }

  @Post('anomaly-configs/:id/train')
  @Roles('admin', 'manager')
  @ApiOperation({ summary: 'Train anomaly model' })
  @ApiResponse({ status: 200, description: 'Model trained' })
  async trainAnomalyModel(@Request() req: any, @Param('id') id: string) {
    const config = this.anomalyService.getConfigs().find(c => c.id === id);
    if (!config) throw new Error('Config not found');
    return this.anomalyService.trainModel(config);
  }

  @Get('anomaly-configs/:id/history')
  @Roles('admin', 'manager', 'user', 'viewer')
  @ApiOperation({ summary: 'Get anomaly history' })
  @ApiResponse({ status: 200, description: 'Anomaly history' })
  async getAnomalyHistory(
    @Request() req: any,
    @Param('id') id: string,
    @Query('startDate') startDate: string,
    @Query('endDate') endDate: string,
  ) {
    const organizationId = req.user.organizationId;
    const config = this.anomalyService.getConfigs().find(c => c.id === id);
    if (!config) throw new Error('Config not found');
    return this.anomalyService.getAnomalyHistory(organizationId, config.metricName, new Date(startDate), new Date(endDate));
  }

  @Get('anomaly-models')
  @Roles('admin', 'manager', 'user', 'viewer')
  @ApiOperation({ summary: 'List anomaly models' })
  @ApiResponse({ status: 200, description: 'List of anomaly models' })
  async listAnomalyModels() {
    return this.anomalyService.getModels();
  }

  @Get('alerting/stats')
  @Roles('admin', 'manager', 'user', 'viewer')
  @ApiOperation({ summary: 'Get alerting stats' })
  @ApiResponse({ status: 200, description: 'Alerting statistics' })
  async getAlertingStats() {
    return this.alertingService.getEvaluationStats();
  }
}