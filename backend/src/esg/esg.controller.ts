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
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiQuery, ApiParam, ApiBody } from '@nestjs/swagger';
import { CurrentOrganization } from '../auth/decorators/current-organization.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { User } from '../iam/entities/user.entity';
import { ESGService } from './esg.service';
import {
  ESGAssessment,
  ESGCategory,
  ESGMetricType,
  ESGReportingFramework,
  ESGAssessmentStatus,
  ESGAssessmentCreateRequest,
  ESGReportRequest,
  ESGBenchmarkRequest,
} from './entities/esg.entity';
import * as __decoratedTypes0 from './entities/esg.entity';
import {
  CarbonEmission,
  EmissionScope,
  EmissionSource,
  EmissionFactorSource,
  CarbonCredit,
  CarbonCreditType,
  CarbonCreditStatus,
  CarbonEmissionCreateRequest,
  CarbonFootprintRequest,
  CarbonFootprintResult,
  CarbonCreditCreateRequest,
  CarbonCreditRetirementRequest,
} from './entities/carbon.entity';
import * as __decoratedTypes1 from './entities/carbon.entity';

@ApiTags('ESG (Environmental, Social, Governance)')
@Controller('api/v1/private/esg')
export class ESGController {
  constructor(private readonly esgService: ESGService) {}

  // ============================================================
  // ESG Assessments
  // ============================================================

  @Post('assessments')
  @ApiOperation({ summary: 'Create an ESG assessment' })
  @ApiResponse({ status: 201, description: 'Assessment created' })
  async createAssessment(@Body() request: __decoratedTypes0.ESGAssessmentCreateRequest) {
    if (!request.organization_id) throw new BadRequestException('organization_id is required');
    if (!request.assessment_date) throw new BadRequestException('assessment_date is required');
    if (!request.frameworks || request.frameworks.length === 0) throw new BadRequestException('frameworks is required');
    if (!request.metrics || request.metrics.length === 0) throw new BadRequestException('metrics is required');
    return this.esgService.createAssessment(request);
  }

  @Get('assessments')
  @ApiOperation({ summary: 'List ESG assessments' })
  @ApiQuery({ name: 'organization_id', required: true })
  @ApiQuery({ name: 'supplier_id', required: false })
  @ApiQuery({ name: 'status', required: false, enum: ESGAssessmentStatus })
  @ApiQuery({ name: 'from', required: false })
  @ApiQuery({ name: 'to', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listAssessments(
    @Query('organization_id') organizationId: string,
    @Query('supplier_id') supplierId?: string,
    @Query('status') status?: ESGAssessmentStatus,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('page') page: number = 1,
    @Query('limit') limit: number = 20,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.esgService.listAssessments(organizationId, {
      supplier_id: supplierId,
      status,
      from: from ? new Date(from) : undefined,
      to: to ? new Date(to) : undefined,
      page,
      limit,
    });
  }

  @Get('assessments/:id')
  @ApiOperation({ summary: 'Get ESG assessment' })
  @ApiParam({ name: 'id', description: 'Assessment ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  async getAssessment(
    @Param('id') assessmentId: string,
    @Query('organization_id') organizationId: string,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.esgService.getAssessment(organizationId, assessmentId);
  }

  @Post('assessments/:id/submit')
  @ApiOperation({ summary: 'Submit assessment for review' })
  @ApiParam({ name: 'id', description: 'Assessment ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  @ApiQuery({ name: 'submitted_by', required: true })
  async submitAssessment(
    @Param('id') assessmentId: string,
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.esgService.submitAssessment(organizationId, assessmentId, user.id);
  }

  @Post('assessments/:id/review')
  @ApiOperation({ summary: 'Review assessment' })
  @ApiParam({ name: 'id', description: 'Assessment ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  @ApiQuery({ name: 'reviewed_by', required: true })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        approved: { type: 'boolean' },
        comments: { type: 'string' },
      },
      required: ['approved'],
    },
  })
  async reviewAssessment(
    @Param('id') assessmentId: string,
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Body() body: { approved: boolean; comments?: string },
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    if (typeof body.approved !== 'boolean') throw new BadRequestException('approved must be a boolean');
    return this.esgService.reviewAssessment(organizationId, assessmentId, user.id, body.approved, body.comments);
  }

  @Post('reports/generate')
  @ApiOperation({ summary: 'Generate ESG report' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        organization_id: { type: 'string' },
        supplier_id: { type: 'string' },
        framework: { type: 'string', enum: Object.values(ESGReportingFramework) },
        period_start: { type: 'string', format: 'date' },
        period_end: { type: 'string', format: 'date' },
        format: { type: 'string', enum: ['pdf', 'excel', 'json', 'xbrl'] },
      },
      required: ['organization_id', 'framework', 'period_start', 'period_end'],
    },
  })
  async generateReport(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Body() request: __decoratedTypes0.ESGReportRequest,
  ) {
    if (!request.framework) throw new BadRequestException('framework is required');
    if (!request.period_start) throw new BadRequestException('period_start is required');
    if (!request.period_end) throw new BadRequestException('period_end is required');
    return this.esgService.generateReport({ ...request, organization_id: organizationId }, user.id);
  }

  @Get('reports')
  @ApiOperation({ summary: 'List generated ESG reports for the current organization' })
  async listReports(
    @CurrentOrganization() organizationId: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.esgService.listReports(organizationId, Number(page) || 1, Number(limit) || 100);
  }

  @Post('benchmark')
  @ApiOperation({ summary: 'Benchmark ESG metrics against peers' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        organization_id: { type: 'string' },
        industry: { type: 'string' },
        region: { type: 'string' },
        metrics: { type: 'array', items: { type: 'string', enum: Object.values(ESGMetricType) } },
        peer_group: { type: 'string' },
      },
      required: ['organization_id', 'metrics'],
    },
  })
  async benchmark(@Body() request: __decoratedTypes0.ESGBenchmarkRequest) {
    if (!request.organization_id) throw new BadRequestException('organization_id is required');
    if (!request.metrics || request.metrics.length === 0) throw new BadRequestException('metrics is required');
    return this.esgService.benchmark(request);
  }

  @Get('stats')
  @ApiOperation({ summary: 'Get ESG statistics' })
  @ApiQuery({ name: 'organization_id', required: true })
  async getESGStats(@Query('organization_id') organizationId: string) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.esgService.getESGStats(organizationId);
  }

  // ============================================================
  // Carbon Accounting
  // ============================================================

  @Get('carbon/emissions')
  @ApiOperation({ summary: 'List recorded carbon emissions' })
  @ApiQuery({ name: 'organization_id', required: true })
  @ApiQuery({ name: 'scope', required: false, enum: EmissionScope })
  @ApiQuery({ name: 'source', required: false, enum: EmissionSource })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'offset', required: false, type: Number })
  async listEmissions(
    @Query('organization_id') organizationId: string,
    @Query('scope') scope?: EmissionScope,
    @Query('source') source?: EmissionSource,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    const parsedLimit = Number(limit ?? 20);
    const parsedOffset = Number(offset ?? 0);
    if (!Number.isInteger(parsedLimit) || parsedLimit < 1 || parsedLimit > 100 || !Number.isInteger(parsedOffset) || parsedOffset < 0) {
      throw new BadRequestException('limit must be 1-100 and offset must be a non-negative integer');
    }
    return this.esgService.listEmissions(organizationId, {
      scope,
      source,
      limit: parsedLimit,
      offset: parsedOffset,
    });
  }

  @Post('carbon/emissions')
  @ApiOperation({ summary: 'Record a carbon emission' })
  @ApiResponse({ status: 201, description: 'Emission recorded' })
  async recordEmission(@Body() request: __decoratedTypes1.CarbonEmissionCreateRequest) {
    if (!request.organization_id) throw new BadRequestException('organization_id is required');
    if (!request.scope) throw new BadRequestException('scope is required');
    if (!request.source) throw new BadRequestException('source is required');
    if (!request.period_start) throw new BadRequestException('period_start is required');
    if (!request.period_end) throw new BadRequestException('period_end is required');
    if (!request.activity_unit) throw new BadRequestException('activity_unit is required');
    if (request.activity_amount === undefined || !Number.isFinite(Number(request.activity_amount)) || Number(request.activity_amount) < 0) throw new BadRequestException('activity_amount must be a non-negative number');
    if (request.emission_factor === undefined || !Number.isFinite(Number(request.emission_factor)) || Number(request.emission_factor) < 0) throw new BadRequestException('emission_factor must be a non-negative number');
    if (!request.emission_factor_source) throw new BadRequestException('emission_factor_source is required');
    return this.esgService.recordEmission(request);
  }

  @Post('carbon/footprint')
  @ApiOperation({ summary: 'Calculate carbon footprint' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        organization_id: { type: 'string' },
        period_start: { type: 'string', format: 'date' },
        period_end: { type: 'string', format: 'date' },
        scopes: { type: 'array', items: { type: 'string', enum: Object.values(EmissionScope) } },
        include_suppliers: { type: 'boolean' },
        include_shipments: { type: 'boolean' },
      },
      required: ['organization_id', 'period_start', 'period_end'],
    },
  })
  async calculateFootprint(@Body() request: __decoratedTypes1.CarbonFootprintRequest) {
    if (!request.organization_id) throw new BadRequestException('organization_id is required');
    if (!request.period_start) throw new BadRequestException('period_start is required');
    if (!request.period_end) throw new BadRequestException('period_end is required');
    return this.esgService.calculateFootprint(request);
  }

  @Get('carbon/emission-factors')
  @ApiOperation({ summary: 'Get available emission factors' })
  async getEmissionFactors() {
    return this.esgService.getEmissionFactors();
  }

  @Post('carbon/estimate')
  @ApiOperation({ summary: 'Estimate emission for activity' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        source: { type: 'string', enum: Object.values(EmissionSource) },
        activity_amount: { type: 'number' },
        activity_unit: { type: 'string' },
      },
      required: ['source', 'activity_amount', 'activity_unit'],
    },
  })
  async estimateEmission(
    @Body() body: { source: EmissionSource; activity_amount: number; activity_unit: string },
  ) {
    if (!body.source) throw new BadRequestException('source is required');
    if (!body.activity_amount) throw new BadRequestException('activity_amount is required');
    if (!body.activity_unit) throw new BadRequestException('activity_unit is required');
    return this.esgService.estimateEmission(body.source, body.activity_amount, body.activity_unit);
  }

  // ============================================================
  // Carbon Credits
  // ============================================================

  @Post('carbon/credits')
  @ApiOperation({ summary: 'Create a carbon credit' })
  @ApiResponse({ status: 201, description: 'Carbon credit created' })
  async createCarbonCredit(@Body() request: __decoratedTypes1.CarbonCreditCreateRequest) {
    if (!request.organization_id) throw new BadRequestException('organization_id is required');
    if (!request.project_id) throw new BadRequestException('project_id is required');
    if (!request.project_name) throw new BadRequestException('project_name is required');
    if (!request.credit_type) throw new BadRequestException('credit_type is required');
    if (!request.quantity_tonnes) throw new BadRequestException('quantity_tonnes is required');
    return this.esgService.createCarbonCredit(request);
  }

  @Post('carbon/credits/:id/retire')
  @ApiOperation({ summary: 'Retire carbon credits' })
  @ApiParam({ name: 'id', description: 'Credit ID' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        quantity_tonnes: { type: 'number' },
        retirement_reason: { type: 'string' },
      },
      required: ['quantity_tonnes', 'retirement_reason'],
    },
  })
  async retireCarbonCredit(
    @Param('id') creditId: string,
    @CurrentOrganization() organizationId: string,
    @Body() body: __decoratedTypes1.CarbonCreditRetirementRequest,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    if (body.quantity_tonnes === undefined) throw new BadRequestException('quantity_tonnes is required');
    if (!body.retirement_reason) throw new BadRequestException('retirement_reason is required');
    body.credit_id = creditId;
    return this.esgService.retireCarbonCredit(organizationId, body);
  }

  @Get('carbon/credits')
  @ApiOperation({ summary: 'List carbon credits' })
  @ApiQuery({ name: 'organization_id', required: true })
  @ApiQuery({ name: 'status', required: false, enum: CarbonCreditStatus })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async getCarbonCredits(
    @Query('organization_id') organizationId: string,
    @Query('status') status?: CarbonCreditStatus,
    @Query('page') page: number = 1,
    @Query('limit') limit: number = 20,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.esgService.getCarbonCredits(organizationId, { status, page, limit });
  }

  // ============================================================
  // Health Check
  // ============================================================

  @Get('health')
  @ApiOperation({ summary: 'Health check' })
  async healthCheck() {
    return {
      status: 'ok',
      module: 'esg',
      timestamp: new Date().toISOString(),
      services: {
        assessments: 'available',
        carbon_accounting: 'available',
        carbon_credits: 'available',
        reporting: 'available',
        benchmarking: 'available',
      },
    };
  }
}
