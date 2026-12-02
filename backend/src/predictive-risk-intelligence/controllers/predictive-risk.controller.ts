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

import { PredictiveRiskIntelligenceService } from '../services/predictive-risk.service';
import { PredictiveRiskAssessment, RiskCategory, RiskSeverity, RiskStatus, PredictionHorizon } from '../entities/predictive-risk.entity';
import { PredictiveRiskAlert } from '../entities/predictive-risk.entity';
import { PredictiveRiskModel } from '../entities/predictive-risk.entity';
import { PredictiveRiskScenario } from '../entities/predictive-risk.entity';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../../guards/org-scope.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { User } from '../../iam/entities/user.entity';

@ApiTags('Predictive Risk Intelligence')
@ApiBearerAuth()
@Controller(['api/v1/private/predictive-risk/intelligence', 'api/v1/private/predictive-risk', 'predictive-risk'])
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class PredictiveRiskIntelligenceController {
  constructor(private readonly service: PredictiveRiskIntelligenceService) {}

  // Risk Assessments
  @Post('suppliers/:supplierId/assess')
  @Roles('admin', 'risk_manager', 'procurement_director', 'supplier_manager', 'category_manager')
  @ApiOperation({ summary: 'Run predictive risk assessment for supplier' })
  @ApiResponse({ status: 201, type: [PredictiveRiskAssessment] })
  async assessSupplier(
    @Param('supplierId') supplierId: string,
    @CurrentUser() user: User,
  ): Promise<PredictiveRiskAssessment[]> {
    return this.service.assessSupplierRisk(supplierId, user.organizationId, user.id);
  }

  @Post('portfolio/assess')
  @Roles('admin', 'risk_manager', 'procurement_director', 'cfo', 'ceo')
  @ApiOperation({ summary: 'Run portfolio-level risk assessment' })
  @ApiResponse({ status: 201, type: PredictiveRiskAssessment })
  async assessPortfolio(@CurrentUser() user: User): Promise<PredictiveRiskAssessment> {
    return this.service.assessPortfolioRisk(user.organizationId, user.id);
  }

  @Get('assessments')
  @Roles('admin', 'risk_manager', 'procurement_director', 'supplier_manager', 'category_manager', 'compliance_officer')
  @ApiOperation({ summary: 'List risk assessments' })
  @ApiResponse({ status: 200, type: [PredictiveRiskAssessment] })
  async listAssessments(
    @CurrentUser() user: User,
    @Query('entityType') entityType?: string,
    @Query('entityId') entityId?: string,
    @Query('supplierId') supplierId?: string,
    @Query('riskCategory') riskCategory?: RiskCategory,
    @Query('severity') severity?: RiskSeverity,
    @Query('status') status?: RiskStatus,
    @Query('predictionHorizon') predictionHorizon?: PredictionHorizon,
    @Query('offset') offset?: number,
    @Query('limit') limit?: number,
  ): Promise<PredictiveRiskAssessment[]> {
    return this.service.listAssessments({
      organizationId: user.organizationId,
      entityType,
      entityId,
      supplierId,
      riskCategory,
      severity,
      status,
      predictionHorizon,
      offset,
      limit,
    });
  }

  @Post('assessments')
  @Roles('admin', 'risk_manager', 'procurement_director', 'supplier_manager', 'category_manager')
  @ApiOperation({ summary: 'Create/trigger a predictive risk assessment' })
  @ApiResponse({ status: 201 })
  async createAssessment(
    @Body() body: { supplierId?: string; entity_id?: string; entityId?: string },
    @CurrentUser() user: User,
  ): Promise<PredictiveRiskAssessment | PredictiveRiskAssessment[]> {
    const targetId = body?.supplierId || body?.entity_id || body?.entityId;
    if (targetId) {
      return this.service.assessSupplierRisk(targetId, user.organizationId, user.id);
    }
    return this.service.assessPortfolioRisk(user.organizationId, user.id);
  }

  @Get('assessments/:id')
  @Roles('admin', 'risk_manager', 'procurement_director', 'supplier_manager', 'category_manager', 'compliance_officer')
  @ApiOperation({ summary: 'Get risk assessment by ID' })
  @ApiResponse({ status: 200, type: PredictiveRiskAssessment })
  async getAssessment(@Param('id') id: string): Promise<PredictiveRiskAssessment> {
    return this.service.getAssessment(id);
  }

  @Get('suppliers/:supplierId/assessments')
  @Roles('admin', 'risk_manager', 'procurement_director', 'supplier_manager', 'category_manager')
  @ApiOperation({ summary: 'Get risk assessments for a supplier' })
  @ApiResponse({ status: 200, type: [PredictiveRiskAssessment] })
  async getSupplierAssessments(
    @Param('supplierId') supplierId: string,
    @CurrentUser() user: User,
  ): Promise<PredictiveRiskAssessment[]> {
    return this.service.listAssessments({ organizationId: user.organizationId, supplierId });
  }

  // Alerts
  @Get('alerts')
  @Roles('admin', 'risk_manager', 'procurement_director', 'supplier_manager', 'category_manager', 'operations_manager')
  @ApiOperation({ summary: 'List risk alerts' })
  @ApiResponse({ status: 200, type: [PredictiveRiskAlert] })
  async listAlerts(
    @CurrentUser() user: User,
    @Query('assessmentId') assessmentId?: string,
    @Query('severity') severity?: RiskSeverity,
    @Query('status') status?: string,
    @Query('offset') offset?: number,
    @Query('limit') limit?: number,
  ): Promise<PredictiveRiskAlert[]> {
    return this.service.getAlerts({
      organizationId: user.organizationId,
      assessmentId,
      severity,
      status,
      offset,
      limit,
    });
  }

  @Get('alerts/:id')
  @Roles('admin', 'risk_manager', 'procurement_director', 'supplier_manager', 'category_manager', 'operations_manager')
  @ApiOperation({ summary: 'Get alert by ID' })
  @ApiResponse({ status: 200, type: PredictiveRiskAlert })
  async getAlert(@Param('id') id: string): Promise<PredictiveRiskAlert> {
    return this.service.alertRepository.findOne({ 
      where: { id },
      relations: ['organization', 'assessment', 'assignedTo', 'acknowledgedBy'],
    });
  }

  @Post('alerts/:id/acknowledge')
  @Roles('admin', 'risk_manager', 'procurement_director', 'supplier_manager', 'category_manager', 'operations_manager')
  @ApiOperation({ summary: 'Acknowledge risk alert' })
  @ApiResponse({ status: 200, type: PredictiveRiskAlert })
  async acknowledgeAlert(
    @Param('id') id: string,
    @CurrentUser() user: User,
  ): Promise<PredictiveRiskAlert> {
    return this.service.acknowledgeAlert(id, user.id);
  }

  @Put('alerts/:id/status')
  @Roles('admin', 'risk_manager', 'procurement_director')
  @ApiOperation({ summary: 'Update alert status' })
  @ApiResponse({ status: 200, type: PredictiveRiskAlert })
  async updateAlertStatus(
    @Param('id') id: string,
    @Body() body: { status: string },
  ): Promise<PredictiveRiskAlert> {
    const alert = await this.service.alertRepository.findOne({ where: { id } });
    if (!alert) throw new Error('Alert not found');
    alert.status = body.status as any;
    alert.timeline.push({
      timestamp: new Date(),
      event: 'status_changed',
      actor: 'user',
      actorType: 'user',
      details: { newStatus: body.status },
    });
    if (body.status === 'resolved') alert.resolvedAt = new Date();
    return this.service.alertRepository.save(alert);
  }

  // Models
  @Get('models')
  @Roles('admin', 'risk_manager', 'data_scientist', 'procurement_director')
  @ApiOperation({ summary: 'List risk models' })
  @ApiResponse({ status: 200, type: [PredictiveRiskModel] })
  async listModels(@CurrentUser() user: User): Promise<PredictiveRiskModel[]> {
    return this.service.getModels(user.organizationId);
  }

  @Get('models/:id')
  @Roles('admin', 'risk_manager', 'data_scientist', 'procurement_director')
  @ApiOperation({ summary: 'Get risk model by ID' })
  @ApiResponse({ status: 200, type: PredictiveRiskModel })
  async getModel(@Param('id') id: string): Promise<PredictiveRiskModel> {
    return this.service.modelRepository.findOne({ 
      where: { id },
      relations: ['organization', 'createdBy'],
    });
  }

  // Scenarios
  @Post('scenarios/stress-test')
  @Roles('admin', 'risk_manager', 'procurement_director', 'strategy_lead')
  @ApiOperation({ summary: 'Run stress test scenario' })
  @ApiResponse({ status: 201, type: PredictiveRiskScenario })
  async runStressTest(
    @Body() body: { name: string; description?: string; parameters: any },
    @CurrentUser() user: User,
  ): Promise<PredictiveRiskScenario> {
    return this.service.runStressTest(user.organizationId, body.parameters, user.id);
  }

  @Get('scenarios')
  @Roles('admin', 'risk_manager', 'procurement_director', 'strategy_lead')
  @ApiOperation({ summary: 'List risk scenarios' })
  @ApiResponse({ status: 200, type: [PredictiveRiskScenario] })
  async listScenarios(@CurrentUser() user: User): Promise<PredictiveRiskScenario[]> {
    return this.service.getScenarios(user.organizationId);
  }

  @Get('simulations')
  @Roles('admin', 'risk_manager', 'procurement_director', 'strategy_lead')
  @ApiOperation({ summary: 'List risk simulations' })
  @ApiResponse({ status: 200, type: [PredictiveRiskScenario] })
  async listSimulations(@CurrentUser() user: User): Promise<PredictiveRiskScenario[]> {
    return this.service.getScenarios(user.organizationId);
  }

  @Post('simulations')
  @Roles('admin', 'risk_manager', 'procurement_director', 'strategy_lead')
  @ApiOperation({ summary: 'Run risk simulation' })
  @ApiResponse({ status: 201, type: PredictiveRiskScenario })
  async runSimulation(
    @Body() body: { name?: string; description?: string; simulation_type?: string; parameters?: any },
    @CurrentUser() user: User,
  ): Promise<PredictiveRiskScenario> {
    return this.service.runStressTest(
      user.organizationId,
      { ...(body?.parameters || {}), name: body?.name, simulation_type: body?.simulation_type },
      user.id,
    );
  }

  @Get('scenarios/:id')
  @Roles('admin', 'risk_manager', 'procurement_director', 'strategy_lead')
  @ApiOperation({ summary: 'Get scenario by ID' })
  @ApiResponse({ status: 200, type: PredictiveRiskScenario })
  async getScenario(@Param('id') id: string): Promise<PredictiveRiskScenario> {
    return this.service.scenarioRepository.findOne({ 
      where: { id },
      relations: ['organization', 'createdBy'],
    });
  }

  // Analytics
  @Get('analytics/aggregate-score')
  @Roles('admin', 'risk_manager', 'procurement_director', 'cfo', 'ceo')
  @ApiOperation({ summary: 'Get aggregate risk score for organization' })
  @ApiResponse({ status: 200 })
  async getAggregateRiskScore(@CurrentUser() user: User): Promise<any> {
    return this.service.getAggregateRiskScore(user.organizationId);
  }

  @Get('analytics/supply-chain-risk-index')
  @Roles('admin', 'risk_manager', 'procurement_director', 'cfo', 'ceo')
  @ApiOperation({ summary: 'Get supply chain risk index' })
  @ApiResponse({ status: 200 })
  async getSupplyChainRiskIndex(@CurrentUser() user: User): Promise<number> {
    return this.service.getSupplyChainRiskIndex(user.organizationId);
  }

  @Get('analytics/risk-heatmap')
  @Roles('admin', 'risk_manager', 'procurement_director', 'supplier_manager', 'category_manager')
  @ApiOperation({ summary: 'Get supplier risk heatmap' })
  @ApiResponse({ status: 200 })
  async getRiskHeatmap(@CurrentUser() user: User): Promise<any> {
    return this.service.getRiskHeatmap(user.organizationId);
  }

  @Get(['analytics/dashboard', 'dashboard'])
  @Roles('admin', 'risk_manager', 'procurement_director', 'cfo', 'ceo')
  @ApiOperation({ summary: 'Get risk intelligence dashboard' })
  @ApiResponse({ status: 200 })
  async getDashboard(@CurrentUser() user: User): Promise<any> {
    const [aggregate, heatmap, alerts] = await Promise.all([
      this.service.getAggregateRiskScore(user.organizationId),
      this.service.getRiskHeatmap(user.organizationId),
      this.service.getAlerts({ organizationId: user.organizationId, status: 'open', limit: 10 }),
    ]);

    return {
      aggregateRiskScore: aggregate.overallScore,
      riskDistribution: aggregate.byCategory,
      criticalRisks: aggregate.criticalCount,
      highRisks: aggregate.highCount,
      topRiskSuppliers: heatmap
        .filter((h: any) => h.severity === RiskSeverity.CRITICAL || h.severity === RiskSeverity.HIGH)
        .slice(0, 10),
      recentAlerts: alerts,
      supplyChainRiskIndex: await this.service.getSupplyChainRiskIndex(user.organizationId),
    };
  }

  // Quick Actions
  @Post('quick-assess/financial-distress/:supplierId')
  @Roles('admin', 'risk_manager', 'procurement_director', 'finance_controller')
  @ApiOperation({ summary: 'Quick financial distress assessment' })
  @ApiResponse({ status: 200 })
  async quickFinancialDistress(@Param('supplierId') supplierId: string, @CurrentUser() user: User): Promise<any> {
    return this.service.assessSupplierRisk(supplierId, user.organizationId, user.id);
  }

  @Post('quick-assess/operational-disruption/:supplierId')
  @Roles('admin', 'risk_manager', 'procurement_director', 'operations_manager')
  @ApiOperation({ summary: 'Quick operational disruption assessment' })
  @ApiResponse({ status: 200 })
  async quickOperationalDisruption(@Param('supplierId') supplierId: string, @CurrentUser() user: User): Promise<any> {
    return this.service.assessSupplierRisk(supplierId, user.organizationId, user.id);
  }

  @Post('quick-assess/geopolitical/:supplierId')
  @Roles('admin', 'risk_manager', 'procurement_director', 'strategy_lead')
  @ApiOperation({ summary: 'Quick geopolitical risk assessment' })
  @ApiResponse({ status: 200 })
  async quickGeopolitical(@Param('supplierId') supplierId: string, @CurrentUser() user: User): Promise<any> {
    return this.service.assessSupplierRisk(supplierId, user.organizationId, user.id);
  }

  @Post('quick-assess/cyber/:supplierId')
  @Roles('admin', 'risk_manager', 'security_officer', 'procurement_director')
  @ApiOperation({ summary: 'Quick cyber risk assessment' })
  @ApiResponse({ status: 200 })
  async quickCyber(@Param('supplierId') supplierId: string, @CurrentUser() user: User): Promise<any> {
    return this.service.assessSupplierRisk(supplierId, user.organizationId, user.id);
  }
}