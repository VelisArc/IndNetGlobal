import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { QualityDashboard } from '../entities/quality-dashboard.entity';
import { CreateDashboardDto } from '../dto/create-dashboard.dto';
import { AuditService } from '../../audit/audit.service';
import { WebhooksService } from '../../webhooks/webhooks.service';
import { requireString } from '../../utils/validation.util';

@Injectable()
export class QualityDashboardService {
  constructor(
    @InjectRepository(QualityDashboard)
    private readonly dashboardRepo: Repository<QualityDashboard>,
    private readonly auditService: AuditService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  async create(
    organizationId: string,
    user: any,
    dto: CreateDashboardDto,
  ): Promise<QualityDashboard> {
    const name = requireString(dto.name, 'name', { min: 1, max: 100 });

    const dashboard = this.dashboardRepo.create({
      organization_id: organizationId,
      name,
      layout_config: dto.layout_config || {},
      filters: dto.filters || [],
    });

    const saved = await this.dashboardRepo.save(dashboard);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: user.id,
      action: 'quality.dashboard_create',
      resource_type: 'quality_dashboard',
      resource_id: saved.id,
      metadata: { dashboard_name: saved.name },
    });

    await this.webhooks?.dispatchEvent(organizationId, 'quality.dashboard_created', {
      dashboard_id: saved.id,
      dashboard_name: saved.name,
    });

    return saved;
  }

  async findAll(organizationId: string): Promise<QualityDashboard[]> {
    return this.dashboardRepo.find({
      where: { organization_id: organizationId },
      order: { is_favorite: 'DESC', name: 'ASC' },
    });
  }

  async findOne(organizationId: string, id: string): Promise<QualityDashboard> {
    const dashboard = await this.dashboardRepo.findOne({
      where: { id, organization_id: organizationId },
    });

    if (!dashboard) {
      throw new NotFoundException('Dashboard not found');
    }

    return dashboard;
  }

  async update(
    organizationId: string,
    user: any,
    id: string,
    dto: Partial<CreateDashboardDto>,
  ): Promise<QualityDashboard> {
    const dashboard = await this.dashboardRepo.findOne({
      where: { id, organization_id: organizationId },
    });

    if (!dashboard) {
      throw new NotFoundException('Dashboard not found');
    }

    if (dto.name) {
      dashboard.name = requireString(dto.name, 'name', { min: 1, max: 100 });
    }
    if (dto.layout_config) {
      dashboard.layout_config = dto.layout_config;
    }
    if (dto.filters) {
      dashboard.filters = dto.filters;
    }

    const saved = await this.dashboardRepo.save(dashboard);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: user.id,
      action: 'quality.dashboard_update',
      resource_type: 'quality_dashboard',
      resource_id: saved.id,
      metadata: { dashboard_name: saved.name },
    });

    return saved;
  }

  async incrementViewCount(organizationId: string, id: string): Promise<QualityDashboard> {
    const dashboard = await this.dashboardRepo.findOne({
      where: { id, organization_id: organizationId },
    });

    if (!dashboard) {
      throw new NotFoundException('Dashboard not found');
    }

    dashboard.view_count += 1;
    return this.dashboardRepo.save(dashboard);
  }

  async delete(organizationId: string, id: string): Promise<void> {
    const dashboard = await this.dashboardRepo.findOne({
      where: { id, organization_id: organizationId },
    });

    if (!dashboard) {
      throw new NotFoundException('Dashboard not found');
    }

    await this.dashboardRepo.remove(dashboard);

    await this.auditService.log({
      organization_id: organizationId,
      action: 'quality.dashboard_delete',
      resource_type: 'quality_dashboard',
      resource_id: id,
    });
  }
}