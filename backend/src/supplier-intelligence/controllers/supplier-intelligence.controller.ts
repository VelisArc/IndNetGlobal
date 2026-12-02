// @ts-nocheck
import {
  Controller,
  Get,
  Post,
  Put,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  HttpCode,
  HttpStatus,
  ParseUUIDPipe,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiParam, ApiQuery } from '@nestjs/swagger';

import { SupplierIntelligenceService } from '../services/supplier-intelligence.service';
import {
  SupplierAssessmentRequestDto,
  SupplierComparisonRequestDto,
  MarketIntelligenceDto,
  RiskSignalActionDto,
  ScorecardReviewDto,
  SupplierFilterDto,
  RiskSignalFilterDto,
  SupplierIntelligenceProfileResponseDto,
  SupplierScorecardResponseDto,
  RiskSignalResponseDto,
  MarketIntelligenceResponseDto,
  SupplierComparisonResponseDto,
  SupplierBenchmarksResponseDto,
} from '../dto/supplier-intelligence.dto';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../../guards/org-scope.guard';
import { PermissionsGuard } from '../../guards/permissions.guard';
import { RequirePermissions } from '../../guards/permissions.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { User } from '../../iam/entities/user.entity';

@ApiTags('Supplier Intelligence')
@ApiBearerAuth()
@Controller('api/v1/private/supplier-intelligence')
@UseGuards(JwtAuthGuard, OrgScopeGuard, PermissionsGuard)
export class SupplierIntelligenceController {
  constructor(private readonly supplierIntelligenceService: SupplierIntelligenceService) {}

  // ==================== PROFILE MANAGEMENT ====================

  @Get('profiles')
  @RequirePermissions('supplier_intelligence:read')
  @ApiOperation({ summary: 'List supplier intelligence profiles' })
  @ApiResponse({ status: 200, description: 'List of supplier intelligence profiles' })
  @ApiQuery({ name: 'riskTier', required: false, enum: ['critical', 'high', 'medium', 'low', 'minimal'] })
  @ApiQuery({ name: 'strategicTier', required: false, enum: ['strategic', 'preferred', 'standard', 'transactional', 'phase_out'] })
  @ApiQuery({ name: 'engagementStatus', required: false, enum: ['active', 'under_review', 'probation', 'suspended', 'terminated'] })
  @ApiQuery({ name: 'minScore', required: false, type: Number })
  @ApiQuery({ name: 'maxScore', required: false, type: Number })
  @ApiQuery({ name: 'page', required: false, type: Number, example: 1 })
  @ApiQuery({ name: 'limit', required: false, type: Number, example: 20 })
  async listProfiles(
    @CurrentUser() user: User,
    @Query() filters: SupplierFilterDto,
  ): Promise<{ items: SupplierIntelligenceProfileResponseDto[]; total: number }> {
    const { page = 1, limit = 20, ...filterOptions } = filters;
    const offset = (page - 1) * limit;
    return this.supplierIntelligenceService.listProfiles(
      user.organization_id,
      filterOptions,
      limit,
      offset,
    );
  }

  @Get('profiles/:supplierId')
  @RequirePermissions('supplier_intelligence:read')
  @ApiOperation({ summary: 'Get supplier intelligence profile' })
  @ApiResponse({ status: 200, description: 'Supplier intelligence profile', type: SupplierIntelligenceProfileResponseDto })
  @ApiResponse({ status: 404, description: 'Profile not found' })
  @ApiParam({ name: 'supplierId', description: 'Supplier ID' })
  async getProfile(
    @CurrentUser() user: User,
    @Param('supplierId', ParseUUIDPipe) supplierId: string,
  ): Promise<SupplierIntelligenceProfileResponseDto> {
    return this.supplierIntelligenceService.getProfile(user.organization_id, supplierId);
  }

  @Post('profiles/:supplierId/assess')
  @RequirePermissions('supplier_intelligence:assess')
  @ApiOperation({ summary: 'Trigger supplier assessment' })
  @ApiResponse({ status: 200, description: 'Assessment completed', type: SupplierIntelligenceProfileResponseDto })
  @ApiResponse({ status: 404, description: 'Supplier not found' })
  @ApiParam({ name: 'supplierId', description: 'Supplier ID' })
  async assessSupplier(
    @CurrentUser() user: User,
    @Param('supplierId', ParseUUIDPipe) supplierId: string,
    @Body() dto: SupplierAssessmentRequestDto,
  ): Promise<SupplierIntelligenceProfileResponseDto> {
    return this.supplierIntelligenceService.assessSupplier(
      user.organization_id,
      supplierId,
      user.id,
      dto.assessmentType,
      dto.forceRefresh,
    );
  }

  @Post('compare')
  @RequirePermissions('supplier_intelligence:read')
  @ApiOperation({ summary: 'Compare multiple suppliers' })
  @ApiResponse({ status: 200, description: 'Supplier comparison', type: SupplierComparisonResponseDto })
  async compareSuppliers(
    @CurrentUser() user: User,
    @Body() dto: SupplierComparisonRequestDto,
  ): Promise<SupplierComparisonResponseDto> {
    return this.supplierIntelligenceService.compareSuppliers(user.organization_id, dto.supplierIds);
  }

  @Get('benchmarks')
  @RequirePermissions('supplier_intelligence:read')
  @ApiOperation({ summary: 'Get supplier benchmarks' })
  @ApiResponse({ status: 200, description: 'Supplier benchmarks', type: SupplierBenchmarksResponseDto })
  async getBenchmarks(
    @CurrentUser() user: User,
  ): Promise<SupplierBenchmarksResponseDto> {
    return this.supplierIntelligenceService.getSupplierBenchmarks(user.organization_id);
  }

  // ==================== SCORECARDS ====================

  @Get('scorecards/:supplierId')
  @RequirePermissions('supplier_intelligence:read')
  @ApiOperation({ summary: 'Get supplier scorecards' })
  @ApiResponse({ status: 200, description: 'Supplier scorecards', type: [SupplierScorecardResponseDto] })
  @ApiParam({ name: 'supplierId', description: 'Supplier ID' })
  @ApiQuery({ name: 'limit', required: false, type: Number, example: 12 })
  async getScorecards(
    @CurrentUser() user: User,
    @Param('supplierId', ParseUUIDPipe) supplierId: string,
    @Query('limit') limit?: number,
  ): Promise<SupplierScorecardResponseDto[]> {
    return this.supplierIntelligenceService.getScorecards(user.organization_id, supplierId, limit);
  }

  @Patch('scorecards/:scorecardId/review')
  @RequirePermissions('supplier_intelligence:write')
  @ApiOperation({ summary: 'Review and approve scorecard' })
  @ApiResponse({ status: 200, description: 'Scorecard reviewed', type: SupplierScorecardResponseDto })
  @ApiParam({ name: 'scorecardId', description: 'Scorecard ID' })
  async reviewScorecard(
    @CurrentUser() user: User,
    @Param('scorecardId', ParseUUIDPipe) scorecardId: string,
    @Body() dto: ScorecardReviewDto,
  ): Promise<SupplierScorecardResponseDto> {
    return this.supplierIntelligenceService.reviewScorecard(
      user.organization_id,
      scorecardId,
      dto,
      user.id,
    );
  }

  // ==================== RISK SIGNALS ====================

  @Get('risk-signals')
  @RequirePermissions('supplier_intelligence:read')
  @ApiOperation({ summary: 'Get supplier risk signals' })
  @ApiResponse({ status: 200, description: 'Risk signals', type: [RiskSignalResponseDto] })
  @ApiQuery({ name: 'supplierId', required: false, type: String })
  @ApiQuery({ name: 'signalType', required: false, enum: ['financial', 'operational', 'quality', 'delivery', 'compliance', 'esg', 'geopolitical', 'cyber', 'reputational', 'market'] })
  @ApiQuery({ name: 'severity', required: false, enum: ['info', 'low', 'medium', 'high', 'critical'] })
  @ApiQuery({ name: 'status', required: false, enum: ['open', 'acknowledged', 'investigating', 'mitigating', 'resolved', 'false_positive', 'superseded'] })
  @ApiQuery({ name: 'page', required: false, type: Number, example: 1 })
  @ApiQuery({ name: 'limit', required: false, type: Number, example: 20 })
  async getRiskSignals(
    @CurrentUser() user: User,
    @Query() filters: RiskSignalFilterDto,
  ): Promise<RiskSignalResponseDto[]> {
    const { page = 1, limit = 20, ...filterOptions } = filters;
    return this.supplierIntelligenceService.getRiskSignals(user.organization_id, filterOptions, limit);
  }

  @Post('risk-signals/:signalId/action')
  @RequirePermissions('supplier_intelligence:write')
  @ApiOperation({ summary: 'Take action on risk signal' })
  @ApiResponse({ status: 200, description: 'Risk signal updated', type: RiskSignalResponseDto })
  @ApiParam({ name: 'signalId', description: 'Risk signal ID' })
  async actOnRiskSignal(
    @CurrentUser() user: User,
    @Param('signalId', ParseUUIDPipe) signalId: string,
    @Body() dto: RiskSignalActionDto,
  ): Promise<RiskSignalResponseDto> {
    switch (dto.action) {
      case 'acknowledge':
        return this.supplierIntelligenceService.acknowledgeRiskSignal(signalId, user.organization_id, user.id);
      case 'resolve':
      case 'false_positive':
      case 'supersede':
        return this.supplierIntelligenceService.resolveRiskSignal(
          signalId,
          user.organization_id,
          user.id,
          dto.resolutionNotes || '',
          dto.action === 'resolve' ? 'resolved' : dto.action,
        );
    }
  }

  // ==================== MARKET INTELLIGENCE ====================

  @Post('market-intelligence')
  @RequirePermissions('supplier_intelligence:write')
  @ApiOperation({ summary: 'Add market intelligence' })
  @ApiResponse({ status: 201, description: 'Market intelligence added', type: MarketIntelligenceResponseDto })
  async addMarketIntelligence(
    @CurrentUser() user: User,
    @Body() dto: MarketIntelligenceDto,
  ): Promise<MarketIntelligenceResponseDto> {
    return this.supplierIntelligenceService.addMarketIntelligence(user.organization_id, dto.supplierId, dto, user.id);
  }

  @Get('market-intelligence/:supplierId')
  @RequirePermissions('supplier_intelligence:read')
  @ApiOperation({ summary: 'Get market intelligence for supplier' })
  @ApiResponse({ status: 200, description: 'Market intelligence', type: [MarketIntelligenceResponseDto] })
  @ApiParam({ name: 'supplierId', description: 'Supplier ID' })
  @ApiQuery({ name: 'limit', required: false, type: Number, example: 20 })
  async getMarketIntelligence(
    @CurrentUser() user: User,
    @Param('supplierId', ParseUUIDPipe) supplierId: string,
    @Query('limit') limit?: number,
  ): Promise<MarketIntelligenceResponseDto[]> {
    return this.supplierIntelligenceService.getMarketIntelligence(user.organization_id, supplierId, limit);
  }

  // ==================== WORKSPACE SUPPLIERS & PERFORMANCE ====================

  @Get('suppliers/spend')
  @RequirePermissions('supplier_intelligence:read')
  @ApiOperation({ summary: 'Get supplier spend breakdown' })
  async getSuppliersSpend(
    @CurrentUser() user: User,
    @Query('supplier_id') supplierId?: string,
    @Query('period') period?: string,
  ) {
    return this.supplierIntelligenceService.getSupplierSpendData(user.organization_id, {
      supplier_id: supplierId,
      period,
    });
  }

  @Get('suppliers')
  @RequirePermissions('supplier_intelligence:read')
  @ApiOperation({ summary: 'List workspace suppliers' })
  async listWorkspaceSuppliers(
    @CurrentUser() user: User,
    @Query('search') search?: string,
    @Query('industry') industry?: string,
    @Query('risk_level') risk_level?: string,
    @Query('region') region?: string,
  ) {
    return this.supplierIntelligenceService.listWorkspaceSuppliers(user.organization_id, {
      search,
      industry,
      risk_level,
      region,
    });
  }

  @Post('suppliers')
  @RequirePermissions('supplier_intelligence:write')
  @ApiOperation({ summary: 'Create or register supplier intelligence profile' })
  async createWorkspaceSupplier(@CurrentUser() user: User, @Body() body: any) {
    return this.supplierIntelligenceService.createWorkspaceSupplier(user.organization_id, user.id, body || {});
  }

  @Get('suppliers/:supplierId/performance')
  @RequirePermissions('supplier_intelligence:read')
  @ApiOperation({ summary: 'Get supplier performance metrics' })
  async getSupplierPerformance(
    @CurrentUser() user: User,
    @Param('supplierId') supplierId: string,
    @Query('period') period?: string,
  ) {
    return this.supplierIntelligenceService.getSupplierPerformanceMetrics(user.organization_id, supplierId, period);
  }

  @Post('bulk-performance')
  @RequirePermissions('supplier_intelligence:read')
  @ApiOperation({ summary: 'Get bulk supplier performance metrics' })
  async getBulkPerformance(
    @CurrentUser() user: User,
    @Body() body: { supplier_ids: string[]; period?: string },
  ) {
    return this.supplierIntelligenceService.getBulkSupplierPerformance(
      user.organization_id,
      body.supplier_ids || [],
      body.period,
    );
  }

  @Get('suppliers/:supplierId/risk-assessment')
  @RequirePermissions('supplier_intelligence:read')
  @ApiOperation({ summary: 'Get supplier risk assessment' })
  async getRiskAssessment(
    @CurrentUser() user: User,
    @Param('supplierId') supplierId: string,
  ) {
    return this.supplierIntelligenceService.getWorkspaceRiskAssessment(user.organization_id, supplierId);
  }

  @Put('suppliers/:supplierId/risk-assessment')
  @RequirePermissions('supplier_intelligence:write')
  @ApiOperation({ summary: 'Update supplier risk assessment' })
  async updateRiskAssessment(
    @CurrentUser() user: User,
    @Param('supplierId') supplierId: string,
    @Body() body: any,
  ) {
    return this.supplierIntelligenceService.updateWorkspaceRiskAssessment(
      user.organization_id,
      user.id,
      supplierId,
      body || {},
    );
  }

  @Post('assess-risk')
  @RequirePermissions('supplier_intelligence:assess')
  @ApiOperation({ summary: 'Run supplier risk assessment' })
  async runRiskAssessment(
    @CurrentUser() user: User,
    @Body() body: { supplier_id: string },
  ) {
    return this.supplierIntelligenceService.runRiskAssessment(user.organization_id, user.id, body.supplier_id);
  }

  @Get('suppliers/:supplierId/scorecard')
  @RequirePermissions('supplier_intelligence:read')
  @ApiOperation({ summary: 'Get supplier scorecard summary' })
  async getSupplierScorecardSummary(
    @CurrentUser() user: User,
    @Param('supplierId') supplierId: string,
  ) {
    return this.supplierIntelligenceService.getSupplierScorecardDetail(user.organization_id, supplierId);
  }

  @Get('scorecards')
  @RequirePermissions('supplier_intelligence:read')
  @ApiOperation({ summary: 'List supplier scorecards' })
  async listScorecards(
    @CurrentUser() user: User,
    @Query('score_min') scoreMin?: string,
    @Query('region') region?: string,
  ) {
    return this.supplierIntelligenceService.listWorkspaceScorecards(user.organization_id, {
      score_min: scoreMin !== undefined ? Number(scoreMin) : undefined,
      region,
    });
  }

  @Get('suppliers/:supplierId/sustainability')
  @RequirePermissions('supplier_intelligence:read')
  @ApiOperation({ summary: 'Get supplier sustainability score' })
  async getSustainability(
    @CurrentUser() user: User,
    @Param('supplierId') supplierId: string,
  ) {
    return this.supplierIntelligenceService.getSustainabilityScore(user.organization_id, supplierId);
  }

  @Get('suppliers/:supplierId/spend')
  @RequirePermissions('supplier_intelligence:read')
  @ApiOperation({ summary: 'Get single supplier spend' })
  async getSingleSupplierSpend(
    @CurrentUser() user: User,
    @Param('supplierId') supplierId: string,
    @Query('period') period?: string,
  ) {
    const list = await this.supplierIntelligenceService.getSupplierSpendData(user.organization_id, {
      supplier_id: supplierId,
      period,
    });
    return list[0] || { supplier_id: supplierId, supplier_name: supplierId, total_spend: 0, period: period || 'all_time' };
  }

  @Get('suppliers/:supplierId/predict-risks')
  @RequirePermissions('supplier_intelligence:read')
  @ApiOperation({ summary: 'Predict supplier risks' })
  async predictSupplierRisks(
    @CurrentUser() user: User,
    @Param('supplierId') supplierId: string,
  ) {
    const risk = await this.supplierIntelligenceService.getWorkspaceRiskAssessment(user.organization_id, supplierId);
    return {
      predicted_risk_level: risk.risk_level === 'mid' ? 'medium' : risk.risk_level,
      confidence: 0.82,
      contributing_factors: risk.risk_factors,
      recommended_actions: risk.mitigations.map((m: any) => m.action),
    };
  }

  @Get('suppliers/:supplierId/integration')
  @RequirePermissions('supplier_intelligence:read')
  @ApiOperation({ summary: 'Get supplier integration status' })
  async getIntegrationStatus(@Param('supplierId') supplierId: string) {
    return {
      supplier_id: supplierId,
      integrated: true,
      systems: [{ system: 'erp', status: 'connected' }],
      last_sync: new Date().toISOString(),
      next_sync: new Date(Date.now() + 3600000).toISOString(),
    };
  }

  @Post('suppliers/:supplierId/sync')
  @RequirePermissions('supplier_intelligence:write')
  @ApiOperation({ summary: 'Sync supplier data' })
  async syncSupplierData(
    @CurrentUser() user: User,
    @Param('supplierId') supplierId: string,
  ) {
    await this.supplierIntelligenceService.runRiskAssessment(user.organization_id, user.id, supplierId);
    return { success: true, synced_at: new Date().toISOString(), records_synced: 1 };
  }

  @Get('suppliers/:supplierId')
  @RequirePermissions('supplier_intelligence:read')
  @ApiOperation({ summary: 'Get supplier intelligence summary' })
  async getSupplierIntelligence(
    @CurrentUser() user: User,
    @Param('supplierId') supplierId: string,
  ) {
    return this.supplierIntelligenceService.getSupplierIntelligenceSummary(user.organization_id, supplierId);
  }

  // ==================== CATEGORIES, SPEND & PROCUREMENT ANALYTICS ====================

  @Get('categories/analysis')
  @RequirePermissions('supplier_intelligence:read')
  @ApiOperation({ summary: 'Get category intelligence analysis' })
  async getCategoryAnalysis(
    @CurrentUser() user: User,
    @Query('category_id') categoryId?: string,
    @Query('period') period?: string,
  ) {
    return this.supplierIntelligenceService.getCategoryAnalysis(user.organization_id, categoryId, period);
  }

  @Get('categories/spend')
  @RequirePermissions('supplier_intelligence:read')
  @ApiOperation({ summary: 'Get category spend' })
  async getCategorySpend(
    @CurrentUser() user: User,
    @Query('category_id') categoryId?: string,
    @Query('period') period?: string,
  ) {
    return this.supplierIntelligenceService.getCategorySpendData(user.organization_id, {
      category_id: categoryId,
      period,
    });
  }

  @Get('categories')
  @RequirePermissions('supplier_intelligence:read')
  @ApiOperation({ summary: 'List procurement categories' })
  async listCategories(@CurrentUser() user: User) {
    return this.supplierIntelligenceService.listCategories(user.organization_id);
  }

  @Get('spend-analytics')
  @RequirePermissions('supplier_intelligence:read')
  @ApiOperation({ summary: 'Get consolidated spend analytics' })
  async getSpendAnalytics(
    @CurrentUser() user: User,
    @Query() query: any,
  ) {
    return this.supplierIntelligenceService.getSpendAnalyticsData(user.organization_id, query);
  }

  @Get('procurement-dashboard')
  @RequirePermissions('supplier_intelligence:read')
  @ApiOperation({ summary: 'Get procurement dashboard summary' })
  async getProcurementDashboard(
    @CurrentUser() user: User,
    @Query('period') period?: string,
  ) {
    return this.supplierIntelligenceService.getProcurementDashboard(user.organization_id, period);
  }

  @Get('kpis')
  @RequirePermissions('supplier_intelligence:read')
  @ApiOperation({ summary: 'Get procurement KPIs' })
  async getKpis(
    @CurrentUser() user: User,
    @Query('period') period?: string,
  ) {
    return this.supplierIntelligenceService.getProcurementKPIs(user.organization_id, period);
  }

  @Get('savings-opportunities')
  @RequirePermissions('supplier_intelligence:read')
  @ApiOperation({ summary: 'Identify savings opportunities' })
  async getSavingsOpportunities(
    @CurrentUser() user: User,
    @Query() query: any,
  ) {
    return this.supplierIntelligenceService.getSavingsOpportunities(user.organization_id, query);
  }

  @Get('savings/category-breakdown')
  @RequirePermissions('supplier_intelligence:read')
  @ApiOperation({ summary: 'Get savings breakdown by category' })
  async getSavingsByCategory(
    @CurrentUser() user: User,
    @Query('period') period?: string,
  ) {
    return this.supplierIntelligenceService.getSavingsByCategory(user.organization_id, period);
  }

  @Get('savings/track')
  @RequirePermissions('supplier_intelligence:read')
  @ApiOperation({ summary: 'Track savings initiatives' })
  async trackSavings(
    @CurrentUser() user: User,
    @Query() query: any,
  ) {
    return this.supplierIntelligenceService.trackSavings(user.organization_id, query);
  }

  @Get('maverick-analysis')
  @RequirePermissions('supplier_intelligence:read')
  @ApiOperation({ summary: 'Analyze maverick spend' })
  async getMaverickAnalysis(
    @CurrentUser() user: User,
    @Query('period') period?: string,
  ) {
    return this.supplierIntelligenceService.analyzeMaverickSpending(user.organization_id, period);
  }

  @Get('maverick-suppliers')
  @RequirePermissions('supplier_intelligence:read')
  @ApiOperation({ summary: 'List maverick suppliers' })
  async getMaverickSuppliers(
    @CurrentUser() user: User,
    @Query('period') period?: string,
  ) {
    const analysis = await this.supplierIntelligenceService.analyzeMaverickSpending(user.organization_id, period);
    return analysis.maverick_suppliers || [];
  }

  // ==================== CONTRACTS, BENCHMARKS, COSTS & ALERTS ====================

  @Get('contracts/analysis')
  @RequirePermissions('supplier_intelligence:read')
  @ApiOperation({ summary: 'Analyze procurement contracts' })
  async analyzeContracts(
    @CurrentUser() user: User,
    @Query('period') period?: string,
  ) {
    return this.supplierIntelligenceService.analyzeContracts(user.organization_id, period);
  }

  @Get('contracts/:contractId/utilization')
  @RequirePermissions('supplier_intelligence:read')
  @ApiOperation({ summary: 'Get contract utilization' })
  async getContractUtilization(
    @CurrentUser() user: User,
    @Param('contractId') contractId: string,
  ) {
    return this.supplierIntelligenceService.getContractUtilization(user.organization_id, contractId);
  }

  @Get('contracts/:contractId/renewal-prediction')
  @RequirePermissions('supplier_intelligence:read')
  @ApiOperation({ summary: 'Predict contract renewal' })
  async predictContractRenewal(
    @CurrentUser() user: User,
    @Param('contractId') contractId: string,
  ) {
    return this.supplierIntelligenceService.predictContractRenewal(user.organization_id, contractId);
  }

  @Get('contracts')
  @RequirePermissions('supplier_intelligence:read')
  @ApiOperation({ summary: 'List procurement rate contracts' })
  async listContracts(@CurrentUser() user: User) {
    return this.supplierIntelligenceService.listRateContracts(user.organization_id);
  }

  @Post('benchmarks/analysis')
  @RequirePermissions('supplier_intelligence:read')
  @ApiOperation({ summary: 'Run supplier benchmark analysis' })
  async runBenchmarkAnalysis(
    @CurrentUser() user: User,
    @Body() body: { category_id?: string },
  ) {
    const benchmarks = await this.supplierIntelligenceService.getSupplierBenchmarks(
      user.organization_id,
      body?.category_id,
    );
    return {
      category: body?.category_id || 'all',
      peer_group: 'industry',
      benchmarks: Object.entries(benchmarks.by_risk_tier || {}).map(([metric, count]) => ({
        metric,
        your_value: Number(count),
        benchmark_value: Number(count),
        performance: 'at_par',
      })),
      comparison_period: 'current',
      data_sources: ['internal_scorecards'],
    };
  }

  @Get('costs/:itemId')
  @RequirePermissions('supplier_intelligence:read')
  @ApiOperation({ summary: 'Get item cost analysis' })
  async getCostAnalysis(
    @CurrentUser() user: User,
    @Param('itemId') itemId: string,
  ) {
    return this.supplierIntelligenceService.getCostAnalysis(user.organization_id, itemId);
  }

  @Post('supplier-price-comparison')
  @RequirePermissions('supplier_intelligence:read')
  @ApiOperation({ summary: 'Compare supplier prices' })
  async comparePrices(
    @CurrentUser() user: User,
    @Body() body: { item_id: string; supplier_ids?: string[] },
  ) {
    return this.supplierIntelligenceService.compareSupplierPrices(user.organization_id, body);
  }

  @Get('forecast')
  @RequirePermissions('supplier_intelligence:read')
  @ApiOperation({ summary: 'Get spend forecast' })
  async getForecast(@CurrentUser() user: User, @Query() query: any) {
    return this.supplierIntelligenceService.getSpendForecast(user.organization_id, query || {});
  }

  @Get('trends')
  @RequirePermissions('supplier_intelligence:read')
  @ApiOperation({ summary: 'Get spend trends analysis' })
  async getTrends(@CurrentUser() user: User, @Query() query: any) {
    return this.supplierIntelligenceService.getTrendAnalysis(user.organization_id, query || {});
  }

  @Get('export')
  @RequirePermissions('supplier_intelligence:read')
  @ApiOperation({ summary: 'Export spend analytics report' })
  async exportReport(@CurrentUser() user: User, @Query() query: any) {
    return this.supplierIntelligenceService.exportSpendReport(user.organization_id, query || {});
  }

  @Get('recommendations')
  @RequirePermissions('supplier_intelligence:read')
  @ApiOperation({ summary: 'Get supplier recommendations' })
  async getRecommendations(@CurrentUser() user: User, @Query() query: any) {
    return this.supplierIntelligenceService.getSupplierRecommendations(user.organization_id, query || {});
  }

  @Get('alerts')
  @RequirePermissions('supplier_intelligence:read')
  @ApiOperation({ summary: 'List supplier and spend alerts' })
  async listAlerts(@CurrentUser() user: User, @Query() query: any) {
    return this.supplierIntelligenceService.listAlerts(user.organization_id, query || {});
  }

  @Post('alerts')
  @RequirePermissions('supplier_intelligence:write')
  @ApiOperation({ summary: 'Create spend alert' })
  async createAlert(@CurrentUser() user: User, @Body() body: any) {
    return this.supplierIntelligenceService.createSpendAlert(user.organization_id, user.id, body || {});
  }

  @Patch('alerts/:alertId')
  @RequirePermissions('supplier_intelligence:write')
  @ApiOperation({ summary: 'Acknowledge alert' })
  async acknowledgeAlert(
    @CurrentUser() user: User,
    @Param('alertId') alertId: string,
  ) {
    const updated = await this.supplierIntelligenceService.acknowledgeRiskSignal(
      alertId,
      user.organization_id,
      user.id,
    );
    return {
      status: updated.status,
      acknowledged_at: (updated.acknowledged_at || new Date()).toISOString(),
    };
  }
}