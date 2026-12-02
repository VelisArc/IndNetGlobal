import {
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  AnalyticsDashboard,
  AnalyticsDashboardReport,
  AnalyticsKpiScorecard,
  DashboardType,
  ReportStatus,
  ReportFormat,
} from './entities';

@Injectable()
export class AdvancedAnalyticsService {
  constructor(
    @InjectRepository(AnalyticsDashboard)
    private readonly dashboardRepo: Repository<AnalyticsDashboard>,
    @InjectRepository(AnalyticsDashboardReport)
    private readonly reportRepo: Repository<AnalyticsDashboardReport>,
    @InjectRepository(AnalyticsKpiScorecard)
    private readonly kpiRepo: Repository<AnalyticsKpiScorecard>,
  ) {}

  async listDashboards(organizationId: string): Promise<AnalyticsDashboard[]> {
    return this.dashboardRepo.find({
      where: { organization_id: organizationId },
      order: { created_at: 'DESC' },
    });
  }

  async createDashboard(
    organizationId: string,
    actorId: string,
    data: any,
  ): Promise<AnalyticsDashboard> {
    if (data.is_default) {
      await this.dashboardRepo.update(
        { organization_id: organizationId, is_default: true },
        { is_default: false },
      );
    }
    const dashboard = this.dashboardRepo.create({
      organization_id: organizationId,
      name: data.name,
      dashboard_type: data.dashboard_type ?? 'executive',
      widgets: data.widgets ?? [],
      filters: data.filters ?? {},
      is_default: data.is_default ?? false,
      is_public: data.is_public ?? false,
      created_by: actorId,
      updated_by: actorId,
    });
    return this.dashboardRepo.save(dashboard);
  }

  async getDashboard(id: string, organizationId: string): Promise<AnalyticsDashboard> {
    const d = await this.dashboardRepo.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!d) throw new NotFoundException('Dashboard not found');
    return d;
  }

  async deleteDashboard(id: string, organizationId: string): Promise<void> {
    const d = await this.getDashboard(id, organizationId);
    await this.dashboardRepo.remove(d);
  }

  async listReports(organizationId: string): Promise<AnalyticsDashboardReport[]> {
    return this.reportRepo.find({
      where: { organization_id: organizationId },
      order: { created_at: 'DESC' },
    });
  }

  async createReport(
    organizationId: string,
    actorId: string,
    data: any,
  ): Promise<AnalyticsDashboardReport> {
    const report = this.reportRepo.create({
      organization_id: organizationId,
      name: data.name,
      report_type: data.report_type,
      status: 'draft' as ReportStatus,
      format: data.format ?? 'pdf',
      parameters: data.parameters ?? {},
      is_scheduled: data.is_scheduled ?? false,
      cron_expression: data.cron_expression ?? null,
      created_by: actorId,
    });
    return this.reportRepo.save(report);
  }

  async listKpis(organizationId: string): Promise<AnalyticsKpiScorecard[]> {
    return this.kpiRepo.find({
      where: { organization_id: organizationId },
      order: { created_at: 'DESC' },
    });
  }

  async upsertKpi(
    organizationId: string,
    data: any,
  ): Promise<AnalyticsKpiScorecard> {
    const existing = await this.kpiRepo.findOne({
      where: {
        organization_id: organizationId,
        kpi_name: data.kpi_name,
        period: data.period,
      },
    });
    if (existing) {
      existing.value = data.value;
      existing.target_value = data.target_value ?? existing.target_value;
      existing.variance_pct = data.variance_pct ?? 0;
      existing.trend = data.trend ?? null;
      return this.kpiRepo.save(existing);
    }
    const kpi = this.kpiRepo.create({
      organization_id: organizationId,
      kpi_name: data.kpi_name,
      category: data.category,
      value: data.value,
      unit: data.unit ?? 'count',
      period: data.period,
      period_start: data.period_start,
      period_end: data.period_end,
      target_value: data.target_value ?? 0,
      variance_pct: data.variance_pct ?? 0,
      trend: data.trend ?? null,
    });
    return this.kpiRepo.save(kpi);
  }
}
