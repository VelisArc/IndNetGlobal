import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { EquipmentEntity, EquipmentStatus, EquipmentCriticality } from '../entities/equipment.entity';
import { SensorReadingEntity, SensorStatus } from '../entities/sensor-reading.entity';
import { SensorDataService } from './sensor-data.service';
import { EventEmitter2 } from '@nestjs/event-emitter';

export interface HealthScore {
  overall: number;
  mechanical: number;
  electrical: number;
  software: number;
  factors: Array<{ factor: string; score: number; weight: number }>;
}

@Injectable()
export class EquipmentMonitoringService {
  private readonly logger = new Logger(EquipmentMonitoringService.name);

  constructor(
    @InjectRepository(EquipmentEntity)
    private readonly equipmentRepo: Repository<EquipmentEntity>,
    @InjectRepository(SensorReadingEntity)
    private readonly readingRepo: Repository<SensorReadingEntity>,
    private readonly sensorDataService: SensorDataService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async calculateHealthScore(equipmentId: string): Promise<HealthScore> {
    const equipment = await this.equipmentRepo.findOne({ where: { id: equipmentId } });
    if (!equipment) throw new Error(`Equipment ${equipmentId} not found`);

    const sensorData = await this.sensorDataService.getEquipmentHealthData(equipmentId, 24);

    const factors: HealthScore['factors'] = [];
    let mechanicalScore = 100;
    let electricalScore = 100;
    let softwareScore = 100;

    // Analyze sensor data for each category
    for (const sensor of sensorData.sensors) {
      const weight = this.getSensorWeight(sensor.sensorType);
      let factorScore = 100;

      // Score based on status
      switch (sensor.status) {
        case SensorStatus.CRITICAL:
          factorScore = 0;
          break;
        case SensorStatus.WARNING:
          factorScore = 50;
          break;
        case SensorStatus.OFFLINE:
          factorScore = 25;
          break;
        case SensorStatus.ERROR:
          factorScore = 10;
          break;
        default:
          factorScore = 100;
      }

      // Adjust for trend
      if (sensor.trend === 'up' && sensor.changePercent > 10) {
        factorScore = Math.max(0, factorScore - 20);
      } else if (sensor.trend === 'down' && sensor.changePercent < -10) {
        factorScore = Math.max(0, factorScore - 10);
      }

      // Categorize
      const category = this.categorizeSensor(sensor.sensorType);
      factors.push({
        factor: `${sensor.sensorId} (${sensor.sensorType})`,
        score: factorScore,
        weight,
      });

      switch (category) {
        case 'mechanical':
          mechanicalScore = Math.min(mechanicalScore, factorScore);
          break;
        case 'electrical':
          electricalScore = Math.min(electricalScore, factorScore);
          break;
        case 'software':
          softwareScore = Math.min(softwareScore, factorScore);
          break;
      }
    }

    // Factor in operating hours vs maintenance
    const hoursFactor = equipment.hours_since_maintenance > 0
      ? Math.max(0, 100 - (equipment.hours_since_maintenance / (equipment.maintenance_config?.preventive_interval_hours || 2000)) * 100)
      : 100;
    factors.push({ factor: 'Hours since maintenance', score: hoursFactor, weight: 0.15 });

    // Factor in failure history
    const failureFactor = equipment.total_failures > 0
      ? Math.max(0, 100 - equipment.total_failures * 10)
      : 100;
    factors.push({ factor: 'Failure history', score: failureFactor, weight: 0.1 });

    // Calculate weighted overall score
    const totalWeight = factors.reduce((sum, f) => sum + f.weight, 0);
    const overall = factors.reduce((sum, f) => sum + f.score * f.weight, 0) / totalWeight;

    return {
      overall: Math.round(overall),
      mechanical: Math.round(mechanicalScore),
      electrical: Math.round(electricalScore),
      software: Math.round(softwareScore),
      factors,
    };
  }

  private getSensorWeight(sensorType: string): number {
    const weights: Record<string, number> = {
      vibration: 0.2,
      temperature: 0.15,
      current: 0.15,
      pressure: 0.1,
      sound: 0.1,
      acceleration: 0.1,
      torque: 0.1,
      force: 0.05,
      speed: 0.05,
    };
    return weights[sensorType] || 0.05;
  }

  private categorizeSensor(sensorType: string): 'mechanical' | 'electrical' | 'software' {
    const mechanical = ['vibration', 'pressure', 'flow', 'level', 'position', 'speed', 'acceleration', 'force', 'torque', 'sound'];
    const electrical = ['temperature', 'current', 'voltage', 'power', 'humidity'];

    if (mechanical.includes(sensorType)) return 'mechanical';
    if (electrical.includes(sensorType)) return 'electrical';
    return 'software';
  }

  async updateEquipmentStatus(equipmentId: string): Promise<EquipmentEntity> {
    const equipment = await this.equipmentRepo.findOne({ where: { id: equipmentId } });
    if (!equipment) throw new Error(`Equipment ${equipmentId} not found`);

    const healthScore = await this.calculateHealthScore(equipmentId);
    const sensorData = await this.sensorDataService.getEquipmentHealthData(equipmentId, 1);

    let newStatus = equipment.status;

    // Determine status from health score and sensor data
    if (healthScore.overall < 30 || sensorData.overallStatus === SensorStatus.CRITICAL) {
      newStatus = EquipmentStatus.CRITICAL;
    } else if (healthScore.overall < 60 || sensorData.overallStatus === SensorStatus.WARNING) {
      newStatus = EquipmentStatus.WARNING;
    } else if (equipment.status === EquipmentStatus.MAINTENANCE) {
      newStatus = EquipmentStatus.MAINTENANCE;
    } else {
      newStatus = EquipmentStatus.OPERATIONAL;
    }

    if (newStatus !== equipment.status) {
      const oldStatus = equipment.status;
      equipment.status = newStatus;
      await this.equipmentRepo.save(equipment);

      this.eventEmitter.emit('pm.equipment.status_changed', {
        equipmentId,
        oldStatus,
        newStatus,
        healthScore: healthScore.overall,
      });

      this.logger.log(`Equipment ${equipmentId} status changed: ${oldStatus} -> ${newStatus}`);
    }

    // Update health score
    equipment.health_score = {
      ...healthScore,
      last_calculated: new Date(),
    };
    await this.equipmentRepo.save(equipment);

    return equipment;
  }

  async getEquipmentDashboard(organizationId: string): Promise<{
    summary: {
      total: number;
      operational: number;
      warning: number;
      critical: number;
      maintenance: number;
      offline: number;
    };
    byType: Record<string, { total: number; operational: number; warning: number; critical: number }>;
    byWarehouse: Record<string, { total: number; operational: number; warning: number; critical: number }>;
    criticalEquipment: Array<{ id: string; name: string; type: string; status: EquipmentStatus; healthScore: number }>;
    upcomingMaintenance: Array<{ id: string; equipmentId: string; equipmentName: string; dueAt: Date; type: string }>;
  }> {
    const equipment = await this.equipmentRepo.find({
      where: { organization_id: organizationId },
    });

    const summary = {
      total: equipment.length,
      operational: 0,
      warning: 0,
      critical: 0,
      maintenance: 0,
      offline: 0,
    };

    const byType: Record<string, any> = {};
    const byWarehouse: Record<string, any> = {};
    const criticalEquipment: any[] = [];
    const upcomingMaintenance: any[] = [];

    for (const eq of equipment) {
      summary[eq.status.toLowerCase() as keyof typeof summary]++;

      if (!byType[eq.type]) {
        byType[eq.type] = { total: 0, operational: 0, warning: 0, critical: 0 };
      }
      byType[eq.type].total++;
      byType[eq.type][eq.status.toLowerCase()]++;

      if (eq.warehouse_id) {
        if (!byWarehouse[eq.warehouse_id]) {
          byWarehouse[eq.warehouse_id] = { total: 0, operational: 0, warning: 0, critical: 0 };
        }
        byWarehouse[eq.warehouse_id].total++;
        byWarehouse[eq.warehouse_id][eq.status.toLowerCase()]++;
      }

      if (eq.status === EquipmentStatus.CRITICAL || eq.status === EquipmentStatus.WARNING) {
        criticalEquipment.push({
          id: eq.id,
          name: eq.name,
          type: eq.type,
          status: eq.status,
          healthScore: eq.health_score?.overall || 0,
        });
      }

      if (eq.next_maintenance_due && eq.next_maintenance_due <= new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)) {
        upcomingMaintenance.push({
          id: eq.id,
          equipmentId: eq.id,
          equipmentName: eq.name,
          dueAt: eq.next_maintenance_due,
          type: 'preventive',
        });
      }
    }

    return {
      summary,
      byType,
      byWarehouse,
      criticalEquipment: criticalEquipment.sort((a, b) => a.healthScore - b.healthScore).slice(0, 10),
      upcomingMaintenance: upcomingMaintenance.sort((a, b) => a.dueAt.getTime() - b.dueAt.getTime()).slice(0, 10),
    };
  }

  async monitorAllEquipment(organizationId: string): Promise<{ updated: number; alerts: number }> {
    const equipment = await this.equipmentRepo.find({
      where: { organization_id: organizationId, status: EquipmentStatus.OPERATIONAL },
    });

    let updated = 0;
    let alerts = 0;

    for (const eq of equipment) {
      try {
        const oldStatus = eq.status;
        await this.updateEquipmentStatus(eq.id);
        if (eq.status !== oldStatus) {
          updated++;
          if (eq.status === EquipmentStatus.CRITICAL || eq.status === EquipmentStatus.WARNING) {
            alerts++;
          }
        }
      } catch (error) {
        this.logger.error(`Failed to monitor equipment ${eq.id}: ${error.message}`);
      }
    }

    return { updated, alerts };
  }
}
