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
import { IntelligenceHubService } from '../services/intelligence-hub.service';
import { CrossModuleCorrelationService } from '../services/cross-module-correlation.service';
import { AiInsightEngineService } from '../services/ai-insight-engine.service';
import { DecisionSupportService } from '../services/decision-support.service';
import { IntelligenceAggregationService } from '../services/intelligence-aggregation.service';
import { AnomalyDetectionCoordinatorService } from '../services/anomaly-detection-coordinator.service';
import { PredictiveScenarioService } from '../services/predictive-scenario.service';
import { ExecutiveBriefingService } from '../services/executive-briefing.service';
import {
  CreateIntelligenceHubDto,
  UpdateIntelligenceHubDto,
  IntelligenceHubFiltersDto,
  TriggerProcessingDto,
} from '../dto/intelligence-hub.dto';
import {
  CreateInsightDto,
  UpdateInsightDto,
  InsightFiltersDto,
  AcknowledgeInsightDto,
  ResolveInsightDto,
} from '../dto/insight.dto';
import {
  CreateCorrelationRuleDto,
  UpdateCorrelationRuleDto,
  CorrelationRuleFiltersDto,
} from '../dto/correlation-rule.dto';
import {
  CreateDecisionRecordDto,
  UpdateDecisionRecordDto,
  DecisionRecordFiltersDto,
  ApproveDecisionDto,
  RejectDecisionDto,
  ExecuteDecisionDto,
  RollbackDecisionDto,
} from '../dto/decision-record.dto';
import {
  CreateExecutiveBriefingDto,
  UpdateExecutiveBriefingDto,
  ExecutiveBriefingFiltersDto,
  ApproveBriefingDto,
  PublishBriefingDto,
} from '../dto/executive-briefing.dto';
import {
  CreatePredictiveScenarioDto,
  UpdatePredictiveScenarioDto,
  PredictiveScenarioFiltersDto,
  RunScenarioDto,
  ScenarioComparisonDto,
} from '../dto/predictive-scenario.dto';
import {
  CreateAnomalyAlertDto,
  UpdateAnomalyAlertDto,
  AnomalyAlertFiltersDto,
  TriageAnomalyDto,
  InvestigateAnomalyDto,
  ResolveAnomalyDto,
  SuppressAnomalyDto,
  EscalateAnomalyDto,
} from '../dto/anomaly-alert.dto';

@ApiTags('Intelligence Hub')
@ApiBearerAuth()
@Controller('intelligence-hub')
export class IntelligenceHubController {
  constructor(
    private readonly hubService: IntelligenceHubService,
    private readonly correlationService: CrossModuleCorrelationService,
    private readonly aiInsightEngine: AiInsightEngineService,
    private readonly decisionSupport: DecisionSupportService,
    private readonly intelligenceAggregation: IntelligenceAggregationService,
    private readonly anomalyCoordinator: AnomalyDetectionCoordinatorService,
    private readonly scenarioService: PredictiveScenarioService,
    private readonly briefingService: ExecutiveBriefingService,
  ) {}

  // ========================================================================
  // INTELLIGENCE HUB MODULE ENDPOINTS
  // ========================================================================

  @Post('modules')
  @ApiOperation({ summary: 'Create a new intelligence hub module' })
  @ApiResponse({ status: 201, description: 'Module created successfully' })
  async createModule(@Body() dto: CreateIntelligenceHubDto) {
    return this.hubService.createHub('current-user', dto);
  }

  @Get('modules')
  @ApiOperation({ summary: 'List all intelligence hub modules' })
  @ApiResponse({ status: 200, description: 'List of modules' })
  async getModules(@Query() filters: IntelligenceHubFiltersDto) {
    return this.hubService.getHubs(filters);
  }

  @Get('modules/:moduleType')
  @ApiOperation({ summary: 'Get module by type' })
  @ApiResponse({ status: 200, description: 'Module details' })
  async getModuleByType(@Param('moduleType') moduleType: string) {
    return this.hubService.getHubByModuleType(moduleType as any);
  }

  @Put('modules/:id')
  @ApiOperation({ summary: 'Update an intelligence hub module' })
  @ApiResponse({ status: 200, description: 'Module updated successfully' })
  async updateModule(@Param('id') id: string, @Body() dto: UpdateIntelligenceHubDto) {
    return this.hubService.updateHub('current-user', id, dto);
  }

  @Post('modules/trigger-processing')
  @ApiOperation({ summary: 'Trigger processing for specified modules' })
  @ApiResponse({ status: 200, description: 'Processing triggered' })
  async triggerProcessing(@Body() dto: TriggerProcessingDto) {
    return this.hubService.triggerProcessing('current-user', dto);
  }

  // ========================================================================
  // INSIGHT ENDPOINTS
  // ========================================================================

  @Post('insights')
  @ApiOperation({ summary: 'Create a new insight' })
  @ApiResponse({ status: 201, description: 'Insight created successfully' })
  async createInsight(@Body() dto: CreateInsightDto) {
    return this.hubService.createInsight('current-user', dto);
  }

  @Get('insights')
  @ApiOperation({ summary: 'List insights with filters' })
  @ApiResponse({ status: 200, description: 'List of insights' })
  async getInsights(
    @Query() filters: InsightFiltersDto,
    @Query('limit') limit = 100,
    @Query('offset') offset = 0,
  ) {
    return this.hubService.getInsights(filters, limit, offset);
  }

  @Get('insights/:id')
  @ApiOperation({ summary: 'Get insight by ID' })
  @ApiResponse({ status: 200, description: 'Insight details' })
  async getInsight(@Param('id') id: string) {
    return this.hubService.getInsightById(id);
  }

  @Put('insights/:id')
  @ApiOperation({ summary: 'Update an insight' })
  @ApiResponse({ status: 200, description: 'Insight updated successfully' })
  async updateInsight(@Param('id') id: string, @Body() dto: UpdateInsightDto) {
    return this.hubService.updateInsight('current-user', id, dto);
  }

  @Post('insights/:id/acknowledge')
  @ApiOperation({ summary: 'Acknowledge an insight' })
  @ApiResponse({ status: 200, description: 'Insight acknowledged' })
  async acknowledgeInsight(@Param('id') id: string, @Body() dto: AcknowledgeInsightDto) {
    return this.hubService.acknowledgeInsight('current-user', id, dto);
  }

  @Post('insights/:id/resolve')
  @ApiOperation({ summary: 'Resolve an insight' })
  @ApiResponse({ status: 200, description: 'Insight resolved' })
  async resolveInsight(@Param('id') id: string, @Body() dto: ResolveInsightDto) {
    return this.hubService.resolveInsight('current-user', id, dto);
  }

  @Get('insights/stats/summary')
  @ApiOperation({ summary: 'Get insight statistics' })
  @ApiResponse({ status: 200, description: 'Insight statistics' })
  async getInsightStats() {
    return this.hubService.getInsightStatistics('default');
  }

  @Post('insights/generate/:moduleType')
  @ApiOperation({ summary: 'Generate AI insights for a module' })
  @ApiResponse({ status: 200, description: 'Insights generated' })
  async generateModuleInsights(
    @Param('moduleType') moduleType: string,
    @Query('start') start?: string,
    @Query('end') end?: string,
  ) {
    const timeRange = start && end ? { start: new Date(start), end: new Date(end) } : undefined;
    return this.aiInsightEngine.generateInsightsForModule('default', moduleType as any, timeRange);
  }

  @Post('insights/generate/cross-module')
  @ApiOperation({ summary: 'Generate cross-module AI insights' })
  @ApiResponse({ status: 200, description: 'Cross-module insights generated' })
  async generateCrossModuleInsights(
    @Query('start') start?: string,
    @Query('end') end?: string,
  ) {
    const timeRange = start && end ? { start: new Date(start), end: new Date(end) } : undefined;
    return this.aiInsightEngine.generateCrossModuleInsights('default', timeRange);
  }

  // ========================================================================
  // CORRELATION RULE ENDPOINTS
  // ========================================================================

  @Post('correlation-rules')
  @ApiOperation({ summary: 'Create a correlation rule' })
  @ApiResponse({ status: 201, description: 'Correlation rule created' })
  async createCorrelationRule(@Body() dto: CreateCorrelationRuleDto) {
    return this.hubService.createCorrelationRule('current-user', dto);
  }

  @Get('correlation-rules')
  @ApiOperation({ summary: 'List correlation rules' })
  @ApiResponse({ status: 200, description: 'List of correlation rules' })
  async getCorrelationRules(@Query() filters: CorrelationRuleFiltersDto) {
    return this.hubService.getCorrelationRules(filters);
  }

  @Put('correlation-rules/:id')
  @ApiOperation({ summary: 'Update a correlation rule' })
  @ApiResponse({ status: 200, description: 'Correlation rule updated' })
  async updateCorrelationRule(@Param('id') id: string, @Body() dto: UpdateCorrelationRuleDto) {
    return this.hubService.updateCorrelationRule('current-user', id, dto);
  }

  @Delete('correlation-rules/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a correlation rule' })
  @ApiResponse({ status: 204, description: 'Correlation rule deleted' })
  async deleteCorrelationRule(@Param('id') id: string) {
    return this.hubService.deleteCorrelationRule('current-user', id);
  }

  @Get('correlation-rules/stats/summary')
  @ApiOperation({ summary: 'Get correlation rule statistics' })
  @ApiResponse({ status: 200, description: 'Correlation rule statistics' })
  async getCorrelationRuleStats() {
    return this.correlationService.getRuleStatistics('default');
  }

  @Post('correlation-rules/refresh')
  @ApiOperation({ summary: 'Refresh correlation rules from database' })
  @ApiResponse({ status: 200, description: 'Rules refreshed' })
  async refreshCorrelationRules() {
    await this.correlationService.refreshRules();
    return { success: true };
  }

  // ========================================================================
  // DECISION RECORD ENDPOINTS
  // ========================================================================

  @Post('decisions')
  @ApiOperation({ summary: 'Create a decision record' })
  @ApiResponse({ status: 201, description: 'Decision record created' })
  async createDecision(@Body() dto: CreateDecisionRecordDto) {
    return this.hubService.createDecisionRecord('current-user', dto);
  }

  @Get('decisions')
  @ApiOperation({ summary: 'List decision records' })
  @ApiResponse({ status: 200, description: 'List of decision records' })
  async getDecisions(
    @Query() filters: DecisionRecordFiltersDto,
    @Query('limit') limit = 100,
    @Query('offset') offset = 0,
  ) {
    return this.hubService.getDecisionRecords(filters, limit, offset);
  }

  @Post('decisions/:id/approve')
  @ApiOperation({ summary: 'Approve a decision' })
  @ApiResponse({ status: 200, description: 'Decision approved' })
  async approveDecision(@Param('id') id: string, @Body() dto: ApproveDecisionDto) {
    return this.hubService.approveDecision('current-user', id, dto);
  }

  @Post('decisions/:id/reject')
  @ApiOperation({ summary: 'Reject a decision' })
  @ApiResponse({ status: 200, description: 'Decision rejected' })
  async rejectDecision(@Param('id') id: string, @Body() dto: RejectDecisionDto) {
    return this.hubService.rejectDecision('current-user', id, dto);
  }

  @Post('decisions/:id/execute')
  @ApiOperation({ summary: 'Execute a decision' })
  @ApiResponse({ status: 200, description: 'Decision executed' })
  async executeDecision(@Param('id') id: string, @Body() dto: ExecuteDecisionDto) {
    return this.hubService.executeDecision('current-user', id, dto);
  }

  @Post('decisions/:id/rollback')
  @ApiOperation({ summary: 'Rollback a decision' })
  @ApiResponse({ status: 200, description: 'Decision rolled back' })
  async rollbackDecision(@Param('id') id: string, @Body() dto: RollbackDecisionDto) {
    return this.hubService.rollbackDecision('current-user', id, dto);
  }

  @Get('decisions/recommendations')
  @ApiOperation({ summary: 'Get pending decision recommendations' })
  @ApiResponse({ status: 200, description: 'Decision recommendations' })
  async getDecisionRecommendations(@Query('module') moduleType?: string) {
    return this.decisionSupport.getDecisionRecommendations('default', moduleType as any);
  }

  @Post('decisions/:id/evaluate-outcome')
  @ApiOperation({ summary: 'Evaluate decision outcome' })
  @ApiResponse({ status: 200, description: 'Outcome evaluated' })
  async evaluateDecisionOutcome(
    @Param('id') id: string,
    @Body() body: { actualOutcome: Record<string, any> },
  ) {
    return this.decisionSupport.evaluateDecisionOutcome(id, body.actualOutcome, 'current-user');
  }

  @Get('decisions/analytics/summary')
  @ApiOperation({ summary: 'Get decision analytics' })
  @ApiResponse({ status: 200, description: 'Decision analytics' })
  async getDecisionAnalytics() {
    return this.decisionSupport.getDecisionAnalytics('default');
  }

  // ========================================================================
  // EXECUTIVE BRIEFING ENDPOINTS
  // ========================================================================

  @Post('briefings')
  @ApiOperation({ summary: 'Create an executive briefing' })
  @ApiResponse({ status: 201, description: 'Briefing created' })
  async createBriefing(@Body() dto: CreateExecutiveBriefingDto) {
    return this.briefingService.createBriefing('current-user', dto);
  }

  @Get('briefings')
  @ApiOperation({ summary: 'List executive briefings' })
  @ApiResponse({ status: 200, description: 'List of briefings' })
  async getBriefings(
    @Query() filters: ExecutiveBriefingFiltersDto,
    @Query('limit') limit = 50,
    @Query('offset') offset = 0,
  ) {
    return this.briefingService.getBriefings(filters, limit, offset);
  }

  @Get('briefings/:id')
  @ApiOperation({ summary: 'Get briefing by ID' })
  @ApiResponse({ status: 200, description: 'Briefing details' })
  async getBriefing(@Param('id') id: string) {
    return this.briefingService.getBriefingById(id);
  }

  @Put('briefings/:id')
  @ApiOperation({ summary: 'Update an executive briefing' })
  @ApiResponse({ status: 200, description: 'Briefing updated' })
  async updateBriefing(@Param('id') id: string, @Body() dto: CreateExecutiveBriefingDto) {
    return this.briefingService.updateBriefing('current-user', id, dto);
  }

  @Delete('briefings/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete an executive briefing' })
  @ApiResponse({ status: 204, description: 'Briefing deleted' })
  async deleteBriefing(@Param('id') id: string) {
    return this.briefingService.deleteBriefing('current-user', id);
  }

  @Post('briefings/:id/approve')
  @ApiOperation({ summary: 'Approve an executive briefing' })
  @ApiResponse({ status: 200, description: 'Briefing approved' })
  async approveBriefing(@Param('id') id: string, @Body() dto: ApproveBriefingDto) {
    return this.briefingService.approveBriefing('current-user', id, dto);
  }

  @Post('briefings/:id/publish')
  @ApiOperation({ summary: 'Publish an executive briefing' })
  @ApiResponse({ status: 200, description: 'Briefing published' })
  async publishBriefing(@Param('id') id: string, @Body() dto: PublishBriefingDto) {
    return this.briefingService.publishBriefing('current-user', id, dto);
  }

  @Post('briefings/generate/:type')
  @ApiOperation({ summary: 'Generate automated briefing' })
  @ApiResponse({ status: 200, description: 'Briefing generated' })
  async generateBriefing(@Param('type') type: string) {
    return this.briefingService.generateAutomatedBriefing('default', type as any, 'current-user');
  }

  @Post('briefings/:id/read')
  @ApiOperation({ summary: 'Record read receipt' })
  @ApiResponse({ status: 200, description: 'Read receipt recorded' })
  async recordRead(@Param('id') id: string, @Body() body: { userId: string }) {
    return this.briefingService.recordReadReceipt(id, body.userId);
  }

  @Post('briefings/:id/feedback')
  @ApiOperation({ summary: 'Add feedback to briefing' })
  @ApiResponse({ status: 200, description: 'Feedback added' })
  async addFeedback(
    @Param('id') id: string,
    @Body() body: { userId: string; rating: number; comments: string },
  ) {
    return this.briefingService.addFeedback(id, body.userId, body.rating, body.comments);
  }

  @Get('briefings/analytics/summary')
  @ApiOperation({ summary: 'Get briefing analytics' })
  @ApiResponse({ status: 200, description: 'Briefing analytics' })
  async getBriefingAnalytics() {
    return this.briefingService.getBriefingAnalytics('default');
  }

  // ========================================================================
  // PREDICTIVE SCENARIO ENDPOINTS
  // ========================================================================

  @Post('scenarios')
  @ApiOperation({ summary: 'Create a predictive scenario' })
  @ApiResponse({ status: 201, description: 'Scenario created' })
  async createScenario(@Body() dto: CreatePredictiveScenarioDto) {
    return this.scenarioService.createScenario('default', dto, 'current-user');
  }

  @Get('scenarios')
  @ApiOperation({ summary: 'List predictive scenarios' })
  @ApiResponse({ status: 200, description: 'List of scenarios' })
  async getScenarios(
    @Query() filters: PredictiveScenarioFiltersDto,
    @Query('limit') limit = 50,
    @Query('offset') offset = 0,
  ) {
    return this.scenarioService.getScenarios(filters, limit, offset);
  }

  @Get('scenarios/:id')
  @ApiOperation({ summary: 'Get scenario by ID' })
  @ApiResponse({ status: 200, description: 'Scenario details' })
  async getScenario(@Param('id') id: string) {
    return this.scenarioService.getScenarioById(id);
  }

  @Put('scenarios/:id')
  @ApiOperation({ summary: 'Update a predictive scenario' })
  @ApiResponse({ status: 200, description: 'Scenario updated' })
  async updateScenario(@Param('id') id: string, @Body() dto: CreatePredictiveScenarioDto) {
    return this.scenarioService.updateScenario('current-user', id, dto);
  }

  @Delete('scenarios/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a predictive scenario' })
  @ApiResponse({ status: 204, description: 'Scenario deleted' })
  async deleteScenario(@Param('id') id: string) {
    return this.scenarioService.deleteScenario('current-user', id);
  }

  @Post('scenarios/:id/run')
  @ApiOperation({ summary: 'Run a predictive scenario simulation' })
  @ApiResponse({ status: 200, description: 'Scenario running' })
  async runScenario(@Param('id') id: string, @Body() dto: RunScenarioDto) {
    return this.scenarioService.runScenario(id, dto);
  }

  @Post('scenarios/:id/abort')
  @ApiOperation({ summary: 'Abort a running scenario' })
  @ApiResponse({ status: 200, description: 'Scenario aborted' })
  async abortScenario(@Param('id') id: string) {
    await this.scenarioService.abortScenario(id);
    return { success: true };
  }

  @Get('scenarios/:id/progress')
  @ApiOperation({ summary: 'Get scenario execution progress' })
  @ApiResponse({ status: 200, description: 'Scenario progress' })
  async getScenarioProgress(@Param('id') id: string) {
    return this.scenarioService.getScenarioProgress(id);
  }

  @Post('scenarios/:id/clone')
  @ApiOperation({ summary: 'Clone a scenario' })
  @ApiResponse({ status: 201, description: 'Scenario cloned' })
  async cloneScenario(@Param('id') id: string, @Body() body: { name: string }) {
    return this.scenarioService.cloneScenario('current-user', id, body.name);
  }

  @Post('scenarios/:id/create-template')
  @ApiOperation({ summary: 'Create template from scenario' })
  @ApiResponse({ status: 201, description: 'Template created' })
  async createTemplate(@Param('id') id: string, @Body() body: { name: string }) {
    return this.scenarioService.createTemplateFromScenario('current-user', id, body.name);
  }

  @Post('scenarios/compare')
  @ApiOperation({ summary: 'Compare multiple scenarios' })
  @ApiResponse({ status: 200, description: 'Scenario comparison' })
  async compareScenarios(@Body() dto: ScenarioComparisonDto) {
    return this.scenarioService.compareScenarios(dto);
  }

  @Get('scenarios/analytics/summary')
  @ApiOperation({ summary: 'Get scenario analytics' })
  @ApiResponse({ status: 200, description: 'Scenario analytics' })
  async getScenarioAnalytics() {
    return this.scenarioService.getScenarioAnalytics('default');
  }

  // ========================================================================
  // ANOMALY ALERT ENDPOINTS
  // ========================================================================

  @Post('anomalies')
  @ApiOperation({ summary: 'Create an anomaly alert' })
  @ApiResponse({ status: 201, description: 'Anomaly created' })
  async createAnomaly(@Body() dto: CreateAnomalyAlertDto) {
    return this.hubService.createAnomalyAlert('current-user', dto);
  }

  @Get('anomalies')
  @ApiOperation({ summary: 'List anomaly alerts' })
  @ApiResponse({ status: 200, description: 'List of anomalies' })
  async getAnomalies(
    @Query() filters: AnomalyAlertFiltersDto,
    @Query('limit') limit = 100,
    @Query('offset') offset = 0,
  ) {
    return this.hubService.getAnomalyAlerts(filters, limit, offset);
  }

  @Post('anomalies/:id/triage')
  @ApiOperation({ summary: 'Triage an anomaly' })
  @ApiResponse({ status: 200, description: 'Anomaly triaged' })
  async triageAnomaly(@Param('id') id: string, @Body() dto: TriageAnomalyDto) {
    return this.hubService.triageAnomaly('current-user', id, dto);
  }

  @Post('anomalies/:id/investigate')
  @ApiOperation({ summary: 'Investigate an anomaly' })
  @ApiResponse({ status: 200, description: 'Anomaly investigated' })
  async investigateAnomaly(@Param('id') id: string, @Body() dto: InvestigateAnomalyDto) {
    return this.hubService.investigateAnomaly('current-user', id, dto);
  }

  @Post('anomalies/:id/resolve')
  @ApiOperation({ summary: 'Resolve an anomaly' })
  @ApiResponse({ status: 200, description: 'Anomaly resolved' })
  async resolveAnomaly(@Param('id') id: string, @Body() dto: ResolveAnomalyDto) {
    return this.hubService.resolveAnomaly('current-user', id, dto);
  }

  @Post('anomalies/:id/suppress')
  @ApiOperation({ summary: 'Suppress an anomaly' })
  @ApiResponse({ status: 200, description: 'Anomaly suppressed' })
  async suppressAnomaly(@Param('id') id: string, @Body() dto: SuppressAnomalyDto) {
    return this.hubService.suppressAnomaly('current-user', id, dto);
  }

  @Post('anomalies/:id/escalate')
  @ApiOperation({ summary: 'Escalate an anomaly' })
  @ApiResponse({ status: 200, description: 'Anomaly escalated' })
  async escalateAnomaly(@Param('id') id: string, @Body() dto: EscalateAnomalyDto) {
    return this.hubService.escalateAnomaly('current-user', id, dto);
  }

  @Get('anomalies/stats/summary')
  @ApiOperation({ summary: 'Get anomaly statistics' })
  @ApiResponse({ status: 200, description: 'Anomaly statistics' })
  async getAnomalyStats() {
    return this.hubService.getAnomalyStatistics('default');
  }

  @Post('anomalies/detection-cycle')
  @ApiOperation({ summary: 'Run full anomaly detection cycle' })
  @ApiResponse({ status: 200, description: 'Detection cycle completed' })
  async runDetectionCycle() {
    return this.anomalyCoordinator.runFullDetectionCycle('default');
  }

  @Get('anomalies/detection/stats')
  @ApiOperation({ summary: 'Get detection statistics' })
  @ApiResponse({ status: 200, description: 'Detection statistics' })
  async getDetectionStats() {
    return this.anomalyCoordinator.getDetectionStats();
  }

  // ========================================================================
  // INTELLIGENCE AGGREGATION ENDPOINTS
  // ========================================================================

  @Get('aggregated')
  @ApiOperation({ summary: 'Get aggregated intelligence for organization' })
  @ApiResponse({ status: 200, description: 'Aggregated intelligence' })
  async getAggregatedIntelligence(@Query('forceRefresh') forceRefresh = false) {
    return this.intelligenceAggregation.getAggregatedIntelligence('default', forceRefresh);
  }

  @Post('aggregated/invalidate')
  @ApiOperation({ summary: 'Invalidate intelligence cache' })
  @ApiResponse({ status: 200, description: 'Cache invalidated' })
  async invalidateCache() {
    await this.intelligenceAggregation.invalidateCache('default');
    return { success: true };
  }
}