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
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { CurrentOrganization } from '../../auth/decorators/current-organization.decorator';

import { SpendAnalysisService } from '../services/spend-analysis.service';
import {
  SpendDataSourceEntity,
} from '../entities/spend-analysis.entity';
import {
  SpendAnalysisEntity,
  SpendAnalysisStatus,
} from '../entities/spend-analysis.entity';
import {
  SavingsOpportunityEntity,
  SavingsOpportunityType,
  SavingsStatus,
} from '../entities/spend-analysis.entity';
import {
  SpendCubeEntity,
  CubeDimension,
  CubeMeasure,
} from '../entities/spend-analysis.entity';
import {
  SpendBenchmarkEntity,
} from '../entities/spend-analysis.entity';
import {
  SpendReportEntity,
} from '../entities/spend-analysis.entity';
import {
  SpendCategoryEntity,
} from '../entities/spend-analysis.entity';
import {
  SavingsTrackingEntity,
} from '../entities/spend-analysis.entity';
import { User } from '../../iam/entities/user.entity';

@ApiTags('Spend Analysis')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('api/v1/spend-analysis')
export class SpendAnalysisController {
  constructor(private readonly spendAnalysisService: SpendAnalysisService) {}

  // ==================== DATA SOURCE ENDPOINTS ====================

  @Post('data-sources')
  @ApiOperation({ summary: 'Create a spend data source' })
  @ApiResponse({ status: 201, description: 'Data source created' })
  async createDataSource(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Body() body: {
      name: string;
      type: string;
      description?: string;
      connection: any;
      mapping: any;
      transformationRules?: any[];
      schedule?: any;
    },
  ): Promise<SpendDataSourceEntity> {
    return this.spendAnalysisService.createDataSource(organizationId, user.id, body);
  }

  @Post('data-sources/:id/sync')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Sync a data source' })
  @ApiResponse({ status: 200, description: 'Sync completed' })
  async syncDataSource(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Param('id') dataSourceId: string,
  ): Promise<void> {
    return this.spendAnalysisService.syncDataSource(organizationId, user.id, dataSourceId);
  }

  // ==================== ANALYSIS ENDPOINTS ====================

  @Post('analyses')
  @ApiOperation({ summary: 'Create a spend analysis' })
  @ApiResponse({ status: 201, description: 'Analysis created' })
  async createAnalysis(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Body() body: {
      key: string;
      name: string;
      description?: string;
      periodStart: Date;
      periodEnd: Date;
      filters?: any;
      configuration: any;
    },
  ): Promise<SpendAnalysisEntity> {
    return this.spendAnalysisService.createAnalysis(organizationId, user.id, body);
  }

  @Post('analyses/:id/run')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Run a spend analysis' })
  @ApiResponse({ status: 200, description: 'Analysis completed' })
  async runAnalysis(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Param('id') analysisId: string,
  ): Promise<SpendAnalysisEntity> {
    return this.spendAnalysisService.runAnalysis(organizationId, user.id, analysisId);
  }

  // ==================== CUBE ENDPOINTS ====================

  @Post('cubes')
  @ApiOperation({ summary: 'Create a spend cube' })
  @ApiResponse({ status: 201, description: 'Cube created' })
  async createCube(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Body() body: {
      name: string;
      description?: string;
      dimensions: any[];
      measures: any[];
      preAggregations?: any[];
      partitions?: any;
    },
  ): Promise<SpendCubeEntity> {
    return this.spendAnalysisService.createCube(organizationId, user.id, body);
  }

  @Post('cubes/:id/query')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Query a spend cube' })
  @ApiResponse({ status: 200, description: 'Cube query results' })
  async queryCube(
    @CurrentOrganization() organizationId: string,
    @Param('id') cubeId: string,
    @Body() body: {
      dimensions: string[];
      measures: string[];
      filters?: Record<string, any>;
      limit?: number;
      offset?: number;
    },
  ): Promise<any> {
    return this.spendAnalysisService.queryCube(organizationId, cubeId, body);
  }

  @Post('cubes/:id/refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Refresh a cube' })
  @ApiResponse({ status: 200, description: 'Cube refreshed' })
  async refreshCube(
    @CurrentOrganization() organizationId: string,
    @Param('id') cubeId: string,
  ): Promise<void> {
    return this.spendAnalysisService.refreshCube(organizationId, cubeId);
  }

  // ==================== BENCHMARK ENDPOINTS ====================

  @Post('benchmarks')
  @ApiOperation({ summary: 'Create a spend benchmark' })
  @ApiResponse({ status: 201, description: 'Benchmark created' })
  async createBenchmark(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Body() body: {
      category: string;
      subcategory?: string;
      region?: string;
      industry?: string;
      companySize?: string;
      p10: number;
      p25: number;
      p50: number;
      p75: number;
      p90: number;
      mean: number;
      stdDev: number;
      sampleSize: number;
      asOfDate: Date;
      source: any;
    },
  ): Promise<SpendBenchmarkEntity> {
    return this.spendAnalysisService.createBenchmark(organizationId, user.id, body);
  }

  @Get('benchmarks')
  @ApiOperation({ summary: 'Get benchmarks' })
  @ApiResponse({ status: 200, description: 'List of benchmarks' })
  async getBenchmarks(
    @CurrentOrganization() organizationId: string,
    @Query('category') category?: string,
    @Query('region') region?: string,
    @Query('industry') industry?: string,
  ): Promise<SpendBenchmarkEntity[]> {
    return this.spendAnalysisService.getBenchmarks(organizationId, { category, region, industry });
  }

  @Get('benchmarks/compare')
  @ApiOperation({ summary: 'Compare spend to benchmark' })
  @ApiResponse({ status: 200, description: 'Benchmark comparison' })
  async compareToBenchmark(
    @CurrentOrganization() organizationId: string,
    @Query('category') category: string,
    @Query('actualSpend') actualSpend: number,
    @Query('metric') metric: 'spend_per_supplier' | 'spend_per_transaction' | 'supplier_count',
  ): Promise<{ percentile: number; benchmark: SpendBenchmarkEntity | null }> {
    return this.spendAnalysisService.compareToBenchmark(organizationId, category, actualSpend, metric);
  }

  // ==================== REPORT ENDPOINTS ====================

  @Post('reports')
  @ApiOperation({ summary: 'Create a spend report' })
  @ApiResponse({ status: 201, description: 'Report created' })
  async createReport(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Body() body: {
      key: string;
      name: string;
      description?: string;
      template: any;
      schedule?: any;
    },
  ): Promise<SpendReportEntity> {
    return this.spendAnalysisService.createReport(organizationId, user.id, body);
  }

  @Post('reports/:id/generate')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Generate a report' })
  @ApiResponse({ status: 200, description: 'Report generated' })
  async generateReport(
    @CurrentOrganization() organizationId: string,
    @Param('id') reportId: string,
  ): Promise<SpendReportEntity> {
    return this.spendAnalysisService.generateReport(organizationId, reportId);
  }

  // ==================== CATEGORY ENDPOINTS ====================

  @Post('categories')
  @ApiOperation({ summary: 'Create a spend category' })
  @ApiResponse({ status: 201, description: 'Category created' })
  async createCategory(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Body() body: {
      code: string;
      name: string;
      description?: string;
      parentId?: string;
      unspcCode?: string;
      naicsCode?: string;
      unspscCode?: string;
      attributes?: any;
    },
  ): Promise<SpendCategoryEntity> {
    return this.spendAnalysisService.createCategory(organizationId, user.id, body);
  }

  @Get('categories/tree')
  @ApiOperation({ summary: 'Get category hierarchy tree' })
  @ApiResponse({ status: 200, description: 'Category tree' })
  async getCategoryTree(
    @CurrentOrganization() organizationId: string,
  ): Promise<SpendCategoryEntity[]> {
    return this.spendAnalysisService.getCategoryTree(organizationId);
  }

  // ==================== SAVINGS TRACKING ENDPOINTS ====================

  @Post('opportunities/:id/track')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Track savings for an opportunity' })
  @ApiResponse({ status: 200, description: 'Savings tracked' })
  async trackSavings(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Param('id') opportunityId: string,
    @Body() body: {
      date: Date;
      baselineSpend: number;
      actualSpend: number;
      varianceAnalysis?: any;
      notes?: string;
    },
  ): Promise<SavingsTrackingEntity> {
    return this.spendAnalysisService.trackSavings(organizationId, user.id, opportunityId, body);
  }
}
