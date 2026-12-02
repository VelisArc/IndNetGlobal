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
import { ApiTags, ApiOperation, ApiResponse, ApiQuery, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { User } from '../iam/entities/user.entity';

import { AiProcurementIntelligenceService } from './ai-procurement-intelligence.service';
import {
  SpendAnalysis,
  SpendAnalysisStatus,
  SpendAnalysisType,
  SupplierRecommendation,
  CategoryStrategy,
  SavingsOpportunity,
  ProcurementBenchmark,
  ContractAnalysis,
  DemandSignal,
  SpendForecast,
  SupplierRiskScore,
  PriceOptimization,
  NegotiationStrategy,
  ProcurementInsight,
  InsightStatus,
  MarketIntelligence,
  CategoryTaxonomy,
} from './entities';

@ApiTags('AI Procurement Intelligence')
@ApiBearerAuth()
@Controller(['api/v1/private/ai-procurement-intelligence', 'private/ai-procurement-intelligence'])
@UseGuards(JwtAuthGuard, RolesGuard)
export class AiProcurementIntelligenceController {
  constructor(private readonly service: AiProcurementIntelligenceService) {}

  // ==================== SPEND ANALYSIS ====================

  @Post('spend-analysis')
  @Roles('procurement_admin', 'procurement_manager', 'analytics_user')
  @ApiOperation({ summary: 'Run spend analysis' })
  @ApiResponse({ status: 201, type: SpendAnalysis })
  async runSpendAnalysis(
    @CurrentUser() user: User,
    @Body() data: {
      analysisType: SpendAnalysisType;
      periodStart: Date;
      periodEnd: Date;
      configuration?: Record<string, any>;
    },
  ): Promise<SpendAnalysis> {
    return this.service.runSpendAnalysis(user.organizationId, user.id, data);
  }

  @Get('spend-analysis')
  @Roles('procurement_admin', 'procurement_manager', 'procurement_user', 'analytics_user', 'finance_user')
  @ApiOperation({ summary: 'Get spend analyses' })
  @ApiQuery({ name: 'status', required: false, enum: SpendAnalysisStatus })
  @ApiQuery({ name: 'type', required: false, enum: SpendAnalysisType })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async getSpendAnalyses(
    @CurrentUser() user: User,
    @Query('status') status?: SpendAnalysisStatus,
    @Query('type') type?: SpendAnalysisType,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ) {
    return this.service.getSpendAnalyses(user.organizationId, { status, type, page, limit });
  }

  @Get('spend-analysis/:id')
  @Roles('procurement_admin', 'procurement_manager', 'procurement_user', 'analytics_user', 'finance_user')
  @ApiOperation({ summary: 'Get spend analysis by ID' })
  @ApiResponse({ status: 200, type: SpendAnalysis })
  async getSpendAnalysisById(
    @CurrentUser() user: User,
    @Param('id') id: string,
  ): Promise<SpendAnalysis> {
    return this.service.getSpendAnalysisById(user.organizationId, id);
  }

  // ==================== SUPPLIER RECOMMENDATIONS ====================

  @Post('supplier-recommendations')
  @Roles('procurement_admin', 'procurement_manager', 'sourcing_user')
  @ApiOperation({ summary: 'Generate supplier recommendations' })
  @ApiResponse({ status: 201, type: [SupplierRecommendation] })
  async generateSupplierRecommendations(
    @CurrentUser() user: User,
    @Body() data: {
      categoryId?: string;
      type?: string;
      count?: number;
    },
  ): Promise<SupplierRecommendation[]> {
    return this.service.generateSupplierRecommendations(user.organizationId, user.id, data);
  }

  @Get('supplier-recommendations')
  @Roles('procurement_admin', 'procurement_manager', 'procurement_user', 'sourcing_user')
  @ApiOperation({ summary: 'Get supplier recommendations' })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'type', required: false })
  @ApiQuery({ name: 'categoryId', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async getSupplierRecommendations(
    @CurrentUser() user: User,
    @Query('status') status?: string,
    @Query('type') type?: string,
    @Query('categoryId') categoryId?: string,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ) {
    return this.service.getSupplierRecommendations(user.organizationId, { status, type, categoryId, page, limit });
  }

  @Put('supplier-recommendations/:id/status')
  @Roles('procurement_admin', 'procurement_manager', 'sourcing_user')
  @ApiOperation({ summary: 'Update supplier recommendation status' })
  @ApiResponse({ status: 200, type: SupplierRecommendation })
  async updateSupplierRecommendationStatus(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() data: { status: string; notes?: string },
  ): Promise<SupplierRecommendation> {
    return this.service.updateSupplierRecommendationStatus(user.organizationId, id, user.id, data.status, data.notes);
  }

  // ==================== CATEGORY STRATEGIES ====================

  @Post('category-strategies')
  @Roles('procurement_admin', 'procurement_manager', 'category_manager')
  @ApiOperation({ summary: 'Create category strategy' })
  @ApiResponse({ status: 201, type: CategoryStrategy })
  async createCategoryStrategy(
    @CurrentUser() user: User,
    @Body() data: Partial<CategoryStrategy>,
  ): Promise<CategoryStrategy> {
    return this.service.createCategoryStrategy(user.organizationId, user.id, data);
  }

  @Get('category-strategies')
  @Roles('procurement_admin', 'procurement_manager', 'procurement_user', 'category_manager', 'analytics_user')
  @ApiOperation({ summary: 'Get category strategies' })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'categoryId', required: false })
  async getCategoryStrategies(
    @CurrentUser() user: User,
    @Query('status') status?: string,
    @Query('categoryId') categoryId?: string,
  ): Promise<CategoryStrategy[]> {
    return this.service.getCategoryStrategies(user.organizationId, { status, categoryId });
  }

  // ==================== SAVINGS OPPORTUNITIES ====================

  @Post('savings-opportunities/identify')
  @Roles('procurement_admin', 'procurement_manager', 'analytics_user')
  @ApiOperation({ summary: 'Identify savings opportunities' })
  @ApiResponse({ status: 201, type: [SavingsOpportunity] })
  async identifySavingsOpportunities(
    @CurrentUser() user: User,
    @Body() data: { analysisId?: string },
  ): Promise<SavingsOpportunity[]> {
    return this.service.identifySavingsOpportunities(user.organizationId, user.id, data.analysisId);
  }

  @Get('savings-opportunities')
  @Roles('procurement_admin', 'procurement_manager', 'procurement_user', 'analytics_user', 'finance_user')
  @ApiOperation({ summary: 'Get savings opportunities' })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'type', required: false })
  @ApiQuery({ name: 'categoryId', required: false })
  async getSavingsOpportunities(
    @CurrentUser() user: User,
    @Query('status') status?: string,
    @Query('type') type?: string,
    @Query('categoryId') categoryId?: string,
  ): Promise<SavingsOpportunity[]> {
    return this.service.getSavingsOpportunities(user.organizationId, { status, type, categoryId });
  }

  @Get('savings-opportunities/pipeline')
  @Roles('procurement_admin', 'procurement_manager', 'analytics_user', 'finance_user')
  @ApiOperation({ summary: 'Get total savings pipeline' })
  async getTotalSavingsPipeline(@CurrentUser() user: User) {
    return this.service.getTotalSavingsPipeline(user.organizationId);
  }

  // ==================== PROCUREMENT BENCHMARKS ====================

  @Post('benchmarks/run')
  @Roles('procurement_admin', 'procurement_manager', 'analytics_user')
  @ApiOperation({ summary: 'Run procurement benchmarks' })
  @ApiResponse({ status: 201, type: [ProcurementBenchmark] })
  async runBenchmarks(@CurrentUser() user: User): Promise<ProcurementBenchmark[]> {
    return this.service.runBenchmarks(user.organizationId, user.id);
  }

  @Get('benchmarks')
  @Roles('procurement_admin', 'procurement_manager', 'procurement_user', 'analytics_user')
  @ApiOperation({ summary: 'Get procurement benchmarks' })
  @ApiQuery({ name: 'type', required: false })
  @ApiQuery({ name: 'metric', required: false })
  async getBenchmarks(
    @CurrentUser() user: User,
    @Query('type') type?: string,
    @Query('metric') metric?: string,
  ): Promise<ProcurementBenchmark[]> {
    return this.service.getBenchmarks(user.organizationId, { type, metric });
  }

  // ==================== CONTRACT INTELLIGENCE ====================

  @Post('contracts/analyze')
  @Roles('procurement_admin', 'procurement_manager', 'legal_user', 'contracts_user')
  @ApiOperation({ summary: 'Analyze contract with AI' })
  @ApiResponse({ status: 201, type: ContractAnalysis })
  async analyzeContract(
    @CurrentUser() user: User,
    @Body() data: {
      contractReference: string;
      contractName: string;
      contractType: string;
      supplierId?: string;
      documentContent: string;
    },
  ): Promise<ContractAnalysis> {
    return this.service.analyzeContract(user.organizationId, user.id, data);
  }

  @Get('contracts/analyses')
  @Roles('procurement_admin', 'procurement_manager', 'procurement_user', 'legal_user', 'contracts_user')
  @ApiOperation({ summary: 'Get contract analyses' })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'supplierId', required: false })
  async getContractAnalyses(
    @CurrentUser() user: User,
    @Query('status') status?: string,
    @Query('supplierId') supplierId?: string,
  ): Promise<ContractAnalysis[]> {
    return this.service.getContractAnalyses(user.organizationId, { status, supplierId });
  }

  // ==================== DEMAND SENSING ====================

  @Post('demand-signals/detect')
  @Roles('procurement_admin', 'procurement_manager', 'planning_user', 'analytics_user')
  @ApiOperation({ summary: 'Detect demand signals' })
  @ApiResponse({ status: 201, type: [DemandSignal] })
  async detectDemandSignals(@CurrentUser() user: User): Promise<DemandSignal[]> {
    return this.service.detectDemandSignals(user.organizationId);
  }

  @Get('demand-signals')
  @Roles('procurement_admin', 'procurement_manager', 'procurement_user', 'planning_user', 'analytics_user')
  @ApiOperation({ summary: 'Get demand signals' })
  @ApiQuery({ name: 'type', required: false })
  @ApiQuery({ name: 'productId', required: false })
  @ApiQuery({ name: 'categoryId', required: false })
  async getDemandSignals(
    @CurrentUser() user: User,
    @Query('type') type?: string,
    @Query('productId') productId?: string,
    @Query('categoryId') categoryId?: string,
  ): Promise<DemandSignal[]> {
    return this.service.getDemandSignals(user.organizationId, { type, productId, categoryId });
  }

  // ==================== SPEND FORECASTING ====================

  @Post('spend-forecasts')
  @Roles('procurement_admin', 'procurement_manager', 'planning_user', 'analytics_user', 'finance_user')
  @ApiOperation({ summary: 'Generate spend forecast' })
  @ApiResponse({ status: 201, type: SpendForecast })
  async generateSpendForecast(
    @CurrentUser() user: User,
    @Body() data: {
      categoryId?: string;
      productId?: string;
      horizon: string;
      model?: string;
    },
  ): Promise<SpendForecast> {
    return this.service.generateSpendForecast(user.organizationId, user.id, data);
  }

  @Get('spend-forecasts')
  @Roles('procurement_admin', 'procurement_manager', 'procurement_user', 'planning_user', 'analytics_user', 'finance_user')
  @ApiOperation({ summary: 'Get spend forecasts' })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'categoryId', required: false })
  async getSpendForecasts(
    @CurrentUser() user: User,
    @Query('status') status?: string,
    @Query('categoryId') categoryId?: string,
  ): Promise<SpendForecast[]> {
    return this.service.getSpendForecasts(user.organizationId, { status, categoryId });
  }

  // ==================== SUPPLIER RISK SCORING ====================

  @Post('supplier-risk/scores')
  @Roles('procurement_admin', 'procurement_manager', 'risk_user', 'analytics_user')
  @ApiOperation({ summary: 'Calculate supplier risk scores' })
  @ApiResponse({ status: 201, type: [SupplierRiskScore] })
  async calculateSupplierRiskScores(@CurrentUser() user: User): Promise<SupplierRiskScore[]> {
    return this.service.calculateSupplierRiskScores(user.organizationId);
  }

  @Get('supplier-risk/scores')
  @Roles('procurement_admin', 'procurement_manager', 'procurement_user', 'risk_user', 'analytics_user', 'finance_user')
  @ApiOperation({ summary: 'Get supplier risk scores' })
  @ApiQuery({ name: 'riskLevel', required: false })
  @ApiQuery({ name: 'supplierId', required: false })
  async getSupplierRiskScores(
    @CurrentUser() user: User,
    @Query('riskLevel') riskLevel?: string,
    @Query('supplierId') supplierId?: string,
  ): Promise<SupplierRiskScore[]> {
    return this.service.getSupplierRiskScores(user.organizationId, { riskLevel, supplierId });
  }

  // ==================== PRICE OPTIMIZATION ====================

  @Post('price-optimization/optimize')
  @Roles('procurement_admin', 'procurement_manager', 'sourcing_user', 'analytics_user')
  @ApiOperation({ summary: 'Optimize prices' })
  @ApiResponse({ status: 201, type: [PriceOptimization] })
  async optimizePrices(
    @CurrentUser() user: User,
    @Body() data: { categoryId?: string; productId?: string; supplierId?: string },
  ): Promise<PriceOptimization[]> {
    return this.service.optimizePrices(user.organizationId, user.id, data);
  }

  @Get('price-optimization')
  @Roles('procurement_admin', 'procurement_manager', 'procurement_user', 'sourcing_user', 'analytics_user', 'finance_user')
  @ApiOperation({ summary: 'Get price optimizations' })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'type', required: false })
  async getPriceOptimizations(
    @CurrentUser() user: User,
    @Query('status') status?: string,
    @Query('type') type?: string,
  ): Promise<PriceOptimization[]> {
    return this.service.getPriceOptimizations(user.organizationId, { status, type });
  }

  // ==================== NEGOTIATION ADVISOR ====================

  @Post('negotiation-strategies')
  @Roles('procurement_admin', 'procurement_manager', 'sourcing_user')
  @ApiOperation({ summary: 'Create negotiation strategy' })
  @ApiResponse({ status: 201, type: NegotiationStrategy })
  async createNegotiationStrategy(
    @CurrentUser() user: User,
    @Body() data: Partial<NegotiationStrategy>,
  ): Promise<NegotiationStrategy> {
    return this.service.createNegotiationStrategy(user.organizationId, user.id, data);
  }

  @Get('negotiation-strategies')
  @Roles('procurement_admin', 'procurement_manager', 'procurement_user', 'sourcing_user')
  @ApiOperation({ summary: 'Get negotiation strategies' })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'supplierId', required: false })
  async getNegotiationStrategies(
    @CurrentUser() user: User,
    @Query('status') status?: string,
    @Query('supplierId') supplierId?: string,
  ): Promise<NegotiationStrategy[]> {
    return this.service.getNegotiationStrategies(user.organizationId, { status, supplierId });
  }

  // ==================== INSIGHTS ====================

  @Post('insights/generate')
  @Roles('procurement_admin', 'procurement_manager', 'analytics_user')
  @ApiOperation({ summary: 'Generate AI insights' })
  @ApiResponse({ status: 201, type: [ProcurementInsight] })
  async generateInsights(@CurrentUser() user: User): Promise<ProcurementInsight[]> {
    return this.service.generateInsights(user.organizationId);
  }

  @Get('insights')
  @Roles('procurement_admin', 'procurement_manager', 'procurement_user', 'analytics_user', 'finance_user', 'executive_user')
  @ApiOperation({ summary: 'Get AI insights' })
  @ApiQuery({ name: 'type', required: false })
  @ApiQuery({ name: 'severity', required: false })
  @ApiQuery({ name: 'status', required: false })
  async getInsights(
    @CurrentUser() user: User,
    @Query('type') type?: string,
    @Query('severity') severity?: string,
    @Query('status') status?: string,
  ): Promise<ProcurementInsight[]> {
    return this.service.getInsights(user.organizationId, { type, severity, status });
  }

  @Put('insights/:id/acknowledge')
  @Roles('procurement_admin', 'procurement_manager', 'procurement_user')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Acknowledge insight' })
  @ApiResponse({ status: 200, type: ProcurementInsight })
  async acknowledgeInsight(
    @CurrentUser() user: User,
    @Param('id') id: string,
  ): Promise<ProcurementInsight> {
    return this.service.acknowledgeInsight(user.organizationId, id, user.id);
  }

  @Put('insights/:id/action')
  @Roles('procurement_admin', 'procurement_manager', 'procurement_user')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Mark insight as actioned' })
  @ApiResponse({ status: 200, type: ProcurementInsight })
  async actionInsight(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() data: { actionTaken: string },
  ): Promise<ProcurementInsight> {
    return this.service.actionInsight(user.organizationId, id, user.id, data.actionTaken);
  }

  // ==================== MARKET INTELLIGENCE ====================

  @Post('market-intelligence')
  @Roles('procurement_admin', 'procurement_manager', 'analytics_user', 'market_intelligence_user')
  @ApiOperation({ summary: 'Add market intelligence' })
  @ApiResponse({ status: 201, type: MarketIntelligence })
  async addMarketIntelligence(
    @CurrentUser() user: User,
    @Body() data: Partial<MarketIntelligence>,
  ): Promise<MarketIntelligence> {
    return this.service.addMarketIntelligence(user.organizationId, user.id, data);
  }

  @Get('market-intelligence')
  @Roles('procurement_admin', 'procurement_manager', 'procurement_user', 'analytics_user', 'market_intelligence_user')
  @ApiOperation({ summary: 'Get market intelligence' })
  @ApiQuery({ name: 'type', required: false })
  @ApiQuery({ name: 'categoryId', required: false })
  async getMarketIntelligence(
    @CurrentUser() user: User,
    @Query('type') type?: string,
    @Query('categoryId') categoryId?: string,
  ): Promise<MarketIntelligence[]> {
    return this.service.getMarketIntelligence(user.organizationId, { type, categoryId });
  }

  // ==================== CATEGORY TAXONOMY ====================

  @Post('taxonomy/import')
  @Roles('procurement_admin', 'data_admin')
  @ApiOperation({ summary: 'Import category taxonomy' })
  @ApiResponse({ status: 201, type: [CategoryTaxonomy] })
  async importTaxonomy(
    @CurrentUser() user: User,
    @Body() data: { standard: string; items: any[] },
  ): Promise<CategoryTaxonomy[]> {
    return this.service.importTaxonomy(user.organizationId, user.id, data.standard, data.items);
  }

  @Get('taxonomy')
  @Roles('procurement_admin', 'procurement_manager', 'procurement_user', 'analytics_user', 'data_admin')
  @ApiOperation({ summary: 'Get category taxonomy' })
  @ApiQuery({ name: 'standard', required: false })
  async getTaxonomy(
    @CurrentUser() user: User,
    @Query('standard') standard?: string,
  ): Promise<CategoryTaxonomy[]> {
    return this.service.getTaxonomy(user.organizationId, standard);
  }

  @Get('taxonomy/tree')
  @Roles('procurement_admin', 'procurement_manager', 'procurement_user', 'analytics_user', 'data_admin')
  @ApiOperation({ summary: 'Get category taxonomy tree' })
  async getTaxonomyTree(@CurrentUser() user: User): Promise<CategoryTaxonomy[]> {
    return this.service.getTaxonomyTree(user.organizationId);
  }

  // ==================== DASHBOARD ====================

  @Get('dashboard')
  @Roles('procurement_admin', 'procurement_manager', 'analytics_user', 'finance_user', 'executive_user')
  @ApiOperation({ summary: 'Get dashboard statistics' })
  async getDashboardStats(@CurrentUser() user: User) {
    return this.service.getDashboardStats(user.organizationId);
  }
}