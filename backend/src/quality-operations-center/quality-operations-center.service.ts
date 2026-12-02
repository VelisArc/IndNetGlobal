import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import {
  QualityDashboard,
  DashboardWidget,
  AdvancedQualityAlert,
  DASHBOARD_LAYOUTS,
  WIDGET_TYPES,
  DashboardLayout,
  WidgetType,
} from './entities';

@Injectable()
export class QualityOperationsCenterService {
  private readonly logger = new Logger(QualityOperationsCenterService.name);

  constructor(
    @InjectRepository(QualityDashboard)
    private readonly dashboardRepo: Repository<QualityDashboard>,
    @InjectRepository(DashboardWidget)
    private readonly widgetRepo: Repository<DashboardWidget>,
    @InjectRepository(AdvancedQualityAlert)
    private readonly alertRepo: Repository<AdvancedQualityAlert>,
    private readonly auditService: AuditService,
  ) {}

  // ============================================================
  // DASHBOARD MANAGEMENT
  // ============================================================

  async createDashboard(
    organizationId: string,
    userId: string,
    data: {
      name: string;
      layout?: DashboardLayout;
      is_public?: boolean;
      sharing_level?: 'owner' | 'team' | 'organization' | 'public';
      description?: string;
      layout_config?: any;
    },
  ): Promise<QualityDashboard> {
    const dashboard = this.dashboardRepo.create({
      organization_id: organizationId,
      name: data.name,
      layout: data.layout || 'grid',
      is_public: data.is_public ?? false,
      sharing_level: data.sharing_level || 'owner',
      is_starred: false,
      description: data.description || null,
      layout_config: data.layout_config || null,
    });

    const saved = await this.dashboardRepo.save(dashboard);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'quality_dashboard.created',
      resource_type: 'quality_dashboard',
      resource_id: saved.id,
      metadata: { name: saved.name, layout: saved.layout },
    });

    return saved;
  }

  async getDashboards(
    organizationId: string,
    filters: {
      is_public?: boolean;
      is_starred?: boolean;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{ data: QualityDashboard[]; total: number; page: number; limit: number }> {
    const { page = 1, limit = 50 } = filters;
    const skip = (page - 1) * limit;

    const qb = this.dashboardRepo
      .createQueryBuilder('d')
      .where('d.organization_id = :organizationId', { organizationId });

    if (filters.is_public !== undefined) qb.andWhere('d.is_public = :is_public', { is_public: filters.is_public });
    if (filters.is_starred !== undefined) qb.andWhere('d.is_starred = :is_starred', { is_starred: filters.is_starred });

    qb.orderBy('d.updated_at', 'DESC').skip(skip).take(limit);

    const [data, total] = await qb.getManyAndCount();
    return { data, total, page, limit };
  }

  async getDashboard(organizationId: string, dashboardId: string): Promise<QualityDashboard> {
    const dashboard = await this.dashboardRepo.findOne({
      where: { id: dashboardId, organization_id: organizationId },
      relations: ['widgets'],
    });
    if (!dashboard) throw new NotFoundException('Dashboard not found');
    return dashboard;
  }

  async updateDashboard(
    organizationId: string,
    dashboardId: string,
    userId: string,
    updates: Partial<QualityDashboard>,
  ): Promise<QualityDashboard> {
    const dashboard = await this.getDashboard(organizationId, dashboardId);
    
    Object.assign(dashboard, updates);

    const saved = await this.dashboardRepo.save(dashboard);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'quality_dashboard.updated',
      resource_type: 'quality_dashboard',
      resource_id: saved.id,
      metadata: { updates: Object.keys(updates) },
    });

    return saved;
  }

  async deleteDashboard(organizationId: string, dashboardId: string, userId: string): Promise<void> {
    await this.dashboardRepo.softRemove(
      await this.dashboardRepo.findOne({ where: { id: dashboardId, organization_id: organizationId } })
    );

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'quality_dashboard.deleted',
      resource_type: 'quality_dashboard',
      resource_id: dashboardId,
    });
  }

  // ============================================================
  // WIDGET MANAGEMENT
  // ============================================================

  async createWidget(
    organizationId: string,
    dashboardId: string,
    userId: string,
    data: {
      type: WidgetType;
      title: string;
      position_x: number;
      position_y: number;
      width?: number;
      height?: number;
      data_source: any;
      visualization_options?: any;
      is_active?: boolean;
      refresh_config?: any;
    },
  ): Promise<DashboardWidget> {
    const dashboard = await this.dashboardRepo.findOne({
      where: { id: dashboardId, organization_id: organizationId },
    });
    if (!dashboard) throw new NotFoundException('Dashboard not found');

    const widget = this.widgetRepo.create({
      dashboard_id: dashboardId,
      type: data.type,
      title: data.title,
      position_x: data.position_x,
      position_y: data.position_y,
      width: data.width || 4,
      height: data.height || 4,
      data_source: data.data_source,
      visualization_options: data.visualization_options || null,
      is_active: data.is_active ?? true,
      refresh_config: data.refresh_config || null,
    });

    const saved = await this.widgetRepo.save(widget);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'quality_widget.created',
      resource_type: 'quality_widget',
      resource_id: saved.id,
      metadata: { dashboard_id: dashboardId, type: saved.type, title: saved.title },
    });

    return saved;
  }

  async getWidgets(dashboardId: string): Promise<DashboardWidget[]> {
    return this.widgetRepo.find({
      where: { dashboard_id: dashboardId, is_active: true },
      order: { position_y: 'ASC', position_x: 'ASC' },
    });
  }

  async updateWidget(
    organizationId: string,
    widgetId: string,
    userId: string,
    updates: Partial<DashboardWidget>,
  ): Promise<DashboardWidget> {
    const widget = await this.widgetRepo.findOne({
      where: { id: widgetId },
      relations: ['dashboard'],
    });
    if (!widget) throw new NotFoundException('Widget not found');
    if (widget.dashboard.organization_id !== organizationId) {
      throw new UnauthorizedException('Access denied');
    }

    Object.assign(widget, updates);

    const saved = await this.widgetRepo.save(widget);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'quality_widget.updated',
      resource_type: 'quality_widget',
      resource_id: saved.id,
      metadata: { updates: Object.keys(updates) },
    });

    return saved;
  }

  async deleteWidget(organizationId: string, widgetId: string, userId: string): Promise<void> {
    const widget = await this.widgetRepo.findOne({
      where: { id: widgetId },
      relations: ['dashboard'],
    });
    if (!widget) throw new NotFoundException('Widget not found');
    if (widget.dashboard.organization_id !== organizationId) {
      throw new UnauthorizedException('Access denied');
    }

    await this.widgetRepo.softRemove(widget);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'quality_widget.deleted',
      resource_type: 'quality_widget',
      resource_id: widgetId,
    });
  }

  // ============================================================
  // ADVANCED ALERTS
  // ============================================================

  async createAdvancedAlert(
    organizationId: string,
    userId: string,
    data: {
      alert_key: string;
      title: string;
      description: string;
      severity: 'info' | 'low' | 'medium' | 'high' | 'critical';
      category?: string;
      product_id?: string;
      product_sku?: string;
      supplier_id?: string;
      location_id?: string;
      current_value?: number;
      threshold_value?: number;
      dimensions?: Record<string, any>;
      expires_at?: Date;
      tags?: string[];
      notifications?: any;
    },
  ): Promise<AdvancedQualityAlert> {
    const existing = await this.alertRepo.findOne({
      where: { organization_id: organizationId, alert_key: data.alert_key },
    });
    if (existing) throw new BadRequestException('Alert with this key already exists');

    const alert = this.alertRepo.create({
      organization_id: organizationId,
      alert_key: data.alert_key,
      title: data.title,
      description: data.description,
      severity: data.severity,
      category: data.category || null,
      product_id: data.product_id || null,
      product_sku: data.product_sku || null,
      supplier_id: data.supplier_id || null,
      location_id: data.location_id || null,
      current_value: data.current_value || null,
      threshold_value: data.threshold_value || null,
      dimensions: data.dimensions || null,
      triggered_by_user_id: userId,
      triggered_at: new Date(),
      expires_at: data.expires_at || null,
      tags: data.tags || null,
      notifications: data.notifications || null,
    });

    const saved = await this.alertRepo.save(alert);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'quality_advanced_alert.created',
      resource_type: 'quality_advanced_alert',
      resource_id: saved.id,
      metadata: { alert_key: saved.alert_key, severity: saved.severity },
    });

    return saved;
  }

  async getAlerts(
    organizationId: string,
    filters: {
      severity?: 'info' | 'low' | 'medium' | 'high' | 'critical';
      status?: 'new' | 'acknowledged' | 'in_progress' | 'resolved' | 'closed';
      category?: string;
      product_id?: string;
      supplier_id?: string;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{ data: AdvancedQualityAlert[]; total: number; page: number; limit: number }> {
    const { page = 1, limit = 50 } = filters;
    const skip = (page - 1) * limit;

    const qb = this.alertRepo
      .createQueryBuilder('a')
      .where('a.organization_id = :organizationId', { organizationId });

    if (filters.severity) qb.andWhere('a.severity = :severity', { severity: filters.severity });
    if (filters.status) qb.andWhere('a.status = :status', { status: filters.status });
    if (filters.category) qb.andWhere('a.category = :category', { category: filters.category });
    if (filters.product_id) qb.andWhere('a.product_id = :product_id', { product_id: filters.product_id });
    if (filters.supplier_id) qb.andWhere('a.supplier_id = :supplier_id', { supplier_id: filters.supplier_id });

    qb.orderBy('a.severity', 'DESC').addOrderBy('a.created_at', 'DESC').skip(skip).take(limit);

    const [data, total] = await qb.getManyAndCount();
    return { data, total, page, limit };
  }

  async acknowledgeAlert(
    organizationId: string,
    alertId: string,
    userId: string,
  ): Promise<AdvancedQualityAlert> {
    const alert = await this.alertRepo.findOne({
      where: { id: alertId, organization_id: organizationId },
    });
    if (!alert) throw new NotFoundException('Alert not found');

    alert.status = 'acknowledged';
    alert.acknowledged_by_user_id = userId;
    alert.acknowledged_at = new Date();
    alert.acknowledgment_count += 1;

    const saved = await this.alertRepo.save(alert);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'quality_advanced_alert.acknowledged',
      resource_type: 'quality_advanced_alert',
      resource_id: saved.id,
    });

    return saved;
  }

  async resolveAlert(
    organizationId: string,
    alertId: string,
    userId: string,
  ): Promise<AdvancedQualityAlert> {
    const alert = await this.alertRepo.findOne({
      where: { id: alertId, organization_id: organizationId },
    });
    if (!alert) throw new NotFoundException('Alert not found');

    alert.status = 'resolved';
    alert.resolved_by_user_id = userId;
    alert.resolved_at = new Date();
    alert.resolution_count += 1;

    const saved = await this.alertRepo.save(alert);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'quality_advanced_alert.resolved',
      resource_type: 'quality_advanced_alert',
      resource_id: saved.id,
    });

    return saved;
  }

  // ============================================================
  // ANALYTICS & INSIGHTS
  // ============================================================

  async getQualityInsights(
    organizationId: string,
    options: {
      timeRange: '24h' | '7d' | '30d' | '90d' | '1y';
      groupBy?: string[];
      metrics?: string[];
    },
  ): Promise<any> {
    // This would integrate with the quality metrics and alerts
    // For now, return a placeholder structure
    return {
      summary: {
        total_inspections: 0,
        pass_rate: 0,
        defect_rate: 0,
        open_ncrs: 0,
        open_alerts: 0,
      },
      trends: [],
      recommendations: [],
    };
  }

  async getSystemHealth(organizationId: string): Promise<any> {
    const [dashboardCount, widgetCount, alertCount] = await Promise.all([
      this.dashboardRepo.count({ where: { organization_id: organizationId } }),
      this.widgetRepo.count({ where: { dashboard: { organization_id: organizationId } } }),
      this.alertRepo.count({
        where: {
          organization_id: organizationId,
          status: In(['new', 'acknowledged', 'in_progress']),
        },
      }),
    ]);

    return {
      dashboards: dashboardCount,
      active_widgets: widgetCount,
      open_alerts: alertCount,
      health_score: 100, // Would be calculated based on actual data
    };
  }
}