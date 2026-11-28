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
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiQuery } from '@nestjs/swagger';
import { SupplierDiversityService } from './supplier-diversity.service';
import { CertificationService } from './services/certification.service';
import { DiversityAnalyticsService } from './services/diversity-analytics.service';
import { ReportingService } from './services/reporting.service';
import { SupplierDiversityProfileEntity, DiversityCategory, CertificationStatus } from './entities/supplier-diversity-profile.entity';
import { CertificationEntity, CertifyingBody, CertificationCategory, CertificationStatus as CertStatus } from './entities/certification.entity';
import { DiversityMetricEntity, MetricType, MetricPeriod, MetricCategory } from './entities/diversity-metric.entity';
import { DiversityReportEntity, ReportType, ReportFormat, ReportStatus } from './entities/diversity-report.entity';
import { SpendAnalysisEntity, SpendPeriod, SpendCategory } from './entities/spend-analysis.entity';

@ApiTags('supplier-diversity')
@Controller('api/v1/private/supplier-diversity')
export class SupplierDiversityController {
  constructor(
    private readonly diversityService: SupplierDiversityService,
    private readonly certificationService: CertificationService,
    private readonly analyticsService: DiversityAnalyticsService,
    private readonly reportingService: ReportingService,
  ) {}

  // Profiles
  @Post('profiles')
  @ApiOperation({ summary: 'Create or update supplier diversity profile' })
  async createProfile(@Body() body: Partial<SupplierDiversityProfileEntity> & { organizationId: string }) {
    const { organizationId, ...updates } = body;
    const profile = await this.certificationService.updateProfile(organizationId, updates);
    return { profile };
  }

  @Get('profiles/:organizationId')
  @ApiOperation({ summary: 'Get supplier diversity profile' })
  async getProfile(@Param('organizationId') organizationId: string) {
    const profile = await this.certificationService.getOrCreateProfile(organizationId);
    return { profile };
  }

  // Certifications
  @Post('certifications')
  @ApiOperation({ summary: 'Add certification' })
  async addCertification(@Body() body: {
    organizationId: string;
    category: CertificationCategory;
    certifyingBody: CertifyingBody;
    certificateNumber: string;
    certificateName?: string;
    issuedAt?: string;
    expiresAt?: string;
    scope?: CertificationEntity['scope'];
  }) {
    const certification = await this.certificationService.addCertification({
      ...body,
      issuedAt: body.issuedAt ? new Date(body.issuedAt) : undefined,
      expiresAt: body.expiresAt ? new Date(body.expiresAt) : undefined,
    });
    return { certification };
  }

  @Get('certifications')
  @ApiOperation({ summary: 'List certifications' })
  @ApiQuery({ name: 'category', required: false, enum: CertificationCategory })
  @ApiQuery({ name: 'status', required: false, enum: CertStatus })
  @ApiQuery({ name: 'certifyingBody', required: false, enum: CertifyingBody })
  async getCertifications(
    @Query('organizationId') organizationId: string,
    @Query('category') category?: CertificationCategory,
    @Query('status') status?: CertStatus,
    @Query('certifyingBody') certifyingBody?: CertifyingBody,
  ) {
    const certifications = await this.certificationService.getCertifications(organizationId, { category, status, certifyingBody });
    return { certifications };
  }

  @Put('certifications/:id')
  @ApiOperation({ summary: 'Update certification' })
  async updateCertification(@Param('id') id: string, @Body() body: Partial<CertificationEntity>) {
    const certification = await this.certificationService.updateCertification(id, body);
    return { certification };
  }

  @Post('certifications/:id/renew')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Renew certification' })
  async renewCertification(
    @Param('id') id: string,
    @Body() body: { newExpiryDate: string; renewalFee?: number; verifiedBy: string },
  ) {
    const certification = await this.certificationService.renewCertification(id, {
      newExpiryDate: new Date(body.newExpiryDate),
      renewalFee: body.renewalFee,
      verifiedBy: body.verifiedBy,
    });
    return { certification };
  }

  @Post('certifications/:id/revoke')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Revoke certification' })
  async revokeCertification(@Param('id') id: string, @Body() body: { reason: string }) {
    const certification = await this.certificationService.revokeCertification(id, body.reason);
    return { certification };
  }

  @Post('certifications/:id/verify')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verify certification' })
  async verifyCertification(
    @Param('id') id: string,
    @Body() body: {
      verifiedBy: string;
      method: 'document_review' | 'site_visit' | 'interview' | 'third_party_audit';
      documentsReviewed: string[];
    },
  ) {
    const certification = await this.certificationService.verifyCertification(id, body);
    return { certification };
  }

  @Get('certifications/expiring')
  @ApiOperation({ summary: 'Get expiring certifications' })
  @ApiQuery({ name: 'days', required: false, type: Number })
  async getExpiringCertifications(@Query('days') days?: number) {
    const certifications = await this.certificationService.getExpiringCertifications(days);
    return { certifications };
  }

  @Get('certifications/stats')
  @ApiOperation({ summary: 'Get certification statistics' })
  async getCertificationStats(@Query('organizationId') organizationId: string) {
    const stats = await this.certificationService.getCertificationStats(organizationId);
    return { stats };
  }

  // Analytics
  @Get('analytics/spend')
  @ApiOperation({ summary: 'Get spend analytics' })
  @ApiQuery({ name: 'from', required: true })
  @ApiQuery({ name: 'to', required: true })
  async getSpendAnalytics(
    @Query('organizationId') organizationId: string,
    @Query('from') from: string,
    @Query('to') to: string,
  ) {
    const metrics = await this.analyticsService.calculateSpendMetrics(organizationId, new Date(from), new Date(to));
    return { metrics };
  }

  @Get('analytics/trends')
  @ApiOperation({ summary: 'Get diversity trends' })
  @ApiQuery({ name: 'metricType', required: true, enum: MetricType })
  @ApiQuery({ name: 'periods', required: false, type: Number })
  async getTrends(
    @Query('organizationId') organizationId: string,
    @Query('metricType') metricType: MetricType,
    @Query('periods') periods?: number,
  ) {
    const trends = await this.analyticsService.getDiversityTrends(organizationId, metricType, periods);
    return { trends };
  }

  @Get('analytics/categories')
  @ApiOperation({ summary: 'Get category breakdown' })
  @ApiQuery({ name: 'from', required: true })
  @ApiQuery({ name: 'to', required: true })
  async getCategoryBreakdown(
    @Query('organizationId') organizationId: string,
    @Query('from') from: string,
    @Query('to') to: string,
  ) {
    const breakdown = await this.analyticsService.getCategoryBreakdown(organizationId, new Date(from), new Date(to));
    return { breakdown };
  }

  @Get('analytics/concentration')
  @ApiOperation({ summary: 'Get supplier concentration' })
  @ApiQuery({ name: 'from', required: true })
  @ApiQuery({ name: 'to', required: true })
  @ApiQuery({ name: 'topN', required: false, type: Number })
  async getConcentration(
    @Query('organizationId') organizationId: string,
    @Query('from') from: string,
    @Query('to') to: string,
    @Query('topN') topN?: number,
  ) {
    const concentration = await this.analyticsService.getSupplierConcentration(organizationId, new Date(from), new Date(to), topN);
    return { concentration };
  }

  @Get('analytics/economic-impact')
  @ApiOperation({ summary: 'Get economic impact analysis' })
  @ApiQuery({ name: 'from', required: true })
  @ApiQuery({ name: 'to', required: true })
  async getEconomicImpact(
    @Query('organizationId') organizationId: string,
    @Query('from') from: string,
    @Query('to') to: string,
  ) {
    const impact = await this.analyticsService.calculateEconomicImpact(organizationId, new Date(from), new Date(to));
    return { impact };
  }

  @Get('analytics/goals')
  @ApiOperation({ summary: 'Get goal tracking' })
  @ApiQuery({ name: 'from', required: true })
  @ApiQuery({ name: 'to', required: true })
  async getGoals(
    @Query('organizationId') organizationId: string,
    @Query('from') from: string,
    @Query('to') to: string,
  ) {
    const goals = await this.analyticsService.getGoalTracking(organizationId, new Date(from), new Date(to));
    return { goals };
  }

  @Get('analytics/benchmarks')
  @ApiOperation({ summary: 'Get peer benchmarks' })
  @ApiQuery({ name: 'from', required: true })
  @ApiQuery({ name: 'to', required: true })
  @ApiQuery({ name: 'naics', required: false })
  async getBenchmarks(
    @Query('organizationId') organizationId: string,
    @Query('from') from: string,
    @Query('to') to: string,
    @Query('naics') naics?: string,
  ) {
    const benchmarks = await this.analyticsService.benchmarkAgainstPeers(organizationId, naics || '', new Date(from), new Date(to));
    return { benchmarks };
  }

  // Reports
  @Post('reports')
  @ApiOperation({ summary: 'Generate diversity report' })
  async generateReport(@Body() body: {
    organizationId: string;
    reportType: ReportType;
    title: string;
    periodStart: string;
    periodEnd: string;
    format?: ReportFormat;
    configuration?: DiversityReportEntity['configuration'];
    generatedBy: string;
  }) {
    const report = await this.reportingService.generateReport({
      ...body,
      periodStart: new Date(body.periodStart),
      periodEnd: new Date(body.periodEnd),
    });
    return { report };
  }

  @Get('reports')
  @ApiOperation({ summary: 'List reports' })
  @ApiQuery({ name: 'status', required: false, enum: ReportStatus })
  @ApiQuery({ name: 'type', required: false, enum: ReportType })
  @ApiQuery({ name: 'fromDate', required: false })
  @ApiQuery({ name: 'toDate', required: false })
  async getReports(
    @Query('organizationId') organizationId: string,
    @Query('status') status?: ReportStatus,
    @Query('type') type?: ReportType,
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
  ) {
    const reports = await this.reportingService.getReports(organizationId, { status, type, fromDate: fromDate ? new Date(fromDate) : undefined, toDate: toDate ? new Date(toDate) : undefined });
    return { reports };
  }

  @Get('reports/:id')
  @ApiOperation({ summary: 'Get report details' })
  async getReport(@Param('id') id: string) {
    const report = await this.reportingService.getReport(id);
    if (!report) return { report: null };
    return { report };
  }

  @Delete('reports/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete report' })
  async deleteReport(@Param('id') id: string) {
    await this.reportingService.deleteReport(id);
  }

  @Get('reports/scheduled')
  @ApiOperation({ summary: 'Get scheduled/draft reports' })
  async getScheduledReports(@Query('organizationId') organizationId: string) {
    const reports = await this.reportingService.getScheduledReports(organizationId);
    return { reports };
  }

  // System
  @Get('health')
  @ApiOperation({ summary: 'Get system health' })
  async getHealth() {
    const health = await this.diversityService.getSystemHealth();
    return { health };
  }
}