import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AnalyticsDashboard } from '../entities/analytics-dashboard.entity';

@Injectable()
export class AnalyticsDashboardService {
  private readonly logger = new Logger(AnalyticsDashboardService.name);

  constructor(
    @InjectRepository(AnalyticsDashboard)
    private readonly dashboardRepo: Repository<AnalyticsDashboard>,
  ) {}

  async createDashboard(
    organizationId: string,
    data: {
      name: string;
      description?: string;
      layout?: any;
      filters?: any;
      data_sources?: any[];
      alerts?: any[];
    },
  ): Promise<AnalyticsDashboard> {
    const dashboard = this.dashboardRepo.create({
      organization_id: organizationId,
      name: data.name,
      description: data.description,
      layout: data.layout || {
        grid_size: { cols: 12, rows: 8 },
        widgets: [],
      },
      filters: data.filters || { default_filters: {} },
      data_sources: data.data_sources || [],
      alerts: data.alerts || [],
      permissions: {
        read_groups: [],
        write_groups: [],
        edit_groups: [],
      },
      usage_stats: { views: 0, avg_view_duration_seconds: 0 },
    });

    return this.dashboardRepo.save(dashboard);
  }

  async getDashboards(
    organizationId: string,
    options: { page?: number; limit?: number } = {},
  ): Promise<{ data: AnalyticsDashboard[]; total: number }> {
    const { page = 1, limit = 20 } = options;

    const [data, total] = await this.dashboardRepo
      .createQueryBuilder('d')
      .where('d.organization_id = :orgId', { orgId: organizationId })
      .orderBy('d.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    return { data, total };
  }

  async getDashboard(
    organizationId: string,
    dashboardId: string,
  ): Promise<AnalyticsDashboard> {
    const dashboard = await this.dashboardRepo.findOne({
      where: { id: dashboardId, organization_id: organizationId },
    });

    if (!dashboard) {
      throw new NotFoundException('Dashboard not found');
    }

    return dashboard;
  }

  async updateDashboard(
    organizationId: string,
    dashboardId: string,
    data: Partial<{
      name: string;
      description: string;
      layout: any;
      filters: any;
      data_sources: any[];
      permissions: any;
    }>,
  ): Promise<AnalyticsDashboard> {
    const dashboard = await this.getDashboard(organizationId, dashboardId);
    Object.assign(dashboard, data);
    dashboard.version += 1;
    dashboard.last_saved = new Date();
    return this.dashboardRepo.save(dashboard);
  }

  async deleteDashboard(organizationId: string, dashboardId: string): Promise<void> {
    const dashboard = await this.getDashboard(organizationId, dashboardId);
    await this.dashboardRepo.remove(dashboard);
  }

  async recordView(
    organizationId: string,
    dashboardId: string,
    durationSeconds: number,
  ): Promise<void> {
    const dashboard = await this.getDashboard(organizationId, dashboardId);

    dashboard.usage_stats = {
      ...dashboard.usage_stats,
      views: (dashboard.usage_stats?.views || 0) + 1,
      last_viewed: new Date(),
      avg_view_duration_seconds: durationSeconds,
    };

    await this.dashboardRepo.save(dashboard);
  }

  async getAnalytics(
    organizationId: string,
    options: {
      hours?: number;
      metrics?: string[];
    } = {},
  ): Promise<any> {
    const hours = options.hours || 24;

    return {
      organization_id: organizationId,
      metrics_summary: {
        total_dashboards: await this.dashboardRepo.count({ where: { organization_id: organizationId } }),
        avg_daily_views: 0,
        active_users: 0,
        data_source_count: 0,
      },
      system_health: {
        cpu_usage_percent: Math.random() * 30 + 40,
        memory_usage_percent: Math.random() * 20 + 50,
        disk_io_wait_ms: Math.random() * 10,
      },
      time_range: {
        start: new Date(Date.now() - hours * 3600 * 1000),
        end: new Date(),
        hours,
      },
    };
  }
}