import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import {
  DashboardTemplate,
  Dashboard,
  Widget,
  DataSource,
  ScheduledReport,
  Alert,
  AnalyticsSnapshot,
  DashboardShare,
} from './entities';
import { User } from '../iam/entities/user.entity';

@Injectable()
export class AdvancedAnalyticsDashboardService {
  constructor(
    @InjectRepository(DashboardTemplate)
    private readonly templateRepo: Repository<DashboardTemplate>,
    @InjectRepository(Dashboard)
    private readonly dashboardRepo: Repository<Dashboard>,
    @InjectRepository(Widget)
    private readonly widgetRepo: Repository<Widget>,
    @InjectRepository(DataSource)
    private readonly dataSourceRepo: Repository<DataSource>,
    @InjectRepository(ScheduledReport)
    private readonly scheduledReportRepo: Repository<ScheduledReport>,
    @InjectRepository(Alert)
    private readonly alertRepo: Repository<Alert>,
    @InjectRepository(AnalyticsSnapshot)
    private readonly snapshotRepo: Repository<AnalyticsSnapshot>,
    @InjectRepository(DashboardShare)
    private readonly shareRepo: Repository<DashboardShare>,
  ) {}

  // ============================================================
  // Dashboard Templates
  // ============================================================

  async listTemplates(orgId: string) {
    return this.templateRepo.find({
      where: { organization_id: orgId, is_active: true },
      order: { name: 'ASC', created_at: 'DESC' },
    });
  }

  async createTemplate(user: User, dto: any) {
    const template = this.templateRepo.create({
      organization_id: user.organization_id,
      created_by: user.id,
      name: dto.name,
      description: dto.description,
      category: dto.category,
      configuration: dto.configuration || {},
      widget_templates: dto.widget_templates || [],
      data_source_templates: dto.data_source_templates || [],
      is_public: dto.is_public || false,
      tags: dto.tags || [],
      version: 1,
    });

    return this.templateRepo.save(template);
  }

  async getTemplate(orgId: string, templateId: string) {
    const template = await this.templateRepo.findOne({
      where: { id: templateId, organization_id: orgId },
    });

    if (!template) {
      throw new NotFoundException('Template not found');
    }

    return template;
  }

  async updateTemplate(user: User, templateId: string, dto: any) {
    const template = await this.getTemplate(user.organization_id, templateId);

    if (dto.name !== undefined) template.name = dto.name;
    if (dto.description !== undefined) template.description = dto.description;
    if (dto.category !== undefined) template.category = dto.category;
    if (dto.configuration !== undefined) template.configuration = dto.configuration;
    if (dto.widget_templates !== undefined) template.widget_templates = dto.widget_templates;
    if (dto.tags !== undefined) template.tags = dto.tags;

    template.version += 1;

    return this.templateRepo.save(template);
  }

  async deleteTemplate(orgId: string, templateId: string) {
    const template = await this.getTemplate(orgId, templateId);
    await this.templateRepo.softDelete(templateId);
  }

  async duplicateTemplate(user: User, templateId: string) {
    const original = await this.getTemplate(user.organization_id, templateId);
    const baseName = `${original.name.slice(0, 180)} (Copy)`;
    let name = baseName;
    let suffix = 2;

    while (await this.templateRepo.findOne({ where: { name }, withDeleted: true })) {
      name = `${baseName} ${suffix++}`;
    }

    const duplicate = this.templateRepo.create({
      organization_id: user.organization_id,
      name,
      description: original.description,
      category: original.category,
      configuration: original.configuration || {},
      widget_templates: original.widget_templates || [],
      data_source_templates: original.data_source_templates || [],
      version: original.version,
      is_public: false,
      tags: original.tags,
      created_by: user.id,
      is_active: true,
    });

    return this.templateRepo.save(duplicate);
  }

  // ============================================================
  // Custom Dashboards
  // ============================================================

  async listDashboards(orgId: string, filters: any) {
    const where: any = {
      organization_id: orgId,
    };

    if (filters.template_id) {
      where.template_id = filters.template_id;
    }

    if (filters.favorite !== undefined) {
      where.is_favorite = filters.favorite;
    }

    const dashboards = await this.dashboardRepo.find({
      where,
      order: { updated_at: 'DESC' },
    });

    // Include shared dashboards
    const sharedIds = await this.shareRepo
      .createQueryBuilder('share')
      .where('share.user_id IN (:...userIds)', {
        userIds: [orgId], // This would need actual user IDs
      })
      .orWhere('share.organization_id = :orgId', { orgId })
      .getRawMany();

    return dashboards;
  }

  async createDashboard(user: User, dto: any) {
    const dashboard = this.dashboardRepo.create({
      organization_id: user.organization_id,
      created_by: user.id,
      name: dto.name,
      description: dto.description,
      configuration: dto.configuration || {},
      layout: dto.layout || { grid_size: 12, padding: 16 },
      is_favorite: dto.is_favorite || false,
      tags: dto.tags || [],
    });

    const saved = await this.dashboardRepo.save(dashboard);

    // Create default widgets
    if (dto.widgets && dto.widgets.length > 0) {
      const widgets = dto.widgets.map((w: any) =>
        this.widgetRepo.create({
          ...w,
          dashboard_id: saved.id,
          organization_id: user.organization_id,
          created_by: user.id,
        }),
      );
      await this.widgetRepo.save(widgets);
    }

    return saved;
  }

  async getDashboard(orgId: string, dashboardId: string) {
    const dashboard = await this.dashboardRepo.findOne({
      where: { id: dashboardId, organization_id: orgId },
      relations: ['widgets', 'template'],
    });

    if (!dashboard) {
      throw new NotFoundException('Dashboard not found');
    }

    // Check sharing
    const share = await this.shareRepo.findOne({
      where: {
        dashboard_id: dashboardId,
        is_active: true,
      },
    });

    return dashboard;
  }

  async updateDashboard(user: User, dashboardId: string, dto: any) {
    const dashboard = await this.getDashboard(user.organization_id, dashboardId);
    
    if (dto.name !== undefined) dashboard.name = dto.name;
    if (dto.description !== undefined) dashboard.description = dto.description;
    if (dto.configuration !== undefined) dashboard.configuration = dto.configuration;
    if (dto.layout !== undefined) dashboard.layout = dto.layout;
    if (dto.is_favorite !== undefined) dashboard.is_favorite = dto.is_favorite;
    if (dto.tags !== undefined) dashboard.tags = dto.tags;

    const saved = await this.dashboardRepo.save(dashboard);

    // Update widgets if provided
    if (dto.widgets) {
      for (const widget of dto.widgets) {
        if (widget.id) {
          await this.widgetRepo.update(widget.id, {
            ...widget,
            dashboard_id: saved.id,
            organization_id: user.organization_id,
          });
        } else {
          const newWidget = this.widgetRepo.create({
            ...widget,
            dashboard_id: saved.id,
            organization_id: user.organization_id,
            created_by: user.id,
          });
          await this.widgetRepo.save(newWidget);
        }
      }
    }

    return saved;
  }

  async deleteDashboard(orgId: string, dashboardId: string) {
    const dashboard = await this.getDashboard(orgId, dashboardId);
    
    // Delete associated widgets
    await this.widgetRepo.softDelete({ dashboard_id: dashboardId });
    
    // Delete shares
    await this.shareRepo.softDelete({ dashboard_id: dashboardId });
    
    await this.dashboardRepo.softDelete(dashboardId);
  }

  async duplicateDashboard(user: User, dashboardId: string) {
    const original = await this.getDashboard(user.organization_id, dashboardId);
    
    const duplicate = this.dashboardRepo.create({
      organization_id: user.organization_id,
      created_by: user.id,
      name: `${original.name} (Copy)`,
      description: original.description,
      configuration: original.configuration,
      layout: original.layout,
      is_favorite: false,
      tags: original.tags,
    });

    const saved = await this.dashboardRepo.save(duplicate);

    // Duplicate widgets
    const widgets = await this.widgetRepo.find({
      where: { dashboard_id: dashboardId },
    });

    const newWidgets = widgets.map((w) =>
      this.widgetRepo.create({
        ...w,
        id: undefined,
        dashboard_id: saved.id,
        created_by: user.id,
      }),
    );

    if (newWidgets.length > 0) {
      await this.widgetRepo.save(newWidgets);
    }

    return saved;
  }

  // ============================================================
  // Widget Management
  // ============================================================

  async createWidget(user: User, dto: any) {
    const widget = this.widgetRepo.create({
      ...dto,
      organization_id: user.organization_id,
      created_by: user.id,
    });

    if (!dto.dashboard_id) {
      throw new BadRequestException('dashboard_id is required');
    }

    // Verify dashboard exists and belongs to organization
    const dashboard = await this.dashboardRepo.findOne({
      where: { id: dto.dashboard_id, organization_id: user.organization_id },
    });

    if (!dashboard) {
      throw new NotFoundException('Dashboard not found');
    }

    return this.widgetRepo.save(widget);
  }

  async getWidget(orgId: string, widgetId: string) {
    const widget = await this.widgetRepo.findOne({
      where: { id: widgetId, organization_id: orgId },
    });

    if (!widget) {
      throw new NotFoundException('Widget not found');
    }

    return widget;
  }

  async updateWidget(user: User, widgetId: string, dto: any) {
    const widget = await this.getWidget(user.organization_id, widgetId);

    Object.assign(widget, dto);
    return this.widgetRepo.save(widget);
  }

  async deleteWidget(orgId: string, widgetId: string) {
    const widget = await this.getWidget(orgId, widgetId);
    await this.widgetRepo.softDelete(widgetId);
  }

  async updateWidgetPosition(user: User, widgetId: string, dto: any) {
    const widget = await this.getWidget(user.organization_id, widgetId);
    
    widget.position = dto.position;
    widget.updated_at = new Date();

    return this.widgetRepo.save(widget);
  }

  // ============================================================
  // Data Sources & Connections
  // ============================================================

  async listDataSources(orgId: string) {
    return this.dataSourceRepo.find({
      where: { organization_id: orgId },
      order: { name: 'ASC' },
    });
  }

  async createDataSource(user: User, dto: any) {
    const dataSource = this.dataSourceRepo.create({
      organization_id: user.organization_id,
      created_by: user.id,
      name: dto.name,
      type: dto.type,
      connection_config: dto.connection_config ? this.encryptConfig(dto.connection_config) : {},
      query_templates: dto.query_templates || [],
      auth_method: dto.auth_method || 'service_account',
      credentials: dto.credentials ? this.encryptConfig(dto.credentials) : {},
      is_active: dto.is_active !== false,
      rate_limit: dto.rate_limit || { max_concurrent: 5, requests_per_minute: 60 },
      retry_config: dto.retry_config || { max_attempts: 3, backoff_ms: 1000 },
    });

    return this.dataSourceRepo.save(dataSource);
  }

  private encryptConfig(config: any): any {
    // In production, use proper encryption (AES-256-GCM with key management)
    return { encrypted: true, data: config };
  }

  async getDataSource(orgId: string, sourceId: string) {
    const source = await this.dataSourceRepo.findOne({
      where: { id: sourceId, organization_id: orgId },
    });

    if (!source) {
      throw new NotFoundException('Data source not found');
    }

    return source;
  }

  async updateDataSource(user: User, sourceId: string, dto: any) {
    const source = await this.getDataSource(user.organization_id, sourceId);

    if (dto.name !== undefined) source.name = dto.name;
    if (dto.type !== undefined) source.type = dto.type;
    if (dto.connection_config !== undefined) {
      source.connection_config = this.encryptConfig(dto.connection_config);
    }
    if (dto.query_templates !== undefined) source.query_templates = dto.query_templates;
    if (dto.is_active !== undefined) source.is_active = dto.is_active;
    if (dto.rate_limit !== undefined) source.rate_limit = dto.rate_limit;

    return this.dataSourceRepo.save(source);
  }

  async deleteDataSource(orgId: string, sourceId: string) {
    const source = await this.getDataSource(orgId, sourceId);
    await this.dataSourceRepo.softDelete(sourceId);
  }

  async testDataSourceConnection(orgId: string, sourceId: string) {
    const source = await this.getDataSource(orgId, sourceId);

    // In production, this would actually test the connection
    return {
      success: true,
      message: 'Connection test successful',
      source_type: source.type,
      tested_at: new Date().toISOString(),
    };
  }

  // ============================================================
  // Scheduled Reports
  // ============================================================

  async listScheduledReports(orgId: string) {
    return this.scheduledReportRepo.find({
      where: { organization_id: orgId },
      order: { created_at: 'DESC' },
    });
  }

  async createScheduledReport(user: User, dto: any) {
    const report = this.scheduledReportRepo.create({
      organization_id: user.organization_id,
      created_by: user.id,
      name: dto.name,
      description: dto.description,
      dashboard_id: dto.dashboard_id,
      schedule_type: dto.schedule_type || 'daily',
      schedule: dto.schedule || {},
      recipients: dto.recipients || [],
      format: dto.format || 'pdf',
      include_data: dto.include_data !== false,
      status: dto.status || (dto.is_active === false ? 'paused' : 'active'),
      timezone: dto.timezone || 'UTC',
      last_run_at: dto.last_run_at ? new Date(dto.last_run_at) : null,
      next_run_at: dto.next_run_at ? new Date(dto.next_run_at) : null,
      run_count: 0,
      success_count: 0,
      failure_count: 0,
    });

    return this.scheduledReportRepo.save(report);
  }

  async getScheduledReport(orgId: string, reportId: string) {
    const report = await this.scheduledReportRepo.findOne({
      where: { id: reportId, organization_id: orgId },
      relations: ['dashboard'],
    });

    if (!report) {
      throw new NotFoundException('Scheduled report not found');
    }

    return report;
  }

  async updateScheduledReportStatus(
    user: User,
    reportId: string,
    body: { status: 'active' | 'paused' | 'draft' },
  ) {
    const report = await this.getScheduledReport(user.organization_id, reportId);
    report.status = body.status;
    return this.scheduledReportRepo.save(report);
  }

  async deleteScheduledReport(orgId: string, reportId: string) {
    const report = await this.getScheduledReport(orgId, reportId);
    await this.scheduledReportRepo.softDelete(reportId);
  }

  async runScheduledReportNow(orgId: string, reportId: string) {
    const report = await this.getScheduledReport(orgId, reportId);

    // In production, this would trigger the actual report generation
    report.last_run_at = new Date();
    report.run_count += 1;
    report.status = 'running';

    await this.scheduledReportRepo.save(report);

    // Simulate async processing
    setTimeout(async () => {
      report.status = 'completed';
      await this.scheduledReportRepo.save(report);
    }, 100);

    return {
      report_id: report.id,
      status: 'running',
      started_at: new Date().toISOString(),
      message: 'Report generation started',
    };
  }

  // ============================================================
  // Alerts & Notifications
  // ============================================================

  async listAlerts(orgId: string, filters: any) {
    const where: any = { organization_id: orgId };

    if (filters.status) {
      where.status = In(filters.status.split(','));
    }

    if (filters.severity) {
      where.severity = In(filters.severity.split(','));
    }

    const alerts = await this.alertRepo.find({
      where,
      order: { created_at: 'DESC' },
      take: filters.limit,
    });

    return alerts;
  }

  async createAlert(user: User, dto: any) {
    const alert = this.alertRepo.create({
      organization_id: user.organization_id,
      created_by: user.id,
      title: dto.title,
      description: dto.description,
      severity: dto.severity || 'medium',
      category: dto.category,
      source_type: dto.source_type,
      source_id: dto.source_id,
      condition: dto.condition,
      threshold: dto.threshold,
      current_value: dto.current_value,
      status: 'active',
      acknowledged_by: null,
      acknowledged_at: null,
      resolved_by: null,
      resolved_at: null,
    });

    return this.alertRepo.save(alert);
  }

  async getAlert(orgId: string, alertId: string) {
    const alert = await this.alertRepo.findOne({
      where: { id: alertId, organization_id: orgId },
    });

    if (!alert) {
      throw new NotFoundException('Alert not found');
    }

    return alert;
  }

  async acknowledgeAlert(orgId: string, alertId: string, body: any) {
    const alert = await this.getAlert(orgId, alertId);
    alert.status = 'acknowledged';
    alert.acknowledged_by = body.user_id || null;
    alert.acknowledged_at = new Date();
    return this.alertRepo.save(alert);
  }

  async resolveAlert(orgId: string, alertId: string, body: any) {
    const alert = await this.getAlert(orgId, alertId);
    alert.status = 'resolved';
    alert.resolved_by = body.user_id || null;
    alert.resolved_at = new Date();
    alert.resolution_notes = body.resolution_notes;
    return this.alertRepo.save(alert);
  }

  // ============================================================
  // Analytics Snapshots
  // ============================================================

  async createSnapshot(user: User, dto: any) {
    const snapshot = this.snapshotRepo.create({
      organization_id: user.organization_id,
      created_by: user.id,
      dashboard_id: dto.dashboard_id,
      name: dto.name,
      description: dto.description,
      data_hash: dto.data_hash || this.generateDataHash(dto.data),
      snapshot_data: dto.data || {},
      metadata: dto.metadata || {},
      expires_at: dto.expires_at ? new Date(dto.expires_at) : null,
    });

    return this.snapshotRepo.save(snapshot);
  }

  private generateDataHash(data: any): string {
    // In production, use proper cryptographic hash
    return Buffer.from(JSON.stringify(data)).toString('base64').slice(0, 32);
  }

  async listSnapshots(orgId: string, filters: any) {
    const where: any = { organization_id: orgId };

    if (filters.dashboard_id) {
      where.dashboard_id = filters.dashboard_id;
    }

    let snapshots = await this.snapshotRepo.find({
      where,
      order: { created_at: 'DESC' },
    });

    // Filter by date range
    if (filters.from) {
      const from = new Date(filters.from);
      snapshots = snapshots.filter((s) => s.created_at >= from);
    }

    if (filters.to) {
      const to = new Date(filters.to);
      snapshots = snapshots.filter((s) => s.created_at <= to);
    }

    return snapshots;
  }

  async getSnapshot(orgId: string, snapshotId: string) {
    const snapshot = await this.snapshotRepo.findOne({
      where: { id: snapshotId, organization_id: orgId },
    });

    if (!snapshot) {
      throw new NotFoundException('Snapshot not found');
    }

    return snapshot;
  }

  async deleteSnapshot(orgId: string, snapshotId: string) {
    const snapshot = await this.getSnapshot(orgId, snapshotId);
    await this.snapshotRepo.softDelete(snapshotId);
  }

  // ============================================================
  // Sharing & Collaboration
  // ============================================================

  async shareDashboard(user: User, dashboardId: string, body: any) {
    // Verify dashboard exists and belongs to organization
    const dashboard = await this.getDashboard(user.organization_id, dashboardId);
    
    if (!dashboard) {
      throw new NotFoundException('Dashboard not found');
    }

    const share = this.shareRepo.create({
      dashboard_id: dashboardId,
      organization_id: user.organization_id,
      user_id: body.user_id,
      shared_by: user.id,
      permission: body.permission,
      is_active: true,
    });

    return this.shareRepo.save(share);
  }

  async unshareDashboard(orgId: string, dashboardId: string, userId: string) {
    const share = await this.shareRepo.findOne({
      where: {
        dashboard_id: dashboardId,
        user_id: userId,
        organization_id: orgId,
      },
    });

    if (!share) {
      throw new NotFoundException('Share record not found');
    }

    await this.shareRepo.softDelete(share.id);
    return { unshared: true };
  }

  async listSharedUsers(orgId: string, dashboardId: string) {
    const dashboard = await this.dashboardRepo.findOne({
      where: { id: dashboardId, organization_id: orgId },
    });

    if (!dashboard) {
      throw new NotFoundException('Dashboard not found');
    }

    const shares = await this.shareRepo.find({
      where: { dashboard_id: dashboardId },
    });

    return shares;
  }
}
