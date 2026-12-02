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

import { SpendAnalyticsService } from '../services/spend-analytics.service';
import { CategoryStrategy } from '../entities/spend-analytics.entity';
import {
  SpendAnalysisRequestDto,
  CategoryStrategyRequestDto,
  SavingsInitiativeRequestDto,
  SavingsUpdateRequestDto,
  MaverickDetectionConfigDto,
  CategoryCreateDto,
  SpendAnalysisResponseDto,
  CategoryStrategyResponseDto,
  SavingsTrackingResponseDto,
  SavingsPipelineResponseDto,
  MaverickSpendResponseDto,
  MaverickSpendReportResponseDto,
  SpendForecastResponseDto,
  ConcentrationAnalysisResponseDto,
  CategoryTaxonomyResponseDto,
} from '../dto/spend-analytics.dto';
import { AuthGuard } from '../../guards/auth.guard';
import { PermissionsGuard } from '../../guards/permissions.guard';
import { RequirePermissions } from '../../guards/permissions.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { User } from '../../iam/entities/user.entity';

@ApiTags('Spend Analytics')
@ApiBearerAuth()
@Controller('api/v1/private/spend-analytics')
@UseGuards(AuthGuard, PermissionsGuard)
export class SpendAnalyticsController {
  constructor(private readonly spendAnalyticsService: SpendAnalyticsService) {}

  // ==================== SPEND CUBE ====================

  @Post('spend-cube/build')
  @RequirePermissions('spend_analytics:write')
  @ApiOperation({ summary: 'Build spend cube for a period' })
  @ApiResponse({ status: 200, description: 'Spend cube built successfully' })
  @ApiQuery({ name: 'period', required: true, description: 'Period (YYYY-MM)' })
  async buildSpendCube(
    @CurrentUser() user: User,
    @Query('period') period: string,
  ): Promise<{ processed: number; errors: number }> {
    return this.spendAnalyticsService.buildSpendCube(user.organization_id, period, user.id);
  }

  @Get('spend-analysis')
  @RequirePermissions('spend_analytics:read')
  @ApiOperation({ summary: 'Get spend analysis' })
  @ApiResponse({ status: 200, description: 'Spend analysis', type: SpendAnalysisResponseDto })
  async getSpendAnalysis(
    @CurrentUser() user: User,
    @Query() request: SpendAnalysisRequestDto,
  ): Promise<SpendAnalysisResponseDto> {
    return this.spendAnalyticsService.getSpendAnalysis(user.organization_id, request);
  }

  @Get('spend-trends')
  @RequirePermissions('spend_analytics:read')
  @ApiOperation({ summary: 'Get spend trends over time' })
  @ApiResponse({ status: 200, description: 'Spend trends' })
  @ApiQuery({ name: 'categoryId', required: false, type: String })
  @ApiQuery({ name: 'months', required: false, type: Number, example: 12 })
  async getSpendTrends(
    @CurrentUser() user: User,
    @Query('categoryId') categoryId?: string,
    @Query('months') months?: number,
  ): Promise<any[]> {
    return this.spendAnalyticsService.getSpendTrends(user.organization_id, categoryId, months);
  }

  // ==================== CATEGORY STRATEGIES ====================

  @Post('category-strategies')
  @RequirePermissions('spend_analytics:write')
  @ApiOperation({ summary: 'Create category strategy' })
  @ApiResponse({ status: 201, description: 'Category strategy created', type: CategoryStrategyResponseDto })
  async createCategoryStrategy(
    @CurrentUser() user: User,
    @Body() dto: CategoryStrategyRequestDto,
  ): Promise<CategoryStrategyResponseDto> {
    return this.spendAnalyticsService.createCategoryStrategy(
    user.organization_id,
    user.id,
    { category_id: dto.categoryId, categoryName: dto.categoryName, parentCategoryId: dto.parentCategoryId },
  );
  }

  @Get('category-strategies')
  @RequirePermissions('spend_analytics:read')
  @ApiOperation({ summary: 'Get all category strategies' })
  @ApiResponse({ status: 200, description: 'Category strategies', type: [CategoryStrategyResponseDto] })
  async getCategoryStrategies(
    @CurrentUser() user: User,
  ): Promise<CategoryStrategyResponseDto[]> {
    return this.spendAnalyticsService.getCategoryStrategies(user.organization_id);
  }

  @Patch('category-strategies/:strategyId')
  @RequirePermissions('spend_analytics:write')
  @ApiOperation({ summary: 'Update category strategy' })
  @ApiResponse({ status: 200, description: 'Category strategy updated', type: CategoryStrategyResponseDto })
  @ApiParam({ name: 'strategyId', description: 'Strategy ID' })
  async updateCategoryStrategy(
    @CurrentUser() user: User,
    @Param('strategyId', ParseUUIDPipe) strategyId: string,
    @Body() data: Partial<CategoryStrategyRequestDto>,
  ): Promise<CategoryStrategyResponseDto> {
    return this.spendAnalyticsService.updateCategoryStrategy(
    strategyId,
    user.organization_id,
    user.id,
    { category_id: data.categoryId } as Partial<CategoryStrategy>,
  );
  }

  // ==================== SAVINGS TRACKING ====================

  @Post('savings-initiatives')
  @RequirePermissions('spend_analytics:write')
  @ApiOperation({ summary: 'Create savings initiative' })
  @ApiResponse({ status: 201, description: 'Savings initiative created', type: SavingsTrackingResponseDto })
  async createSavingsInitiative(
    @CurrentUser() user: User,
    @Body() dto: SavingsInitiativeRequestDto,
  ): Promise<SavingsTrackingResponseDto> {
    return this.spendAnalyticsService.createSavingsInitiative(user.organization_id, user.id, dto);
  }

  @Get('savings-pipeline')
  @RequirePermissions('spend_analytics:read')
  @ApiOperation({ summary: 'Get savings pipeline' })
  @ApiResponse({ status: 200, description: 'Savings pipeline', type: SavingsPipelineResponseDto })
  @ApiQuery({ name: 'fiscalYear', required: false, type: String })
  async getSavingsPipeline(
    @CurrentUser() user: User,
    @Query('fiscalYear') fiscalYear?: string,
  ): Promise<SavingsPipelineResponseDto> {
    return this.spendAnalyticsService.getSavingsPipeline(user.organization_id, fiscalYear);
  }

  @Patch('savings-initiatives/:initiativeId')
  @RequirePermissions('spend_analytics:write')
  @ApiOperation({ summary: 'Update savings initiative progress' })
  @ApiResponse({ status: 200, description: 'Savings initiative updated', type: SavingsTrackingResponseDto })
  @ApiParam({ name: 'initiativeId', description: 'Initiative ID' })
  async updateSavingsProgress(
    @CurrentUser() user: User,
    @Param('initiativeId', ParseUUIDPipe) initiativeId: string,
    @Body() dto: SavingsUpdateRequestDto,
  ): Promise<SavingsTrackingResponseDto> {
    return this.spendAnalyticsService.updateSavingsProgress(initiativeId, user.organization_id, user.id, dto);
  }

  // ==================== MAVERICK SPEND ====================

  @Post('maverick-spend/detect')
  @RequirePermissions('spend_analytics:write')
  @ApiOperation({ summary: 'Run maverick spend detection' })
  @ApiResponse({ status: 200, description: 'Maverick spend detections', type: [MaverickSpendResponseDto] })
  async detectMaverickSpend(
    @CurrentUser() user: User,
    @Body() config: MaverickDetectionConfigDto,
  ): Promise<MaverickSpendResponseDto[]> {
    return this.spendAnalyticsService.detectMaverickSpend(
    user.organization_id,
    {
      rules: config.rules,
      autoCreateTasks: config.autoCreateTasks ?? false,
      notificationChannels: config.notificationChannels ?? [],
    },
    user.id,
  );
  }

  @Get('maverick-spend/report')
  @RequirePermissions('spend_analytics:read')
  @ApiOperation({ summary: 'Get maverick spend report' })
  @ApiResponse({ status: 200, description: 'Maverick spend report', type: MaverickSpendReportResponseDto })
  async getMaverickSpendReport(
    @CurrentUser() user: User,
  ): Promise<MaverickSpendReportResponseDto> {
    return this.spendAnalyticsService.getMaverickSpendReport(user.organization_id);
  }

  // ==================== SPEND FORECASTING ====================

  @Post('forecasts/generate')
  @RequirePermissions('spend_analytics:write')
  @ApiOperation({ summary: 'Generate spend forecasts' })
  @ApiResponse({ status: 200, description: 'Spend forecasts generated', type: [SpendForecastResponseDto] })
  @ApiQuery({ name: 'periods', required: false, type: Number, example: 12 })
  async generateSpendForecast(
    @CurrentUser() user: User,
    @Query('periods') periods?: number,
  ): Promise<SpendForecastResponseDto[]> {
    return this.spendAnalyticsService.generateSpendForecast(user.organization_id, user.id, periods);
  }

  @Get('forecasts')
  @RequirePermissions('spend_analytics:read')
  @ApiOperation({ summary: 'Get spend forecasts' })
  @ApiResponse({ status: 200, description: 'Spend forecasts', type: [SpendForecastResponseDto] })
  @ApiQuery({ name: 'period', required: false, type: String })
  @ApiQuery({ name: 'categoryId', required: false, type: String })
  async getSpendForecasts(
    @CurrentUser() user: User,
    @Query('period') period?: string,
    @Query('categoryId') categoryId?: string,
  ): Promise<SpendForecastResponseDto[]> {
    const query = this.spendAnalyticsService['spendForecastRepo']
      .createQueryBuilder('forecast')
      .where('forecast.organization_id = :organizationId', { organization_id: user.organization_id });

    if (period) query.andWhere('forecast.forecast_period = :period', { period });
    if (categoryId) query.andWhere('forecast.category_id = :categoryId', { categoryId });

    return query.orderBy('forecast.forecast_period', 'ASC').getMany();
  }

  // ==================== CONCENTRATION ANALYSIS ====================

  @Post('concentration/analyze')
  @RequirePermissions('spend_analytics:write')
  @ApiOperation({ summary: 'Run supplier concentration analysis' })
  @ApiResponse({ status: 200, description: 'Concentration analysis', type: ConcentrationAnalysisResponseDto })
  @ApiQuery({ name: 'categoryId', required: false, type: String })
  async runConcentrationAnalysis(
    @CurrentUser() user: User,
    @Query('categoryId') categoryId?: string,
  ): Promise<ConcentrationAnalysisResponseDto> {
    return this.spendAnalyticsService.runConcentrationAnalysis(user.organization_id, user.id, categoryId);
  }

  @Get('concentration/latest')
  @RequirePermissions('spend_analytics:read')
  @ApiOperation({ summary: 'Get latest concentration analysis' })
  @ApiResponse({ status: 200, description: 'Latest concentration analysis', type: ConcentrationAnalysisResponseDto })
  @ApiQuery({ name: 'categoryId', required: false, type: String })
  async getLatestConcentrationAnalysis(
    @CurrentUser() user: User,
    @Query('categoryId') categoryId?: string,
  ): Promise<ConcentrationAnalysisResponseDto> {
    const query = this.spendAnalyticsService['concentrationRepo']
      .createQueryBuilder('ca')
      .where('ca.organization_id = :organizationId', { organization_id: user.organization_id });

    if (categoryId) query.andWhere('ca.category_id = :categoryId', { categoryId });

    return query.orderBy('ca.analysis_date', 'DESC').getOne();
  }

  // ==================== CATEGORY TAXONOMY ====================

  @Get('categories')
  @RequirePermissions('spend_analytics:read')
  @ApiOperation({ summary: 'Get category taxonomy' })
  @ApiResponse({ status: 200, description: 'Category taxonomy', type: [CategoryTaxonomyResponseDto] })
  async getCategoryTaxonomy(
    @CurrentUser() user: User,
  ): Promise<CategoryTaxonomyResponseDto[]> {
    return this.spendAnalyticsService.getCategoryTaxonomy(user.organization_id);
  }

  @Post('categories')
  @RequirePermissions('spend_analytics:write')
  @ApiOperation({ summary: 'Create category' })
  @ApiResponse({ status: 201, description: 'Category created', type: CategoryTaxonomyResponseDto })
  async createCategory(
    @CurrentUser() user: User,
    @Body() dto: CategoryCreateDto,
  ): Promise<CategoryTaxonomyResponseDto> {
    return this.spendAnalyticsService.createCategory(user.organization_id, user.id, dto);
  }
}

export * from './spend-analytics.controller';