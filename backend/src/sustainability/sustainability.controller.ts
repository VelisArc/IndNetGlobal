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
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { UserRole } from '../types';

import { SustainabilityService } from './sustainability.service';
import {
  EmissionRecord,
  EmissionScope,
  EmissionCategory,
  EmissionFactor,
  SustainabilityTarget,
  SustainabilityTargetType,
  SustainabilityReport,
  SustainabilityReportingFramework,
  SupplierSustainabilityAssessment,
  ProductSustainability,
  SustainabilityInitiative,
  SustainabilityAnalytics,
} from './entities';

@ApiTags('Sustainability / ESG')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('api/v1/private/sustainability')
export class SustainabilityController {
  constructor(private readonly sService: SustainabilityService) {}

  // ==================== EMISSION RECORDS ====================

  @Post('emissions')
  @Roles(UserRole.OWNER, UserRole.ORG_ADMIN, UserRole.PROCUREMENT_MANAGER)
  @ApiOperation({ summary: 'Record emissions data' })
  @ApiResponse({ status: 201, type: EmissionRecord })
  async recordEmissions(
    @Request() req: any,
    @Body()
    data: {
      scope: EmissionScope;
      category: EmissionCategory;
      sourceName: string;
      sourceType?: string;
      sourceId?: string;
      periodStart: string;
      periodEnd: string;
      activityValue: number;
      activityUnit: string;
      emissionFactorId?: string;
      customEmissionFactor?: number;
      customEmissionFactorUnit?: string;
      calculationMethodology?: Record<string, any>;
      dataQuality?: Record<string, any>;
      metadata?: Record<string, any>;
    },
  ): Promise<EmissionRecord> {
    return this.sService.recordEmissions(req.user.organization_id, req.user.id, {
      ...data,
      periodStart: new Date(data.periodStart),
      periodEnd: new Date(data.periodEnd),
    });
  }

  @Get('emissions')
  @Roles(UserRole.OWNER, UserRole.ORG_ADMIN, UserRole.PROCUREMENT_MANAGER, UserRole.VIEWER)
  @ApiOperation({ summary: 'List emission records' })
  @ApiResponse({ status: 200, description: 'Paginated emission records' })
  @ApiQuery({ name: 'scope', enum: EmissionScope, required: false })
  @ApiQuery({ name: 'category', enum: EmissionCategory, required: false })
  @ApiQuery({ name: 'periodStart', required: false })
  @ApiQuery({ name: 'periodEnd', required: false })
  @ApiQuery({ name: 'sourceId', required: false })
  @ApiQuery({ name: 'limit', type: Number, required: false })
  @ApiQuery({ name: 'offset', type: Number, required: false })
  async getEmissionRecords(
    @Request() req: any,
    @Query() query: {
      scope?: EmissionScope;
      category?: EmissionCategory;
      periodStart?: string;
      periodEnd?: string;
      sourceId?: string;
      limit?: number;
      offset?: number;
    },
  ): Promise<{ data: EmissionRecord[]; total: number }> {
    return this.sService.getEmissionRecords(req.user.organization_id, {
      ...query,
      periodStart: query.periodStart ? new Date(query.periodStart) : undefined,
      periodEnd: query.periodEnd ? new Date(query.periodEnd) : undefined,
    });
  }

  @Get('emissions/summary')
  @Roles(UserRole.OWNER, UserRole.ORG_ADMIN, UserRole.PROCUREMENT_MANAGER, UserRole.VIEWER)
  @ApiOperation({ summary: 'Get emissions summary for period' })
  async getEmissionsSummary(
    @Request() req: any,
    @Query() query: { periodStart: string; periodEnd: string },
  ): Promise<any> {
    return this.sService.getEmissionsSummary(
      req.user.organization_id,
      new Date(query.periodStart),
      new Date(query.periodEnd),
    );
  }

  // ==================== EMISSION FACTORS ====================

  @Post('emission-factors')
  @Roles(UserRole.OWNER, UserRole.ORG_ADMIN, UserRole.PROCUREMENT_MANAGER)
  @ApiOperation({ summary: 'Create emission factor' })
  @ApiResponse({ status: 201, type: EmissionFactor })
  async createEmissionFactor(
    @Request() req: any,
    @Body()
    data: {
      category: EmissionCategory;
      name: string;
      subcategory?: string;
      region: string;
      country?: string;
      value: number;
      unit: string;
      source: string;
      sourceYear?: string;
      uncertainty?: Record<string, any>;
      metadata?: Record<string, any>;
    },
  ): Promise<EmissionFactor> {
    return this.sService.createEmissionFactor(req.user.organization_id, req.user.id, data);
  }

  @Get('emission-factors')
  @Roles(UserRole.OWNER, UserRole.ORG_ADMIN, UserRole.PROCUREMENT_MANAGER, UserRole.VIEWER)
  @ApiOperation({ summary: 'List emission factors' })
  @ApiResponse({ status: 200, type: [EmissionFactor] })
  @ApiQuery({ name: 'category', enum: EmissionCategory, required: false })
  @ApiQuery({ name: 'region', required: false })
  @ApiQuery({ name: 'isActive', type: Boolean, required: false })
  async getEmissionFactors(
    @Request() req: any,
    @Query() query: { category?: EmissionCategory; region?: string; isActive?: boolean },
  ): Promise<EmissionFactor[]> {
    return this.sService.getEmissionFactors(req.user.organization_id, query);
  }

  // ==================== SUSTAINABILITY TARGETS ====================

  @Post('targets')
  @Roles(UserRole.OWNER, UserRole.ORG_ADMIN)
  @ApiOperation({ summary: 'Create sustainability target' })
  @ApiResponse({ status: 201, type: SustainabilityTarget })
  async createTarget(
    @Request() req: any,
    @Body()
    data: {
      type: SustainabilityTargetType;
      name: string;
      description?: string;
      targetValue: number;
      targetUnit: string;
      baselineValue?: number;
      baselineYear: string;
      targetYear: string;
      milestones?: Array<{ year: number; targetValue: number }>;
      scopeBoundary?: Record<string, any>;
      methodology?: Record<string, any>;
      metadata?: Record<string, any>;
    },
  ): Promise<SustainabilityTarget> {
    return this.sService.createTarget(req.user.organization_id, req.user.id, {
      ...data,
      baselineYear: new Date(data.baselineYear),
      targetYear: new Date(data.targetYear),
    });
  }

  @Get('targets')
  @Roles(UserRole.OWNER, UserRole.ORG_ADMIN, UserRole.PROCUREMENT_MANAGER, UserRole.VIEWER)
  @ApiOperation({ summary: 'List sustainability targets' })
  @ApiResponse({ status: 200, type: [SustainabilityTarget] })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'type', enum: SustainabilityTargetType, required: false })
  async getTargets(
    @Request() req: any,
    @Query() query: { status?: string; type?: SustainabilityTargetType },
  ): Promise<SustainabilityTarget[]> {
    return this.sService.getTargets(req.user.organization_id, query);
  }

  // ==================== SUSTAINABILITY REPORTS ====================

  @Post('reports')
  @Roles(UserRole.OWNER, UserRole.ORG_ADMIN, UserRole.PROCUREMENT_MANAGER)
  @ApiOperation({ summary: 'Create sustainability report' })
  @ApiResponse({ status: 201, type: SustainabilityReport })
  async createReport(
    @Request() req: any,
    @Body()
    data: {
      framework: SustainabilityReportingFramework;
      reportingPeriod: string;
      periodStart: string;
      periodEnd: string;
      content: Record<string, any>;
      disclosures?: Record<string, any>;
      metrics?: Record<string, any>;
      filePath?: string;
    },
  ): Promise<SustainabilityReport> {
    return this.sService.createReport(req.user.organization_id, req.user.id, {
      ...data,
      periodStart: new Date(data.periodStart),
      periodEnd: new Date(data.periodEnd),
    });
  }

  @Post('reports/:id/publish')
  @Roles(UserRole.OWNER, UserRole.ORG_ADMIN)
  @ApiOperation({ summary: 'Publish sustainability report' })
  @ApiResponse({ status: 200, type: SustainabilityReport })
  async publishReport(@Request() req: any, @Param('id') id: string): Promise<SustainabilityReport> {
    return this.sService.publishReport(req.user.organization_id, id, req.user.id);
  }

  @Get('reports')
  @Roles(UserRole.OWNER, UserRole.ORG_ADMIN, UserRole.PROCUREMENT_MANAGER, UserRole.VIEWER)
  @ApiOperation({ summary: 'List sustainability reports' })
  @ApiResponse({ status: 200, type: [SustainabilityReport] })
  @ApiQuery({ name: 'framework', enum: SustainabilityReportingFramework, required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'periodStart', required: false })
  @ApiQuery({ name: 'periodEnd', required: false })
  async getReports(
    @Request() req: any,
    @Query() query: {
      framework?: SustainabilityReportingFramework;
      status?: string;
      periodStart?: string;
      periodEnd?: string;
    },
  ): Promise<SustainabilityReport[]> {
    return this.sService.getReports(req.user.organization_id, {
      ...query,
      periodStart: query.periodStart ? new Date(query.periodStart) : undefined,
      periodEnd: query.periodEnd ? new Date(query.periodEnd) : undefined,
    });
  }

  // ==================== SUPPLIER SUSTAINABILITY ====================

  @Post('supplier-assessments')
  @Roles(UserRole.OWNER, UserRole.ORG_ADMIN, UserRole.PROCUREMENT_MANAGER)
  @ApiOperation({ summary: 'Create supplier sustainability assessment' })
  @ApiResponse({ status: 201, type: SupplierSustainabilityAssessment })
  async createSupplierAssessment(
    @Request() req: any,
    @Body()
    data: {
      supplierId: string;
      assessmentDate: string;
      assessmentType: SupplierSustainabilityAssessment['assessment_type'];
      overallScore?: number;
      environmentalScore?: Record<string, any>;
      socialScore?: Record<string, any>;
      governanceScore?: Record<string, any>;
      findings?: Array<any>;
      actionPlan?: Record<string, any>;
      metadata?: Record<string, any>;
    },
  ): Promise<SupplierSustainabilityAssessment> {
    return this.sService.createSupplierAssessment(req.user.organization_id, req.user.id, {
      ...data,
      assessmentDate: new Date(data.assessmentDate),
    } as any);
  }

  @Get('supplier-assessments')
  @Roles(UserRole.OWNER, UserRole.ORG_ADMIN, UserRole.PROCUREMENT_MANAGER, UserRole.VIEWER)
  @ApiOperation({ summary: 'List supplier sustainability assessments' })
  @ApiResponse({ status: 200, type: [SupplierSustainabilityAssessment] })
  @ApiQuery({ name: 'supplierId', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'fromDate', required: false })
  @ApiQuery({ name: 'toDate', required: false })
  async getSupplierAssessments(
    @Request() req: any,
    @Query() query: { supplierId?: string; status?: string; fromDate?: string; toDate?: string },
  ): Promise<SupplierSustainabilityAssessment[]> {
    return this.sService.getSupplierAssessments(req.user.organization_id, {
      ...query,
      fromDate: query.fromDate ? new Date(query.fromDate) : undefined,
      toDate: query.toDate ? new Date(query.toDate) : undefined,
    });
  }

  // ==================== PRODUCT SUSTAINABILITY ====================

  @Post('product-sustainability')
  @Roles(UserRole.OWNER, UserRole.ORG_ADMIN, UserRole.PROCUREMENT_MANAGER)
  @ApiOperation({ summary: 'Create product sustainability record' })
  @ApiResponse({ status: 201, type: ProductSustainability })
  async createProductSustainability(
    @Request() req: any,
    @Body()
    data: {
      productId: string;
      carbonFootprint?: number;
      carbonFootprintUnit?: string;
      lifecycleAssessment?: Record<string, any>;
      materialComposition?: Record<string, any>;
      recyclability?: Record<string, any>;
      circularityIndicators?: Record<string, any>;
      certifications?: Array<any>;
      environmentalClaims?: Record<string, any>;
      socialClaims?: Record<string, any>;
      metadata?: Record<string, any>;
    },
  ): Promise<ProductSustainability> {
    return this.sService.createProductSustainability(req.user.organization_id, req.user.id, data);
  }

  @Get('product-sustainability')
  @Roles(UserRole.OWNER, UserRole.ORG_ADMIN, UserRole.PROCUREMENT_MANAGER, UserRole.VIEWER)
  @ApiOperation({ summary: 'List product sustainability records' })
  @ApiResponse({ status: 200, type: [ProductSustainability] })
  @ApiQuery({ name: 'productId', required: false })
  async getProductSustainability(@Request() req: any, @Query('productId') productId?: string): Promise<ProductSustainability[]> {
    return this.sService.getProductSustainability(req.user.organization_id, { productId });
  }

  // ==================== INITIATIVES ====================

  @Post('initiatives')
  @Roles(UserRole.OWNER, UserRole.ORG_ADMIN, UserRole.PROCUREMENT_MANAGER)
  @ApiOperation({ summary: 'Create sustainability initiative' })
  @ApiResponse({ status: 201, type: SustainabilityInitiative })
  async createInitiative(
    @Request() req: any,
    @Body()
    data: {
      name: string;
      description?: string;
      category: SustainabilityInitiative['category'];
      estimatedInvestment?: number;
      estimatedEmissionReduction?: number;
      kpis?: Record<string, any>;
      startDate?: string;
      targetDate?: string;
      ownerId?: string;
      metadata?: Record<string, any>;
    },
  ): Promise<SustainabilityInitiative> {
    return this.sService.createInitiative(req.user.organization_id, req.user.id, {
      ...data,
      startDate: data.startDate ? new Date(data.startDate) : undefined,
      targetDate: data.targetDate ? new Date(data.targetDate) : undefined,
    });
  }

  @Put('initiatives/:id')
  @Roles(UserRole.OWNER, UserRole.ORG_ADMIN, UserRole.PROCUREMENT_MANAGER)
  @ApiOperation({ summary: 'Update initiative progress' })
  @ApiResponse({ status: 200, type: SustainabilityInitiative })
  async updateInitiative(
    @Request() req: any,
    @Param('id') id: string,
    @Body()
    data: {
      status?: SustainabilityInitiative['status'];
      actualInvestment?: number;
      actualEmissionReduction?: number;
      kpis?: Record<string, any>;
      completionDate?: string;
    },
  ): Promise<SustainabilityInitiative> {
    return this.sService.updateInitiativeProgress(req.user.organization_id, id, req.user.id, {
      ...data,
      completionDate: data.completionDate ? new Date(data.completionDate) : undefined,
    });
  }

  @Get('initiatives')
  @Roles(UserRole.OWNER, UserRole.ORG_ADMIN, UserRole.PROCUREMENT_MANAGER, UserRole.VIEWER)
  @ApiOperation({ summary: 'List sustainability initiatives' })
  @ApiResponse({ status: 200, type: [SustainabilityInitiative] })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'category', required: false })
  @ApiQuery({ name: 'ownerId', required: false })
  async getInitiatives(
    @Request() req: any,
    @Query() query: { status?: string; category?: string; ownerId?: string },
  ): Promise<SustainabilityInitiative[]> {
    return this.sService.getInitiatives(req.user.organization_id, query);
  }

  // ==================== ANALYTICS ====================

  @Get('analytics')
  @Roles(UserRole.OWNER, UserRole.ORG_ADMIN, UserRole.PROCUREMENT_MANAGER, UserRole.VIEWER)
  @ApiOperation({ summary: 'Get sustainability analytics' })
  @ApiResponse({ status: 200, type: [SustainabilityAnalytics] })
  @ApiQuery({ name: 'metricType', required: false })
  @ApiQuery({ name: 'fromDate', required: false })
  @ApiQuery({ name: 'toDate', required: false })
  @ApiQuery({ name: 'limit', type: Number, required: false })
  async getAnalytics(
    @Request() req: any,
    @Query() query: { metricType?: string; fromDate?: string; toDate?: string; limit?: number },
  ): Promise<SustainabilityAnalytics[]> {
    return this.sService.getAnalytics(req.user.organization_id, {
      ...query,
      fromDate: query.fromDate ? new Date(query.fromDate) : undefined,
      toDate: query.toDate ? new Date(query.toDate) : undefined,
    });
  }
}