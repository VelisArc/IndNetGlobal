import { Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Region, RegionStatus } from './entities/region.entity';

@Injectable()
export class RegionHealthService {
  constructor(
    @InjectRepository(Region)
    private readonly regions: Repository<Region>,
    private readonly config: ConfigService,
  ) {}

  async checkRegionHealth(regionId: string): Promise<{
    regionId: string;
    status: RegionStatus;
    lastHealthCheck: Date | null;
    stale: boolean;
  }> {
    const region = await this.regions.findOne({ where: { id: regionId } });
    if (!region) throw new NotFoundException('Region not found');

    const staleAfterMs = Math.max(
      60_000,
      this.config.get<number>('REGION_HEALTH_STALE_AFTER_MS', 5 * 60_000),
    );
    const lastHealthCheck = region.lastHealthCheck ?? null;
    const stale = lastHealthCheck !== null && Date.now() - lastHealthCheck.getTime() > staleAfterMs;

    if (stale && region.status === RegionStatus.ACTIVE) {
      region.status = RegionStatus.DEGRADED;
      await this.regions.save(region);
    }

    return { regionId, status: region.status, lastHealthCheck, stale };
  }

  async recordHealthCheck(regionId: string, healthy: boolean): Promise<Region> {
    const region = await this.regions.findOne({ where: { id: regionId } });
    if (!region) throw new NotFoundException('Region not found');

    region.lastHealthCheck = new Date();
    if (region.status !== RegionStatus.MAINTENANCE && region.status !== RegionStatus.DECOMMISSIONED) {
      region.status = healthy ? RegionStatus.ACTIVE : RegionStatus.DEGRADED;
    }
    return this.regions.save(region);
  }
}
