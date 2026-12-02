import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { ProcurementIntelligenceService } from './procurement-intelligence.service';
import {
  IntelligenceType,
  InsightPriority,
  InsightStatus,
} from './entities/procurement-intelligence.entity';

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
  Role.APPROVER,
];

const ADMIN_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
];

@Controller('api/v1/private/procurement-intelligence')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class ProcurementIntelligenceController {
  constructor(private readonly svc: ProcurementIntelligenceService) {}

  // ============================================================
  // INSIGHTS
  // ============================================================

  @Post('insights')
  @Roles(...WRITE_ROLES)
  createInsight(@Req() req: any, @Body() body: any) {
    return this.svc.createInsight(req.user.organization_id, req.user.id, body);
  }

  @Post('insights/generate')
  @Roles(...WRITE_ROLES)
  generateInsight(@Req() req: any, @Body() body: { type: IntelligenceType; parameters?: Record<string, any> }) {
    return this.svc.generateInsight(req.user.organization_id, req.user.id, body.type, body.parameters || {});
  }

  @Get('insights')
  @Roles(...READ_ROLES)
  listInsights(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('type') type?: string,
    @Query('priority') priority?: string,
    @Query('search') search?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('sortBy') sortBy?: 'title' | 'created_at' | 'updated_at' | 'priority',
    @Query('sortOrder') sortOrder?: 'ASC' | 'DESC',
  ) {
    return this.svc.getInsights(req.user.organization_id, req.user.id, {
      status: (status || 'all') as InsightStatus | 'all',
      type: type as IntelligenceType,
      priority: priority as InsightPriority,
      search,
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 20,
      sortBy,
      sortOrder,
    });
  }

  @Get('insights/:id')
  @Roles(...READ_ROLES)
  getInsight(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.svc.getInsightById(req.user.organization_id, id, req.user.id);
  }

  @Patch('insights/:id')
  @Roles(...WRITE_ROLES)
  updateInsight(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.svc.updateInsight(req.user.organization_id, id, req.user.id, body);
  }

  @Post('insights/:id/review')
  @Roles(...WRITE_ROLES)
  reviewInsight(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { action: 'approve' | 'reject' | 'request_changes'; comments?: string },
  ) {
    return this.svc.reviewInsight(req.user.organization_id, id, req.user.id, body.action, body.comments);
  }

  @Post('insights/:id/implement')
  @Roles(...WRITE_ROLES)
  implementInsight(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.svc.implementInsight(req.user.organization_id, id, req.user.id, body);
  }

  @Delete('insights/:id')
  @Roles(...ADMIN_ROLES)
  deleteInsight(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.svc.deleteInsight(req.user.organization_id, id, req.user.id);
  }

  // ============================================================
  // ANALYSES
  // ============================================================

  @Post('analyses/spend')
  @Roles(...WRITE_ROLES)
  runSpendAnalysis(@Req() req: any, @Body() body: any) {
    return this.svc.runSpendAnalysis(req.user.organization_id, req.user.id, body);
  }

  @Post('analyses/supplier-performance')
  @Roles(...WRITE_ROLES)
  runSupplierPerformanceAnalysis(@Req() req: any, @Body() body: any) {
    return this.svc.runSupplierPerformanceAnalysis(req.user.organization_id, req.user.id, body);
  }

  @Post('analyses/demand-forecasting')
  @Roles(...WRITE_ROLES)
  runDemandForecasting(@Req() req: any, @Body() body: any) {
    return this.svc.runDemandForecasting(req.user.organization_id, req.user.id, body);
  }

  @Post('analyses/price-optimization')
  @Roles(...WRITE_ROLES)
  runPriceOptimization(@Req() req: any, @Body() body: any) {
    return this.svc.runPriceOptimization(req.user.organization_id, req.user.id, body);
  }

  @Post('analyses/risk-assessment')
  @Roles(...WRITE_ROLES)
  runRiskAssessment(@Req() req: any, @Body() body: any) {
    return this.svc.runRiskAssessment(req.user.organization_id, req.user.id, body);
  }

  @Post('analyses/maverick-spend')
  @Roles(...WRITE_ROLES)
  runMaverickSpendDetection(@Req() req: any, @Body() body: any) {
    return this.svc.runMaverickSpendDetection(req.user.organization_id, req.user.id, body);
  }

  @Post('analyses/tail-spend')
  @Roles(...WRITE_ROLES)
  runTailSpendAnalysis(@Req() req: any, @Body() body: any) {
    return this.svc.runTailSpendAnalysis(req.user.organization_id, req.user.id, body);
  }

  @Post('analyses/supplier-consolidation')
  @Roles(...WRITE_ROLES)
  runSupplierConsolidationAnalysis(@Req() req: any, @Body() body: any) {
    return this.svc.runSupplierConsolidationAnalysis(req.user.organization_id, req.user.id, body);
  }

  @Post('analyses/sustainability')
  @Roles(...WRITE_ROLES)
  runSustainabilityScoring(@Req() req: any, @Body() body: any) {
    return this.svc.runSustainabilityScoring(req.user.organization_id, req.user.id, body);
  }

  @Post('analyses/benchmarking')
  @Roles(...WRITE_ROLES)
  runBenchmarking(@Req() req: any, @Body() body: any) {
    return this.svc.runBenchmarking(req.user.organization_id, req.user.id, body);
  }

  // ============================================================
  // DASHBOARDS
  // ============================================================

  @Post('dashboards')
  @Roles(...WRITE_ROLES)
  createDashboard(@Req() req: any, @Body() body: any) {
    return this.svc.createDashboard(req.user.organization_id, req.user.id, body);
  }

  @Get('dashboards')
  @Roles(...READ_ROLES)
  getDashboards(@Req() req: any) {
    return this.svc.getDashboards(req.user.organization_id, req.user.id);
  }

  // ============================================================
  // REPORTS
  // ============================================================

  @Post('reports')
  @Roles(...WRITE_ROLES)
  createReport(@Req() req: any, @Body() body: any) {
    return this.svc.createReport(req.user.organization_id, req.user.id, body);
  }

  @Get('reports')
  @Roles(...READ_ROLES)
  getReports(@Req() req: any) {
    return this.svc.getReports(req.user.organization_id, req.user.id);
  }

  @Post('reports/:id/generate')
  @Roles(...READ_ROLES)
  generateReport(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.svc.generateReport(req.user.organization_id, id, req.user.id);
  }

  // ============================================================
  // ALERTS
  // ============================================================

  @Get('alerts')
  @Roles(...READ_ROLES)
  getAlerts(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('severity') severity?: string,
    @Query('limit') limit?: string,
  ) {
    return this.svc.getAlerts(req.user.organization_id, req.user.id, {
      status,
      severity,
      limit: limit ? Number(limit) : 50,
    });
  }

  @Post('alerts/:id/acknowledge')
  @Roles(...WRITE_ROLES)
  acknowledgeAlert(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.svc.acknowledgeAlert(req.user.organization_id, id, req.user.id);
  }

  // ============================================================
  // BENCHMARKS
  // ============================================================

  @Get('benchmarks')
  @Roles(...READ_ROLES)
  getBenchmarks(@Req() req: any, @Query('category') category?: string) {
    return this.svc.getBenchmarks(req.user.organization_id, req.user.id, category);
  }

  @Put('benchmarks')
  @Roles(...ADMIN_ROLES)
  updateBenchmarks(@Req() req: any, @Body() body: any) {
    return this.svc.updateBenchmarks(req.user.organization_id, req.user.id, body?.benchmarks || []);
  }

  // ============================================================
  // MARKET / SUPPLIER / CATEGORY INTELLIGENCE
  // ============================================================

  @Get('market-intelligence')
  @Roles(...READ_ROLES)
  getMarketIntelligence(
    @Req() req: any,
    @Query('category') category?: string,
    @Query('region') region?: string,
  ) {
    return this.svc.getMarketIntelligence(req.user.organization_id, req.user.id, category, region);
  }

  @Post('market-intelligence/refresh')
  @Roles(...ADMIN_ROLES)
  refreshMarketIntelligence(@Req() req: any) {
    return this.svc.refreshMarketIntelligence(req.user.organization_id, req.user.id);
  }

  @Get('supplier-intelligence')
  @Roles(...READ_ROLES)
  getSupplierIntelligence(@Req() req: any, @Query('supplierId') supplierId?: string) {
    return this.svc.getSupplierIntelligence(req.user.organization_id, req.user.id, supplierId);
  }

  @Post('supplier-intelligence/refresh')
  @Roles(...ADMIN_ROLES)
  refreshSupplierIntelligence(@Req() req: any, @Query('supplierId') supplierId?: string) {
    return this.svc.refreshSupplierIntelligence(req.user.organization_id, req.user.id, supplierId);
  }

  @Get('category-intelligence')
  @Roles(...READ_ROLES)
  getCategoryIntelligence(@Req() req: any, @Query('categoryId') categoryId?: string) {
    return this.svc.getCategoryIntelligence(req.user.organization_id, req.user.id, categoryId);
  }

  @Post('category-intelligence/refresh')
  @Roles(...ADMIN_ROLES)
  refreshCategoryIntelligence(@Req() req: any, @Query('categoryId') categoryId?: string) {
    return this.svc.refreshCategoryIntelligence(req.user.organization_id, req.user.id, categoryId);
  }
}
