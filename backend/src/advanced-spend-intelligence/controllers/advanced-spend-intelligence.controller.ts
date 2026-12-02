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

import { AdvancedSpendIntelligenceService } from '../services/advanced-spend-intelligence.service';
import { SpendIntelligenceAnalysis, SpendAnalysisType } from '../entities/spend-intelligence.entity';
import { SpendIntelligenceInsight, SpendInsightType, InsightStatus } from '../entities/spend-intelligence.entity';
import { SpendIntelligenceModel } from '../entities/spend-intelligence.entity';
import { SpendIntelligencePrediction } from '../entities/spend-intelligence.entity';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../../guards/org-scope.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { User } from '../../iam/entities/user.entity';

@ApiTags('Advanced Spend Intelligence')
@ApiBearerAuth()
@Controller(['api/v1/private/advanced-spend-intelligence', 'advanced-spend-intelligence'])
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class AdvancedSpendIntelligenceController {
  constructor(private readonly service: AdvancedSpendIntelligenceService) {}

  // Analysis Management
  @Post('analyses')
  @Roles('admin', 'spend_analyst', 'procurement_director', 'finance_controller')
  @ApiOperation({ summary: 'Run a new spend analysis' })
  @ApiResponse({ status: 201, type: SpendIntelligenceAnalysis })
  async runAnalysis(
    @Body() body: {
      analysisType: SpendAnalysisType;
      periodStart: string;
      periodEnd: string;
      filters?: Record<string, any>;
    },
    @CurrentUser() user: User,
  ): Promise<SpendIntelligenceAnalysis> {
    return this.service.runSpendAnalysis(
      user.organizationId,
      body.analysisType,
      new Date(body.periodStart),
      new Date(body.periodEnd),
      body.filters || {},
      user.id,
    );
  }

  @Get('analyses')
  @Roles('admin', 'spend_analyst', 'procurement_director', 'finance_controller', 'category_manager')
  @ApiOperation({ summary: 'List spend analyses' })
  @ApiResponse({ status: 200, type: [SpendIntelligenceAnalysis] })
  async listAnalyses(
    @CurrentUser() user: User,
    @Query('analysisType') analysisType?: SpendAnalysisType,
    @Query('periodStart') periodStart?: string,
    @Query('periodEnd') periodEnd?: string,
    @Query('offset') offset?: number,
    @Query('limit') limit?: number,
  ): Promise<SpendIntelligenceAnalysis[]> {
    return this.service.listAnalyses(user.organizationId, {
      analysisType,
      periodStart: periodStart ? new Date(periodStart) : undefined,
      periodEnd: periodEnd ? new Date(periodEnd) : undefined,
      offset,
      limit,
    });
  }

  @Get('analyses/:id')
  @Roles('admin', 'spend_analyst', 'procurement_director', 'finance_controller', 'category_manager')
  @ApiOperation({ summary: 'Get spend analysis by ID' })
  @ApiResponse({ status: 200, type: SpendIntelligenceAnalysis })
  async getAnalysis(@Param('id') id: string): Promise<SpendIntelligenceAnalysis> {
    return this.service.getAnalysis(id);
  }

  @Get('analyses/:id/insights')
  @Roles('admin', 'spend_analyst', 'procurement_director', 'finance_controller', 'category_manager')
  @ApiOperation({ summary: 'Get insights from a specific analysis' })
  @ApiResponse({ status: 200 })
  async getAnalysisInsights(@Param('id') id: string): Promise<any> {
    const analysis = await this.service.getAnalysis(id);
    return { analysis, insights: analysis.insights };
  }

  // Insight Management
  @Get('insights')
  @Roles('admin', 'spend_analyst', 'procurement_director', 'finance_controller', 'category_manager', 'procurement_manager')
  @ApiOperation({ summary: 'List spend insights with filters' })
  @ApiResponse({ status: 200, type: [SpendIntelligenceInsight] })
  async listInsights(
    @CurrentUser() user: User,
    @Query('status') status?: InsightStatus,
    @Query('type') type?: SpendInsightType,
    @Query('priority') priority?: string,
    @Query('assignedToId') assignedToId?: string,
    @Query('analysisId') analysisId?: string,
    @Query('offset') offset?: number,
    @Query('limit') limit?: number,
  ): Promise<SpendIntelligenceInsight[]> {
    return this.service.getInsights({
      organizationId: user.organizationId,
      status,
      type,
      priority,
      assignedToId,
      analysisId,
      offset,
      limit,
    });
  }

  @Get('insights/:id')
  @Roles('admin', 'spend_analyst', 'procurement_director', 'finance_controller', 'category_manager', 'procurement_manager')
  @ApiOperation({ summary: 'Get insight by ID' })
  @ApiResponse({ status: 200, type: SpendIntelligenceInsight })
  async getInsight(@Param('id') id: string): Promise<SpendIntelligenceInsight> {
    return this.service.getInsight(id);
  }

  @Put('insights/:id/status')
  @Roles('admin', 'spend_analyst', 'procurement_director', 'category_manager', 'procurement_manager')
  @ApiOperation({ summary: 'Update insight status' })
  @ApiResponse({ status: 200, type: SpendIntelligenceInsight })
  async updateInsightStatus(
    @Param('id') id: string,
    @Body() body: { status: InsightStatus; notes?: string },
    @CurrentUser() user: User,
  ): Promise<SpendIntelligenceInsight> {
    return this.service.updateInsightStatus(id, body.status, user.id, body.notes);
  }

  @Post('insights/:id/assign')
  @Roles('admin', 'procurement_director', 'spend_analyst')
  @ApiOperation({ summary: 'Assign insight to user' })
  @ApiResponse({ status: 200, type: SpendIntelligenceInsight })
  async assignInsight(
    @Param('id') id: string,
    @Body() body: { userId: string },
    @CurrentUser() user: User,
  ): Promise<SpendIntelligenceInsight> {
    const insight = await this.service.getInsight(id);
    // Would update assignedToId - simplified
    return this.service.updateInsightStatus(id, InsightStatus.IN_PROGRESS, user.id, `Assigned to ${body.userId}`);
  }

  // ML Model Management
  @Post('models')
  @Roles('admin', 'data_scientist', 'spend_analyst')
  @ApiOperation({ summary: 'Create a new ML model' })
  @ApiResponse({ status: 201, type: SpendIntelligenceModel })
  async createModel(
    @Body() body: Partial<SpendIntelligenceModel>,
    @CurrentUser() user: User,
  ): Promise<SpendIntelligenceModel> {
    return this.service.createModel({
      ...body,
      organizationId: user.organizationId,
    }, user.id);
  }

  @Get('models')
  @Roles('admin', 'data_scientist', 'spend_analyst', 'procurement_director')
  @ApiOperation({ summary: 'List ML models' })
  @ApiResponse({ status: 200, type: [SpendIntelligenceModel] })
  async listModels(@CurrentUser() user: User): Promise<SpendIntelligenceModel[]> {
    return this.service.getModels(user.organizationId);
  }

  @Get('models/:id')
  @Roles('admin', 'data_scientist', 'spend_analyst', 'procurement_director')
  @ApiOperation({ summary: 'Get ML model by ID' })
  @ApiResponse({ status: 200, type: SpendIntelligenceModel })
  async getModel(@Param('id') id: string): Promise<SpendIntelligenceModel> {
    return this.service.modelRepository.findOne({ 
      where: { id },
      relations: ['organization', 'createdBy'],
    });
  }

  @Post('models/:id/train')
  @Roles('admin', 'data_scientist')
  @ApiOperation({ summary: 'Train ML model' })
  @ApiResponse({ status: 200, type: SpendIntelligenceModel })
  async trainModel(@Param('id') id: string): Promise<SpendIntelligenceModel> {
    return this.service.trainModel(id);
  }

  @Post('models/:id/predict')
  @Roles('admin', 'data_scientist', 'spend_analyst', 'procurement_director')
  @ApiOperation({ summary: 'Generate predictions using ML model' })
  @ApiResponse({ status: 200, type: [SpendIntelligencePrediction] })
  async generatePredictions(
    @Param('id') id: string,
    @Body() body: { entities: Array<{ type: string; id: string; name: string }> },
  ): Promise<SpendIntelligencePrediction[]> {
    return this.service.generatePredictions(id, body.entities);
  }

  // Predictions
  @Get('predictions')
  @Roles('admin', 'data_scientist', 'spend_analyst', 'procurement_director')
  @ApiOperation({ summary: 'List predictions' })
  @ApiResponse({ status: 200, type: [SpendIntelligencePrediction] })
  async listPredictions(
    @CurrentUser() user: User,
    @Query('modelId') modelId?: string,
    @Query('entityType') entityType?: string,
    @Query('entityId') entityId?: string,
    @Query('predictionDate') predictionDate?: string,
    @Query('offset') offset?: number,
    @Query('limit') limit?: number,
  ): Promise<SpendIntelligencePrediction[]> {
    return this.service.getPredictions({
      organizationId: user.organizationId,
      modelId,
      entityType,
      entityId,
      predictionDate: predictionDate ? new Date(predictionDate) : undefined,
      offset,
      limit,
    });
  }

  // Executive Summary
  @Get('summary')
  @Roles('admin', 'procurement_director', 'finance_controller', 'ceo', 'cfo')
  @ApiOperation({ summary: 'Get executive spend intelligence summary' })
  @ApiResponse({ status: 200 })
  async getExecutiveSummary(@CurrentUser() user: User): Promise<any> {
    return this.service.getExecutiveSummary(user.organizationId);
  }

  // Quick Analysis Endpoints
  @Post('quick-analysis/maverick')
  @Roles('admin', 'spend_analyst', 'procurement_director', 'category_manager')
  @ApiOperation({ summary: 'Quick maverick spend analysis' })
  @ApiResponse({ status: 200 })
  async quickMaverickAnalysis(
    @CurrentUser() user: User,
    @Body() body: { periodStart: string; periodEnd: string },
  ): Promise<any> {
    const analysis = await this.service.runSpendAnalysis(
      user.organizationId,
      SpendAnalysisType.MAVERICK,
      new Date(body.periodStart),
      new Date(body.periodEnd),
      {},
      user.id,
    );
    return { analysis, insights: analysis.insights.filter(i => i.type === SpendInsightType.COST_SAVINGS || i.type === SpendInsightType.COMPLIANCE) };
  }

  @Post('quick-analysis/tail-spend')
  @Roles('admin', 'spend_analyst', 'procurement_director', 'category_manager')
  @ApiOperation({ summary: 'Quick tail spend analysis' })
  @ApiResponse({ status: 200 })
  async quickTailSpendAnalysis(
    @CurrentUser() user: User,
    @Body() body: { periodStart: string; periodEnd: string },
  ): Promise<any> {
    const analysis = await this.service.runSpendAnalysis(
      user.organizationId,
      SpendAnalysisType.TAIL_SPEND,
      new Date(body.periodStart),
      new Date(body.periodEnd),
      {},
      user.id,
    );
    return { analysis, insights: analysis.insights.filter(i => i.type === SpendInsightType.SUPPLIER_CONSOLIDATION) };
  }

  @Post('quick-analysis/consolidation')
  @Roles('admin', 'spend_analyst', 'procurement_director', 'category_manager')
  @ApiOperation({ summary: 'Quick consolidation opportunity analysis' })
  @ApiResponse({ status: 200 })
  async quickConsolidationAnalysis(
    @CurrentUser() user: User,
    @Body() body: { periodStart: string; periodEnd: string },
  ): Promise<any> {
    const analysis = await this.service.runSpendAnalysis(
      user.organizationId,
      SpendAnalysisType.CONSOLIDATION_OPPORTUNITY,
      new Date(body.periodStart),
      new Date(body.periodEnd),
      {},
      user.id,
    );
    return { analysis, insights: analysis.insights.filter(i => i.type === SpendInsightType.SUPPLIER_CONSOLIDATION || i.type === SpendInsightType.VOLUME_LEVERAGE) };
  }

  @Post('quick-analysis/price-variance')
  @Roles('admin', 'spend_analyst', 'procurement_director', 'category_manager')
  @ApiOperation({ summary: 'Quick price variance analysis' })
  @ApiResponse({ status: 200 })
  async quickPriceVarianceAnalysis(
    @CurrentUser() user: User,
    @Body() body: { periodStart: string; periodEnd: string; categoryId?: string },
  ): Promise<any> {
    const analysis = await this.service.runSpendAnalysis(
      user.organizationId,
      SpendAnalysisType.PRICE_VARIANCE,
      new Date(body.periodStart),
      new Date(body.periodEnd),
      { categoryId: body.categoryId },
      user.id,
    );
    return { analysis, insights: analysis.insights.filter(i => i.type === SpendInsightType.COST_SAVINGS) };
  }
}