import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  AnalyticsDashboard,
  DashboardType,
} from './entities/analytics.entity';
import {
  AnalyticsReport,
  ReportStatus,
  ReportFormat,
} from './entities/analytics.entity';
import {
  AnalyticsKpiScorecard,
} from './entities/analytics.entity';
import { AuditService } from '../audit/audit.service';

@Injectable()
export class AdvancedAnalyticsService {
  constructor(
    @InjectRepository(AnalyticsDashboard)
    private readonly dashboardRepo: Repository<AnalyticsDashboard>,
    @InjectRepository(AnalyticsReport)
    private readonly reportRepo: Repository<AnalyticsReport>,
    @InjectRepository(AnalyticsKpiScorecard)
    private readonly kpiRepo: Repository<AnalyticsKpiScorecard>,
    private readonly auditService: AuditService,
  ) {}

  // ---------------------------------------------------------------- dashboards

  async listDashboards(orgId: string): Promise<AnalyticsDashboard[]> {
    return this.dashboardRepo.find({
      where: { organization_id: orgId },
      order: { created_at: 'DESC' },
    });
  }

  async getDashboard(orgId: string, id: string): Promise<AnalyticsDashboard> {
    const dashboard = await this.dashboardRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!dashboard) throw new NotFoundException('Dashboard not found');
    return dashboard;
  }

  async createDashboard(
    actor: { id: string; organization_id: string },
    body: {
      name: string;
      dashboard_type: DashboardType;
      widgets: Record<string, any>[];
      filters?: Record<string, any>;
      is_default?: boolean;
      is_public?: boolean;
    },
  ): Promise<AnalyticsDashboard> {
    const orgId = actor.organization_id;
    if (body.is_default) {
      await this.dashboardRepo.update(
        { organization_id: orgId, is_default: true },
        { is_default: false },
      );
    }

    const dashboard = this.dashboardRepo.create({
      organization_id: orgId,
      name: body.name,
      dashboard_type: body.dashboard_type,
      widgets: body.widgets,
      filters: body.filters ?? {},
      is_default: body.is_default ?? false,
      is_public: body.is_public ?? false,
      created_by: actor.id,
    });
    const saved = await this.dashboardRepo.save(dashboard);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'analytics.dashboard_create',
      resource_type: 'analytics_dashboard',
      resource_id: saved.id,
      metadata: { name: saved.name, type: saved.dashboard_type },
    });

    return saved;
  }

  async updateDashboard(
    actor: { id: string; organization_id: string },
    id: string,
    body: {
      name?: string;
      widgets?: Record<string, any>[];
      filters?: Record<string, any>;
      is_default?: boolean;
      is_public?: boolean;
    },
  ): Promise<AnalyticsDashboard> {
    const orgId = actor.organization_id;
    const dashboard = await this.dashboardRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!dashboard) throw new NotFoundException('Dashboard not found');

    if (body.is_default) {
      await this.dashboardRepo.update(
        { organization_id: orgId, is_default: true },
        { is_default: false },
      );
    }

    if (body.name !== undefined) dashboard.name = body.name;
    if (body.widgets !== undefined) dashboard.widgets = body.widgets;
    if (body.filters !== undefined) dashboard.filters = body.filters;
    if (body.is_default !== undefined) dashboard.is_default = body.is_default;
    if (body.is_public !== undefined) dashboard.is_public = body.is_public;
    dashboard.updated_by = actor.id;

    const saved = await this.dashboardRepo.save(dashboard);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'analytics.dashboard_update',
      resource_type: 'analytics_dashboard',
      resource_id: saved.id,
    });

    return saved;
  }

  async deleteDashboard(
    actor: { id: string; organization_id: string },
    id: string,
  ): Promise<{ deleted: boolean }> {
    const orgId = actor.organization_id;
    const result = await this.dashboardRepo.delete({ id, organization_id: orgId });
    if (result.affected === 0) throw new NotFoundException('Dashboard not found');

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'analytics.dashboard_delete',
      resource_type: 'analytics_dashboard',
      resource_id: id,
    });

    return { deleted: true };
  }

  // ---------------------------------------------------------------- reports

  async listReports(orgId: string): Promise<AnalyticsReport[]> {
    return this.reportRepo.find({
      where: { organization_id: orgId },
      order: { created_at: 'DESC' },
    });
  }

  async createReport(
    actor: { id: string; organization_id: string },
    body: {
      name: string;
      report_type: string;
      format: ReportFormat;
      parameters?: Record<string, any>;
      is_scheduled?: boolean;
      cron_expression?: string;
    },
  ): Promise<AnalyticsReport> {
    const orgId = actor.organization_id;
    const report = this.reportRepo.create({
      organization_id: orgId,
      name: body.name,
      report_type: body.report_type,
      status: 'draft',
      format: body.format,
      parameters: body.parameters ?? {},
      is_scheduled: body.is_scheduled ?? false,
      cron_expression: body.cron_expression ?? null,
      created_by: actor.id,
    });
    const saved = await this.reportRepo.save(report);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'analytics.report_create',
      resource_type: 'analytics_report',
      resource_id: saved.id,
      metadata: { name: saved.name, type: saved.report_type },
    });

    return saved;
  }

  async generateReport(
    actor: { id: string; organization_id: string },
    id: string,
  ): Promise<AnalyticsReport> {
    const orgId = actor.organization_id;
    const report = await this.reportRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!report) throw new NotFoundException('Report not found');

    report.status = 'generated';
    report.generated_at = new Date();
    const saved = await this.reportRepo.save(report);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'analytics.report_generate',
      resource_type: 'analytics_report',
      resource_id: saved.id,
    });

    return saved;
  }

  // ---------------------------------------------------------------- KPIs

  async listKpis(orgId: string): Promise<AnalyticsKpiScorecard[]> {
    return this.kpiRepo.find({
      where: { organization_id: orgId },
      order: { period: 'DESC', kpi_name: 'ASC' },
    });
  }

  async recordKpi(
    actor: { id: string; organization_id: string },
    body: {
      kpi_name: string;
      category: string;
      value: number;
      unit: string;
      period: string;
      period_start: string;
      period_end: string;
      target_value?: number;
    },
  ): Promise<AnalyticsKpiScorecard> {
    const orgId = actor.organization_id;
    const targetValue = body.target_value ?? 0;
    const variancePct = targetValue > 0 ? ((body.value - targetValue) / targetValue) * 100 : 0;
    const trend = body.value > targetValue ? 'up' : body.value < targetValue ? 'down' : 'stable';

    const kpi = this.kpiRepo.create({
      organization_id: orgId,
      kpi_name: body.kpi_name,
      category: body.category,
      value: body.value,
      unit: body.unit,
      period: body.period,
      period_start: body.period_start,
      period_end: body.period_end,
      target_value: targetValue,
      variance_pct: Math.round(variancePct * 100) / 100,
      trend,
    });
    const saved = await this.kpiRepo.save(kpi);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'analytics.kpi_record',
      resource_type: 'analytics_kpi_scorecard',
      resource_id: saved.id,
      metadata: { kpi_name: saved.kpi_name, value: saved.value },
    });

    return saved;
  }

  async getAnalyticsSummary(orgId: string): Promise<{
    dashboards: number;
    reports: number;
    kpis: number;
    recent_kpis: AnalyticsKpiScorecard[];
  }> {
    const [dashboards, reports, kpis] = await Promise.all([
      this.dashboardRepo.count({ where: { organization_id: orgId } }),
      this.reportRepo.count({ where: { organization_id: orgId } }),
      this.kpiRepo.count({ where: { organization_id: orgId } }),
    ]);
    const recentKpis = await this.kpiRepo.find({
      where: { organization_id: orgId },
      order: { created_at: 'DESC' },
      take: 10,
    });

    return { dashboards, reports, kpis, recent_kpis: recentKpis };
  }
}
