import {
  BadRequestException,
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Patch,
  Body,
  Param,
  Query,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';

import { CategoryManagementService } from '../services/category-management.service';
import {
  CreateCategoryDto,
  UpdateCategoryDto,
  CategoryQueryDto,
  CategoryTreeDto,
  BulkCategoryOperationDto,
  CategoryImportDto,
} from '../dto/create-category.dto';
import {
  CreateCategoryStrategyDto,
  UpdateCategoryStrategyDto,
  CategoryStrategyQueryDto,
} from '../dto/category-strategy.dto';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { User } from '../../iam/entities/user.entity';

@ApiTags('Category Management')
@Controller('api/v1/private/category-management')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class CategoryManagementController {
  constructor(private readonly categoryService: CategoryManagementService) {}

  // ==================== CATEGORY CRUD ====================

  @Post('categories')
  @Roles('admin', 'procurement_manager', 'category_manager')
  @ApiOperation({ summary: 'Create a new category' })
  @ApiResponse({ status: 201, description: 'Category created successfully' })
  async createCategory(
    @Body() createCategoryDto: CreateCategoryDto,
    @CurrentUser() user: User,
  ) {
    return this.categoryService.createCategory(
      { ...createCategoryDto, organizationId: user.organization_id },
      user.id,
    );
  }

  @Get('categories/tree')
  @Roles('admin', 'procurement_manager', 'category_manager', 'procurement_user', 'viewer')
  @ApiOperation({ summary: 'Get category tree structure' })
  async getCategoryTree(
    @Query() dto: CategoryTreeDto,
    @CurrentUser() user: User,
  ) {
    return this.categoryService.getCategoryTree(
      { ...dto, organizationId: user.organization_id },
      user.id,
    );
  }

  @Get('categories')
  @Roles('admin', 'procurement_manager', 'category_manager', 'procurement_user', 'viewer')
  @ApiOperation({ summary: 'List categories with filters' })
  @ApiResponse({ status: 200, description: 'List of categories' })
  async listCategories(
    @Query() dto: CategoryQueryDto,
    @CurrentUser() user: User,
  ) {
    return this.categoryService.listCategories(
      { ...dto, organizationId: user.organization_id },
      user.id,
    );
  }

  @Get('categories/dashboard')
  @Roles('admin', 'procurement_manager', 'category_manager', 'procurement_user', 'viewer')
  @ApiOperation({ summary: 'Get category management dashboard' })
  async getDashboard(
    @Query('categoryId') categoryId: string,
    @CurrentUser() user: User,
  ) {
    return this.categoryService.getCategoryDashboard(user.organization_id, categoryId);
  }

  @Get('categories/analytics')
  @Roles('admin', 'procurement_manager', 'category_manager', 'procurement_user', 'viewer')
  @ApiOperation({ summary: 'Get category analytics' })
  async getAnalytics(
    @Query('categoryId') categoryId: string,
    @CurrentUser() user: User,
  ) {
    if (!categoryId) throw new BadRequestException('categoryId is required');
    return this.categoryService.getCategoryAnalytics(user.organization_id, categoryId);
  }

  @Get('categories/:id')
  @Roles('admin', 'procurement_manager', 'category_manager', 'procurement_user', 'viewer')
  @ApiOperation({ summary: 'Get category by ID' })
  async getCategory(
    @Param('id') id: string,
    @CurrentUser() user: User,
  ) {
    return this.categoryService.getCategory(id, user.id, user.organization_id);
  }

  @Put('categories/:id')
  @Roles('admin', 'procurement_manager', 'category_manager')
  @ApiOperation({ summary: 'Update category' })
  async updateCategory(
    @Param('id') id: string,
    @Body() updateCategoryDto: UpdateCategoryDto,
    @CurrentUser() user: User,
  ) {
    return this.categoryService.updateCategory(id, updateCategoryDto, user.id, user.organization_id);
  }

  @Delete('categories/:id')
  @Roles('admin', 'procurement_manager', 'category_manager')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Archive category (soft delete)' })
  async deleteCategory(
    @Param('id') id: string,
    @CurrentUser() user: User,
  ) {
    return this.categoryService.deleteCategory(id, user.id, user.organization_id);
  }

  @Post('categories/bulk')
  @Roles('admin', 'procurement_manager', 'category_manager')
  @ApiOperation({ summary: 'Bulk update category status' })
  async bulkOperation(
    @Body() dto: BulkCategoryOperationDto,
    @CurrentUser() user: User,
  ) {
    return this.categoryService.bulkOperation(dto, user.id, user.organization_id);
  }

  @Post('categories/import')
  @Roles('admin', 'procurement_manager', 'category_manager')
  @ApiOperation({ summary: 'Import categories from file' })
  async importCategories(
    @Body() dto: CategoryImportDto,
    @CurrentUser() user: User,
  ) {
    return this.categoryService.importCategories(dto, user.id, user.organization_id);
  }

  // ==================== CATEGORY STRATEGY ====================

  @Post('strategies')
  @Roles('admin', 'procurement_manager', 'category_manager')
  @ApiOperation({ summary: 'Create category strategy' })
  async createStrategy(
    @Body() dto: CreateCategoryStrategyDto,
    @CurrentUser() user: User,
  ) {
    return this.categoryService.createStrategy(
      { ...dto, organizationId: user.organization_id },
      user.id,
    );
  }

  @Get('strategies')
  @Roles('admin', 'procurement_manager', 'category_manager', 'procurement_user', 'viewer')
  @ApiOperation({ summary: 'List category strategies' })
  async listStrategies(
    @Query() dto: CategoryStrategyQueryDto,
    @CurrentUser() user: User,
  ) {
    return this.categoryService.listStrategies(
      { ...dto, organizationId: user.organization_id },
      user.id,
    );
  }

  @Get('strategies/:id')
  @Roles('admin', 'procurement_manager', 'category_manager', 'procurement_user', 'viewer')
  @ApiOperation({ summary: 'Get strategy by ID' })
  async getStrategy(
    @Param('id') id: string,
    @CurrentUser() user: User,
  ) {
    return this.categoryService.getStrategy(id, user.id, user.organization_id);
  }

  @Put('strategies/:id')
  @Roles('admin', 'procurement_manager', 'category_manager')
  @ApiOperation({ summary: 'Update category strategy' })
  async updateStrategy(
    @Param('id') id: string,
    @Body() dto: UpdateCategoryStrategyDto,
    @CurrentUser() user: User,
  ) {
    return this.categoryService.updateStrategy(id, dto, user.id, user.organization_id);
  }

  // ==================== INITIATIVES ====================

  @Get('initiatives')
  @Roles('admin', 'procurement_manager', 'category_manager', 'viewer')
  @ApiOperation({ summary: 'List category initiatives' })
  async listInitiatives(
    @CurrentUser() user: User,
    @Query('strategyId') strategyId?: string,
  ) {
    return this.categoryService.listInitiatives(user.organization_id, strategyId);
  }

  @Post('strategies/:strategyId/initiatives')
  @Roles('admin', 'procurement_manager', 'category_manager')
  @ApiOperation({ summary: 'Create initiative under strategy' })
  async createInitiative(
    @Param('strategyId') strategyId: string,
    @Body() dto: any,
    @CurrentUser() user: User,
  ) {
    return this.categoryService.createInitiative(
      { ...dto, organizationId: user.organization_id, strategyId },
      user.id,
    );
  }

  // ==================== TAXONOMY ====================

  @Post('taxonomy')
  @Roles('admin', 'procurement_manager', 'category_manager')
  @ApiOperation({ summary: 'Create taxonomy mapping' })
  async createTaxonomy(
    @Body() dto: any,
    @CurrentUser() user: User,
  ) {
    return this.categoryService.createTaxonomy(
      { ...dto, organizationId: user.organization_id },
      user.id,
    );
  }

  @Post('categories/:categoryId/taxonomy/map')
  @Roles('admin', 'procurement_manager', 'category_manager')
  @ApiOperation({ summary: 'Auto-map category to taxonomy standard' })
  async mapTaxonomy(
    @Param('categoryId') categoryId: string,
    @Body() body: { standard: string; code: string },
    @CurrentUser() user: User,
  ) {
    return this.categoryService.mapTaxonomy(
      categoryId,
      body.standard as any,
      body.code,
      user.id,
      user.organization_id,
    );
  }

  // ==================== BENCHMARKS ====================

  @Post('benchmarks')
  @Roles('admin', 'procurement_manager', 'category_manager')
  @ApiOperation({ summary: 'Create benchmark' })
  async createBenchmark(
    @Body() dto: any,
    @CurrentUser() user: User,
  ) {
    return this.categoryService.createBenchmark(
      { ...dto, organizationId: user.organization_id },
      user.id,
    );
  }

  @Post('benchmarks/run')
  @Roles('admin', 'procurement_manager', 'category_manager')
  @ApiOperation({ summary: 'Run benchmarks for categories' })
  async runBenchmarks(
    @Body() body: { categoryId?: string },
    @CurrentUser() user: User,
  ) {
    return this.categoryService.runBenchmarks(user.organization_id, body.categoryId, user.id);
  }

  @Get('benchmarks')
  @Roles('admin', 'procurement_manager', 'category_manager', 'procurement_user', 'viewer')
  @ApiOperation({ summary: 'List category benchmarks' })
  listBenchmarks(@CurrentUser() user: User) {
    return this.categoryService.listBenchmarks(user.organization_id);
  }

  // ==================== MARKET INTELLIGENCE ====================

  @Post('market-intelligence')
  @Roles('admin', 'procurement_manager', 'category_manager')
  @ApiOperation({ summary: 'Create market intelligence entry' })
  async createMarketIntelligence(
    @Body() dto: any,
    @CurrentUser() user: User,
  ) {
    return this.categoryService.createMarketIntelligence(
      { ...dto, organizationId: user.organization_id },
      user.id,
    );
  }

  @Get('market-intelligence')
  @Roles('admin', 'procurement_manager', 'category_manager', 'procurement_user', 'viewer')
  @ApiOperation({ summary: 'List category market intelligence' })
  listMarketIntelligence(@CurrentUser() user: User) {
    return this.categoryService.listMarketIntelligence(user.organization_id);
  }

  @Post('categories/:categoryId/market-intelligence/ingest')
  @Roles('admin', 'procurement_manager', 'category_manager')
  @ApiOperation({ summary: 'Ingest market intelligence from external source' })
  async ingestMarketIntelligence(
    @Param('categoryId') categoryId: string,
    @Body() body: { source: string; content: string },
    @CurrentUser() user: User,
  ) {
    return this.categoryService.ingestMarketIntelligence(
      user.organization_id,
      categoryId,
      body.source as any,
      body.content,
      user.id,
    );
  }

  // ==================== RISK ASSESSMENT ====================

  @Post('risk-assessments')
  @Roles('admin', 'procurement_manager', 'category_manager', 'risk_manager')
  @ApiOperation({ summary: 'Create risk assessment' })
  async createRiskAssessment(
    @Body() dto: any,
    @CurrentUser() user: User,
  ) {
    return this.categoryService.createRiskAssessment(
      { ...dto, organizationId: user.organization_id },
      user.id,
    );
  }

  @Get('risk-assessments')
  @Roles('admin', 'procurement_manager', 'category_manager', 'risk_manager', 'viewer')
  @ApiOperation({ summary: 'List category risk assessments' })
  listRiskAssessments(@CurrentUser() user: User) {
    return this.categoryService.listRiskAssessments(user.organization_id);
  }

  @Post('categories/:categoryId/risk-assessment/run')
  @Roles('admin', 'procurement_manager', 'category_manager', 'risk_manager')
  @ApiOperation({ summary: 'Run comprehensive risk assessment' })
  async runRiskAssessment(
    @Param('categoryId') categoryId: string,
    @CurrentUser() user: User,
  ) {
    return this.categoryService.runRiskAssessment(user.organization_id, categoryId, user.id);
  }

  // ==================== SAVINGS TRACKER ====================

  @Post('savings')
  @Roles('admin', 'procurement_manager', 'category_manager', 'finance_user')
  @ApiOperation({ summary: 'Create savings tracker' })
  async createSavingsTracker(
    @Body() dto: any,
    @CurrentUser() user: User,
  ) {
    return this.categoryService.createSavingsTracker(
      { ...dto, organizationId: user.organization_id },
      user.id,
    );
  }

  @Get('savings')
  @Roles('admin', 'procurement_manager', 'category_manager', 'finance_user', 'viewer')
  @ApiOperation({ summary: 'List category savings trackers' })
  listSavingsTrackers(@CurrentUser() user: User) {
    return this.categoryService.listSavingsTrackers(user.organization_id);
  }

  @Patch('savings/:id/validate')
  @Roles('admin', 'procurement_manager', 'category_manager', 'finance_user')
  @ApiOperation({ summary: 'Validate savings' })
  async validateSavings(
    @Param('id') id: string,
    @Body() validationData: any,
    @CurrentUser() user: User,
  ) {
    return this.categoryService.validateSavings(id, validationData, user.id, user.organization_id);
  }

  @Patch('savings/:id/realize')
  @Roles('admin', 'procurement_manager', 'category_manager', 'finance_user')
  @ApiOperation({ summary: 'Mark savings as realized' })
  async realizeSavings(
    @Param('id') id: string,
    @Body() realizationData: any,
    @CurrentUser() user: User,
  ) {
    return this.categoryService.realizeSavings(id, realizationData, user.id, user.organization_id);
  }
}
