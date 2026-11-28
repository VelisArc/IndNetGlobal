import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { LatencyMetrics, LatencyMetricType } from './entities/latency-metrics.entity';
import { Region, RegionStatus } from './entities/region.entity';

@Injectable()
export class LatencyRouterService {
  constructor(
    @InjectRepository(LatencyMetrics)
    private readonly latency: Repository<LatencyMetrics>,
    @InjectRepository(Region)
    private readonly regions: Repository<Region>,
  ) {}

  async getOptimalRegion(
    sourceRegionId: string,
    targetRegions: string[],
    metricType: string = LatencyMetricType.RTT,
  ): Promise<string> {
    const candidates = [...new Set(targetRegions)].filter((id) => id !== sourceRegionId);
    if (!candidates.length) return sourceRegionId;

    const activeRegions = await this.regions.find({
      where: { id: In(candidates), status: RegionStatus.ACTIVE },
      select: ['id'],
    });
    const activeIds = activeRegions.map((region) => region.id);
    if (!activeIds.length) return sourceRegionId;

    const recentAfter = new Date(Date.now() - 15 * 60 * 1000);
    const measurements = await this.latency.createQueryBuilder('metric')
      .select('metric.targetRegionId', 'targetRegionId')
      .addSelect('AVG(CAST(metric.valueMs AS FLOAT))', 'averageMs')
      .where('metric.sourceRegionId = :sourceRegionId', { sourceRegionId })
      .andWhere('metric.targetRegionId IN (:...activeIds)', { activeIds })
      .andWhere('metric.metricType = :metricType', { metricType })
      .andWhere('metric.timestamp >= :recentAfter', { recentAfter })
      .groupBy('metric.targetRegionId')
      .getRawMany<{ targetRegionId: string; averageMs: string }>();

    const latencyByRegion = new Map(
      measurements
        .map((measurement) => [measurement.targetRegionId, Number(measurement.averageMs)] as const)
        .filter(([, value]) => Number.isFinite(value) && value >= 0),
    );
    return activeIds.sort((left, right) =>
      (latencyByRegion.get(left) ?? Number.POSITIVE_INFINITY) -
      (latencyByRegion.get(right) ?? Number.POSITIVE_INFINITY),
    )[0];
  }
}
