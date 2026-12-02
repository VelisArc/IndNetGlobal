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
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../../guards/org-scope.guard';

import { AISupplierRiskIntelligenceService } from '../services/ai-supplier-risk-intelligence.service';
import {
  CreateRiskProfileDto,
  UpdateRiskProfileDto,
  RiskProfileFiltersDto,
  CreateRiskSignalDto,
  RiskSignalFiltersDto,
  CreateRiskModelDto,
  TrainRiskModelDto,
  CreateRiskAlertDto,
  UpdateRiskAlertDto,
  RiskAlertFiltersDto,
  CreateMitigationPlanDto,
  UpdateMitigationPlanDto,
  MitigationPlanFiltersDto,
  CreateWatchlistDto,
  UpdateWatchlistDto,
  WatchlistFiltersDto,
  RiskAssessmentFiltersDto,
  PeerBenchmarkingFiltersDto,
  BulkAssessSuppliersDto,
  RiskHeatmapDto,
  GenerateRiskReportDto,
} from '../dtos/ai-supplier-risk-intelligence.dto';

@ApiTags('AI Supplier Risk Intelligence')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, OrgScopeGuard)
@Controller('api/v1/private/ai-supplier-risk')
export class AISupplierRiskIntelligenceController {
  constructor(private readonly riskService: AISupplierRiskIntelligenceService) {}

  private getActor(req: any) {
    return {
      id: req.user.id,
      organization_id: req.user.organization_id,
    };
  }

  // ==================== RISK PROFILES ====================

  @Post('profiles')
  @ApiOperation({ summary: 'Create a risk profile for a supplier' })
  @ApiResponse({ status: 201, description: 'Risk profile created' })
  @HttpCode(HttpStatus.CREATED)
  async createRiskProfile(@Request() req: any, @Body() dto: CreateRiskProfileDto) {
    return this.riskService.createRiskProfile(this.getActor(req), dto.supplierId);
  }

  @Get('profiles/:supplierId')
  @ApiOperation({ summary: 'Get risk profile for a supplier' })
  @ApiResponse({ status: 200, description: 'Risk profile retrieved' })
  async getRiskProfile(@Request() req: any, @Param('supplierId') supplierId: string) {
    return this.riskService.getRiskProfile(req.user.organization_id, supplierId);
  }

  @Get('profiles')
  @ApiOperation({ summary: 'List risk profiles with filters' })
  @ApiResponse({ status: 200, description: 'Risk profiles retrieved' })
  async getRiskProfiles(@Request() req: any, @Query() filters: RiskProfileFiltersDto) {
    return this.riskService.getRiskProfiles(req.user.organization_id, filters);
  }

  @Put('profiles/:supplierId')
  @ApiOperation({ summary: 'Update risk profile settings' })
  @ApiResponse({ status: 200, description: 'Risk profile updated' })
  async updateRiskProfile(@Request() req: any, @Param('supplierId') supplierId: string, @Body() dto: UpdateRiskProfileDto) {
    // Implementation would update assessment frequency, etc.
    return this.riskService.getRiskProfile(req.user.organization_id, supplierId);
  }

  @Post('profiles/:supplierId/assess')
  @ApiOperation({ summary: 'Trigger risk assessment for a supplier' })
  @ApiResponse({ status: 200, description: 'Risk assessment completed' })
  async assessSupplierRisk(
    @Request() req: any,
    @Param('supplierId') supplierId: string,
    @Body() body: { assessmentType?: string; triggeredBy?: string } = {},
  ) {
    return this.riskService.assessSupplierRisk(
      req.user.organization_id,
      req.user.id,
      supplierId,
      body.assessmentType || 'manual',
      body.triggeredBy,
    );
  }

  @Post('profiles/bulk-assess')
  @ApiOperation({ summary: 'Trigger bulk risk assessment for multiple suppliers' })
  @ApiResponse({ status: 200, description: 'Bulk assessment initiated' })
  async bulkAssessSuppliers(@Request() req: any, @Body() dto: BulkAssessSuppliersDto) {
    const results = [];
    for (const supplierId of dto.supplierIds) {
      try {
        const result = await this.riskService.assessSupplierRisk(
          req.user.organization_id,
          req.user.id,
          supplierId,
          dto.assessmentType || 'bulk',
          dto.triggeredBy,
        );
        results.push({ supplierId, success: true, profile: result });
      } catch (error) {
        results.push({ supplierId, success: false, error: error.message });
      }
    }
    return { results, total: dto.supplierIds.length, successful: results.filter(r => r.success).length };
  }

  // ==================== RISK SIGNALS ====================

  @Post('signals')
  @ApiOperation({ summary: 'Create a new risk signal' })
  @ApiResponse({ status: 201, description: 'Risk signal created' })
  @HttpCode(HttpStatus.CREATED)
  async createRiskSignal(@Request() req: any, @Body() dto: CreateRiskSignalDto) {
    return this.riskService.createRiskSignal(this.getActor(req), dto);
  }

  @Get('signals')
  @ApiOperation({ summary: 'List risk signals with filters' })
  @ApiResponse({ status: 200, description: 'Risk signals retrieved' })
  async getRiskSignals(@Request() req: any, @Query() filters: RiskSignalFiltersDto) {
    return this.riskService.getRiskSignals(req.user.organization_id, filters);
  }

  @Get('signals/:id')
  @ApiOperation({ summary: 'Get a specific risk signal' })
  @ApiResponse({ status: 200, description: 'Risk signal retrieved' })
  async getRiskSignal(@Request() req: any, @Param('id') id: string) {
    const signals = await this.riskService.getRiskSignals(req.user.organization_id, {});
    const signal = signals.items.find(s => s.id === id);
    if (!signal) throw new Error('Signal not found');
    return signal;
  }

  // ==================== RISK MODELS ====================

  @Post('models')
  @ApiOperation({ summary: 'Create a new risk model' })
  @ApiResponse({ status: 201, description: 'Risk model created' })
  @HttpCode(HttpStatus.CREATED)
  async createRiskModel(@Request() req: any, @Body() dto: CreateRiskModelDto) {
    return this.riskService.createRiskModel(this.getActor(req), dto);
  }

  @Post('models/:id/train')
  @ApiOperation({ summary: 'Train a risk model' })
  @ApiResponse({ status: 200, description: 'Model training completed' })
  async trainRiskModel(@Request() req: any, @Param('id') id: string, @Body() dto: TrainRiskModelDto) {
    return this.riskService.trainRiskModel(this.getActor(req), id, dto.trainingData);
  }

  @Get('models')
  @ApiOperation({ summary: 'List risk models' })
  @ApiResponse({ status: 200, description: 'Risk models retrieved' })
  async getRiskModels(@Request() req: any, @Query() filters: any) {
    return this.riskService.getRiskModels(req.user.organization_id, filters);
  }

  @Get('models/:id')
  @ApiOperation({ summary: 'Get a specific risk model' })
  @ApiResponse({ status: 200, description: 'Risk model retrieved' })
  async getRiskModel(@Request() req: any, @Param('id') id: string) {
    const models = await this.riskService.getRiskModels(req.user.organization_id, {});
    const model = models.find(m => m.id === id);
    if (!model) throw new Error('Model not found');
    return model;
  }

  // ==================== RISK ALERTS ====================

  @Post('alerts')
  @ApiOperation({ summary: 'Create a new risk alert' })
  @ApiResponse({ status: 201, description: 'Risk alert created' })
  @HttpCode(HttpStatus.CREATED)
  async createAlert(@Request() req: any, @Body() dto: CreateRiskAlertDto) {
    return this.riskService.createAlert({
      organization_id: req.user.organization_id,
      supplier_id: dto.supplierId,
      risk_profile_id: dto.riskProfileId,
      trigger_signal_id: dto.triggerSignalId,
      alert_type: dto.alertType,
      title: dto.title,
      description: dto.description,
      dimension: dto.dimension,
      severity: dto.severity,
      risk_score_delta: dto.riskScoreDelta,
      assigned_to_id: dto.assignedToId,
      sla_due_at: dto.slaDueAt,
      tags: dto.tags,
    });
  }

  @Get('alerts')
  @ApiOperation({ summary: 'List risk alerts with filters' })
  @ApiResponse({ status: 200, description: 'Risk alerts retrieved' })
  async getAlerts(@Request() req: any, @Query() filters: RiskAlertFiltersDto) {
    return this.riskService.getAlerts(req.user.organization_id, filters);
  }

  @Get('alerts/:id')
  @ApiOperation({ summary: 'Get a specific risk alert' })
  @ApiResponse({ status: 200, description: 'Risk alert retrieved' })
  async getAlert(@Request() req: any, @Param('id') id: string) {
    const alerts = await this.riskService.getAlerts(req.user.organization_id, {});
    const alert = alerts.items.find(a => a.id === id);
    if (!alert) throw new Error('Alert not found');
    return alert;
  }

  @Put('alerts/:id')
  @ApiOperation({ summary: 'Update a risk alert' })
  @ApiResponse({ status: 200, description: 'Risk alert updated' })
  async updateAlert(@Request() req: any, @Param('id') id: string, @Body() dto: UpdateRiskAlertDto) {
    return this.riskService.updateAlert(this.getActor(req), id, dto);
  }

  @Put('alerts/:id/acknowledge')
  @ApiOperation({ summary: 'Acknowledge a risk alert' })
  @ApiResponse({ status: 200, description: 'Alert acknowledged' })
  async acknowledgeAlert(@Request() req: any, @Param('id') id: string) {
    return this.riskService.updateAlert(this.getActor(req), id, {
      status: 'acknowledged',
      acknowledgedById: req.user.id,
    });
  }

  @Put('alerts/:id/resolve')
  @ApiOperation({ summary: 'Resolve a risk alert' })
  @ApiResponse({ status: 200, description: 'Alert resolved' })
  async resolveAlert(@Request() req: any, @Param('id') id: string, @Body() body: { resolutionNotes?: string }) {
    return this.riskService.updateAlert(this.getActor(req), id, {
      status: 'resolved',
      resolvedById: req.user.id,
      resolutionNotes: body.resolutionNotes,
    });
  }

  @Put('alerts/:id/escalate')
  @ApiOperation({ summary: 'Escalate a risk alert' })
  @ApiResponse({ status: 200, description: 'Alert escalated' })
  async escalateAlert(@Request() req: any, @Param('id') id: string, @Body() body: { escalatedToId: string }) {
    return this.riskService.updateAlert(this.getActor(req), id, {
      escalatedToId: body.escalatedToId,
    });
  }

  // ==================== MITIGATION PLANS ====================

  @Post('mitigation-plans')
  @ApiOperation({ summary: 'Create a new mitigation plan' })
  @ApiResponse({ status: 201, description: 'Mitigation plan created' })
  @HttpCode(HttpStatus.CREATED)
  async createMitigationPlan(@Request() req: any, @Body() dto: CreateMitigationPlanDto) {
    return this.riskService.createMitigationPlan(this.getActor(req), dto);
  }

  @Get('mitigation-plans')
  @ApiOperation({ summary: 'List mitigation plans with filters' })
  @ApiResponse({ status: 200, description: 'Mitigation plans retrieved' })
  async getMitigationPlans(@Request() req: any, @Query() filters: MitigationPlanFiltersDto) {
    return this.riskService.getMitigationPlans(req.user.organization_id, filters);
  }

  @Get('mitigation-plans/:id')
  @ApiOperation({ summary: 'Get a specific mitigation plan' })
  @ApiResponse({ status: 200, description: 'Mitigation plan retrieved' })
  async getMitigationPlan(@Request() req: any, @Param('id') id: string) {
    const plans = await this.riskService.getMitigationPlans(req.user.organization_id, {});
    const plan = plans.items.find(p => p.id === id);
    if (!plan) throw new Error('Mitigation plan not found');
    return plan;
  }

  @Put('mitigation-plans/:id')
  @ApiOperation({ summary: 'Update a mitigation plan' })
  @ApiResponse({ status: 200, description: 'Mitigation plan updated' })
  async updateMitigationPlan(@Request() req: any, @Param('id') id: string, @Body() dto: UpdateMitigationPlanDto) {
    return this.riskService.updateMitigationPlan(this.getActor(req), id, dto);
  }

  // ==================== WATCHLISTS ====================

  @Post('watchlists')
  @ApiOperation({ summary: 'Create a new supplier watchlist' })
  @ApiResponse({ status: 201, description: 'Watchlist created' })
  @HttpCode(HttpStatus.CREATED)
  async createWatchlist(@Request() req: any, @Body() dto: CreateWatchlistDto) {
    return this.riskService.createWatchlist(this.getActor(req), dto);
  }

  @Get('watchlists')
  @ApiOperation({ summary: 'List watchlists with filters' })
  @ApiResponse({ status: 200, description: 'Watchlists retrieved' })
  async getWatchlists(@Request() req: any, @Query() filters: WatchlistFiltersDto) {
    return this.riskService.getWatchlists(req.user.organization_id, filters);
  }

  @Get('watchlists/:id')
  @ApiOperation({ summary: 'Get a specific watchlist' })
  @ApiResponse({ status: 200, description: 'Watchlist retrieved' })
  async getWatchlist(@Request() req: any, @Param('id') id: string) {
    const watchlists = await this.riskService.getWatchlists(req.user.organization_id, {});
    const watchlist = watchlists.items.find(w => w.id === id);
    if (!watchlist) throw new Error('Watchlist not found');
    return watchlist;
  }

  @Put('watchlists/:id')
  @ApiOperation({ summary: 'Update a watchlist' })
  @ApiResponse({ status: 200, description: 'Watchlist updated' })
  async updateWatchlist(@Request() req: any, @Param('id') id: string, @Body() dto: UpdateWatchlistDto) {
    // Implementation would update watchlist
    return this.riskService.getWatchlists(req.user.organization_id, {});
  }

  @Post('watchlists/:id/evaluate')
  @ApiOperation({ summary: 'Manually evaluate a watchlist' })
  @ApiResponse({ status: 200, description: 'Watchlist evaluated' })
  async evaluateWatchlist(@Request() req: any, @Param('id') id: string) {
    return this.riskService.evaluateWatchlist(req.user.organization_id, id);
  }

  // ==================== ASSESSMENT HISTORY ====================

  @Get('assessment-history')
  @ApiOperation({ summary: 'Get risk assessment history' })
  @ApiResponse({ status: 200, description: 'Assessment history retrieved' })
  async getAssessmentHistory(@Request() req: any, @Query() filters: RiskAssessmentFiltersDto) {
    return this.riskService.getAssessmentHistory(req.user.organization_id, filters);
  }

  // ==================== PEER BENCHMARKING ====================

  @Get('benchmarks')
  @ApiOperation({ summary: 'Get peer benchmarking data' })
  @ApiResponse({ status: 200, description: 'Benchmarking data retrieved' })
  async getPeerBenchmarks(@Request() req: any, @Query() filters: PeerBenchmarkingFiltersDto) {
    return this.riskService.getPeerBenchmarks(req.user.organization_id, filters);
  }

  @Post('benchmarks/update')
  @ApiOperation({ summary: 'Trigger peer benchmark update' })
  @ApiResponse({ status: 200, description: 'Benchmark update initiated' })
  async updateBenchmarks(@Request() req: any) {
    await this.riskService.updatePeerBenchmarks(req.user.organization_id);
    return { success: true, message: 'Peer benchmark update initiated' };
  }

  // ==================== ANALYTICS & HEATMAP ====================

  @Get('heatmap')
  @ApiOperation({ summary: 'Get risk heatmap for portfolio' })
  @ApiResponse({ status: 200, description: 'Risk heatmap retrieved' })
  async getRiskHeatmap(@Request() req: any, @Query() query: RiskHeatmapDto) {
    return this.riskService.getRiskHeatmap(req.user.organization_id, query.dimension);
  }

  @Get('portfolio-summary')
  @ApiOperation({ summary: 'Get portfolio risk summary' })
  @ApiResponse({ status: 200, description: 'Portfolio summary retrieved' })
  async getPortfolioSummary(@Request() req: any) {
    return this.riskService.getPortfolioRiskSummary(req.user.organization_id);
  }

  @Post('report')
  @ApiOperation({ summary: 'Generate comprehensive risk report for a supplier' })
  @ApiResponse({ status: 200, description: 'Risk report generated' })
  async generateRiskReport(@Request() req: any, @Body() dto: GenerateRiskReportDto) {
    return this.riskService.generateRiskReport(req.user.organization_id, {
      supplier_id: dto.supplierId,
      fromDate: dto.fromDate,
      toDate: dto.toDate,
      dimensions: dto.dimensions,
      includeSignals: dto.includeSignals,
      includeMitigationPlans: dto.includeMitigationPlans,
      includeBenchmarking: dto.includeBenchmarking,
    });
  }
}