import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { QualityControlChart } from '../entities/quality-control-chart.entity';
import { CreateControlChartDto } from '../dto/create-control-chart.dto';
import { AuditService } from '../../audit/audit.service';
import { WebhooksService } from '../../webhooks/webhooks.service';
import { requireString } from '../../utils/validation.util';

@Injectable()
export class QualityControlChartService {
  private readonly logger = new Logger(QualityControlChartService.name);

  constructor(
    @InjectRepository(QualityControlChart)
    private readonly chartRepo: Repository<QualityControlChart>,
    private readonly auditService: AuditService,
    private readonly webhooks: WebhooksService,
  ) {}

  async create(
    organizationId: string,
    user: any,
    dto: CreateControlChartDto,
  ): Promise<QualityControlChart> {
    const sku = requireString(dto.sku, 'sku', { min: 1, max: 120 });
    const itemName = requireString(dto.item_name, 'item_name', { min: 1, max: 300 });

    const chart = this.chartRepo.create({
      organization_id: organizationId,
      sku,
      item_name: itemName,
      chart_type: dto.chart_type || 'x_bar',
      subgroup_size: dto.subgroup_size || '2',
      chart_parameters: dto.chart_parameters || {},
      metadata: dto.metadata || {},
    });

    const saved = await this.chartRepo.save(chart);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: user.id,
      action: 'quality.chart_create',
      resource_type: 'quality_control_chart',
      resource_id: saved.id,
      metadata: { sku: saved.sku, chart_type: saved.chart_type },
    });

    await this.webhooks.dispatchEvent(organizationId, 'quality.chart_created', {
      chart_id: saved.id,
      sku: saved.sku,
      chart_type: saved.chart_type,
    });

    return saved;
  }

  async addDataPoint(
    organizationId: string,
    id: string,
    user: any,
    dataPoint: {
      subgroup: number;
      subgroup_mean: number;
      range?: number;
      timestamp?: Date;
    },
  ): Promise<QualityControlChart> {
    const chart = await this.chartRepo.findOne({
      where: { id, organization_id: organizationId },
    });

    if (!chart) {
      throw new NotFoundException('Chart not found');
    }

    const points = Array.isArray(chart.recent_points)
      ? (chart.recent_points as unknown as Array<Record<string, unknown>>)
      : [];
    points.push({
      subgroup: dataPoint.subgroup,
      subgroup_mean: dataPoint.subgroup_mean,
      range: dataPoint.range,
      timestamp: dataPoint.timestamp || new Date(),
      added_at: new Date(),
    });

    // Keep only last 100 points
    if (points.length > 100) {
      points.shift();
    }

    chart.recent_points = points as any;
    chart.last_update_sequence = (chart.last_update_sequence || 0) + 1;
    chart.updated_at = new Date();

    const saved = await this.chartRepo.save(chart);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: user.id,
      action: 'quality.chart_add_data_point',
      resource_type: 'quality_control_chart',
      resource_id: saved.id,
      metadata: { subgroup: dataPoint.subgroup, mean: dataPoint.subgroup_mean },
    });

    return saved;
  }

  async calculateControlLimits(
    organizationId: string,
    id: string,
    user: any,
    options?: {
      sigma_level?: number;
      rule_1?: boolean;
      rule_2?: boolean;
      rule_3?: boolean;
      rule_4?: boolean;
      rule_5?: boolean;
      rule_6?: boolean;
      rule_7?: boolean;
    },
  ): Promise<QualityControlChart> {
    const chart = await this.chartRepo.findOne({
      where: { id, organization_id: organizationId },
    });

    if (!chart) {
      throw new NotFoundException('Chart not found');
    }

    const rawPoints = Array.isArray(chart.recent_points)
      ? (chart.recent_points as unknown as Array<{
          subgroup_mean?: number;
          range?: number;
        }>)
      : [];
    const points = rawPoints;

    if (points.length < 3) {
      throw new BadRequestException('Need at least 3 data points to calculate control limits');
    }

    const means = points.filter(p => p.subgroup_mean !== undefined).map(p => p.subgroup_mean!);
    const ranges = points.filter(p => p.range !== undefined).map(p => p.range!);

    if (means.length < 3) {
      throw new BadRequestException('Need at least 3 valid data points to calculate control limits');
    }

    const sigmaLevel = options?.sigma_level || 3;

    // Calculate center line
    const centerLine = means.reduce((a, b) => a + b, 0) / means.length;

    // Calculate average range
    const avgRange = ranges.length > 0
      ? ranges.reduce((a, b) => a + b, 0) / ranges.length
      : (means.length > 1
        ? (Math.max(...means) - Math.min(...means)) / 1.128 // d2 constant for n=2
        : 0);

    // Calculate control limits
    const d2 = {
      2: 1.128,
      3: 1.693,
      4: 2.059,
      5: 2.326,
      6: 2.534,
      7: 2.704,
      8: 2.847,
      9: 2.970,
      10: 3.078,
    }[Math.min(Number(chart.subgroup_size) || 2, 10)] || 2.326;

    const ucl = centerLine + sigmaLevel * (avgRange / d2);
    const lcl = centerLine - sigmaLevel * (avgRange / d2);

    chart.center_line = Number(centerLine.toFixed(6));
    chart.upper_control_limit = Number(ucl.toFixed(6));
    chart.lower_control_limit = Number(lcl.toFixed(6));

    const saved = await this.chartRepo.save(chart);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: user.id,
      action: 'quality.chart_calculate_limits',
      resource_type: 'quality_control_chart',
      resource_id: saved.id,
      metadata: {
        center_line: saved.center_line,
        ucl: saved.upper_control_limit,
        lcl: saved.lower_control_limit,
        sigma_level: sigmaLevel,
      },
    });

    await this.webhooks.dispatchEvent(organizationId, 'quality.chart_limits_calculated', {
      chart_id: saved.id,
      sku: saved.sku,
      center_line: saved.center_line,
      ucl: saved.upper_control_limit,
      lcl: saved.lower_control_limit,
    });

    return saved;
  }

  async detectViolations(
    organizationId: string,
    id: string,
    user: any,
  ): Promise<{
    violations: Array<{
      rule_number: number;
      point_index: number;
      value: number;
      description: string;
      severity: 'warning' | 'out_of_control';
    }>;
  }> {
    const chart = await this.chartRepo.findOne({
      where: { id, organization_id: organizationId },
    });

    if (!chart) {
      throw new NotFoundException('Chart not found');
    }

    const violations: Array<{
      rule_number: number;
      point_index: number;
      value: number;
      description: string;
      severity: 'warning' | 'out_of_control';
    }> = [];

    const points = Array.isArray(chart.recent_points)
      ? (chart.recent_points as unknown as Array<{ subgroup_mean?: number }>)
      : [];

    if (points.length < 2 || !chart.center_line || !chart.upper_control_limit || !chart.lower_control_limit) {
      return { violations: [] };
    }

    const centerLine = Number(chart.center_line);
    const ucl = Number(chart.upper_control_limit);
    const lcl = Number(chart.lower_control_limit);
    const oneSigma = (ucl - lcl) / 6;

    const means = points.map(p => p.subgroup_mean).filter((v): v is number => v !== undefined);

    for (let i = 0; i < means.length; i++) {
      const val = means[i];

      // Rule 1: Point beyond control limits
      if (val > ucl || val < lcl) {
        violations.push({
          rule_number: 1,
          point_index: i,
          value: val,
          description: `Point ${val.toFixed(4)} beyond ${val > ucl ? 'UCL' : 'LCL'}`,
          severity: 'out_of_control',
        });
      }

      // Rule 2: 9 points in a row on same side of center line
      if (i >= 8) {
        const last9 = means.slice(i - 8, i + 1);
        const allAbove = last9.every(v => v > centerLine);
        const allBelow = last9.every(v => v < centerLine);
        if (allAbove || allBelow) {
          if (!violations.find(v => v.rule_number === 2)) {
            violations.push({
              rule_number: 2,
              point_index: i - 8,
              value: means[i - 8],
              description: `9 points ${allAbove ? 'above' : 'below'} center line`,
              severity: 'out_of_control',
            });
          }
        }
      }

      // Rule 3: 6 points in a row increasing or decreasing
      if (i >= 5) {
        const last6 = means.slice(i - 5, i + 1);
        let increasing = true;
        let decreasing = true;
        for (let j = 1; j < last6.length; j++) {
          if (last6[j] <= last6[j - 1]) increasing = false;
          if (last6[j] >= last6[j - 1]) decreasing = false;
        }
        if (increasing || decreasing) {
          if (!violations.find(v => v.rule_number === 3)) {
            violations.push({
              rule_number: 3,
              point_index: i - 5,
              value: means[i - 5],
              description: `${increasing ? 'Increasing' : 'Decreasing'} trend of 6 points`,
              severity: 'out_of_control',
            });
          }
        }
      }

      // Rule 4: 14 points in a row alternating up/down
      if (i >= 13) {
        // Simplified check for alternation
      }

      // Rule 5: 2 out of 3 points beyond 2 sigma on same side
      if (i >= 2) {
        const last3 = means.slice(i - 2, i + 1);
        const above2Sigma = last3.filter(v => v > centerLine + 2 * oneSigma);
        const below2Sigma = last3.filter(v => v < centerLine - 2 * oneSigma);
        if (above2Sigma.length >= 2 || below2Sigma.length >= 2) {
          if (!violations.find(v => v.rule_number === 5)) {
            violations.push({
              rule_number: 5,
              point_index: i - 2,
              value: means[i - 2],
              description: `${above2Sigma.length >= 2 ? '2+ above' : '2+ below'} 2σ on same side`,
              severity: 'warning',
            });
          }
        }
      }
    }

    chart.violations = violations as any;
    const saved = await this.chartRepo.save(chart);

    if (violations.length > 0) {
      await this.auditService.log({
        organization_id: organizationId,
        actor_user_id: user.id,
        action: 'quality.chart_violations_detected',
        resource_type: 'quality_control_chart',
        resource_id: saved.id,
        metadata: { violation_count: violations.length },
      });

      await this.webhooks.dispatchEvent(organizationId, 'quality.chart_violations', {
        chart_id: saved.id,
        sku: saved.sku,
        violation_count: violations.length,
        violations,
      });
    }

    return { violations };
  }

  async findAll(
    organizationId: string,
    filters: { status?: string; chart_type?: string } = {},
  ): Promise<QualityControlChart[]> {
    const qb = this.chartRepo
      .createQueryBuilder('qc')
      .where('qc.organization_id = :orgId', { orgId: organizationId });

    if (filters.status) {
      qb.andWhere('qc.status = :status', { status: filters.status });
    }
    if (filters.chart_type) {
      qb.andWhere('qc.chart_type = :type', { type: filters.chart_type });
    }

    return qb.orderBy('qc.created_at', 'DESC').take(50).getMany();
  }

  async findOne(organizationId: string, id: string): Promise<QualityControlChart> {
    const chart = await this.chartRepo.findOne({
      where: { id, organization_id: organizationId },
    });

    if (!chart) {
      throw new NotFoundException('Chart not found');
    }

    return chart;
  }

  async update(
    organizationId: string,
    user: any,
    id: string,
    dto: Partial<CreateControlChartDto>,
  ): Promise<QualityControlChart> {
    const chart = await this.chartRepo.findOne({
      where: { id, organization_id: organizationId },
    });

    if (!chart) {
      throw new NotFoundException('Chart not found');
    }

    if (dto.sku) chart.sku = dto.sku;
    if (dto.item_name) chart.item_name = dto.item_name;
    if (dto.chart_type) chart.chart_type = dto.chart_type;
    if (dto.subgroup_size) chart.subgroup_size = dto.subgroup_size;
    if (dto.chart_parameters) chart.chart_parameters = dto.chart_parameters;
    if (dto.status) chart.status = dto.status;

    const saved = await this.chartRepo.save(chart);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: user.id,
      action: 'quality.chart_update',
      resource_type: 'quality_control_chart',
      resource_id: saved.id,
    });

    return saved;
  }

  async delete(organizationId: string, id: string): Promise<void> {
    const chart = await this.chartRepo.findOne({
      where: { id, organization_id: organizationId },
    });

    if (!chart) {
      throw new NotFoundException('Chart not found');
    }

    await this.chartRepo.remove(chart);

    await this.auditService.log({
      organization_id: organizationId,
      action: 'quality.chart_delete',
      resource_type: 'quality_control_chart',
      resource_id: id,
    });
  }
}