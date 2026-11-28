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
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { SpendAnalysisService, CreateSpendCategoryDto, CreateSpendTransactionDto, BuildSpendCubeDto, CreateSavingsOpportunityDto } from './spend-analysis.service';
import * as __decoratedTypes0 from './spend-analysis.service';
import { SpendCategoryLevel, SpendPeriodType, SavingsType, SavingsStatus, CategoryStrategy, CategoryMaturity, TailSpendStatus } from './entities/spend-cube.entity';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { User } from '../iam/entities/user.entity';

@ApiTags('Spend Analysis')
@ApiBearerAuth()
@Controller('api/v1/spend-analysis')
@UseGuards(JwtAuthGuard, RolesGuard)
export class SpendAnalysisController {
  constructor(private readonly spendAnalysisService: SpendAnalysisService) {}

  // ==================== SPEND CATEGORY ENDPOINTS ====================

  @Post('categories')
  @Roles('admin', 'procurement_manager', 'finance_manager')
  @ApiOperation({ summary: 'Create a new spend category' })
  async createSpendCategory(
    @CurrentUser() user: User,
    @Body() dto: __decoratedTypes0.CreateSpendCategoryDto,
  ) {
    return this.spendAnalysisService.createSpendCategory(user.organization_id, user.id, dto);
  }

  @Get('categories')
  @Roles('admin', 'procurement_manager', 'finance_manager', 'analyst', 'viewer')
  @ApiOperation({ summary: 'Get spend categories' })
  @ApiQuery({ name: 'parent_id', required: false })
  async getSpendCategories(
    @CurrentUser() user: User,
    @Query('parent_id') parentId?: string,
  ) {
    return this.spendAnalysisService.getSpendCategories(user.organization_id, parentId);
  }

  @Get('categories/tree')
  @Roles('admin', 'procurement_manager', 'finance_manager', 'analyst', 'viewer')
  @ApiOperation({ summary: 'Get spend category tree' })
  async getCategoryTree(
    @CurrentUser() user: User,
  ) {
    return this.spendAnalysisService.getCategoryTree(user.organization_id);
  }

  // ==================== SPEND TRANSACTIONS ====================

  @Post('transactions')
  @Roles('admin', 'procurement_manager', 'finance_manager', 'analyst')
  @ApiOperation({ summary: 'Create a spend transaction' })
  async createSpendTransaction(
    @CurrentUser() user: User,
    @Body() dto: __decoratedTypes0.CreateSpendTransactionDto,
  ) {
    return this.spendAnalysisService.createSpendTransaction(user.organization_id, user.id, dto);
  }

  @Post('transactions/bulk')
  @Roles('admin', 'procurement_manager', 'finance_manager')
  @ApiOperation({ summary: 'Bulk import spend transactions' })
  async bulkImportTransactions(
    @CurrentUser() user: User,
    @Body() transactions: CreateSpendTransactionDto[],
  ) {
    return this.spendAnalysisService.bulkImportTransactions(user.organization_id, user.id, transactions);
  }

  @Get('transactions')
  @Roles('admin', 'procurement_manager', 'finance_manager', 'analyst', 'viewer')
  @ApiOperation({ summary: 'Get spend transactions' })
  @ApiQuery({ name: 'date_from', required: false })
  @ApiQuery({ name: 'date_to', required: false })
  @ApiQuery({ name: 'supplier_id', required: false })
  @ApiQuery({ name: 'category_id', required: false })
  @ApiQuery({ name: 'cost_center_id', required: false })
  @ApiQuery({ name: 'transaction_type', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async getSpendTransactions(
    @CurrentUser() user: User,
    @Query('date_from') date_from?: string,
    @Query('date_to') date_to?: string,
    @Query('supplier_id') supplier_id?: string,
    @Query('category_id') category_id?: string,
    @Query('cost_center_id') cost_center_id?: string,
    @Query('transaction_type') transaction_type?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.spendAnalysisService.getSpendTransactions(user.organization_id, {
      date_from: date_from ? new Date(date_from) : undefined,
      date_to: date_to ? new Date(date_to) : undefined,
      supplier_id,
      category_id,
      cost_center_id,
      transaction_type,
      page: page || 1,
      limit: limit || 50,
    });
  }

  // ==================== SPEND CUBE ====================

  @Post('cube/build')
  @Roles('admin', 'procurement_manager', 'finance_manager', 'analyst')
  @ApiOperation({ summary: 'Build spend cube for period' })
  async buildSpendCube(
    @CurrentUser() user: User,
    @Body() dto: __decoratedTypes0.BuildSpendCubeDto,
  ) {
    return this.spendAnalysisService.buildSpendCube(user.organization_id, user.id, {
      ...dto,
      period_start: new Date(dto.period_start),
      period_end: new Date(dto.period_end),
    });
  }

  @Get('cube')
  @Roles('admin', 'procurement_manager', 'finance_manager', 'analyst', 'viewer')
  @ApiOperation({ summary: 'Get spend cubes' })
  @ApiQuery({ name: 'period_type', enum: SpendPeriodType, required: false })
  @ApiQuery({ name: 'period_start', required: false })
  @ApiQuery({ name: 'period_end', required: false })
  @ApiQuery({ name: 'category_id', required: false })
  @ApiQuery({ name: 'supplier_id', required: false })
  async getSpendCubes(
    @CurrentUser() user: User,
    @Query('period_type') period_type?: SpendPeriodType,
    @Query('period_start') period_start?: string,
    @Query('period_end') period_end?: string,
    @Query('category_id') category_id?: string,
    @Query('supplier_id') supplier_id?: string,
  ) {
    return this.spendAnalysisService.getSpendCubes(user.organization_id, {
      period_type,
      period_start: period_start ? new Date(period_start) : undefined,
      period_end: period_end ? new Date(period_end) : undefined,
      category_id,
      supplier_id,
    });
  }

  // ==================== SAVINGS OPPORTUNITIES ====================

  @Post('savings')
  @Roles('admin', 'procurement_manager', 'finance_manager')
  @ApiOperation({ summary: 'Create a savings opportunity' })
  async createSavingsOpportunity(
    @CurrentUser() user: User,
    @Body() dto: __decoratedTypes0.CreateSavingsOpportunityDto,
  ) {
    return this.spendAnalysisService.createSavingsOpportunity(user.organization_id, user.id, dto);
  }

  @Get('savings')
  @Roles('admin', 'procurement_manager', 'finance_manager', 'analyst', 'viewer')
  @ApiOperation({ summary: 'Get savings opportunities' })
  @ApiQuery({ name: 'status', enum: SavingsStatus, required: false })
  @ApiQuery({ name: 'savings_type', enum: SavingsType, required: false })
  @ApiQuery({ name: 'category_id', required: false })
  @ApiQuery({ name: 'supplier_id', required: false })
  @ApiQuery({ name: 'owner_id', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async getSavingsOpportunities(
    @CurrentUser() user: User,
    @Query('status') status?: SavingsStatus,
    @Query('savings_type') savings_type?: SavingsType,
    @Query('category_id') category_id?: string,
    @Query('supplier_id') supplier_id?: string,
    @Query('owner_id') owner_id?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.spendAnalysisService.getSavingsOpportunities(user.organization_id, {
      status,
      savings_type,
      category_id,
      supplier_id,
      owner_id,
      page: page || 1,
      limit: limit || 20,
    });
  }

  @Put('savings/:id/status')
  @Roles('admin', 'procurement_manager', 'finance_manager')
  @ApiOperation({ summary: 'Update savings opportunity status' })
  async updateSavingsStatus(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() dto: { status: SavingsStatus; notes?: string },
  ) {
    return this.spendAnalysisService.updateSavingsStatus(user.organization_id, id, dto.status, user.id, dto.notes);
  }

  @Put('savings/:id/realize')
  @Roles('admin', 'procurement_manager', 'finance_manager')
  @ApiOperation({ summary: 'Record realized savings' })
  async recordSavingsRealized(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() dto: {
      realized_annual_savings: number;
      realized_total_savings: number;
      notes?: string;
    },
  ) {
    return this.spendAnalysisService.recordSavingsRealized(user.organization_id, id, user.id, dto);
  }

  // ==================== CATEGORY MANAGEMENT ====================

  @Post('category-management')
  @Roles('admin', 'procurement_manager', 'category_manager')
  @ApiOperation({ summary: 'Create or update category management' })
  async upsertCategoryManagement(
    @CurrentUser() user: User,
    @Body() dto: {
      category_id: string;
      strategy: CategoryStrategy;
      maturity?: CategoryMaturity;
      category_manager_id?: string;
      market_analysis?: Record<string, any>;
      supplier_landscape?: Record<string, any>;
      risk_assessment?: Record<string, any>;
      action_plan?: Record<string, any>;
      kpis?: Record<string, any>;
    },
  ) {
    return this.spendAnalysisService.upsertCategoryManagement(user.organization_id, user.id, dto);
  }

  @Get('category-management')
  @Roles('admin', 'procurement_manager', 'category_manager', 'analyst', 'viewer')
  @ApiOperation({ summary: 'Get category management' })
  @ApiQuery({ name: 'category_id', required: false })
  async getCategoryManagement(
    @CurrentUser() user: User,
    @Query('category_id') categoryId?: string,
  ) {
    return this.spendAnalysisService.getCategoryManagement(user.organization_id, categoryId);
  }

  // ==================== TAIL SPEND ====================

  @Post('tail-spend/identify')
  @Roles('admin', 'procurement_manager', 'finance_manager')
  @ApiOperation({ summary: 'Identify tail spend' })
  @ApiQuery({ name: 'threshold_percentage', required: false, type: Number })
  async identifyTailSpend(
    @CurrentUser() user: User,
    @Query('threshold_percentage') threshold_percentage?: number,
  ) {
    return this.spendAnalysisService.identifyTailSpend(user.organization_id, user.id, threshold_percentage || 0.01);
  }

  @Get('tail-spend')
  @Roles('admin', 'procurement_manager', 'finance_manager', 'analyst', 'viewer')
  @ApiOperation({ summary: 'Get tail spend entries' })
  @ApiQuery({ name: 'status', enum: TailSpendStatus, required: false })
  @ApiQuery({ name: 'supplier_id', required: false })
  @ApiQuery({ name: 'category_id', required: false })
  async getTailSpend(
    @CurrentUser() user: User,
    @Query('status') status?: TailSpendStatus,
    @Query('supplier_id') supplier_id?: string,
    @Query('category_id') category_id?: string,
  ) {
    return this.spendAnalysisService.getTailSpend(user.organization_id, {
      status,
      supplier_id,
      category_id,
    });
  }

  @Put('tail-spend/:id/status')
  @Roles('admin', 'procurement_manager')
  @ApiOperation({ summary: 'Update tail spend status' })
  async updateTailSpendStatus(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() dto: { status: TailSpendStatus },
  ) {
    return this.spendAnalysisService.updateTailSpendStatus(user.organization_id, id, dto.status, user.id);
  }

  // ==================== ANALYTICS ====================

  @Get('analytics/overview')
  @Roles('admin', 'procurement_manager', 'finance_manager', 'analyst')
  @ApiOperation({ summary: 'Get spend overview' })
  @ApiQuery({ name: 'date_from', required: true })
  @ApiQuery({ name: 'date_to', required: true })
  async getSpendOverview(
    @CurrentUser() user: User,
    @Query('date_from') date_from: string,
    @Query('date_to') date_to: string,
  ) {
    return this.spendAnalysisService.getSpendOverview(
      user.organization_id,
      new Date(date_from),
      new Date(date_to),
    );
  }

  @Get('analytics/savings-pipeline')
  @Roles('admin', 'procurement_manager', 'finance_manager')
  @ApiOperation({ summary: 'Get savings pipeline' })
  async getSavingsPipeline(
    @CurrentUser() user: User,
  ) {
    return this.spendAnalysisService.getSavingsPipeline(user.organization_id);
  }
}