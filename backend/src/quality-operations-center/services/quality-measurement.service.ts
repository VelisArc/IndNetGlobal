import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { QualityMeasurement } from '../entities/quality-measurement.entity';
import { CreateMeasurementDto } from '../dto/create-measurement.dto';
import { AuditService } from '../../audit/audit.service';
import { WebhooksService } from '../../webhooks/webhooks.service';
import { requireString } from '../../utils/validation.util';

@Injectable()
export class QualityMeasurementService {
  private readonly logger = new Logger(QualityMeasurementService.name);

  constructor(
    @InjectRepository(QualityMeasurement)
    private readonly measurementRepo: Repository<QualityMeasurement>,
    private readonly auditService: AuditService,
    private readonly webhooks: WebhooksService,
  ) {}

  async create(
    organizationId: string,
    user: any,
    dto: CreateMeasurementDto,
  ): Promise<QualityMeasurement> {
    const sku = requireString(dto.sku, 'sku', { min: 1, max: 120 });
    const featureName = requireString(dto.feature_name, 'feature_name', { min: 1, max: 100 });

    // Determine disposition based on specifications
    let disposition: 'pass' | 'fail' | 'conditional' | 'requires_review' = 'pass';
    if (dto.specification_min !== undefined && dto.measured_value < dto.specification_min) {
      disposition = 'fail';
    } else if (dto.specification_max !== undefined && dto.measured_value > dto.specification_max) {
      disposition = 'fail';
    }

    const measurement = this.measurementRepo.create({
      organization_id: organizationId,
      sku,
      item_name: dto.item_name,
      lot_number: dto.lot_number || null,
      inspection_id: dto.inspection_id || null,
      ncr_id: dto.ncr_id || null,
      feature_name: featureName,
      measured_value: dto.measured_value,
      specification_min: dto.specification_min ?? null,
      specification_max: dto.specification_max ?? null,
      tolerance: dto.tolerance ?? null,
      result_status: 'within', // Will be updated based on spec checks
      disposition,
      measurement_date: dto.measurement_date || new Date(),
      measurement_method: dto.measurement_method || 'manual',
      instrument_id: dto.instrument_id ?? null,
      operator_name: dto.operator_name || '',
      operator_id: dto.operator_id ?? null,
      measurement_conditions: dto.measurement_conditions || {},
    });

    // Update result status
    if (dto.specification_min !== undefined || dto.specification_max !== undefined) {
      const isWithin = (dto.specification_min === undefined || dto.measured_value >= dto.specification_min) &&
                       (dto.specification_max === undefined || dto.measured_value <= dto.specification_max);
      measurement.result_status = isWithin ? 'within' : 'out_of_spec';
    }

    const saved = await this.measurementRepo.save(measurement);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: user.id,
      action: 'quality.measurement_create',
      resource_type: 'quality_measurement',
      resource_id: saved.id,
      metadata: { sku: saved.sku, feature: saved.feature_name, value: saved.measured_value, status: saved.disposition },
    });

    await this.webhooks.dispatchEvent(organizationId, 'quality.measurement_created', {
      measurement_id: saved.id,
      sku: saved.sku,
      feature_name: saved.feature_name,
      measured_value: saved.measured_value,
      disposition: saved.disposition,
    });

    return saved;
  }

  async findAll(
    organizationId: string,
    filters: {
      sku?: string;
      feature_name?: string;
      disposition?: string;
      date_from?: Date;
      date_to?: Date;
    } = {},
  ): Promise<QualityMeasurement[]> {
    const qb = this.measurementRepo
      .createQueryBuilder('qm')
      .where('qm.organization_id = :orgId', { orgId: organizationId });

    if (filters.sku) {
      qb.andWhere('qm.sku ILIKE :sku', { sku: `%${filters.sku}%` });
    }
    if (filters.feature_name) {
      qb.andWhere('qm.feature_name = :feature', { feature: filters.feature_name });
    }
    if (filters.disposition) {
      qb.andWhere('qm.disposition = :disposition', { disposition: filters.disposition });
    }
    if (filters.date_from) {
      qb.andWhere('qm.measurement_date >= :from', { from: filters.date_from });
    }
    if (filters.date_to) {
      qb.andWhere('qm.measurement_date <= :to', { to: filters.date_to });
    }

    return qb.orderBy('qm.created_at', 'DESC').take(100).getMany();
  }

  async findOne(organizationId: string, id: string): Promise<QualityMeasurement> {
    const measurement = await this.measurementRepo.findOne({
      where: { id, organization_id: organizationId },
    });

    if (!measurement) {
      throw new NotFoundException('Measurement not found');
    }

    return measurement;
  }

  async update(
    organizationId: string,
    user: any,
    id: string,
    dto: Partial<CreateMeasurementDto>,
  ): Promise<QualityMeasurement> {
    const measurement = await this.measurementRepo.findOne({
      where: { id, organization_id: organizationId },
    });

    if (!measurement) {
      throw new NotFoundException('Measurement not found');
    }

    if (dto.sku) measurement.sku = dto.sku;
    if (dto.item_name) measurement.item_name = dto.item_name;
    if (dto.lot_number !== undefined) measurement.lot_number = dto.lot_number;
    if (dto.inspection_id !== undefined) measurement.inspection_id = dto.inspection_id;
    if (dto.ncr_id !== undefined) measurement.ncr_id = dto.ncr_id;
    if (dto.feature_name) measurement.feature_name = dto.feature_name;
    if (dto.measured_value !== undefined) {
      measurement.measured_value = dto.measured_value;
      // Recalculate disposition
      if (dto.specification_min !== undefined && dto.measured_value < dto.specification_min) {
        measurement.disposition = 'fail';
      } else if (dto.specification_max !== undefined && dto.measured_value > dto.specification_max) {
        measurement.disposition = 'fail';
      }
    }
    if (dto.specification_min !== undefined) measurement.specification_min = dto.specification_min;
    if (dto.specification_max !== undefined) measurement.specification_max = dto.specification_max;
    if (dto.tolerance !== undefined) measurement.tolerance = dto.tolerance;
    if (dto.result_status) measurement.result_status = dto.result_status;
    if (dto.disposition) measurement.disposition = dto.disposition;
    if (dto.measurement_date) measurement.measurement_date = dto.measurement_date;
    if (dto.measurement_method) measurement.measurement_method = dto.measurement_method;
    if (dto.instrument_id !== undefined) measurement.instrument_id = dto.instrument_id;
    if (dto.operator_name) measurement.operator_name = dto.operator_name;
    if (dto.operator_id !== undefined) measurement.operator_id = dto.operator_id;
    if (dto.measurement_conditions) measurement.measurement_conditions = dto.measurement_conditions;

    const saved = await this.measurementRepo.save(measurement);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: user.id,
      action: 'quality.measurement_update',
      resource_type: 'quality_measurement',
      resource_id: saved.id,
    });

    return saved;
  }

  async getStatistics(
    organizationId: string,
    sku?: string,
    featureName?: string,
  ): Promise<{
    total_measurements: number;
    pass_count: number;
    fail_count: number;
    pass_rate: number;
    avg_value: number;
    std_dev: number;
  }> {
    const qb = this.measurementRepo
      .createQueryBuilder('qm')
      .where('qm.organization_id = :orgId', { orgId: organizationId });

    if (sku) qb.andWhere('qm.sku = :sku', { sku });
    if (featureName) qb.andWhere('qm.feature_name = :feature', { feature: featureName });

    const [total, passes, fails, sum, values] = await Promise.all([
      qb.select('COUNT(*)', 'count').getRawOne().then(r => parseInt(r.count)),
      qb.andWhere('qm.disposition = :pass', { pass: 'pass' }).select('COUNT(*)', 'count').getRawOne().then(r => parseInt(r.count)),
      qb.andWhere('qm.disposition = :fail', { fail: 'fail' }).select('COUNT(*)', 'count').getRawOne().then(r => parseInt(r.count)),
      qb.select('COALESCE(SUM(qm.measured_value), 0)', 'sum').getRawOne().then(r => Number(r.sum)),
      qb.getRawMany().then(r => r.map(m => Number(m.qm_measured_value))),
    ]);

    const passRate = total > 0 ? (passes / total) * 100 : 100;
    const avgValue = total > 0 ? sum / total : 0;

    // Calculate standard deviation
    let variance = 0;
    for (const v of values) {
      variance += Math.pow(v - avgValue, 2);
    }
    const stdDev = values.length > 0 ? Math.sqrt(variance / values.length) : 0;

    return {
      total_measurements: total,
      pass_count: passes,
      fail_count: fails,
      pass_rate: Math.round(passRate * 100) / 100,
      avg_value: Math.round(avgValue * 1000) / 1000,
      std_dev: Math.round(stdDev * 1000) / 1000,
    };
  }

  async delete(organizationId: string, id: string): Promise<void> {
    const measurement = await this.measurementRepo.findOne({
      where: { id, organization_id: organizationId },
    });

    if (!measurement) {
      throw new NotFoundException('Measurement not found');
    }

    await this.measurementRepo.remove(measurement);

    await this.auditService.log({
      organization_id: organizationId,
      action: 'quality.measurement_delete',
      resource_type: 'quality_measurement',
      resource_id: id,
    });
  }
}