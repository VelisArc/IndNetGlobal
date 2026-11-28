import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { DiversityReportEntity, ReportType, ReportFormat, ReportStatus } from '../entities/diversity-report.entity';
import { DiversityAnalyticsService } from './diversity-analytics.service';
import { CertificationService } from './certification.service';
import { EventEmitter2 } from '@nestjs/event-emitter';

interface ReportGenerationOptions {
  organizationId: string;
  reportType: ReportType;
  title: string;
  periodStart: Date;
  periodEnd: Date;
  format?: ReportFormat;
  configuration?: DiversityReportEntity['configuration'];
  generatedBy: string;
}

@Injectable()
export class ReportingService {
  private readonly logger = new Logger(ReportingService.name);

  constructor(
    @InjectRepository(DiversityReportEntity)
    private readonly reportRepo: Repository<DiversityReportEntity>,
    private readonly analyticsService: DiversityAnalyticsService,
    private readonly certificationService: CertificationService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async generateReport(options: ReportGenerationOptions): Promise<DiversityReportEntity> {
    const report = this.reportRepo.create({
      organization_id: options.organizationId,
      report_type: options.reportType,
      title: options.title,
      description: `${options.reportType} for period ${options.periodStart.toISOString().split('T')[0]} to ${options.periodEnd.toISOString().split('T')[0]}`,
      period_start: options.periodStart,
      period_end: options.periodEnd,
      format: options.format || ReportFormat.PDF,
      status: ReportStatus.GENERATING,
      configuration: options.configuration,
      generated_by: options.generatedBy,
    });

    const saved = await this.reportRepo.save(report);

    // Generate report asynchronously
    this.buildReport(saved.id).catch(err => {
      this.logger.error(`Report generation failed: ${err.message}`);
      this.failReport(saved.id, err.message);
    });

    return saved;
  }

  private async buildReport(reportId: string): Promise<void> {
    const report = await this.reportRepo.findOne({ where: { id: reportId } });
    if (!report) return;

    try {
      // Gather data based on report type
      const data = await this.gatherReportData(report);

      // Generate key findings
      const findings = await this.generateKeyFindings(report, data);

      // Generate recommendations
      const recommendations = await this.generateRecommendations(report, data);

      // In real implementation, generate actual file (PDF, Excel, etc.)
      // const fileUrl = await this.generateFile(report, data, findings, recommendations);

      report.data_snapshot = data;
      report.key_findings = findings;
      report.recommendations = recommendations;
      report.status = ReportStatus.COMPLETED;
      report.generated_at = new Date();
      report.file_url = `reports/${report.id}.${report.format}`; // Placeholder

      await this.reportRepo.save(report);

      this.eventEmitter.emit('supplier_diversity.report_generated', {
        reportId: report.id,
        type: report.report_type,
        period: `${report.period_start} to ${report.period_end}`,
      });

    } catch (error) {
      await this.failReport(reportId, error.message);
    }
  }

  private async gatherReportData(report: DiversityReportEntity): Promise<Record<string, any>> {
    const config: Partial<DiversityReportEntity['configuration']> = report.configuration || {};
    const data: Record<string, any> = {
      period: { start: report.period_start, end: report.period_end },
      generatedAt: new Date(),
    };

    // Spend metrics
    if (config.include_tier1 !== false) {
      const spendMetrics = await this.analyticsService.calculateSpendMetrics(
        report.organization_id,
        report.period_start,
        report.period_end
      );
      data.spendMetrics = spendMetrics;
    }

    // Category breakdown
    if (config.categories?.length) {
      const categoryBreakdown = await this.analyticsService.getCategoryBreakdown(
        report.organization_id,
        report.period_start,
        report.period_end
      );
      data.categoryBreakdown = categoryBreakdown;
    }

    // Supplier concentration
    const concentration = await this.analyticsService.getSupplierConcentration(
      report.organization_id,
      report.period_start,
      report.period_end
    );
    data.supplierConcentration = concentration;

    // Economic impact
    const economicImpact = await this.analyticsService.calculateEconomicImpact(
      report.organization_id,
      report.period_start,
      report.period_end
    );
    data.economicImpact = economicImpact;

    // Goal tracking
    const goals = await this.analyticsService.getGoalTracking(
      report.organization_id,
      report.period_start,
      report.period_end
    );
    data.goalTracking = goals;

    // Benchmarks
    const benchmarks = await this.analyticsService.benchmarkAgainstPeers(
      report.organization_id,
      '', // Would need NAICS
      report.period_start,
      report.period_end
    );
    data.benchmarks = benchmarks;

    // Certifications
    const certStats = await this.certificationService.getCertificationStats(report.organization_id);
    data.certifications = certStats;

    return data;
  }

  private async generateKeyFindings(
    report: DiversityReportEntity,
    data: Record<string, any>
  ): Promise<DiversityReportEntity['key_findings']> {
    const findings = [];

    if (data.spendMetrics) {
      const sm = data.spendMetrics;
      findings.push({
        title: 'Overall Diverse Spend',
        description: `Diverse spend was $${(sm.diverseSpend / 1e6).toFixed(2)}M (${sm.diversePercentage.toFixed(1)}%) of $${(sm.totalSpend / 1e6).toFixed(2)}M total spend`,
        metric_value: sm.diversePercentage,
        comparison: sm.diversePercentage > 15 ? 'increase' : sm.diversePercentage > 10 ? 'stable' : 'decrease',
        significance: sm.diversePercentage > 15 ? 'high' : sm.diversePercentage > 10 ? 'medium' : 'low',
      });

      if (sm.tier1DiversePercentage !== sm.tier2DiversePercentage) {
        findings.push({
          title: 'Tier 1 vs Tier 2 Diversity Gap',
          description: `Tier 1 diverse spend: ${sm.tier1DiversePercentage.toFixed(1)}% vs Tier 2: ${sm.tier2DiversePercentage.toFixed(1)}%`,
          metric_value: Math.abs(sm.tier1DiversePercentage - sm.tier2DiversePercentage),
          comparison: sm.tier1DiversePercentage > sm.tier2DiversePercentage ? 'increase' : 'decrease',
          significance: 'high',
        });
      }
    }

    if (data.categoryBreakdown) {
      const topCategory = data.categoryBreakdown[0];
      if (topCategory) {
        findings.push({
          title: `Top Diverse Category: ${topCategory.category}`,
          description: `${topCategory.category} represents ${topCategory.percentage.toFixed(1)}% of diverse spend ($${(topCategory.spend / 1e6).toFixed(2)}M)`,
          metric_value: topCategory.percentage,
          comparison: 'stable',
          significance: 'medium',
        });
      }
    }

    if (data.goalTracking) {
      const offTrack = data.goalTracking.filter((g: any) => !g.onTrack);
      if (offTrack.length > 0) {
        findings.push({
          title: 'Diversity Goals Off Track',
          description: `${offTrack.length} diversity categories are not meeting their goals`,
          metric_value: offTrack.length,
          comparison: 'decrease',
          significance: 'high',
        });
      }
    }

    if (data.benchmarks) {
      findings.push({
        title: 'Industry Benchmark Comparison',
        description: `Organization is at ${data.benchmarks.percentile}th percentile for diverse spend vs industry`,
        metric_value: data.benchmarks.percentile,
        comparison: data.benchmarks.percentile > 50 ? 'increase' : 'decrease',
        significance: data.benchmarks.percentile > 75 ? 'high' : 'medium',
      });
    }

    return findings;
  }

  private async generateRecommendations(
    report: DiversityReportEntity,
    data: Record<string, any>
  ): Promise<DiversityReportEntity['recommendations']> {
    const recommendations = [];

    if (data.benchmarks?.gaps) {
      for (const gap of data.benchmarks.gaps) {
        recommendations.push({
          priority: gap.priority,
          title: `Increase ${gap.category} Supplier Spend`,
          description: `Close ${gap.gap.toFixed(1)}% gap to reach 10% minimum threshold for ${gap.category}`,
          expected_impact: `Increase diverse spend by ${gap.gap.toFixed(1)}%`,
          effort: gap.priority === 'high' ? 'high' : 'medium',
          owner: 'Procurement Lead',
          due_date: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000),
        });
      }
    }

    if (data.goalTracking) {
      const offTrack = data.goalTracking.filter((g: any) => !g.onTrack);
      for (const g of offTrack) {
        recommendations.push({
          priority: 'high',
          title: `Address ${g.category} Goal Shortfall`,
          description: `${g.category} is ${Math.abs(g.variance).toFixed(1)}% below target of ${g.goalPercentage}%`,
          expected_impact: `Achieve ${g.category} diversity goal`,
          effort: 'high',
          owner: 'Category Manager',
          due_date: new Date(Date.now() + 120 * 24 * 60 * 60 * 1000),
        });
      }
    }

    if (data.spendMetrics?.tier2DiversePercentage && data.spendMetrics.tier2DiversePercentage < 5) {
      recommendations.push({
        priority: 'medium',
        title: 'Develop Tier 2 Diversity Program',
        description: 'Tier 2 diverse spend is below 5%. Implement subcontractor diversity tracking and requirements.',
        expected_impact: 'Increase Tier 2 diverse spend to 10%+',
        effort: 'high',
        owner: 'Supplier Diversity Manager',
        due_date: new Date(Date.now() + 180 * 24 * 60 * 60 * 1000),
      });
    }

    if (data.certifications?.expiring && data.certifications.expiring > 0) {
      recommendations.push({
        priority: 'high',
        title: 'Renew Expiring Certifications',
        description: `${data.certifications.expiring} supplier certifications expiring within 90 days`,
        expected_impact: 'Maintain certified diverse supplier base',
        effort: 'low',
        owner: 'Supplier Diversity Coordinator',
        due_date: new Date(Date.now() + 60 * 24 * 60 * 60 * 1000),
      });
    }

    return recommendations;
  }

  private async failReport(reportId: string, error: string): Promise<void> {
    const report = await this.reportRepo.findOneBy({ id: reportId });
    if (!report) return;
    report.status = ReportStatus.FAILED;
    report.metadata = { ...report.metadata, error, failedAt: new Date().toISOString() };
    await this.reportRepo.save(report);
  }

  async getReport(id: string): Promise<DiversityReportEntity | null> {
    return this.reportRepo.findOne({ where: { id } });
  }

  async getReports(organizationId: string, filters?: {
    status?: ReportStatus;
    type?: ReportType;
    fromDate?: Date;
    toDate?: Date;
  }): Promise<DiversityReportEntity[]> {
    const query = this.reportRepo.createQueryBuilder('r')
      .where('r.organization_id = :orgId', { orgId: organizationId });

    if (filters?.status) {
      query.andWhere('r.status = :status', { status: filters.status });
    }
    if (filters?.type) {
      query.andWhere('r.report_type = :type', { type: filters.type });
    }
    if (filters?.fromDate) {
      query.andWhere('r.period_start >= :fromDate', { fromDate: filters.fromDate });
    }
    if (filters?.toDate) {
      query.andWhere('r.period_end <= :toDate', { toDate: filters.toDate });
    }

    return query.orderBy('r.created_at', 'DESC').getMany();
  }

  async deleteReport(id: string): Promise<boolean> {
    const result = await this.reportRepo.delete(id);
    return (result.affected || 0) > 0;
  }

  async getScheduledReports(organizationId: string): Promise<DiversityReportEntity[]> {
    return this.reportRepo.find({
      where: {
        organization_id: organizationId,
        status: ReportStatus.DRAFT,
      },
      order: { created_at: 'DESC' },
    });
  }
}
