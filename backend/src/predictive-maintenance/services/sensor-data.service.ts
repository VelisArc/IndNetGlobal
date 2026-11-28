import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Between, In } from 'typeorm';
import { SensorReadingEntity, SensorType, SensorStatus } from '../entities/sensor-reading.entity';
import { EquipmentEntity } from '../entities/equipment.entity';
import { EventEmitter2 } from '@nestjs/event-emitter';

interface SensorDataPoint {
  sensorId: string;
  sensorType: SensorType;
  value: number;
  unit: string;
  timestamp: Date;
  metadata?: Record<string, any>;
}

interface AggregatedData {
  sensorId: string;
  sensorType: SensorType;
  min: number;
  max: number;
  avg: number;
  count: number;
  stdDev: number;
  firstTimestamp: Date;
  lastTimestamp: Date;
}

@Injectable()
export class SensorDataService {
  private readonly logger = new Logger(SensorDataService.name);
  private readonly BATCH_SIZE = 1000;
  private pendingReadings: SensorReadingEntity[] = [];

  constructor(
    @InjectRepository(SensorReadingEntity)
    private readonly readingRepo: Repository<SensorReadingEntity>,
    @InjectRepository(EquipmentEntity)
    private readonly equipmentRepo: Repository<EquipmentEntity>,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async ingestReading(data: SensorDataPoint): Promise<SensorReadingEntity> {
    const equipment = await this.equipmentRepo.findOne({
      where: { id: data.sensorId.split('_')[0] }, // Simplified - extract equipment ID
      relations: ['sensor_config'],
    });

    if (!equipment) {
      throw new Error(`Equipment not found for sensor ${data.sensorId}`);
    }

    // Find sensor config
    const sensorConfig = equipment.sensor_config?.sensors?.find(
      s => s.sensor_id === data.sensorId
    );

    const thresholds = sensorConfig?.thresholds || {};

    // Determine status based on thresholds
    let status = SensorStatus.NORMAL;
    if (thresholds.critical_max !== undefined && data.value >= thresholds.critical_max) {
      status = SensorStatus.CRITICAL;
    } else if (thresholds.critical_min !== undefined && data.value <= thresholds.critical_min) {
      status = SensorStatus.CRITICAL;
    } else if (thresholds.warning_max !== undefined && data.value >= thresholds.warning_max) {
      status = SensorStatus.WARNING;
    } else if (thresholds.warning_min !== undefined && data.value <= thresholds.warning_min) {
      status = SensorStatus.WARNING;
    }

    const reading = this.readingRepo.create({
      equipment_id: equipment.id,
      sensor_id: data.sensorId,
      sensor_type: data.sensorType,
      sensor_name: sensorConfig?.type || data.sensorType,
      unit: data.unit,
      value: data.value,
      raw_value: data.value,
      status,
      threshold_warning_min: thresholds.warning_min,
      threshold_warning_max: thresholds.warning_max,
      threshold_critical_min: thresholds.critical_min,
      threshold_critical_max: thresholds.critical_max,
      metadata: data.metadata,
      timestamp: data.timestamp,
    });

    // Add to batch
    this.pendingReadings.push(reading);

    if (this.pendingReadings.length >= this.BATCH_SIZE) {
      await this.flushBatch();
    }

    // Emit real-time event for critical readings
    if (status === SensorStatus.CRITICAL || status === SensorStatus.WARNING) {
      this.eventEmitter.emit('pm.sensor.threshold_exceeded', {
        equipmentId: equipment.id,
        sensorId: data.sensorId,
        sensorType: data.sensorType,
        value: data.value,
        status,
        thresholds,
        timestamp: data.timestamp,
      });
    }

    return reading;
  }

  async ingestBatch(readings: SensorDataPoint[]): Promise<SensorReadingEntity[]> {
    const results: SensorReadingEntity[] = [];

    for (const reading of readings) {
      try {
        const result = await this.ingestReading(reading);
        results.push(result);
      } catch (error) {
        this.logger.error(`Failed to ingest reading for ${reading.sensorId}: ${error.message}`);
      }
    }

    return results;
  }

  private async flushBatch(): Promise<void> {
    if (this.pendingReadings.length === 0) return;

    const toSave = [...this.pendingReadings];
    this.pendingReadings = [];

    try {
      await this.readingRepo.save(toSave);
      this.logger.debug(`Flushed ${toSave.length} sensor readings`);
    } catch (error) {
      this.logger.error(`Failed to flush sensor readings: ${error.message}`);
      // Re-add to pending for retry
      this.pendingReadings.unshift(...toSave);
    }
  }

  async getReadings(
    equipmentId: string,
    sensorId: string,
    from: Date,
    to: Date,
    limit = 1000
  ): Promise<SensorReadingEntity[]> {
    return this.readingRepo.find({
      where: {
        equipment_id: equipmentId,
        sensor_id: sensorId,
        timestamp: Between(from, to),
      },
      order: { timestamp: 'ASC' },
      take: limit,
    });
  }

  async getLatestReading(equipmentId: string, sensorId: string): Promise<SensorReadingEntity | null> {
    return this.readingRepo.findOne({
      where: { equipment_id: equipmentId, sensor_id: sensorId },
      order: { timestamp: 'DESC' },
    });
  }

  async getAggregatedData(
    equipmentId: string,
    sensorIds: string[],
    from: Date,
    to: Date,
    intervalMinutes = 60
  ): Promise<AggregatedData[]> {
    // In real implementation, use TimescaleDB continuous aggregates or similar
    // For now, query and aggregate in memory
    const readings = await this.readingRepo.find({
      where: {
        equipment_id: equipmentId,
        sensor_id: In(sensorIds),
        timestamp: Between(from, to),
      },
      order: { timestamp: 'ASC' },
    });

    const grouped = new Map<string, SensorReadingEntity[]>();
    for (const r of readings) {
      const key = r.sensor_id;
      if (!grouped.has(key)) grouped.set(key, []);
      grouped.get(key)!.push(r);
    }

    const results: AggregatedData[] = [];
    for (const [sensorId, sensorReadings] of grouped.entries()) {
      const values = sensorReadings.map(r => r.value);
      const sum = values.reduce((a, b) => a + b, 0);
      const avg = sum / values.length;
      const min = Math.min(...values);
      const max = Math.max(...values);
      const variance = values.reduce((a, b) => a + Math.pow(b - avg, 2), 0) / values.length;

      results.push({
        sensorId,
        sensorType: sensorReadings[0].sensor_type,
        min,
        max,
        avg,
        count: values.length,
        stdDev: Math.sqrt(variance),
        firstTimestamp: sensorReadings[0].timestamp,
        lastTimestamp: sensorReadings[sensorReadings.length - 1].timestamp,
      });
    }

    return results;
  }

  async getEquipmentHealthData(equipmentId: string, hours = 24): Promise<{
    equipmentId: string;
    sensors: Array<{
      sensorId: string;
      sensorType: SensorType;
      latestValue: number;
      latestTimestamp: Date;
      status: SensorStatus;
      trend: 'up' | 'down' | 'stable';
      changePercent: number;
    }>;
    overallStatus: SensorStatus;
  }> {
    const from = new Date(Date.now() - hours * 60 * 60 * 1000);
    const to = new Date();

    const readings = await this.readingRepo.find({
      where: {
        equipment_id: equipmentId,
        timestamp: Between(from, to),
      },
      order: { sensor_id: 'ASC', timestamp: 'ASC' },
    });

    const bySensor = new Map<string, SensorReadingEntity[]>();
    for (const r of readings) {
      if (!bySensor.has(r.sensor_id)) bySensor.set(r.sensor_id, []);
      bySensor.get(r.sensor_id)!.push(r);
    }

    const sensors = [];
    let overallStatus = SensorStatus.NORMAL;

    for (const [sensorId, sensorReadings] of bySensor.entries()) {
      const latest = sensorReadings[sensorReadings.length - 1];
      const previous = sensorReadings[sensorReadings.length - 2];

      let trend: 'up' | 'down' | 'stable' = 'stable';
      let changePercent = 0;

      if (previous) {
        const diff = latest.value - previous.value;
        if (Math.abs(diff) > 0.01) {
          trend = diff > 0 ? 'up' : 'down';
          changePercent = previous.value !== 0 ? (diff / previous.value) * 100 : 0;
        }
      }

      sensors.push({
        sensorId,
        sensorType: latest.sensor_type,
        latestValue: latest.value,
        latestTimestamp: latest.timestamp,
        status: latest.status,
        trend,
        changePercent,
      });

      // Update overall status
      if (latest.status === SensorStatus.CRITICAL) overallStatus = SensorStatus.CRITICAL;
      else if (latest.status === SensorStatus.WARNING && overallStatus !== SensorStatus.CRITICAL) {
        overallStatus = SensorStatus.WARNING;
      }
    }

    return { equipmentId, sensors, overallStatus };
  }

  async detectAnomalies(
    equipmentId: string,
    sensorId: string,
    hours = 168 // 1 week
  ): Promise<Array<{
    timestamp: Date;
    value: number;
    anomalyScore: number;
    expectedRange: { min: number; max: number };
  }>> {
    const from = new Date(Date.now() - hours * 60 * 60 * 1000);
    const to = new Date();

    const readings = await this.readingRepo.find({
      where: {
        equipment_id: equipmentId,
        sensor_id: sensorId,
        timestamp: Between(from, to),
      },
      order: { timestamp: 'ASC' },
    });

    if (readings.length < 10) return [];

    // Simple statistical anomaly detection (in reality, use ML model)
    const values = readings.map(r => r.value);
    const mean = values.reduce((a, b) => a + b, 0) / values.length;
    const stdDev = Math.sqrt(
      values.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / values.length
    );

    const anomalies = [];
    for (const reading of readings) {
      const zScore = stdDev > 0 ? Math.abs((reading.value - mean) / stdDev) : 0;
      const anomalyScore = Math.min(zScore / 3, 1); // Normalize to 0-1

      if (anomalyScore > 0.7) { // 3-sigma threshold
        anomalies.push({
          timestamp: reading.timestamp,
          value: reading.value,
          anomalyScore,
          expectedRange: { min: mean - 2 * stdDev, max: mean + 2 * stdDev },
        });
      }
    }

    return anomalies;
  }

  async cleanupOldReadings(daysToKeep = 365): Promise<number> {
    const cutoff = new Date(Date.now() - daysToKeep * 24 * 60 * 60 * 1000);

    const result = await this.readingRepo
      .createQueryBuilder()
      .delete()
      .where('timestamp < :cutoff', { cutoff })
      .execute();

    this.logger.log(`Cleaned up ${result.affected} old sensor readings`);
    return result.affected || 0;
  }
}