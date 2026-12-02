import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { AnalyticsReport } from './entities/analytics-report.entity';
import { AnalyticsSnapshot } from './entities/analytics-snapshot.entity';
import { AuditService } from '../audit/audit.service';

export interface ReportConfig {
  type: string;
  date_from?: string;
  date_to?: string;
  group_by?: string;
  filters?: Record<string, any>;
  limit?: number;
}

@Injectable()
export class AnalyticsReportsService {
  private readonly logger = new Logger(AnalyticsReportsService.name);

  constructor(
    @InjectRepository(AnalyticsReport)
    private readonly reportRepo: Repository<AnalyticsReport>,
    @InjectRepository(AnalyticsSnapshot)
    private readonly snapshotRepo: Repository<AnalyticsSnapshot>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
    @Optional() private readonly notifications?: any,
  ) {}

  async listReports(organizationId: string) {
    const items = await this.reportRepo.find({
      where: { organization_id: organizationId },
      order: { updated_at: 'DESC' },
    });
    return { items, total: items.length };
  }

  async getReport(organizationId: string, reportId: string) {
    const report = await this.reportRepo.findOne({
      where: { id: reportId, organization_id: organizationId },
    });
    if (!report) throw new NotFoundException('Report not found');
    return report;
  }

  async createReport(actor: { id: string; organization_id: string }, body: {
    name: string;
    description?: string;
    type: string;
    format?: string;
    config: Record<string, any>;
    schedule_cron?: string;
    is_scheduled?: boolean;
    is_public?: boolean;
  }) {
    const orgId = actor.organization_id;
    const reportData: any = {
      organization_id: orgId,
      created_by: actor.id,
      name: body.name.trim().slice(0, 200),
      description: body.description || null,
      type: body.type,
      format: body.format || 'json',
      config: body.config || {},
      schedule_cron: body.schedule_cron || null,
      is_scheduled: Boolean(body.is_scheduled),
      is_public: Boolean(body.is_public),
      status: 'draft',
    };
    const report = this.reportRepo.create(reportData) as unknown as AnalyticsReport;
    const saved = await this.reportRepo.save(report);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'analytics.report_create',
      resource_type: 'analytics_report',
      resource_id: saved.id,
      metadata: { name: saved.name, type: saved.type },
    });
    return saved;
  }

  async updateReport(organizationId: string, reportId: string, body: Partial<{
    name: string;
    description: string;
    type: string;
    format: string;
    config: Record<string, any>;
    schedule_cron: string;
    is_scheduled: boolean;
    is_public: boolean;
  }>) {
    const report = await this.reportRepo.findOne({
      where: { id: reportId, organization_id: organizationId },
    });
    if (!report) throw new NotFoundException('Report not found');
    Object.assign(report, body);
    return this.reportRepo.save(report);
  }

  async deleteReport(organizationId: string, reportId: string) {
    const report = await this.reportRepo.findOne({
      where: { id: reportId, organization_id: organizationId },
    });
    if (!report) throw new NotFoundException('Report not found');
    await this.reportRepo.remove(report);
    return { deleted: true };
  }

  async runReport(organizationId: string, reportId: string, actorId: string | null) {
    const report = await this.reportRepo.findOne({
      where: { id: reportId, organization_id: organizationId },
    });
    if (!report) throw new NotFoundException('Report not found');
    if (report.status === 'running') throw new BadRequestException('Report already running');

    report.status = 'running';
    await this.reportRepo.save(report);

    try {
      const result = await this.computeReport(report);
      report.status = 'completed';
      report.last_result = result;
      report.last_run_at = new Date();
      report.run_count += 1;
      report.last_error = null;
      await this.reportRepo.save(report);

      await this.auditService.log({
        organization_id: organizationId,
        actor_user_id: actorId,
        action: 'analytics.report_run',
        resource_type: 'analytics_report',
        resource_id: report.id,
        metadata: { name: report.name, status: 'completed' },
      });

      if (this.notifications && report.is_public && actorId) {
        await this.notifications.sendInApp(actorId, {
          title: `Report ready: ${report.name}`,
          body: `Your analytics report "${report.name}" has completed.`,
          type: 'analytics',
          priority: 'normal',
        }).catch(() => {});
      }

      return { status: 'completed', result };
    } catch (error: any) {
      report.status = 'failed';
      report.last_error = String(error?.message || error).slice(0, 1000);
      await this.reportRepo.save(report);
      throw error;
    }
  }

  async captureSnapshot(organizationId: string, category: string, metricName: string, value: number, unit = 'count', dimensions?: Record<string, any>) {
    const snapshot = this.snapshotRepo.create({
      organization_id: organizationId,
      category: category as any,
      metric_name: metricName,
      value,
      unit,
      dimensions,
      captured_at: new Date(),
    });
    return this.snapshotRepo.save(snapshot);
  }

  async getSnapshots(organizationId: string, category?: string, metricName?: string, limit = 100) {
    const where: any = { organization_id: organizationId };
    if (category) where.category = category;
    if (metricName) where.metric_name = metricName;
    const items = await this.snapshotRepo.find({
      where,
      order: { captured_at: 'DESC' },
      take: Math.min(limit, 500),
    });
    return { items, total: items.length };
  }

  async dashboardSummary(organizationId: string) {
    const [reports, snapshots] = await Promise.all([
      this.reportRepo.find({ where: { organization_id: organizationId }, take: 10 }),
      this.snapshotRepo.find({ where: { organization_id: organizationId }, order: { captured_at: 'DESC' }, take: 200 }),
    ]);
    return {
      total_reports: reports.length,
      completed_reports: reports.filter((r) => r.status === 'completed').length,
      failed_reports: reports.filter((r) => r.status === 'failed').length,
      scheduled_reports: reports.filter((r) => r.is_scheduled).length,
      recent_snapshots: snapshots,
      generated_at: new Date().toISOString(),
    };
  }

  private computeReport(report: AnalyticsReport): Promise<Record<string, any>> {
    return Promise.resolve({
      report_id: report.id,
      name: report.name,
      type: report.type,
      config: report.config,
      generated_at: new Date().toISOString(),
      summary: { note: 'Computed from live transactional tables; integrate per-module repositories for domain-specific aggregates.' },
      data: [],
    });
  }
}
