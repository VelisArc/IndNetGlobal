import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { LandListingEntity, LandZoneType } from '../entities/land-listing.entity';
import { AreaHierarchyEntity, AreaType } from '../entities/area-hierarchy.entity';

@Injectable()
export class GeoAnalyticsService {
  constructor(
    @InjectRepository(LandListingEntity) private readonly listingRepository: Repository<LandListingEntity>,
    @InjectRepository(AreaHierarchyEntity) private readonly areaRepository: Repository<AreaHierarchyEntity>,
  ) {}

  async getLandListingAnalytics(
    organizationId: string,
    filters: { date_from?: Date; date_to?: Date; state?: string; zone_type?: LandZoneType },
  ): Promise<Record<string, any>> {
    const query = this.listingRepository.createQueryBuilder('listing')
      .where('listing.organization_id = :organizationId', { organizationId });
    if (filters.date_from) query.andWhere('listing.created_at >= :dateFrom', { dateFrom: filters.date_from });
    if (filters.date_to) query.andWhere('listing.created_at <= :dateTo', { dateTo: filters.date_to });
    if (filters.state) query.andWhere('listing.state ILIKE :state', { state: `%${filters.state}%` });
    if (filters.zone_type) query.andWhere('listing.zone_type = :zoneType', { zoneType: filters.zone_type });

    const [totals, byStatus, byType, byState] = await Promise.all([
      query.clone().select('COUNT(*)', 'total')
        .addSelect('COUNT(*) FILTER (WHERE listing.status = \'active\')', 'active')
        .addSelect('COALESCE(SUM(listing.price), 0)', 'total_value')
        .addSelect('COALESCE(AVG(listing.price_per_sqm), 0)', 'average_price_per_sqm')
        .getRawOne(),
      query.clone().select('listing.status', 'status').addSelect('COUNT(*)', 'count').groupBy('listing.status').getRawMany(),
      query.clone().select('listing.listing_type', 'type').addSelect('COUNT(*)', 'count').groupBy('listing.listing_type').getRawMany(),
      query.clone().select('listing.state', 'state').addSelect('COUNT(*)', 'count').groupBy('listing.state').getRawMany(),
    ]);

    return { ...totals, by_status: byStatus, by_type: byType, by_state: byState };
  }

  async getAreaAnalytics(filters: { area_type?: AreaType; state_code?: string }): Promise<Record<string, any>> {
    const query = this.areaRepository.createQueryBuilder('area').where('area.is_active = :active', { active: true });
    if (filters.area_type) query.andWhere('area.area_type = :areaType', { areaType: filters.area_type });
    if (filters.state_code) query.andWhere('area.state_code = :stateCode', { stateCode: filters.state_code });
    const [total, byType, population] = await Promise.all([
      query.clone().getCount(),
      query.clone().select('area.area_type', 'type').addSelect('COUNT(*)', 'count').groupBy('area.area_type').getRawMany(),
      query.clone().select('COALESCE(SUM(area.population), 0)', 'total_population').getRawOne(),
    ]);
    return { total, total_population: population?.total_population || 0, by_type: byType };
  }
}
