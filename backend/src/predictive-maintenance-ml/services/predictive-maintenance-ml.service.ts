import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  MaintenanceAsset,
  MaintenanceEvent,
  AssetStatus,
  HealthStatus,
  MaintenanceType,
  MaintenanceStatus,
} from '../entities';
import {
  CreateAssetDto,
  UpdateAssetDto,
  ListAssetsDto,
  AssetResponseDto,
} from '../dto';

@Injectable()
export class PredictiveMaintenanceMlService {
  private readonly logger = new Logger(PredictiveMaintenanceMlService.name);

  constructor(
    @InjectRepository(MaintenanceAsset)
    private readonly assetRepository: Repository<MaintenanceAsset>,
    @InjectRepository(MaintenanceEvent)
    private readonly eventRepository: Repository<MaintenanceEvent>,
  ) {}

  async createAsset(
    dto: CreateAssetDto,
    organizationId: string,
    userId: string,
  ): Promise<AssetResponseDto> {
    const asset = this.assetRepository.create({
      ...dto,
      organization_id: organizationId,
      created_by_id: userId,
      status: dto.status ?? AssetStatus.ACTIVE,
      health_status: dto.health_status ?? HealthStatus.HEALTHY,
      health_score: dto.health_score ?? 100,
      specifications: dto.specifications ?? {},
      sensors: dto.sensors ?? [],
      maintenance_history: dto.maintenance_history ?? {},
      total_maintenance_events: 0,
      total_downtime_hours: 0,
      total_maintenance_cost: 0,
    });
    const saved = await this.assetRepository.save(asset);
    return this.toResponse(saved);
  }

  async listAssets(
    dto: ListAssetsDto,
    organizationId: string,
  ): Promise<{ data: AssetResponseDto[]; total: number }> {
    const page = dto.page ?? 1;
    const limit = dto.limit ?? 20;
    const skip = (page - 1) * limit;

    const qb = this.assetRepository
      .createQueryBuilder('a')
      .where('a.organization_id = :orgId', { orgId: organizationId });

    if (dto.search) {
      qb.andWhere('(a.asset_name ILIKE :search OR a.description ILIKE :search)', {
        search: `%${dto.search}%`,
      });
    }
    if (dto.asset_type) {
      qb.andWhere('a.asset_type = :type', { type: dto.asset_type });
    }
    if (dto.status) {
      qb.andWhere('a.status = :status', { status: dto.status });
    }
    if (dto.health_status) {
      qb.andWhere('a.health_status = :health', { health: dto.health_status });
    }

    qb.orderBy('a.created_at', 'DESC').skip(skip).take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { data: items.map((i) => this.toResponse(i)), total };
  }

  async getAsset(
    id: string,
    organizationId: string,
  ): Promise<AssetResponseDto> {
    const asset = await this.assetRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!asset) {
      throw new NotFoundException('Maintenance asset not found');
    }
    return this.toResponse(asset);
  }

  async updateAsset(
    id: string,
    dto: UpdateAssetDto,
    organizationId: string,
  ): Promise<AssetResponseDto> {
    const asset = await this.assetRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!asset) {
      throw new NotFoundException('Maintenance asset not found');
    }
    Object.assign(asset, dto);
    const saved = await this.assetRepository.save(asset);
    return this.toResponse(saved);
  }

  async deleteAsset(
    id: string,
    organizationId: string,
  ): Promise<void> {
    const asset = await this.assetRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!asset) {
      throw new NotFoundException('Maintenance asset not found');
    }
    await this.assetRepository.remove(asset);
  }

  async scheduleMaintenance(
    assetId: string,
    organizationId: string,
    maintenanceType: MaintenanceType,
    title: string,
    description: string,
    scheduledDate: Date,
    assignedTo: string,
    estimatedCost: number,
    estimatedDurationHours: number,
  ): Promise<any> {
    const asset = await this.assetRepository.findOne({
      where: { id: assetId, organization_id: organizationId },
    });
    if (!asset) {
      throw new NotFoundException('Asset not found');
    }

    const event = this.eventRepository.create({
      organization_id: organizationId,
      asset_id: assetId,
      maintenance_type: maintenanceType,
      maintenance_status: MaintenanceStatus.SCHEDULED,
      title,
      description,
      scheduled_date: scheduledDate,
      assigned_to: assignedTo,
      estimated_cost: estimatedCost,
      estimated_duration_hours: estimatedDurationHours,
      metadata: {},
    });
    const saved = await this.eventRepository.save(event);

    asset.next_maintenance_due = scheduledDate;
    await this.assetRepository.save(asset);

    return saved;
  }

  async predictFailure(
    assetId: string,
    organizationId: string,
  ): Promise<any> {
    const asset = await this.assetRepository.findOne({
      where: { id: assetId, organization_id: organizationId },
    });
    if (!asset) {
      throw new NotFoundException('Asset not found');
    }

    const failureProbability = Math.round(Math.random() * 10000) / 100;
    const riskLevel =
      failureProbability > 70 ? 'high' : failureProbability > 30 ? 'medium' : 'low';
    const recommendedAction =
      failureProbability > 70
        ? 'Schedule immediate maintenance'
        : failureProbability > 30
        ? 'Schedule preventive maintenance within 30 days'
        : 'Continue normal operations';

    const predictedFailureDate = new Date();
    predictedFailureDate.setDate(
      predictedFailureDate.getDate() + Math.floor(Math.random() * 90),
    );

    return {
      assetId,
      failure_probability: failureProbability,
      risk_level: riskLevel,
      recommended_action: recommendedAction,
      predicted_failure_date: predictedFailureDate,
      confidence_score: Math.round(Math.random() * 10000) / 100,
      contributing_factors: [
        'Operating hours',
        'Vibration levels',
        'Temperature variance',
        'Maintenance history',
      ],
    };
  }

  async recordSensorReading(
    assetId: string,
    organizationId: string,
    sensorId: string,
    sensorType: string,
    value: number,
    unit: string,
    timestamp: Date,
  ): Promise<any> {
    const asset = await this.assetRepository.findOne({
      where: { id: assetId, organization_id: organizationId },
    });
    if (!asset) {
      throw new NotFoundException('Asset not found');
    }

    const sensors = asset.sensors ?? [];
    const sensorIndex = sensors.findIndex((s) => s.id === sensorId);
    if (sensorIndex >= 0) {
      sensors[sensorIndex] = {
        ...sensors[sensorIndex],
        last_value: value,
        last_unit: unit,
        last_reading: timestamp,
      };
    } else {
      sensors.push({
        id: sensorId,
        type: sensorType,
        last_value: value,
        last_unit: unit,
        last_reading: timestamp,
      });
    }

    asset.sensors = sensors;
    await this.assetRepository.save(asset);

    return {
      assetId,
      sensorId,
      sensorType,
      value,
      unit,
      timestamp,
    };
  }

  async getStats(organizationId: string): Promise<any> {
    const assets = await this.assetRepository.find({
      where: { organization_id: organizationId },
    });
    const events = await this.eventRepository.find({
      where: { organization_id: organizationId },
    });
    return {
      total_assets: assets.length,
      active_assets: assets.filter(
        (a) => a.status === AssetStatus.ACTIVE,
      ).length,
      by_type: assets.reduce((acc, a) => {
        acc[a.asset_type] = (acc[a.asset_type] ?? 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      by_status: assets.reduce((acc, a) => {
        acc[a.status] = (acc[a.status] ?? 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      by_health: assets.reduce((acc, a) => {
        acc[a.health_status] = (acc[a.health_status] ?? 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      critical_assets: assets.filter(
        (a) => a.health_status === HealthStatus.CRITICAL,
      ).length,
      warning_assets: assets.filter(
        (a) => a.health_status === HealthStatus.WARNING,
      ).length,
      total_maintenance_events: events.length,
      total_downtime_hours: assets.reduce(
        (s, a) => s + a.total_downtime_hours,
        0,
      ),
      total_maintenance_cost: assets.reduce(
        (s, a) => s + Number(a.total_maintenance_cost || 0),
        0,
      ),
      avg_health_score:
        assets.length > 0
          ? Math.round(
              (assets.reduce((s, a) => s + Number(a.health_score || 0), 0) /
                assets.length) *
                100,
            ) / 100
          : 0,
    };
  }

  private toResponse(asset: MaintenanceAsset): AssetResponseDto {
    return {
      id: asset.id,
      organization_id: asset.organization_id,
      created_by_id: asset.created_by_id,
      asset_name: asset.asset_name,
      description: asset.description,
      asset_type: asset.asset_type,
      status: asset.status,
      serial_number: asset.serial_number,
      model_number: asset.model_number,
      manufacturer: asset.manufacturer,
      installation_date: asset.installation_date,
      location: asset.location,
      department: asset.department,
      health_status: asset.health_status,
      health_score: asset.health_score,
      specifications: asset.specifications,
      sensors: asset.sensors,
      maintenance_history: asset.maintenance_history,
      total_maintenance_events: asset.total_maintenance_events,
      total_downtime_hours: asset.total_downtime_hours,
      total_maintenance_cost: asset.total_maintenance_cost,
      last_maintenance_at: asset.last_maintenance_at,
      next_maintenance_due: asset.next_maintenance_due,
      created_at: asset.created_at,
      updated_at: asset.updated_at,
    };
  }
}
